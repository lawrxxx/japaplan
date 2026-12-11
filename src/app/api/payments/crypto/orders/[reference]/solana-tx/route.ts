import { z } from "zod";
import { PublicKey, SystemProgram, Transaction, TransactionInstruction } from "@solana/web3.js";
import {
  SOLANA_ASSOCIATED_TOKEN_PROGRAM_ID,
  SOLANA_MEMO_PROGRAM_ID,
  SOLANA_TOKEN_PROGRAM_ID,
  isCryptoReference,
  isValidSolanaAddress,
} from "@/data/crypto-registry";
import { clientKey, rateLimit } from "@/lib/server/rate-limit";
import { handleError, json, readJson } from "@/lib/server/http";
import { getCryptoOrderByReference } from "@/lib/server/crypto-store";
import { callJsonRpc } from "@/lib/server/crypto-rpc";

export const runtime = "nodejs";

const bodySchema = z.object({
  payerAddress: z.string().trim().min(32).max(44),
});

function deriveAssociatedTokenAddress(owner: PublicKey, mint: PublicKey): PublicKey {
  const [ata] = PublicKey.findProgramAddressSync(
    [owner.toBuffer(), new PublicKey(SOLANA_TOKEN_PROGRAM_ID).toBuffer(), mint.toBuffer()],
    new PublicKey(SOLANA_ASSOCIATED_TOKEN_PROGRAM_ID),
  );
  return ata;
}

/**
 * Builds a standard SPL Token `TransferChecked` instruction (opcode 12):
 *   [1 byte opcode=12][8 bytes uint64 LE amount][1 byte decimals]
 * Plus optional read-only Solana Pay reference key so server detection matches the order uniquely.
 */
function buildSplTransferCheckedInstruction(params: {
  sourceAta: PublicKey;
  mint: PublicKey;
  destinationAta: PublicKey;
  owner: PublicKey;
  amountAtomic: bigint;
  decimals: number;
  referencePubkey?: PublicKey | null;
}): TransactionInstruction {
  const data = Buffer.alloc(10);
  data.writeUInt8(12, 0);
  data.writeBigUInt64LE(params.amountAtomic, 1);
  data.writeUInt8(params.decimals, 9);

  const keys = [
    { pubkey: params.sourceAta, isSigner: false, isWritable: true },
    { pubkey: params.mint, isSigner: false, isWritable: false },
    { pubkey: params.destinationAta, isSigner: false, isWritable: true },
    { pubkey: params.owner, isSigner: true, isWritable: false },
  ];
  if (params.referencePubkey) {
    keys.push({ pubkey: params.referencePubkey, isSigner: false, isWritable: false });
  }

  return new TransactionInstruction({
    programId: new PublicKey(SOLANA_TOKEN_PROGRAM_ID),
    keys,
    data,
  });
}

/**
 * Builds an Associated Token Account `CreateIdempotent` instruction (opcode 1) so transfers
 * succeed even if the receiving wallet has not previously held USDC/USDT on Solana.
 */
function buildCreateAtaIdempotentInstruction(params: {
  payer: PublicKey;
  ata: PublicKey;
  owner: PublicKey;
  mint: PublicKey;
}): TransactionInstruction {
  return new TransactionInstruction({
    programId: new PublicKey(SOLANA_ASSOCIATED_TOKEN_PROGRAM_ID),
    keys: [
      { pubkey: params.payer, isSigner: true, isWritable: true },
      { pubkey: params.ata, isSigner: false, isWritable: true },
      { pubkey: params.owner, isSigner: false, isWritable: false },
      { pubkey: params.mint, isSigner: false, isWritable: false },
      { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      { pubkey: new PublicKey(SOLANA_TOKEN_PROGRAM_ID), isSigner: false, isWritable: false },
    ],
    data: Buffer.from([1]),
  });
}

/**
 * Prepares an unsigned Solana mainnet SPL Token transfer transaction for the customer's Phantom wallet.
 * Contains zero private keys; only the customer's wallet signs and broadcasts the transfer.
 */
export async function POST(req: Request, context: { params: Promise<{ reference: string }> }) {
  if (!rateLimit(clientKey(req, "crypto-solana-tx"), 20)) {
    return json({ error: "Too many requests. Please wait a moment." }, 429);
  }
  const { reference } = await context.params;
  const ref = reference.trim();
  if (!isCryptoReference(ref)) {
    return json({ error: "Invalid crypto payment reference." }, 400);
  }

  const parsed = bodySchema.safeParse(await readJson(req));
  if (!parsed.success || !isValidSolanaAddress(parsed.data.payerAddress)) {
    return json({ error: "Invalid Solana wallet address." }, 400);
  }

  try {
    const order = await getCryptoOrderByReference(ref);
    if (!order || order.network !== "solana") {
      return json({ error: "Solana payment order not found." }, 404);
    }
    if (order.paymentStatus === "verified") {
      return json({ error: "This payment order is already verified." }, 409);
    }
    if (Date.now() > new Date(order.quoteExpiresAt).getTime()) {
      return json({ error: "This 15-minute payment quote has expired. Generate a fresh quote." }, 410);
    }

    const payer = new PublicKey(parsed.data.payerAddress);
    const recipient = new PublicKey(order.receivingAddress);
    const mint = new PublicKey(order.tokenContractOrMint);
    const sourceAta = deriveAssociatedTokenAddress(payer, mint);
    const destinationAta = deriveAssociatedTokenAddress(recipient, mint);
    const refKey = order.solanaReferencePubkey ? new PublicKey(order.solanaReferencePubkey) : null;

    const [blockhashRes, destInfo] = await Promise.all([
      callJsonRpc<{ value: { blockhash: string; lastValidBlockHeight: number } }>(
        "solana",
        "getLatestBlockhash",
        [{ commitment: "finalized" }],
      ),
      callJsonRpc<{ value: unknown }>("solana", "getAccountInfo", [
        destinationAta.toBase58(),
        { encoding: "base64", commitment: "confirmed" },
      ]).catch(() => ({ value: null })),
    ]);

    const tx = new Transaction({
      feePayer: payer,
      recentBlockhash: blockhashRes.value.blockhash,
    });

    if (!destInfo?.value) {
      tx.add(
        buildCreateAtaIdempotentInstruction({
          payer,
          ata: destinationAta,
          owner: recipient,
          mint,
        }),
      );
    }

    tx.add(
      buildSplTransferCheckedInstruction({
        sourceAta,
        mint,
        destinationAta,
        owner: payer,
        amountAtomic: BigInt(order.expectedAmountAtomic),
        decimals: order.tokenDecimals,
        referencePubkey: refKey,
      }),
    );

    tx.add(
      new TransactionInstruction({
        programId: new PublicKey(SOLANA_MEMO_PROGRAM_ID),
        keys: [],
        data: Buffer.from(order.uniqueReference, "utf8"),
      }),
    );

    const serialized = tx.serialize({ requireAllSignatures: false, verifySignatures: false }).toString("base64");
    return json({
      transactionBase64: serialized,
      lastValidBlockHeight: blockhashRes.value.lastValidBlockHeight,
      destinationAta: destinationAta.toBase58(),
    });
  } catch (err) {
    return handleError(err);
  }
}
