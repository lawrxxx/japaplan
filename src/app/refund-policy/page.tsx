import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, Section } from "@/components/site/page-header";
import { Prose } from "@/components/site/prose";
import { formatDate } from "@/lib/utils";
import { DATASET_COMPILED_ON } from "@/data/meta";
import { SITE_BRAND } from "@/lib/site-config";

export const metadata: Metadata = {
  title: "Refund policy",
  description: "Clear rules on duplicate payments, failed report unlocks, provider fees and refund reviews for JapaPlan.",
};

export default function RefundPolicyPage() {
  return (
    <>
      <PageHeader
        eyebrow="Customer support"
        eyebrowAccent="document"
        title="Refund policy"
        description={`Last updated ${formatDate(DATASET_COMPILED_ON)}`}
      />
      <Section>
        <Prose>
          <p>
            JapaPlan sells one optional digital product: the Full Migration Report (₦3,000 one-time in naira via Paystack or Bachs, or $2.50 in USDC/USDT via crypto). There are no recurring subscriptions. This policy explains when refunds apply and how we resolve payment problems.
          </p>

          <h2>1. Instant digital access</h2>
          <p>
            Because your Full Migration Report is generated and unlocked immediately once our server verifies your payment, completed purchases where the full report has been delivered and unlocked are generally non-refundable once accessed, except in the situations below.
          </p>

          <h2>2. Duplicate payments</h2>
          <p>
            If you were accidentally charged more than once for the same Full Migration Report (for example, after retrying a bank transfer or switching payment providers), we will refund the duplicate charge once verified against our payment records.
          </p>

          <h2>3. Payment succeeded but report did not unlock</h2>
          <p>
            First, try restoring access instantly on our <Link href="/settings">Data &amp; purchases</Link> page using your payment reference (Paystack starts with <code>jp-ps-</code>, Bachs starts with <code>chk_</code>, and Crypto starts with <code>jp-cry-</code>). If your payment was confirmed by the provider and we still cannot deliver or unlock your Full Migration Report, we will issue a full refund.
          </p>

          <h2>4. Failed, expired or pending payments</h2>
          <p>
            If a checkout fails or expires before confirmation, JapaPlan does not unlock the report and does not receive funds. If your bank debited your account on a failed or reversed transfer, contact your bank and send us your payment reference via our <Link href="/contact">Contact page</Link> so we can confirm the status with Paystack or Bachs.
          </p>

          <h2>5. Provider fees and crypto network fees</h2>
          <ul>
            <li>
              <strong>Paystack (₦3,000):</strong> JapaPlan does not add a separate processing fee on top of ₦3,000.
            </li>
            <li>
              <strong>Bachs (₦3,000 + processing fee):</strong> Bachs processing fees are charged by Bachs and shown clearly before you pay. Refunds cover the JapaPlan purchase amount and any refundable provider fee returned by the processor.
            </li>
            <li>
              <strong>Crypto ($2.50 USDC/USDT):</strong> Blockchain network gas fees are paid directly to network validators and cannot be reversed or refunded. Approved crypto refunds for duplicate or undelivered payments are handled manually after verifying the transaction hash and receiving wallet.
            </li>
          </ul>

          <h2>6. Exceptional review requests</h2>
          <p>
            If you believe a technical error on JapaPlan prevented you from receiving what was advertised (such as a broken PDF download that we cannot resolve), contact us within 14 days of purchase and we will review your case fairly.
          </p>

          <h2>7. How to request a refund or payment check</h2>
          <p>
            Send a message through our <Link href="/contact">Contact page</Link> choosing the <strong>Refund request</strong> or <strong>Payment issue</strong> topic, and include:
          </p>
          <ul>
            <li>The email address you used at checkout.</li>
            <li>Your payment reference (<code>jp-ps-...</code>, <code>chk_...</code> or <code>jp-cry-...</code>) or transaction hash.</li>
            <li>A short note explaining what happened.</li>
          </ul>
          <p>{SITE_BRAND.supportResponseWindow}</p>
        </Prose>
      </Section>
    </>
  );
}
