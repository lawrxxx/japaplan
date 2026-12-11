// Local Bachs API + Hosted Checkout mock for end-to-end tests.
// Run: MOCK_PORT=4556 npm run e2e:mock
import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.env.MOCK_PORT || 4556);
const sessions = new Map();
const idempotencyMap = new Map();
let nextCreateFailure = null;
let settings = {
  organization_id: "acct_mock_japaplan",
  enabled_payment_methods: {
    NGN_BANK_TRANSFER: { enabled: true },
    NGN_CARD: { enabled: true },
    USD_CARD: { enabled: true },
  },
  fee_preference: "customer_pays",
};

function calcFeeKobo(amountStr, corridor) {
  const kobo = Math.round(Number(amountStr) * 100);
  if (corridor === "NGN_BANK_TRANSFER") return Math.min(Math.round(kobo * 0.015), 200_000);
  if (corridor === "NGN_CARD") return Math.round(kobo * 0.02);
  return 0;
}

function fmtDecimal(kobo) {
  return `${Math.floor(kobo / 100)}.${String(kobo % 100).padStart(2, "0")}`;
}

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

  // Test control endpoints (no auth required)
  if (p.startsWith("/__session/")) {
    const id = decodeURIComponent(p.slice("/__session/".length));
    const s = sessions.get(id);
    if (!s) return sendJson(res, 404, { error: "not found" });
    return sendJson(res, 200, s);
  }
  if (p.startsWith("/__settle/")) {
    const id = decodeURIComponent(p.slice("/__settle/".length));
    const s = sessions.get(id);
    if (!s) return sendJson(res, 404, { error: "not found" });
    const now = new Date().toISOString();
    s.api.status = "completed";
    s.api.payment_status = "succeeded";
    s.api.completed_at = now;
    s.api.updated_at = now;
    s.api.charge = {
      payment_id: `pay_${id.slice(4)}`,
      status: "succeeded",
      amount: s.api.amount,
      amount_paid: s.totalDecimal,
      currency: "NGN",
      payment_method: s.corridor === "NGN_CARD" ? "CARD" : s.corridor,
      completed_at: now,
    };
    return sendJson(res, 200, { ok: true });
  }
  if (p === "/__settings") {
    const transfer = url.searchParams.get("transfer") !== "0";
    const card = url.searchParams.get("card") !== "0";
    settings = {
      ...settings,
      enabled_payment_methods: {
        NGN_BANK_TRANSFER: { enabled: transfer },
        NGN_CARD: { enabled: card },
        USD_CARD: { enabled: true },
      },
    };
    return sendJson(res, 200, settings);
  }
  if (p === "/__reset") {
    idempotencyMap.clear();
    nextCreateFailure = null;
    settings = {
      organization_id: "acct_mock_japaplan",
      enabled_payment_methods: {
        NGN_BANK_TRANSFER: { enabled: true },
        NGN_CARD: { enabled: true },
        USD_CARD: { enabled: true },
      },
      fee_preference: "customer_pays",
    };
    return sendJson(res, 200, { ok: true });
  }
  if (p === "/__fail") {
    const mode = url.searchParams.get("mode");
    nextCreateFailure = mode === "500" || mode === "timeout" ? mode : null;
    return sendJson(res, 200, { ok: true, mode: nextCreateFailure });
  }

  // Hosted mock checkout page
  if (p.startsWith("/c/") && req.method === "GET") {
    const id = decodeURIComponent(p.slice("/c/".length));
    const s = sessions.get(id);
    if (!s) return sendHtml(res, 404, "<h1>Checkout not found</h1>");
    const action = url.searchParams.get("action");
    if (action) {
      const now = new Date().toISOString();
      if (action === "succeed") {
        s.api.status = "completed";
        s.api.payment_status = "succeeded";
        s.api.completed_at = now;
        s.api.updated_at = now;
        s.api.charge = {
          payment_id: `pay_${id.slice(4)}`,
          status: "succeeded",
          amount: s.api.amount,
          amount_paid: s.totalDecimal,
          currency: "NGN",
          payment_method: s.corridor === "NGN_CARD" ? "CARD" : s.corridor,
          completed_at: now,
        };
        res.writeHead(302, { Location: `${s.request.success_url}?checkout_id=${encodeURIComponent(id)}` });
        return res.end();
      }
      if (action === "fail") {
        s.api.status = "open";
        s.api.payment_status = "failed";
        s.api.updated_at = now;
        s.api.charge = {
          payment_id: `pay_${id.slice(4)}`,
          status: "failed",
          amount: s.api.amount,
          currency: "NGN",
          failure_message: "Card declined by issuer",
        };
        res.writeHead(302, { Location: `${s.request.success_url}?checkout_id=${encodeURIComponent(id)}` });
        return res.end();
      }
      if (action === "underpaid") {
        s.api.status = "completed";
        s.api.payment_status = "succeeded";
        s.api.completed_at = now;
        s.api.updated_at = now;
        s.api.charge = {
          payment_id: `pay_${id.slice(4)}`,
          status: "underpaid",
          amount: s.api.amount,
          amount_paid: "100.00",
          currency: "NGN",
        };
        res.writeHead(302, { Location: `${s.request.success_url}?checkout_id=${encodeURIComponent(id)}` });
        return res.end();
      }
      if (action === "expired") {
        s.api.status = "expired";
        s.api.payment_status = null;
        s.api.charge = null;
        s.api.updated_at = now;
        res.writeHead(302, { Location: `${s.request.success_url}?checkout_id=${encodeURIComponent(id)}` });
        return res.end();
      }
      if (action === "pending") {
        s.api.status = "open";
        s.api.payment_status = "processing";
        s.api.charge = null;
        s.api.updated_at = now;
        res.writeHead(302, { Location: `${s.request.success_url}?checkout_id=${encodeURIComponent(id)}` });
        return res.end();
      }
      if (action === "cancel") {
        s.api.status = "cancelled";
        s.api.payment_status = "canceled";
        s.api.charge = null;
        s.api.updated_at = now;
        res.writeHead(302, { Location: s.request.cancel_url || `${s.request.success_url}?checkout_id=${encodeURIComponent(id)}` });
        return res.end();
      }
    }

    return sendHtml(
      res,
      200,
      `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Bachs Mock Checkout</title></head>
<body style="font-family:sans-serif;max-width:480px;margin:2rem auto;padding:1rem">
  <h1>Bachs Mock Hosted Checkout</h1>
  <p>Checkout ID: <code>${id}</code></p>
  <p>Product: <strong>${s.request.pricing?.name ?? ""}</strong></p>
  <p>Corridor: <code>${s.corridor}</code></p>
  <p>Base amount: ₦${s.api.amount}</p>
  <p>Processing fee (customer_bears_fee=${String(s.request.customer_bears_fee)}): ₦${s.feeDecimal}</p>
  <p>Total: <strong>₦${s.totalDecimal}</strong></p>
  <div style="display:flex;flex-direction:column;gap:0.5rem;margin-top:1rem">
    <a href="/c/${encodeURIComponent(id)}?action=succeed"><button type="button">Simulate successful payment</button></a>
    <a href="/c/${encodeURIComponent(id)}?action=pending"><button type="button">Leave payment pending</button></a>
    <a href="/c/${encodeURIComponent(id)}?action=fail"><button type="button">Simulate failed payment</button></a>
    <a href="/c/${encodeURIComponent(id)}?action=underpaid"><button type="button">Simulate underpaid payment</button></a>
    <a href="/c/${encodeURIComponent(id)}?action=expired"><button type="button">Simulate expired checkout</button></a>
    <a href="/c/${encodeURIComponent(id)}?action=cancel"><button type="button">Cancel checkout</button></a>
  </div>
</body>
</html>`,
    );
  }

  // Bachs API routes
  if (!authOk(req)) {
    return sendJson(res, 401, { detail: "Invalid API key", error_code: "UNAUTHORIZED" });
  }

  if (p === "/v1/accounts/checkout/settings" && req.method === "GET") {
    return sendJson(res, 200, settings);
  }

  if (p === "/v1/checkout-sessions" && req.method === "POST") {
    if (nextCreateFailure === "500") {
      nextCreateFailure = null;
      return sendJson(res, 500, { detail: "An internal error occurred. Please try again later.", error_code: "INTERNAL_ERROR" });
    }
    if (nextCreateFailure === "timeout") {
      nextCreateFailure = null;
      // Hold connection past client timeout
      await new Promise((r) => setTimeout(r, 25_000));
      return sendJson(res, 504, { detail: "Gateway timeout", error_code: "GATEWAY_TIMEOUT" });
    }
    const raw = await readBody(req);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return sendJson(res, 400, { detail: "Invalid JSON", error_code: "VALIDATION_ERROR" });
    }
    // Mirror live Bachs backend behavior: cancel_url / success_url > 500 chars triggers HTTP 500 INTERNAL_ERROR.
    if ((typeof body.cancel_url === "string" && body.cancel_url.length > 500) || (typeof body.success_url === "string" && body.success_url.length > 500)) {
      return sendJson(res, 500, { detail: "An internal error occurred. Please try again later.", error_code: "INTERNAL_ERROR" });
    }
    const idemKey = String(req.headers["idempotency-key"] || "").trim();
    if (idemKey && idempotencyMap.has(idemKey)) {
      return sendJson(res, 201, idempotencyMap.get(idemKey));
    }
    const corridor = Array.isArray(body.payment_method_types) ? body.payment_method_types[0] : "";
    if (!corridor || !settings.enabled_payment_methods[corridor]?.enabled) {
      return sendJson(res, 400, {
        detail: "No enabled payment method matches restriction",
        error_code: "CHECKOUT_RESTRICTION_LEAVES_NO_PAYMENT_METHOD",
      });
    }
    const id = `chk_mock_${crypto.randomBytes(6).toString("hex")}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 60 * 60_000).toISOString();
    const amountStr = String(body.pricing?.amount ?? "0.00");
    const feeKobo = body.customer_bears_fee ? calcFeeKobo(amountStr, corridor) : 0;
    const baseKobo = Math.round(Number(amountStr) * 100);
    const feeDecimal = fmtDecimal(feeKobo);
    const totalDecimal = fmtDecimal(baseKobo + feeKobo);

    const api = {
      checkout_id: id,
      status: "open",
      payment_status: "requires_payment_method",
      amount: amountStr,
      currency: body.pricing?.currency ?? "NGN",
      billing_currency: body.billing_currency ?? "NGN",
      reference: body.reference ?? null,
      charge: null,
      payment_method: null,
      customer: { id: "cust_mock_1", email: body.customer?.email ?? null, name: body.customer?.name ?? null },
      customer_details: { email: body.customer?.email ?? null, name: body.customer?.name ?? null },
      metadata: body.metadata ?? {},
      created_at: now.toISOString(),
      expires_at: expiresAt,
      completed_at: null,
      updated_at: now.toISOString(),
    };
    const responsePayload = {
      checkout_id: id,
      checkout_url: `http://localhost:${PORT}/c/${id}`,
      status: "open",
      expires_at: expiresAt,
      created_at: now.toISOString(),
      reference: body.reference ?? null,
    };
    sessions.set(id, { request: body, corridor, feeDecimal, totalDecimal, api });
    if (idemKey) idempotencyMap.set(idemKey, responsePayload);
    return sendJson(res, 201, responsePayload);
  }

  if (p.startsWith("/v1/checkout-sessions/") && req.method === "GET") {
    const id = decodeURIComponent(p.slice("/v1/checkout-sessions/".length));
    const s = sessions.get(id);
    if (!s) return sendJson(res, 404, { detail: "Checkout session not found", error_code: "NOT_FOUND" });
    return sendJson(res, 200, s.api);
  }

  return sendJson(res, 404, { detail: `Unknown route ${p}`, error_code: "NOT_FOUND" });
});

server.listen(PORT, () => {
  console.log(`Bachs mock listening on http://localhost:${PORT}`);
});
