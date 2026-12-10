// Local stand-in for the Bachs API, for automated tests ONLY. Nothing here talks to Bachs and no money
// moves. It implements the documented shapes JapaPlan uses (https://docs.bachs.io):
//   GET  /v1/accounts/checkout/settings      POST /v1/checkout-sessions      GET /v1/checkout-sessions/{id}
// plus a fake hosted checkout page (/c/{id}) whose buttons decide the outcome, and signed webhooks
// (X-Bachs-Signature-V2: t=…,v1=HMAC-SHA256(secret, `${t}.${raw}`)) sent to the app.
//
//   MOCK_PORT=4556 WEBHOOK_URL=http://localhost:3123/api/payments/webhook WEBHOOK_SECRET=whsec_e2e node tests/e2e/mock-bachs.mjs
//
// Test controls: POST /__settle/{id}  (a pending bank transfer arrives)   POST /__expire/{id}
//                GET /__tx/{id} (inspect)  GET /__next?outcome=outage|bademail  GET /__config?methods=A,B
import http from 'node:http';
import { createHmac, randomBytes } from 'node:crypto';

const PORT = Number(process.env.MOCK_PORT || 4556);
const WEBHOOK_URL = process.env.WEBHOOK_URL || 'http://localhost:3123/api/payments/webhook';
const SECRET = process.env.WEBHOOK_SECRET || 'whsec_e2e_mock_secret';
const BASE = `http://localhost:${PORT}`;
const store = new Map();
const references = new Set();
let nextOutcome = null;
let enabled = ['NGN_BANK_TRANSFER', 'NGN_CARD'];
const sent = [];

// Published NGN rates (docs.bachs.io/for-you/fees), used only to show a total on the fake page.
const fee = (corridor, amount) => (corridor === 'NGN_BANK_TRANSFER' ? Math.min(amount * 0.015, 2000) : amount * 0.02);
const money = (n) => n.toFixed(2);
const now = () => new Date().toISOString();

const send = (res, status, body, headers = {}) => {
  res.writeHead(status, { 'content-type': typeof body === 'string' ? 'text/html; charset=utf-8' : 'application/json', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
};
const readBody = (req) => new Promise((r) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => r(b)); });

function view(co) {
  const { _req, ...pub } = co;
  return pub;
}

async function webhook(type, co, { twice = false } = {}) {
  const event = {
    id: 'evt_' + randomBytes(8).toString('hex'),
    type,
    created_at: now(),
    organization_id: 'acct_mock',
    data: type === 'collection.succeeded'
      ? { charge_id: co.charge?.payment_id ?? null, checkout_id: co.checkout_id, reference: co.reference, status: 'SUCCEEDED', amount: co.amount, currency: 'NGN', fee_bearer: 'customer', metadata: co.metadata }
      : { ...view(co), mode: 'payment', payment_status: co.status === 'completed' ? 'paid' : null },
  };
  const raw = JSON.stringify(event);
  for (let i = 0; i < (twice ? 2 : 1); i++) {
    const t = Math.floor(Date.now() / 1000);
    const sig = createHmac('sha256', SECRET).update(`${t}.${raw}`).digest('hex');
    try {
      const r = await fetch(WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'X-Bachs-Signature-V2': `t=${t},v1=${sig}`, 'X-Bachs-Timestamp': String(t), 'X-Bachs-Signature': sig }, body: raw });
      sent.push({ id: event.id, type, checkout: co.checkout_id, status: r.status, body: await r.json().catch(() => null) });
    } catch (e) {
      sent.push({ id: event.id, type, checkout: co.checkout_id, status: 0, error: String(e) });
    }
  }
}

function complete(co) {
  const total = Number(co.amount) + (co._req.customer_bears_fee ? fee(co._corridor, Number(co.amount)) : 0);
  co.status = 'completed';
  co.payment_status = 'succeeded';
  co.completed_at = now();
  co.payment_method = co._corridor === 'NGN_CARD' ? 'CARD' : co._corridor;
  co.charge = { payment_id: 'pay_' + randomBytes(5).toString('hex'), checkout_id: co.checkout_id, status: 'succeeded', amount: co.amount, amount_paid: money(total), amount_remaining: '0.00', currency: 'NGN', fees: { amount: money(total - Number(co.amount)), currency: 'NGN' }, completed_at: co.completed_at };
}

const page = (co, note = '') => `<!doctype html><meta name=viewport content="width=device-width"><title>Mock Bachs checkout</title>
<h1>MOCK Bachs checkout (test only)</h1><p id=amount>Price ₦${co.amount} + fee ₦${money(fee(co._corridor, Number(co.amount)))} = <b id=total>₦${money(Number(co.amount) + fee(co._corridor, Number(co.amount)))}</b></p>
<p id=method>${co._corridor}</p><p id=note>${note}</p>
<form method=post action="/c/${co.checkout_id}/act"><button name=do value=success>Simulate successful payment</button>
<button name=do value=decline>Simulate declined card</button><button name=do value=pending>Simulate transfer sent (pending)</button>
<button name=do value=cancel>Cancel and return</button></form>`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, BASE);
  const p = url.pathname;
  if (p.startsWith('/v1/')) {
    const auth = req.headers.authorization || '';
    if (!/^Bearer sk_(live|sandbox)_/.test(auth)) return send(res, 401, { detail: 'Invalid API key', error_code: 'UNAUTHORIZED' });
    if (auth.includes('rejected')) return send(res, 401, { detail: 'Invalid API key', error_code: 'UNAUTHORIZED' });
    if (auth.includes('noscope')) return send(res, 403, { detail: 'Missing scope', error_code: 'FORBIDDEN' });
  }
  if (p === '/v1/accounts/checkout/settings' && req.method === 'GET') {
    const all = ['USD_CARD', 'NGN_CARD', 'NGN_BANK_TRANSFER', 'MOMO_GHS'];
    return send(res, 200, { organization_id: 'acct_mock', enabled_payment_methods: Object.fromEntries(all.map((c) => [c, { enabled: enabled.includes(c) }])), fee_preference: 'customer_pays' });
  }
  if (p === '/v1/checkout-sessions' && req.method === 'POST') {
    const outcome = nextOutcome; nextOutcome = null;
    if (outcome === 'outage') return send(res, 503, { detail: 'Service unavailable', error_code: 'INTERNAL_ERROR' });
    const body = JSON.parse((await readBody(req)) || '{}');
    if (outcome === 'bademail') return send(res, 400, { detail: 'Invalid request parameters', error_code: 'VALIDATION_ERROR', errors: [{ field: 'customer.email', message: 'Invalid email' }] });
    if (!body.pricing || body.product_cart) return send(res, 400, { detail: 'Provide exactly one of product_cart or pricing', error_code: 'VALIDATION_ERROR' });
    if (body.pricing.currency !== 'NGN' || !/^\d+\.\d{2}$/.test(body.pricing.amount) || Number(body.pricing.amount) < 100) return send(res, 400, { detail: 'Invalid amount', error_code: 'VALIDATION_ERROR' });
    if (body.reference && references.has(body.reference)) return send(res, 409, { detail: 'reference already used', error_code: 'DUPLICATE_REFERENCE' });
    const corridors = (body.payment_method_types || enabled).filter((c) => enabled.includes(c));
    if (!corridors.length) return send(res, 400, { detail: 'No payment method left', error_code: 'CHECKOUT_RESTRICTION_LEAVES_NO_PAYMENT_METHOD' });
    references.add(body.reference);
    const id = 'chk_' + randomBytes(8).toString('hex');
    const co = {
      checkout_id: id, status: 'open', payment_status: 'requires_payment_method', amount: body.pricing.amount, currency: 'NGN', reference: body.reference ?? null,
      charge: null, payment_method: null, customer: { id: null, email: body.customer?.email }, customer_details: { email: body.customer?.email },
      success_url: body.success_url, cancel_url: body.cancel_url, metadata: body.metadata || {}, created_at: now(),
      expires_at: new Date(Date.now() + (body.expires_in_minutes || 60) * 60_000).toISOString(), completed_at: null,
      _corridor: corridors[0], _req: { ...body, headers: { idempotencyKey: req.headers['idempotency-key'] || null } },
    };
    store.set(id, co);
    return send(res, 201, { checkout_id: id, checkout_url: `${BASE}/c/${id}`, status: 'open', expires_at: co.expires_at, created_at: co.created_at, reference: co.reference });
  }
  let m = p.match(/^\/v1\/checkout-sessions\/(chk_[a-z0-9]+)$/);
  if (m && req.method === 'GET') {
    const co = store.get(m[1]);
    return co ? send(res, 200, view(co)) : send(res, 404, { detail: 'Checkout not found', error_code: 'NOT_FOUND' });
  }
  m = p.match(/^\/c\/(chk_[a-z0-9]+)$/);
  if (m) {
    const co = store.get(m[1]);
    if (!co) return send(res, 404, 'not found');
    if (co.status === 'expired') return send(res, 410, '<h1>This checkout has expired</h1>');
    return send(res, 200, page(co, co.charge?.status === 'failed' ? 'The payment was declined. Try again or use another payment method.' : ''));
  }
  m = p.match(/^\/c\/(chk_[a-z0-9]+)\/act$/);
  if (m && req.method === 'POST') {
    const co = store.get(m[1]);
    const action = new URLSearchParams(await readBody(req)).get('do');
    if (action === 'success') {
      complete(co);
      await webhook('checkout.completed', co);
      await webhook('collection.succeeded', co, { twice: true }); // at-least-once delivery
      return send(res, 302, '', { location: `${co.success_url}?checkout_id=${co.checkout_id}` });
    }
    if (action === 'decline') {
      co.payment_status = 'failed';
      co.charge = { payment_id: 'pay_' + randomBytes(5).toString('hex'), status: 'failed', failure_message: 'The payment was declined. Try again or use another payment method.', amount: co.amount, currency: 'NGN' };
      await webhook('collection.failed', co);
      return send(res, 302, '', { location: `/c/${co.checkout_id}` }); // checkout stays open, like Bachs
    }
    if (action === 'pending') {
      co.payment_status = 'processing';
      co.charge = { payment_id: 'pay_' + randomBytes(5).toString('hex'), status: 'processing', amount: co.amount, currency: 'NGN' };
      return send(res, 302, '', { location: `${co.success_url}?checkout_id=${co.checkout_id}` });
    }
    return send(res, 302, '', { location: co.cancel_url });
  }
  m = p.match(/^\/__settle\/(chk_[a-z0-9]+)$/);
  if (m) {
    const co = store.get(m[1]);
    if (!co) return send(res, 404, {});
    complete(co);
    await webhook('collection.succeeded', co);
    await webhook('checkout.completed', co);
    return send(res, 200, view(co));
  }
  m = p.match(/^\/__expire\/(chk_[a-z0-9]+)$/);
  if (m) {
    const co = store.get(m[1]);
    co.status = 'expired';
    await webhook('checkout.expired', co);
    return send(res, 200, view(co));
  }
  m = p.match(/^\/__tx\/(chk_[a-z0-9]+)$/);
  if (m) return store.get(m[1]) ? send(res, 200, { ...view(store.get(m[1])), request: store.get(m[1])._req }) : send(res, 404, {});
  if (p === '/__next') { nextOutcome = url.searchParams.get('outcome'); return send(res, 200, { next: nextOutcome }); }
  if (p === '/__config') { enabled = (url.searchParams.get('methods') || '').split(',').filter(Boolean); return send(res, 200, { enabled }); }
  if (p === '/__webhooks') return send(res, 200, sent);
  send(res, 404, { detail: 'Not found' });
});
server.listen(PORT, () => console.log(`mock Bachs on ${BASE} → webhooks to ${WEBHOOK_URL}`));
