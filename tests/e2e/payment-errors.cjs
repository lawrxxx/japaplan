// Checkout error handling. Needs these servers (see README):
//   3123: valid test key + mock (MOCK_PORT=4555)   3124: no PAYSTACK_SECRET_KEY
//   3125: a public pk_ key                          3126: a key the mock rejects (401)
//   3127: valid key but Paystack unreachable
const { chromium } = require('playwright');
const MOCK = process.env.MOCK_URL || 'http://localhost:4555';
let fails = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + String(extra).slice(0, 140) : ''}`); if (!cond) fails++; };
const CLIENT = 'jp_' + 'c'.repeat(24);
const init = (port, body) => fetch(`http://localhost:${port}/api/payments/initialize`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.${port % 250}.${Math.floor(Math.random() * 250)}` }, body: JSON.stringify({ productId: 'bundle', email: `err${Date.now()}@example.com`, clientId: CLIENT, method: 'card', ...body }) }).then(async (r) => ({ status: r.status, body: await r.json() }));
const methods = (port) => fetch(`http://localhost:${port}/api/payments/methods`).then((r) => r.json());

(async () => {
  // configuration problems are reported by reason, never with the key
  for (const [port, reason] of [[3124, 'missing'], [3125, 'public_key']]) {
    const m = await methods(port);
    ok(`methods reports ${reason}`, m.configured === false && m.reason === reason && m.methods.length === 0, JSON.stringify(m));
    const r = await init(port, {});
    ok(`initialize refuses cleanly (${reason})`, r.status === 503 && r.body.code === 'not_configured' && r.body.retryable === true && !/sk_|pk_/.test(JSON.stringify(r.body)), JSON.stringify(r.body));
  }
  const rj = await init(3126, {});
  ok('rejected key → 503 not_configured/rejected', rj.status === 503 && rj.body.reason === 'rejected', JSON.stringify(rj.body));
  const mr = await methods(3126);
  ok('rejected key then reported by methods', mr.configured === false && mr.reason === 'rejected', JSON.stringify(mr));
  const un = await init(3127, {});
  ok('Paystack unreachable → 503 retryable', un.status === 503 && un.body.code === 'paystack_unreachable' && un.body.retryable, JSON.stringify(un.body));

  // Paystack-side errors on a working server
  await fetch(`${MOCK}/__next?outcome=outage`);
  const out = await init(3123, {});
  ok('Paystack outage → 503 retryable, no charge', out.status === 503 && out.body.code === 'paystack_outage' && out.body.retryable, JSON.stringify(out.body));
  await fetch(`${MOCK}/__next?outcome=bademail`);
  const be = await init(3123, {});
  ok('Paystack rejects email → clear message', be.status === 502 && be.body.code === 'invalid_email', JSON.stringify(be.body));
  const bad = await init(3123, { email: 'nope' });
  ok('invalid email refused before Paystack', bad.status === 400 && bad.body.code === 'invalid_email', JSON.stringify(bad.body));
  const um = await init(3123, { method: 'paypal' });
  ok('unsupported method refused', um.status === 400 && um.body.code === 'unsupported_method', JSON.stringify(um.body));
  const good = await init(3123, {});
  ok('retry after outage succeeds', good.status === 200 && !!good.body.authorizationUrl, JSON.stringify(good.body).slice(0, 80));
  const t = await fetch(`${MOCK}/__tx/${good.body.reference}`).then((r) => r.json());
  ok('amount in kobo, NGN, product in metadata', t.amount === 300000 && t.currency === 'NGN' && t.metadata.product_id === 'bundle', `${t.amount} ${t.currency}`);

  // the page: not a dead end
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('http://localhost:3124/checkout?product=bundle');
  await page.getByText('Online payment is temporarily unavailable').waitFor();
  ok('unavailable page explains it is a setup problem on our side', (await page.getByText(/setup problem on our side/).count()) === 1);
  ok('unavailable page offers Check again', (await page.getByRole('button', { name: 'Check again' }).count()) === 1);
  ok('unavailable page shows product and naira total', (await page.getByText('Complete migration bundle').count()) > 0 && (await page.getByText('₦3,000').count()) > 0);

  // outage in the browser: message + Try again, button usable afterwards, one request per click burst
  await page.goto('http://localhost:3123/checkout?product=bundle');
  await page.getByText('How would you like to pay?').waitFor();
  await page.getByRole('radio', { name: /^Card/ }).click();
  await page.fill('#pay-email', `burst${Date.now()}@example.com`);
  await fetch(`${MOCK}/__next?outcome=outage`);
  let initCalls = 0;
  page.on('request', (r) => { if (r.url().includes('/api/payments/initialize')) initCalls++; });
  const btn = page.getByRole('button', { name: /Make Payment/ });
  // three clicks in the same tick, before the first request can come back
  await btn.evaluate((el) => { el.click(); el.click(); el.click(); });
  await page.getByText(/temporary problem/).waitFor();
  ok('repeated clicks start one initialization', initCalls === 1, initCalls);
  ok('outage message with Try again', (await page.getByRole('button', { name: 'Try again' }).count()) === 1);
  ok('Make Payment usable again after failure', await btn.isEnabled());
  await page.getByRole('button', { name: 'Try again' }).click();
  await page.waitForURL('**/payment/callback**', { timeout: 15000 });
  await page.getByText('Payment confirmed').waitFor({ timeout: 15000 });
  ok('retry goes through to a verified payment', true);
  ok('no page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exitCode = fails ? 1 : 0;
})();
