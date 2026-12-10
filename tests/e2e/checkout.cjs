// Checkout end-to-end test against the Bachs mock (tests/e2e/mock-bachs.mjs).
// Run mock: MOCK_PORT=4556 npm run e2e:mock
// Run app:  JAPAPLAN_E2E=1 BACHS_API_KEY=sk_sandbox_e2emock000000000000 BACHS_BASE_URL=http://localhost:4556 BACHS_WEBHOOK_SECRET=whsec_e2e_test_secret npx next start -p 3123
// Run test: node tests/e2e/checkout.cjs
const { chromium, devices } = require('playwright');
const crypto = require('crypto');

const B = process.env.BASE_URL || 'http://localhost:3123';
const MOCK = process.env.MOCK_URL || 'http://localhost:4556';
const WEBHOOK_SECRET = process.env.BACHS_WEBHOOK_SECRET || 'whsec_e2e_test_secret';

const ok = (label, cond, extra = '') => {
  console.log((cond ? 'PASS ' : 'FAIL ') + label + (extra ? ' — ' + extra : ''));
  if (!cond) process.exitCode = 1;
};
const inspectSession = async (id) => (await fetch(`${MOCK}/__session/${encodeURIComponent(id)}`)).json();
const receipts = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('japaplan:state') || '{}').receipts || []).length);
const radio = (page, label) =>
  page.getByRole('radio').filter({ has: page.locator('[data-method-label]', { hasText: new RegExp('^' + label + '$') }) });

async function open(page, product) {
  await page.goto(B + '/checkout?product=' + product);
  await page.getByRole('radio').first().waitFor();
}

async function startAndAct(page, method, email, product, mockButtonLabel) {
  await open(page, product);
  await radio(page, method).click();
  await page.fill('#pay-email', email);
  await page.getByRole('button', { name: /Make Payment/ }).click();
  await page.waitForURL('**/c/chk_**', { timeout: 15000 });
  const checkoutId = new URL(page.url()).pathname.split('/').pop();
  await page.getByRole('button', { name: mockButtonLabel }).click();
  return checkoutId;
}

(async () => {
  const browser = await chromium.launch();
  const ips = ['10.10.0.1', '10.10.0.2'];
  let idx = 0;

  for (const [label, opts] of [
    ['mobile', { ...devices['iPhone 13'], deviceScaleFactor: 1 }],
    ['desktop', { viewport: { width: 1366, height: 900 } }],
  ]) {
    console.log(`--- ${label}`);
    const ip = ips[idx++];
    const ctx = await browser.newContext({ ...opts, extraHTTPHeaders: { 'x-forwarded-for': ip } });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const EMAIL = `co${label}${Date.now()}@example.com`;

    // 1) Selection page: Bank Transfer first, then Card; fee & total shown before redirect
    await open(page, 'budget_report');
    await page.getByText('How would you like to pay?').waitFor();
    const names = await page.locator('[data-method-label]').allInnerTexts();
    ok('methods ordered Bank Transfer then Card', JSON.stringify(names) === JSON.stringify(['Bank Transfer', 'Card']), names.join(', '));
    ok('bank transfer selected by default', (await radio(page, 'Bank Transfer').getAttribute('aria-checked')) === 'true');
    ok('shows price, fee (₦7.50), and total (₦507.50) for Bank Transfer',
      (await page.locator('[data-fee-amount]').innerText()) === '₦7.50' &&
      (await page.locator('[data-total-amount]').innerText()) === '₦507.50');
    ok('Make Payment button shows total ₦507.50 and is disabled without email',
      await page.getByRole('button', { name: /Make Payment · ₦507\.50/ }).isDisabled());
    ok('sandbox mode notice shown', (await page.getByText(/Sandbox mode/).count()) === 1);

    await radio(page, 'Card').click();
    ok('switching to Card updates fee (₦10) and total (₦510)',
      (await page.locator('[data-fee-amount]').innerText()) === '₦10' &&
      (await page.locator('[data-total-amount]').innerText()) === '₦510');

    await radio(page, 'Bank Transfer').click();
    await page.fill('#pay-email', 'not-an-email');
    await page.locator('#pay-email').blur();
    ok('invalid email explained inline', (await page.getByText(/doesn.t look right/).count()) === 1);
    await page.fill('#pay-email', EMAIL);
    ok('Make Payment enabled once email is valid', await page.getByRole('button', { name: /Make Payment · ₦507\.50/ }).isEnabled());
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok('no horizontal overflow', !overflow);

    // 2) Pending bank transfer: not unlocked while open; dashboard shows Continue payment; settles after mock completes
    const pendingId = await startAndAct(page, 'Bank Transfer', EMAIL, 'budget_report', 'Leave payment pending');
    await page.waitForURL('**/payment/callback?checkout_id=**', { timeout: 15000 });
    await page.getByRole('heading', { name: 'Still confirming your payment' }).waitFor({ timeout: 15000 });
    ok('pending payment does not unlock anything', (await receipts(page)) === 0);

    const s1 = await inspectSession(pendingId);
    ok('Bachs received base price only (500.00) with customer_bears_fee=true and NGN_BANK_TRANSFER',
      s1.request.pricing.amount === '500.00' &&
      s1.request.pricing.currency === 'NGN' &&
      s1.request.customer_bears_fee === true &&
      JSON.stringify(s1.request.payment_method_types) === '["NGN_BANK_TRANSFER"]',
      JSON.stringify(s1.request.pricing));

    // Reopening checkout resumes the same pending checkout URL instead of creating a duplicate
    await page.goto(B + '/checkout?product=budget_report');
    await page.getByText(/unfinished payment/).waitFor({ timeout: 10000 });
    ok('checkout shows resume banner with Continue payment link', (await page.getByRole('link', { name: /Continue payment/ }).count()) === 1);
    await page.goto(B + '/dashboard');
    await page.getByRole('link', { name: /Continue payment/ }).waitFor({ timeout: 10000 });
    ok('dashboard shows Continue payment link for open checkout', (await page.getByRole('link', { name: /Continue payment/ }).count()) === 1);

    // Clicking Make Payment again with same product/method/email reopens same checkout_url
    await open(page, 'budget_report');
    await page.getByRole('button', { name: /Make Payment · ₦507\.50/ }).click();
    await page.waitForURL(`**/c/${pendingId}`, { timeout: 15000 });
    ok('retrying same product+method+email resumes exact same checkout session', page.url().endsWith(`/c/${pendingId}`));

    // Now complete that pending payment
    await page.getByRole('button', { name: 'Simulate successful payment' }).click();
    await page.waitForURL(`**/payment/callback?checkout_id=${pendingId}`, { timeout: 15000 });
    await page.getByRole('heading', { name: 'Payment confirmed' }).waitFor({ timeout: 15000 });
    ok('completed bank transfer unlocks budget report', (await receipts(page)) === 1);

    // 3) Failed, underpaid, expired, cancelled card checkouts never unlock
    await startAndAct(page, 'Card', EMAIL, 'eligibility_report', 'Simulate failed payment');
    await page.waitForURL('**/payment/callback?checkout_id=**', { timeout: 15000 });
    await page.getByRole('heading', { name: 'Payment failed' }).waitFor({ timeout: 15000 });
    ok('failed card payment does not unlock', (await receipts(page)) === 1);

    await startAndAct(page, 'Card', EMAIL, 'eligibility_report', 'Simulate underpaid payment');
    await page.waitForURL('**/payment/callback?checkout_id=**', { timeout: 15000 });
    await page.getByRole('heading', { name: 'Payment was underpaid' }).waitFor({ timeout: 15000 });
    ok('underpaid payment does not unlock', (await receipts(page)) === 1);

    await startAndAct(page, 'Bank Transfer', EMAIL, 'eligibility_report', 'Simulate expired checkout');
    await page.waitForURL('**/payment/callback?checkout_id=**', { timeout: 15000 });
    await page.getByRole('heading', { name: 'Payment expired' }).waitFor({ timeout: 15000 });
    ok('expired checkout does not unlock', (await receipts(page)) === 1);

    await startAndAct(page, 'Card', EMAIL, 'eligibility_report', 'Cancel checkout');
    await page.waitForURL('**/checkout?product=eligibility_report&cancelled=1', { timeout: 15000 });
    ok('cancelled checkout returns to checkout with notice and unlocks nothing', (await receipts(page)) === 1);

    // 4) Successful card checkout and owned-product guard
    const cardId = await startAndAct(page, 'Card', EMAIL, 'roadmap', 'Simulate successful payment');
    await page.waitForURL(`**/payment/callback?checkout_id=${cardId}`, { timeout: 15000 });
    await page.getByRole('heading', { name: 'Payment confirmed' }).waitFor({ timeout: 15000 });
    const sCard = await inspectSession(cardId);
    ok('card checkout restricted to NGN_CARD with base amount 1500.00',
      JSON.stringify(sCard.request.payment_method_types) === '["NGN_CARD"]' && sCard.request.pricing.amount === '1500.00');
    await page.goto(B + '/checkout?product=roadmap');
    await page.getByText('You already own this.').waitFor();
    ok('owned product cannot be paid for again', (await page.getByRole('radio').count()) === 0);
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // 5) Server-side protections & webhook verification
  const post = (path, body, ip = '10.10.0.99') =>
    fetch(B + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    });
  const base = { productId: 'roadmap', email: `t${Date.now()}@example.com`, clientId: 'jp_dddddddddddddddddddddddd', ownedReferences: [] };

  ok('unknown/removed method refused', (await post('/api/payments/initialize', { ...base, method: 'ussd' })).status === 400);
  ok('missing method refused', (await post('/api/payments/initialize', base)).status === 400);

  const staleRes = await post('/api/payments/initialize', { ...base, method: 'bank_transfer', expectedTotalNgn: 1500 });
  const staleData = await staleRes.json();
  ok('stale expectedTotalNgn returns 409 total_changed', staleRes.status === 409 && staleData.code === 'total_changed', JSON.stringify(staleData));

  const initRes = await post('/api/payments/initialize', { ...base, method: 'card', expectedTotalNgn: 1530, amount: 1 });
  const initData = await initRes.json();
  const sInit = await inspectSession(initData.checkoutId);
  ok('browser cannot change base amount (server sends 1500.00)', sInit.request.pricing.amount === '1500.00' && initData.totalNgn === 1530);

  // Webhook V2 checks
  const nowSec = Math.floor(Date.now() / 1000);
  const signV2 = (raw, ts = nowSec) => {
    const sig = crypto.createHmac('sha256', WEBHOOK_SECRET).update(`${ts}.${raw}`, 'utf8').digest('hex');
    return `t=${ts},v1=${sig}`;
  };
  const evtBody = JSON.stringify({ id: `evt_${Date.now()}`, type: 'collection.succeeded', data: { checkout_id: initData.checkoutId } });

  const badSig = await fetch(B + '/api/payments/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-bachs-signature-v2': `t=${nowSec},v1=deadbeef` },
    body: evtBody,
  });
  ok('webhook rejects bad V2 signature with 400', badSig.status === 400);

  const unpaidWh = await fetch(B + '/api/payments/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-bachs-signature-v2': signV2(evtBody) },
    body: evtBody,
  });
  ok('webhook returns 503 when checkout is still unpaid (so Bachs retries)', unpaidWh.status === 503);

  await fetch(`${MOCK}/__settle/${initData.checkoutId}`);
  const paidWh1 = await fetch(B + '/api/payments/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-bachs-signature-v2': signV2(evtBody) },
    body: evtBody,
  });
  const paidBody1 = await paidWh1.json();
  const paidWh2 = await fetch(B + '/api/payments/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-bachs-signature-v2': signV2(evtBody) },
    body: evtBody,
  });
  const paidBody2 = await paidWh2.json();
  ok('webhook verifies paid checkout (200) and deduplicates repeat event IDs',
    paidWh1.status === 200 && paidBody1.verified === true && paidWh2.status === 200 && paidBody2.duplicate === true,
    JSON.stringify([paidBody1, paidBody2]));

  await browser.close();
})().catch((e) => {
  console.error('FAIL', e);
  process.exit(1);
});
