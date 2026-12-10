// Checkout end-to-end test against the Paystack mock (tests/e2e/mock-paystack.mjs).
// Run the app with PAYSTACK_USSD_BANKS="GTBank:737" so USSD is offered in-app.
// Covers method order/default, in-app bank transfer (success, pending, expired, resume), in-app USSD,
// card (declined/cancelled/success), direct bank, hosted fallback, tampering, duplicates and the webhook.
const { chromium, devices } = require('playwright');
const crypto = require('crypto');
const B = process.env.BASE_URL || 'http://localhost:3123';
const MOCK = process.env.MOCK_URL || 'http://localhost:4555';
const SECRET = process.env.PAYSTACK_SECRET_KEY || 'sk_test_e2emock000000000000';
const ok = (label, cond, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + label + (extra ? ' — ' + extra : '')); if (!cond) process.exitCode = 1; };
const next = (outcome) => fetch(`${MOCK}/__next?outcome=${outcome}`);
const tx = async (ref) => (await fetch(`${MOCK}/__tx/${encodeURIComponent(ref)}`)).json();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const receipts = (page) => page.evaluate(() => (JSON.parse(localStorage.getItem('japaplan:state')).receipts || []).length);
const radio = (page, label) => page.getByRole('radio').filter({ has: page.locator('[data-method-label]', { hasText: new RegExp('^' + label + '$') }) });
const shownRef = async (page) => (await page.locator('p', { hasText: /^Reference/ }).innerText()).replace('Reference', '').trim();

async function open(page, product) {
  await page.goto(B + '/checkout?product=' + product);
  await page.getByRole('radio').first().waitFor();
}

// Hosted methods: Make Payment → Paystack (mock) → callback
async function payHosted(page, method, email, product) {
  await open(page, product);
  await radio(page, method).click();
  await page.fill('#pay-email', email);
  await page.getByRole('button', { name: /Make Payment/ }).click();
  await page.waitForURL('**/payment/callback**', { timeout: 15000 });
  return new URL(page.url()).searchParams.get('reference');
}

async function payTransfer(page, email, product) {
  await open(page, product);
  await page.fill('#pay-email', email);
  await page.getByRole('button', { name: /Make Payment/ }).click();
  await page.getByText('Account number', { exact: true }).waitFor({ timeout: 15000 });
  return shownRef(page);
}

(async () => {
  const browser = await chromium.launch();
  let first = true;
  for (const [label, opts] of [['mobile', { ...devices['iPhone 13'], deviceScaleFactor: 1 }], ['desktop', { viewport: { width: 1366, height: 900 } }]]) {
    if (!first) await sleep(61000); // checkout starts are rate-limited (10/minute per client)
    first = false;
    console.log(`--- ${label}`);
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const EMAIL = `co${label}${Date.now()}@example.com`;

    // 1) selection page
    await open(page, 'budget_report');
    await page.getByText('How would you like to pay?').waitFor();
    ok('subheading', (await page.getByText('Choose the payment method that works best for you.').count()) === 1);
    const names = await page.locator('[data-method-label]').allInnerTexts();
    ok('methods in Nigerian-first order', JSON.stringify(names) === JSON.stringify(['Bank Transfer', 'Card', 'USSD', 'Bank']), names.join(', '));
    ok('no Apple Pay / PocketApp / Zap / OPay without config', !names.some((n) => /apple|pocket|zap|opay/i.test(n)));
    ok('bank transfer selected by default', (await radio(page, 'Bank Transfer').getAttribute('aria-checked')) === 'true');
    ok('amount shown in naira', (await page.getByText('₦500').count()) > 0);
    ok('Make Payment disabled until a valid email is entered', await page.getByRole('button', { name: /Make Payment · ₦500/ }).isDisabled());
    await page.fill('#pay-email', 'not-an-email');
    await page.locator('#pay-email').blur();
    ok('invalid email explained inline', (await page.getByText(/doesn.t look right/).count()) === 1);
    ok('Make Payment still disabled for an invalid email', await page.getByRole('button', { name: /Make Payment · ₦500/ }).isDisabled());
    await page.fill('#pay-email', EMAIL);
    ok('Make Payment enabled for default method once email is valid', await page.getByRole('button', { name: /Make Payment · ₦500/ }).isEnabled());
    ok('test-mode notice shown with test keys', (await page.getByText(/Test mode/).count()) === 1);
    ok('transfer vs direct bank explained', (await page.getByText(/Not the same as/).count()) === 1);
    await radio(page, 'USSD').click();
    ok('selected state moves', (await radio(page, 'USSD').getAttribute('aria-checked')) === 'true' && (await radio(page, 'Bank Transfer').getAttribute('aria-checked')) === 'false');
    ok('USSD needs a bank before paying', await page.getByRole('button', { name: /Make Payment/ }).isDisabled());
    await page.selectOption('#ussd-bank', '737');
    ok('Make Payment enabled once bank chosen', await page.getByRole('button', { name: /Make Payment/ }).isEnabled());
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok('no horizontal overflow', !overflow);

    // 2) in-app bank transfer: details shown, pending until verified, unlocks automatically after settlement
    const refT = await payTransfer(page, EMAIL, 'budget_report');
    ok('account details from Paystack shown', (await page.getByText('1234567890').count()) === 1 && (await page.getByText('Test Bank').count()) === 1 && (await page.getByText('PAYSTACK CHECKOUT').count()) === 1);
    ok('one-time account explained', (await page.getByText(/only for this payment/).count()) === 1);
    ok('expiry countdown shown', (await page.getByText(/Make the transfer within \d+:\d\d/).count()) === 1);
    const t1 = await tx(refT);
    ok('Paystack charged the amount set by the server', t1.amount === 50000 && t1.currency === 'NGN' && t1.metadata.payment_method === 'bank_transfer', `${t1.amount} ${t1.currency}`);
    await page.getByRole('button', { name: /check status/ }).click();
    await page.getByText(/hasn't confirmed|haven't received/).waitFor({ timeout: 10000 });
    ok('pending transfer not unlocked', (await receipts(page)) === 0);
    await fetch(`${MOCK}/__settle/${refT}`);
    await page.getByRole('heading', { name: 'Payment confirmed' }).waitFor({ timeout: 20000 });
    ok('transfer unlocks automatically once Paystack confirms', (await receipts(page)) === 1);

    // 3) expired transfer
    await next('expired');
    await payTransfer(page, EMAIL.replace('@', '+x@'), 'eligibility_report');
    await page.getByText(/payment window has expired/).waitFor();
    ok('expired transfer offers a new payment', (await page.getByRole('button', { name: 'Start a new payment' }).count()) === 1);
    await page.getByRole('button', { name: 'Start a new payment' }).click();
    await page.getByText('How would you like to pay?').waitFor();
    ok('back to method choice after expiry', true);

    // 4) duplicate attempt: reopening checkout resumes the same transfer instead of creating another
    const refR = await payTransfer(page, EMAIL.replace('@', '+r@'), 'roadmap');
    await page.goto(B + '/checkout?product=roadmap');
    await page.getByText('Account number', { exact: true }).waitFor({ timeout: 10000 });
    const refR2 = await shownRef(page);
    ok('reopening checkout resumes the pending transfer', refR === refR2, `${refR} / ${refR2}`);
    await page.getByRole('button', { name: 'Use a different payment method' }).click();
    await page.getByText('How would you like to pay?').waitFor();

    // 5) in-app USSD, then failed verification
    await open(page, 'eligibility_report');
    await radio(page, 'USSD').click();
    await page.selectOption('#ussd-bank', '737');
    await page.fill('#pay-email', EMAIL.replace('@', '+u@'));
    await page.getByRole('button', { name: /Make Payment/ }).click();
    await page.getByText('*737*000*1234#').waitFor({ timeout: 15000 });
    ok('USSD code from Paystack shown', true);
    ok('dial link encodes #', (await page.getByRole('link', { name: /Dial now/ }).getAttribute('href')) === 'tel:*737*000*1234%23');
    const refU = await shownRef(page);
    ok('USSD charged through Paystack', (await tx(refU)).channels[0] === 'ussd');
    await fetch(`${MOCK}/__fail?ref=${encodeURIComponent(refU)}`);
    await page.getByRole('button', { name: /check status/ }).click();
    await page.getByRole('button', { name: 'Try again' }).waitFor({ timeout: 10000 });
    ok('failed verification shows Try again, nothing new unlocked', (await receipts(page)) === 1);
    await page.getByRole('button', { name: 'Try again' }).click();

    // 6) declined card
    await next('fail');
    await payHosted(page, 'Card', EMAIL.replace('@', '+f@'), 'eligibility_report');
    await page.getByRole('heading', { name: 'Payment failed' }).waitFor({ timeout: 15000 });
    ok('declined card shows Try again', (await page.getByRole('link', { name: 'Try again' }).count()) === 1);
    ok('declined card shows clear guidance', (await page.getByText(/enabled for online payments/).count()) === 1);

    // 7) cancelled card
    await next('cancel');
    await payHosted(page, 'Card', EMAIL.replace('@', '+c@'), 'eligibility_report');
    await page.getByRole('heading', { name: 'Payment not completed' }).waitFor({ timeout: 15000 });
    ok('cancelled payment offers check again', (await page.getByRole('button', { name: /Check again/ }).count()) === 1);

    // 8) successful card
    await next('success');
    const refC = await payHosted(page, 'Card', EMAIL.replace('@', '+s@'), 'eligibility_report');
    await page.getByRole('heading', { name: 'Payment confirmed' }).waitFor({ timeout: 15000 });
    ok('card success; Paystack restricted to card', JSON.stringify((await tx(refC)).channels) === '["card"]');

    // 9) direct bank success, then owned guard
    const refB = await payHosted(page, 'Bank', EMAIL.replace('@', '+b@'), 'roadmap');
    await page.getByRole('heading', { name: 'Payment confirmed' }).waitFor({ timeout: 15000 });
    ok('direct bank success; Paystack restricted to bank', JSON.stringify((await tx(refB)).channels) === '["bank"]');
    await page.goto(B + '/checkout?product=roadmap');
    await page.getByText('You already own this.').waitFor();
    ok('owned product cannot be paid for again', (await page.getByRole('radio').count()) === 0);
    ok('no page errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  // 10) server-side protections
  await sleep(61000);
  const post = (path, body) => fetch(B + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const base = { productId: 'roadmap', email: `t${Date.now()}@example.com`, clientId: 'jp_dddddddddddddddddddddddd', ownedReferences: [] };
  ok('disabled method refused', (await post('/api/payments/initialize', { ...base, method: 'opay' })).status === 400);
  ok('removed method refused', (await post('/api/payments/initialize', { ...base, method: 'apple_pay' })).status === 400);
  ok('missing method refused', (await post('/api/payments/initialize', base)).status === 400);
  ok('USSD with unlisted bank refused', (await post('/api/payments/charge', { ...base, method: 'ussd', ussdType: '999' })).status === 400);
  const ct = await (await post('/api/payments/charge', { ...base, method: 'bank_transfer', amount: 1, amountKobo: 100 })).json();
  ok('in-app transfer amount set by server', ct.mode === 'transfer' && (await tx(ct.reference)).amount === 150000, JSON.stringify(ct).slice(0, 120));
  const v1 = await (await post('/api/payments/verify', { reference: ct.reference })).json();
  ok('unpaid transfer does not verify', v1.status === 'pending' && !v1.receipt, JSON.stringify(v1).slice(0, 120));
  await next('nofields');
  const fb = await (await post('/api/payments/charge', { ...base, email: 'fb' + base.email, method: 'bank_transfer' })).json();
  ok('missing account details fall back to hosted transfer', fb.mode === 'redirect' && JSON.stringify((await tx(fb.reference)).channels) === '["bank_transfer"]', JSON.stringify(fb).slice(0, 160));
  await next('success');
  const r = await post('/api/payments/initialize', { ...base, method: 'card', amount: 1, amountKobo: 100 });
  const d = await r.json();
  if (!d.reference) console.log('init response', r.status, JSON.stringify(d));
  ok('browser cannot change the amount', (await tx(d.reference)).amount === 150000);

  // 11) webhook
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
