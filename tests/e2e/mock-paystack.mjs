// Local Paystack API + Hosted Checkout mock for end-to-end tests.
// Run: PAYSTACK_MOCK_PORT=4558 node tests/e2e/mock-paystack.mjs
import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.PAYSTACK_MOCK_PORT || 4558);
const transactions = new Map();
let nextInitFailure = null;

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function sendHtml(res, status, html) {
  res.writeHead(status, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => resolve(raw));
  });
}

function authOk(req) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer sk_")) return false;
  if (auth.includes("rejected")) return false;
  return true;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://localhost:${PORT}`);
  const p = url.pathname;

  // Test control routes
  if (p === "/__reset") {
    transactions.clear();
    nextInitFailure = null;
    return sendJson(res, 200, { ok: true });
  }
  if (p === "/__fail") {
    nextInitFailure = url.searchParams.get("mode") || null;
    return sendJson(res, 200, { ok: true, mode: nextInitFailure });
  }
  if (p.startsWith("/__tx/")) {
    const ref = decodeURIComponent(p.slice("/__tx/".length));
    const t = transactions.get(ref);
    if (!t) return sendJson(res, 404, { error: "not found" });
    return sendJson(res, 200, t);
  }
  if (p.startsWith("/__set/")) {
    const ref = decodeURIComponent(p.slice("/__set/".length));
    const t = transactions.get(ref);
    if (!t) return sendJson(res, 404, { error: "not found" });
    const status = url.searchParams.get("status");
    const amount = url.searchParams.get("amount");
    const currency = url.searchParams.get("currency");
    if (status) {
      t.api.status = status;
      if (status === "success") t.api.paid_at = new Date().toISOString();
    }
    if (amount) t.api.amount = Number(amount);
    if (currency) t.api.currency = currency;
    return sendJson(res, 200, { ok: true, api: t.api });
  }

  // Mock hosted Paystack checkout page
  if (p.startsWith("/checkout/") && req.method === "GET") {
    const ref = decodeURIComponent(p.slice("/checkout/".length));
    const t = transactions.get(ref);
    if (!t) return sendHtml(res, 404, "<h1>Paystack mock transaction not found</h1>");
    const action = url.searchParams.get("action");
    if (action) {
      const cb = t.request.callback_url;
      if (action === "succeed") {
        t.api.status = "success";
        t.api.gateway_response = "Successful";
        t.api.paid_at = new Date().toISOString();
        res.writeHead(302, { Location: `${cb}?trxref=${encodeURIComponent(ref)}&reference=${encodeURIComponent(ref)}` });
        return res.end();
      }
      if (action === "fail") {
        t.api.status = "failed";
        t.api.gateway_response = "Insufficient Funds";
        res.writeHead(302, { Location: `${cb}?trxref=${encodeURIComponent(ref)}&reference=${encodeURIComponent(ref)}` });
        return res.end();
      }
      if (action === "pending") {
        t.api.status = "pending";
        t.api.gateway_response = "Pending confirmation";
        res.writeHead(302, { Location: `${cb}?trxref=${encodeURIComponent(ref)}&reference=${encodeURIComponent(ref)}` });
        return res.end();
      }
      if (action === "cancel") {
        t.api.status = "abandoned";
        const cancelUrl = t.request.metadata?.cancel_action || `${cb}?reference=${encodeURIComponent(ref)}`;
        res.writeHead(302, { Location: cancelUrl });
        return res.end();
      }
    }

    return sendHtml(
      res,
      200,
      `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Paystack Mock Checkout</title></head>
<body style="font-family:sans-serif;max-width:480px;margin:2rem auto;padding:1rem">
  <h1>Paystack Mock Hosted Checkout</h1>
  <p>Reference: <code>${ref}</code></p>
  <p>Amount: <strong>₦${(t.api.amount / 100).toFixed(2)}</strong> (${t.api.amount} kobo)</p>
  <p>Currency: <code>${t.api.currency}</code></p>
  <div style="display:flex;flex-direction:column;gap:0.5rem;margin-top:1rem">
    <a href="/checkout/${encodeURIComponent(ref)}?action=succeed"><button type="button">Simulate Paystack success</button></a>
    <a href="/checkout/${encodeURIComponent(ref)}?action=pending"><button type="button">Simulate Paystack pending</button></a>
    <a href="/checkout/${encodeURIComponent(ref)}?action=fail"><button type="button">Simulate Paystack failed</button></a>
    <a href="/checkout/${encodeURIComponent(ref)}?action=cancel"><button type="button">Cancel Paystack checkout</button></a>
  </div>
</body>
</html>`,
    );
  }

  // Paystack REST API
  if (!authOk(req)) {
    return sendJson(res, 401, { status: false, message: "Invalid key" });
  }

  if (p === "/transaction/initialize" && req.method === "POST") {
    if (nextInitFailure === "500") {
      nextInitFailure = null;
      return sendJson(res, 500, { status: false, message: "Paystack server error" });
    }
    const raw = await readBody(req);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return sendJson(res, 400, { status: false, message: "Invalid JSON" });
    }
    const ref = String(body.reference || `jp-ps-${crypto.randomBytes(6).toString("hex")}`);
    // Enforce Paystack official reference character set (alphanumeric, -, ., = only)
    if (!/^[A-Za-z0-9.= -]+$/.test(ref)) {
      return sendJson(res, 400, { status: false, message: "Invalid transaction reference characters" });
    }
    if (transactions.has(ref)) {
      return sendJson(res, 400, { status: false, message: "Duplicate Transaction Reference" });
    }
    const amountKobo = Number(body.amount);
    if (!Number.isFinite(amountKobo) || amountKobo <= 0) {
      return sendJson(res, 400, { status: false, message: "Invalid amount" });
    }
    const accessCode = `ac_${crypto.randomBytes(6).toString("hex")}`;
    const api = {
      id: Math.floor(Math.random() * 1_000_000_000),
      status: "abandoned",
      reference: ref,
      amount: amountKobo,
      currency: body.currency || "NGN",
      channel: "card",
      gateway_response: "Pending",
      paid_at: null,
      created_at: new Date().toISOString(),
      customer: { email: body.email || null },
      metadata: body.metadata || {},
    };
    transactions.set(ref, { request: body, api });
    return sendJson(res, 200, {
      status: true,
      message: "Authorization URL created",
      data: {
        authorization_url: `http://localhost:${PORT}/checkout/${encodeURIComponent(ref)}`,
        access_code: accessCode,
        reference: ref,
      },
    });
  }

  if (p.startsWith("/transaction/verify/") && req.method === "GET") {
    const ref = decodeURIComponent(p.slice("/transaction/verify/".length));
    const t = transactions.get(ref);
    if (!t) return sendJson(res, 404, { status: false, message: "Transaction reference not found." });
    return sendJson(res, 200, {
      status: true,
      message: "Verification successful",
      data: t.api,
    });
  }

  return sendJson(res, 404, { status: false, message: `Unknown route ${p}` });
});

server.listen(PORT, () => {
  console.log(`Paystack mock listening on http://localhost:${PORT}`);
});
