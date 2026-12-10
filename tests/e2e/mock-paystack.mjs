// Minimal Paystack mock for local end-to-end testing. Never used in production.
import http from "node:http";
const txs = new Map();
const customers = new Map();
let nextId = 1;
let nextOutcome = "success"; // set by tests via /__next?outcome=success|fail|pending|cancel
const send = (res, code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  let body = "";
  for await (const c of req) body += c;
  // A key containing "rejected" behaves like a revoked/wrong key, as Paystack does (401).
  if ((req.headers.authorization || "").includes("rejected")) return send(res, 401, { status: false, message: "Invalid key", type: "validation_error", code: "invalid_Key" });
  if (req.method === "POST" && url.pathname === "/transaction/initialize") {
    const b = JSON.parse(body);
    const forced = nextOutcome;
    if (forced === "outage") { nextOutcome = "success"; return send(res, 503, { status: false, message: "Service unavailable" }); }
    if (forced === "bademail") { nextOutcome = "success"; return send(res, 400, { status: false, message: "Invalid Email Address Passed" }); }
    if (!customers.has(b.email)) customers.set(b.email, nextId++);
    txs.set(b.reference, { id: nextId++, status: "abandoned", reference: b.reference, amount: b.amount, currency: b.currency, paid_at: null, customer: { email: b.email, id: customers.get(b.email) }, metadata: b.metadata, callback: b.callback_url, channels: b.channels });
    return send(res, 200, { status: true, message: "ok", data: { authorization_url: `http://localhost:${process.env.MOCK_PORT}/checkout/${b.reference}`, access_code: "x", reference: b.reference } });
  }
  if (req.method === "POST" && url.pathname === "/charge") {
    // Mirrors the fields our charge route reads; outcomes: expired (window already closed), nofields (forces hosted fallback)
    const b = JSON.parse(body);
    if (!customers.has(b.email)) customers.set(b.email, nextId++);
    const outcome = nextOutcome; nextOutcome = "success";
    txs.set(b.reference, { id: nextId++, status: "pending", reference: b.reference, amount: b.amount, currency: b.currency, paid_at: null, customer: { email: b.email, id: customers.get(b.email) }, metadata: b.metadata, channels: [b.bank_transfer ? "bank_transfer" : "ussd"] });
    if (outcome === "nofields") return send(res, 200, { status: true, message: "Charge attempted", data: { reference: b.reference, status: "pending" } });
    if (b.ussd) return send(res, 200, { status: true, message: "Charge attempted", data: { reference: b.reference, status: "pay_offline", display_text: "Please dial the code below to complete the payment", ussd_code: `*${b.ussd.type}*000*1234#` } });
    const expires = new Date(Date.now() + (outcome === "expired" ? -60000 : 30 * 60000)).toISOString();
    return send(res, 200, { status: true, message: "Charge attempted", data: { reference: b.reference, status: "pending_bank_transfer", display_text: "Please make a transfer to the account specified", account_name: "PAYSTACK CHECKOUT", account_number: "1234567890", bank: { slug: "test-bank", name: "Test Bank", id: 1 }, account_expires_at: expires } });
  }
  if (url.pathname === "/__fail") { const tx = txs.get(url.searchParams.get("ref")); tx.status = "failed"; return send(res, 200, { ok: true }); }
  if (url.pathname === "/__next") { nextOutcome = url.searchParams.get("outcome") || "success"; return send(res, 200, { ok: true, nextOutcome }); }
  const peek = url.pathname.match(/^\/__tx\/(.+)$/);
  if (peek) return send(res, 200, txs.get(decodeURIComponent(peek[1])) ?? null);
  const settle = url.pathname.match(/^\/__settle\/(.+)$/);
  if (settle) { const tx = txs.get(decodeURIComponent(settle[1])); tx.status = "success"; tx.paid_at = new Date().toISOString(); return send(res, 200, { ok: true }); }
  const co = url.pathname.match(/^\/checkout\/(.+)$/);
  if (co) {
    const tx = txs.get(co[1]);
    const outcome = url.searchParams.get("fail") ? "fail" : nextOutcome;
    nextOutcome = "success";
    tx.status = outcome === "fail" ? "failed" : outcome === "pending" ? "pending" : outcome === "cancel" ? "abandoned" : "success";
    tx.paid_at = tx.status === "success" ? new Date().toISOString() : null;
    res.writeHead(302, { location: `${tx.callback}?trxref=${tx.reference}&reference=${tx.reference}` });
    return res.end();
  }
  const v = url.pathname.match(/^\/transaction\/verify\/(.+)$/);
  if (v) {
    const tx = txs.get(decodeURIComponent(v[1]));
    return tx ? send(res, 200, { status: true, message: "ok", data: tx }) : send(res, 400, { status: false, message: "Transaction reference not found" });
  }
  const cu = url.pathname.match(/^\/customer\/(.+)$/);
  if (cu) {
    const id = customers.get(decodeURIComponent(cu[1]));
    return id ? send(res, 200, { status: true, message: "ok", data: { id, customer_code: `CUS_${id}`, email: cu[1] } }) : send(res, 404, { status: false, message: "Customer not found" });
  }
  if (url.pathname === "/transaction") {
    const cid = Number(url.searchParams.get("customer"));
    return send(res, 200, { status: true, message: "ok", data: [...txs.values()].filter((t) => t.customer.id === cid && t.status === "success") });
  }
  send(res, 404, { status: false, message: "not mocked" });
}).listen(Number(process.env.MOCK_PORT), () => console.log("mock paystack on", process.env.MOCK_PORT));
