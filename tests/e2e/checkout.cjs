// Checkout end-to-end test against the Paystack mock (tests/e2e/mock-paystack.mjs).
// Covers method selection, every payment status, channel restriction, tampering and the webhook.
const { chromium, devices } = require('playwright');
const crypto = require('crypto');
const B = process.env.BASE_URL || 'http://localhost:3123';
const MOCK = process.env.MOCK_URL || 'http://localhost:4555';
const SECRET = process.env.PAYSTACK_SECRET_KEY || 'sk_test_mock';
const ok = (label, cond, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + label + (extra ? ' — ' + extra : '')); if (!cond) process.exitCode = 1; };
const next = (outcome) => fetch(`${MOCK}/__next?outcome=${outcome}`);

async function pay(page, method, email, product = 'budget_report') {
  await page.goto(B + '/checkout?product=' + product);
  await page.getByRole('radio').first().waitFor();
  await page.getByRole('radio').filter({ has: page.locator('span span', { hasText: new RegExp('^' + method + '$') }) }).click();
  await page.fill('#pay-email', email);
  await page.getByRole('button', { name: /Make Payment/ }).click();
  await page.waitForURL('**/payment/callback**', { timeout: 15000 });
  return new URL(page.url()).searchParams.get('reference');
}

(async () => {
  const browser = await chromium.launch();
  for (const [label, opts] of [['mobile', { ...devices['iPhone 13'], deviceScaleFactor: 1 }], ['desktop', { viewport: { width: 1366, height: 900 } }]]) {
    console.log(`--- ${label}`);
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const EMAIL = `co${label}${Date.now()}@example.com`;

    // 1) selection page
    await page.goto(B + '/checkout?product=budget_report');
    await page.getByText('How would you like to pay?').waitFor();
    await page.getByRole('radio').first().waitFor();
    const names = await page.getByRole('radio').evaluateAll((els) => els.map((e) => e.querySelector('span span')?.textContent));
    ok('only enabled methods shown', JSON.stringify(names) === JSON.stringify(['Card', 'Bank Transfer', 'Bank', 'USSD']), names.join(', '));
    ok('amount shown in naira', (await page.getByText('₦500').count()) > 0);
    ok('Make Payment disabled before selection', await page.getByRole('button', { name: /Make Payment/ }).isDisabled());
    await page.getByRole('radio', { name: /^USSD/ }).click();
    ok('selected state', (await page.getByRole('radio', { name: /^USSD/ }).getAttribute('aria-checked')) === 'true');
    ok('pending notice for USSD', (await page.getByText(/can take a few minutes to confirm/).count()) === 1);
    ok('Make Payment enabled after selection', await page.getByRole('button', { name: /Make Payment · ₦500/ }).isEnabled());
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok('no horizontal overflow', !overflow);

    // 2) pending (USSD) → not unlocked → settles → check status unlocks
    await next('pending');
    const refPending = await pay(page, 'USSD', EMAIL);
    await page.getByRole('heading', { name: 'Still confirming your payment' }).waitFor({ timeout: 15000 });
    const tx = await (await fetch(`${MOCK}/__tx/${refPending}`)).json();
    ok('Paystack asked for the chosen channel only', JSON.stringify(tx.channels) === '["ussd"]', JSON.stringify(tx.channels));
    ok('metadata records method', tx.metadata.payment_method === 'ussd');
    const unlockedWhilePending = await page.evaluate(() => (JSON.parse(localStorage.getItem('japaplan:state')).receipts || []).length);
    ok('nothing unlocked while pending', unlockedWhilePending === 0);
    await page.goto(B + '/dashboard');
    await page.getByText('Payments awaiting confirmation').waitFor();
    await fetch(`${MOCK}/__settle/${refPending}`);
    await page.getByRole('button', { name: /Check status/ }).first().click();
    await page.getByText(/Payment confirmed — .* is unlocked/).waitFor({ timeout: 10000 });
    ok('pending payment unlocks after confirmation', true);

    // 3) failed card payment
    await next('fail');
    await pay(page, 'Card', EMAIL.replace('@', '+f@'), 'eligibility_report');
    await page.getByRole('heading', { name: 'Payment failed' }).waitFor({ timeout: 15000 });
    ok('failed shows Try again', (await page.getByRole('link', { name: 'Try again' }).count()) === 1);

    // 4) cancelled / abandoned bank transfer
    await next('cancel');
    await pay(page, 'Bank Transfer', EMAIL.replace('@', '+c@'), 'eligibility_report');
    await page.getByRole('heading', { name: 'Payment not completed' }).waitFor({ timeout: 15000 });
    ok('abandoned offers check again', (await page.getByRole('button', { name: /Check again/ }).count()) === 1);
    const pendingKept = await page.evaluate(() => JSON.parse(localStorage.getItem('japaplan:state')).pending.length);
    ok('abandoned transfer stays checkable on dashboard', pendingKept >= 1);

    // 5) success through "Bank"
    await next('success');
    await pay(page, 'Bank', EMAIL.replace('@', '+s@'), 'roadmap');
    // owned product: checkout refuses to take money again

    await page.getByRole('heading', { name: 'Payment confirmed' }).waitFor({ timeout: 15000 });
    ok('success confirmation', true);
    await page.goto(B + '/checkout?product=roadmap');
    await page.getByText('You already own this.').waitFor();
    ok('owned product shows no payment options', (await page.getByRole('radio').count()) === 0);
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // 6) server-side protections
  // checkout starts are rate-limited (10/minute per client), so let the window reset first
  await new Promise((r) => setTimeout(r, 61000));
  const post = (body) => fetch(B + '/api/payments/initialize', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const base = { productId: 'roadmap', email: `t${Date.now()}@example.com`, clientId: 'jp_dddddddddddddddddddddddd', ownedReferences: [] };
  ok('disabled method refused', (await post({ ...base, method: 'opay' })).status === 400);
  ok('missing method refused', (await post(base)).status === 400);
  const r = await post({ ...base, method: 'card', amount: 1, amountKobo: 100 });
  const d = await r.json();
  if (!d.reference) console.log('init response', r.status, JSON.stringify(d));
  const t = await (await fetch(`${MOCK}/__tx/${d.reference}`)).json();
  ok('browser cannot change the amount', t.amount === 150000, String(t.amount));

  // 7) webhook
  const body = JSON.stringify({ event: 'charge.success', data: { reference: d.reference } });
  const sig = crypto.createHmac('sha512', SECRET).update(body).digest('hex');
  const wh = (s) => fetch(B + '/api/payments/webhook', { method: 'POST', headers: { 'content-type': 'application/json', 'x-paystack-signature': s }, body });
  ok('webhook rejects bad signature', (await wh('bad')).status === 401);
  const good = await (await wh(sig)).json();
  ok('webhook re-verifies: unpaid transaction not verified', good.received === true && good.verified === false);
  await fetch(`${MOCK}/__settle/${d.reference}`);
  const again = await (await wh(sig)).json();
  const again2 = await (await wh(sig)).json();
  ok('webhook verifies paid transaction, idempotent on repeat', again.verified === true && again2.verified === true);

  await browser.close();
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
