// Checkout end-to-end test against the LOCAL Bachs mock (tests/e2e/mock-bachs.mjs). No real payments.
// App:  JAPAPLAN_E2E=1 BACHS_API_KEY=sk_sandbox_e2emock000000 BACHS_BASE_URL=http://localhost:4556 BACHS_WEBHOOK_SECRET=whsec_e2e_mock_secret npx next start -p 3123
// Mock: MOCK_PORT=4556 WEBHOOK_URL=http://localhost:3123/api/payments/webhook WEBHOOK_SECRET=whsec_e2e_mock_secret node tests/e2e/mock-bachs.mjs
const { chromium, devices } = require('playwright');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const B = process.env.BASE_URL || 'http://localhost:3123';
const MOCK = process.env.MOCK_URL || 'http://localhost:4556';
const WH_SECRET = process.env.WEBHOOK_SECRET || 'whsec_e2e_mock_secret';
const API_KEY = process.env.BACHS_API_KEY || 'sk_sandbox_e2emock000000';
let fails = 0;
const ok = (label, cond, extra = '') => { console.log((cond ? 'PASS ' : 'FAIL ') + label + (extra ? ' — ' + String(extra).slice(0, 160) : '')); if (!cond) fails++; };
const tx = async (id) => (await fetch(`${MOCK}/__tx/${id}`)).json();
const state = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('japaplan:state') || '{}'));
const radio = (page, label) => page.getByRole('radio').filter({ has: page.locator('[data-method-label]', { hasText: label }) });
let ipSeq = 10;
const newCtx = (browser, extra = {}) => browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': `10.9.0.${ipSeq++}` }, ...extra });
const api = (p, body, ip) => fetch(`${B}${p}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json() }));

const PRODUCTS = [
  ['budget_report', 500],
  ['eligibility_report', 1000],
  ['roadmap', 1500],
  ['bundle', 3000],
];
const FEE = { 'Bank Transfer': (p) => Math.min(p * 0.015, 2000), 'Debit or credit card': (p) => p * 0.02 };
const naira = (n) => '₦' + (Number.isInteger(n) ? n.toLocaleString('en-NG') : n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

async function open(page, product) {
  await page.goto(`${B}/checkout?product=${product}`);
  await page.getByRole('radio').first().waitFor();
}
async function toBachs(page, product, method, email) {
  await open(page, product);
  await radio(page, method).click();
  await page.fill('#pay-email', email);
  await page.getByRole('button', { name: /Make Payment|Continue payment/ }).click();
  await page.waitForURL(`${MOCK}/c/**`, { timeout: 15000 });
  return page.url().split('/c/')[1];
}

(async () => {
  const browser = await chromium.launch();
  const errors = [];

  // ---- 1. methods, order, fees and totals for all four products ----
  {
    const ctx = await newCtx(browser);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, 'bundle');
    const labels = await page.locator('[data-method-label]').allInnerTexts();
    ok('methods: bank transfer first, then card, nothing else', JSON.stringify(labels) === JSON.stringify(['Bank Transfer', 'Debit or credit card']), labels.join(','));
    ok('bank transfer selected by default', (await radio(page, 'Bank Transfer').getAttribute('aria-checked')) === 'true');
    for (const [id, price] of PRODUCTS) {
      await open(page, id);
      for (const m of Object.keys(FEE)) {
        await radio(page, m).click();
        const fee = Math.round(FEE[m](price) * 100) / 100;
        const [p, f, t] = await Promise.all(['price', 'fee', 'total'].map((k) => page.getByTestId(k).innerText()));
        ok(`${id} ${m}: price ${naira(price)} + fee ${naira(fee)} = ${naira(price + fee)}`, p === naira(price) && f === naira(fee) && t === naira(price + fee), `${p} ${f} ${t}`);
      }
    }
    const btn = page.getByRole('button', { name: /Make Payment/ });
    ok('button disabled until a valid email', await btn.isDisabled());
    await page.fill('#pay-email', 'not-an-email');
    await page.locator('#pay-email').blur();
    ok('inline invalid-email message', (await page.getByText(/doesn.t look right/).count()) === 1);
    await page.fill('#pay-email', 'ok@example.com');
    ok('button enabled once valid, showing the total', (await btn.isEnabled()) && /₦3,060/.test(await btn.innerText()), await btn.innerText());
    ok('sandbox notice shown with a sandbox key', (await page.getByText(/sandbox keys/).count()) === 1);
    await ctx.close();
  }

  // ---- 2. successful card payment for every product: server-set amount, fee passed to the customer ----
  const paidIds = {};
  const email = `e2e${Date.now()}@example.com`;
  for (const [id, price] of PRODUCTS) {
    const ctx = await newCtx(browser);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const chk = await toBachs(page, id, 'Debit or credit card', email);
    const t = await tx(chk);
    ok(`${id}: request is NGN "${price}.00", card corridor only, customer_bears_fee, Idempotency-Key, jp_ reference, product in metadata`,
      t.request.pricing.currency === 'NGN' && t.request.pricing.amount === `${price}.00` && JSON.stringify(t.request.payment_method_types) === '["NGN_CARD"]'
      && t.request.customer_bears_fee === true && !!t.request.headers.idempotencyKey && /^jp_/.test(t.request.reference) && t.request.metadata.product_id === id,
      JSON.stringify(t.request.pricing));
    ok(`${id}: hosted page total equals the total JapaPlan showed`, (await page.locator('#total').innerText()) === `₦${(price * 1.02).toFixed(2)}`);
    await page.getByRole('button', { name: 'Simulate successful payment' }).click();
    await page.waitForURL('**/payment/callback?checkout_id=**');
    await page.getByText('Payment confirmed').waitFor({ timeout: 15000 });
    const st = await state(page);
    ok(`${id}: confirmed and unlocked after server verification`, st.receipts.some((r) => r.reference === chk && r.productId === id));
    paidIds[id] = chk;
    await ctx.close();
  }

  // ---- 3. bundle by bank transfer unlocks the full report; owned products aren't sold twice ----
  {
    const ctx = await newCtx(browser);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(B + '/');
    await page.evaluate(() => localStorage.setItem('japaplan:state', JSON.stringify({ schemaVersion: 2, clientId: 'jp_dddddddddddddddddddddddd', profile: { age: 29, updatedAt: '2026-12-10', nationality: 'Nigerian', residence: 'Nigeria', preferredCountry: 'united-kingdom', objective: 'healthcare-career', budgetNgn: 8000000, education: 'bachelors', occupation: 'nursing-midwifery', experienceYears: 4, maritalStatus: 'single', languageTest: 'ielts', languageBand: 7, hasJobOffer: 'no', targetMonths: 12 }, selectedPathway: 'uk-health-care-worker' })));
    const chk = await toBachs(page, 'bundle', 'Bank Transfer', email);
    ok('bank transfer: request uses the NGN_BANK_TRANSFER corridor only', JSON.stringify((await tx(chk)).request.payment_method_types) === '["NGN_BANK_TRANSFER"]');
    await page.getByRole('button', { name: 'Simulate successful payment' }).click();
    await page.getByText('Payment confirmed').waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: 'Open my report' }).click();
    await page.waitForURL('**/reports/rpt_**', { timeout: 20000 });
    await page.getByText('Personalised roadmap').first().waitFor();
    const txt = await page.locator('main').innerText();
    ok('bundle: report generated with all premium sections', ['Eligibility assessment', 'Migration cost breakdown', 'Personalised roadmap'].every((s) => txt.includes(s)));
    await page.goto(B + '/checkout?product=roadmap');
    await page.getByText('You already own this.').waitFor();
    ok('duplicate purchase prevented: a product covered by the bundle has nothing to pay', true);
    await ctx.close();
  }

  // ---- 4. pending bank transfer: not unlocked until it arrives, then confirmed automatically ----
  {
    const ctx = await newCtx(browser);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const chk = await toBachs(page, 'roadmap', 'Bank Transfer', email);
    await page.getByRole('button', { name: /transfer sent/ }).click();
    await page.getByText('Still confirming your payment').waitFor({ timeout: 15000 });
    ok('pending transfer: not unlocked', !((await state(page)).receipts || []).some((r) => r.reference === chk));
    const v = await api('/api/payments/verify', { reference: chk }, '10.8.0.1');
    ok('pending transfer: server says pending', v.body.status === 'pending', JSON.stringify(v.body));
    await fetch(`${MOCK}/__settle/${chk}`, { method: 'POST' });
    await page.getByText('Payment confirmed').waitFor({ timeout: 20000 });
    ok('pending transfer: confirmed automatically once it arrives', (await state(page)).receipts.some((r) => r.reference === chk));
    await ctx.close();
  }

  // ---- 5. declined card, then cancel: nothing unlocked, same checkout resumed (no second checkout) ----
  {
    const ctx = await newCtx(browser);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const chk = await toBachs(page, 'eligibility_report', 'Debit or credit card', `decline${Date.now()}@example.com`);
    await page.getByRole('button', { name: 'Simulate declined card' }).click();
    await page.getByText(/was declined/).waitFor();
    const v = await api('/api/payments/verify', { reference: chk }, '10.8.0.2');
    ok('declined card: server reports failed, nothing unlocked', v.body.status === 'failed', JSON.stringify(v.body));
    await page.getByRole('button', { name: 'Cancel and return' }).click();
    await page.waitForURL('**/checkout?product=eligibility_report&cancelled=1');
    await page.getByText(/Payment not completed/).waitFor({ timeout: 10000 });
    ok('cancel: back on checkout with a clear message', true);
    const btn = page.getByRole('button', { name: /Continue payment/ });
    ok('cancel: offers to continue the same payment', (await btn.count()) === 1);
    await btn.click();
    await page.waitForURL(`${MOCK}/c/**`);
    ok('resume: the same Bachs checkout is reopened', page.url().endsWith(chk), page.url());
    await ctx.close();
  }

  // ---- 6. expired checkout: not unlocked ----
  {
    const ctx = await newCtx(browser);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const chk = await toBachs(page, 'budget_report', 'Bank Transfer', email);
    await fetch(`${MOCK}/__expire/${chk}`, { method: 'POST' });
    await page.goto(`${B}/payment/callback?checkout_id=${chk}`);
    await page.getByRole('heading', { name: 'Payment page expired' }).waitFor({ timeout: 10000 });
    ok('expired: shown as expired, not unlocked, with Try again', (await page.getByRole('link', { name: 'Try again' }).count()) === 1 && !((await state(page)).receipts || []).some((r) => r.reference === chk));
    await ctx.close();
  }

  // ---- 7. webhooks: signature, duplicates, unpaid checkouts, forged events ----
  {
    const hooks = await (await fetch(`${MOCK}/__webhooks`)).json();
    const ours = hooks.filter((h) => Object.values(paidIds).includes(h.checkout));
    ok('webhook: signed checkout.completed + collection.succeeded accepted and verified', ours.length >= 12 && ours.every((h) => h.status === 200), `${ours.length} deliveries`);
    ok('webhook: duplicate delivery acknowledged without reprocessing', ours.some((h) => h.body && h.body.duplicate === true));
    const expiredHook = hooks.find((h) => h.type === 'checkout.expired');
    ok('webhook: checkout.expired acknowledged', !!expiredHook && expiredHook.status === 200);
    const failedHook = hooks.find((h) => h.type === 'collection.failed');
    ok('webhook: collection.failed acknowledged, nothing unlocked', !!failedHook && failedHook.status === 200);
    const raw = JSON.stringify({ id: 'evt_forged1', type: 'checkout.completed', data: { checkout_id: 'chk_aaaaaaaaaaaaaaaa' } });
    const t = Math.floor(Date.now() / 1000);
    const post = (headers, body = raw) => fetch(`${B}/api/payments/webhook`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });
    const sign = (secret, ts = t, body = raw) => crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
    ok('webhook: unsigned → 400', (await post({})).status === 400);
    ok('webhook: wrong secret → 400', (await post({ 'X-Bachs-Signature-V2': `t=${t},v1=${sign('whsec_wrong')}` })).status === 400);
    ok('webhook: stale timestamp → 400', (await post({ 'X-Bachs-Signature-V2': `t=${t - 900},v1=${sign(WH_SECRET, t - 900)}` })).status === 400);
    ok('webhook: body altered after signing → 400', (await post({ 'X-Bachs-Signature-V2': `t=${t},v1=${sign(WH_SECRET)}` }, raw.replace('aaaa', 'bbbb'))).status === 400);
    ok('webhook: validly signed, unknown checkout → not unlocked (503, Bachs retries)', (await post({ 'X-Bachs-Signature-V2': `t=${t},v1=${sign(WH_SECRET)}` })).status === 503);
    const started = await api('/api/payments/initialize', { productId: 'roadmap', email, clientId: 'jp_eeeeeeeeeeeeeeeeeeeeeeee', method: 'card' }, '10.8.0.3');
    const rawP = JSON.stringify({ id: 'evt_pending1', type: 'collection.succeeded', data: { checkout_id: started.body.checkoutId } });
    ok('webhook: signed event for a checkout Bachs says is NOT paid → 503, not unlocked', (await post({ 'X-Bachs-Signature-V2': `t=${t},v1=${sign(WH_SECRET, t, rawP)}` }, rawP)).status === 503);
  }

  // ---- 8. tampering: forged receipt, browser-supplied totals and amounts, unsupported methods ----
  {
    const ctx = await newCtx(browser);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(B + '/');
    await page.evaluate(() => localStorage.setItem('japaplan:state', JSON.stringify({ schemaVersion: 2, profile: { updatedAt: 'x' }, selectedPathway: 'uk-student', receipts: [{ reference: 'chk_forgedforged1', productId: 'bundle', amountKobo: 300000, currency: 'NGN', paidAt: '', verifiedAt: '', grants: ['bundle', 'roadmap', 'eligibility_report', 'budget_report'] }] })));
    await page.goto(B + '/reports');
    await page.getByText('Not verified').waitFor({ timeout: 10000 });
    ok('forged localStorage receipt: shown as Not verified', true);
    const gen = await api('/api/reports/generate', { references: ['chk_forgedforged1'], profile: { updatedAt: '2026-12-10' }, pathwaySlug: 'uk-student' }, '10.8.0.4');
    ok('forged receipt: premium report refused by the server', gen.status === 402 || gen.status === 400, gen.status);
    const base = { productId: 'bundle', email: 'x@example.com', clientId: 'jp_ffffffffffffffffffffffff', method: 'card' };
    const wrong = await api('/api/payments/initialize', { ...base, expectedTotalNgn: 100 }, '10.8.0.5');
    ok('stale/tampered total refused (409 total_changed, server figures returned)', wrong.status === 409 && wrong.body.code === 'total_changed' && wrong.body.priceNgn === 3000 && wrong.body.feeNgn === 60, JSON.stringify(wrong.body));
    const withAmount = await api('/api/payments/initialize', { ...base, amount: 1, amountNgn: 1, price: 1 }, '10.8.0.5');
    ok('browser-sent amount ignored: checkout created at the server price', withAmount.status === 200 && (await tx(withAmount.body.checkoutId)).request.pricing.amount === '3000.00', JSON.stringify(withAmount.body).slice(0, 80));
    const ussd = await api('/api/payments/initialize', { ...base, method: 'ussd' }, '10.8.0.5');
    ok('unsupported method refused', ussd.status === 400 && ussd.body.code === 'unsupported_method');
    const bad = await api('/api/payments/initialize', { ...base, email: 'nope' }, '10.8.0.5');
    ok('invalid email refused before Bachs', bad.status === 400 && bad.body.code === 'invalid_email');
    await fetch(`${MOCK}/__next?outcome=outage`);
    const outage = await api('/api/payments/initialize', base, '10.8.0.6');
    ok('Bachs outage → 503, retryable, nothing charged', outage.status === 503 && outage.body.code === 'provider_outage' && outage.body.retryable === true, JSON.stringify(outage.body));
    await fetch(`${MOCK}/__next?outcome=bademail`);
    const be = await api('/api/payments/initialize', base, '10.8.0.6');
    ok('Bachs rejects the email → clear message', be.status === 502 && be.body.code === 'invalid_email', JSON.stringify(be.body));
    const retry = await api('/api/payments/initialize', base, '10.8.0.6');
    ok('retry after a failure works', retry.status === 200 && !!retry.body.checkoutUrl);
    await ctx.close();
  }

  // ---- 9. recovery on a new device with the payment ID ----
  {
    const ctx = await newCtx(browser);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(B + '/settings');
    await page.fill('#r-ref', paidIds.roadmap);
    await page.getByRole('button', { name: /Restore purchase/ }).click();
    await page.getByText(/Purchase restored/).waitFor({ timeout: 10000 });
    ok('recovery by payment ID on a new device', (await state(page)).receipts.some((r) => r.reference === paidIds.roadmap));
    await page.fill('#r-ref', 'chk_doesnotexist');
    await page.getByRole('button', { name: /Restore purchase/ }).click();
    await page.getByText(/couldn.t find a JapaPlan payment/).waitFor({ timeout: 10000 });
    ok('recovery with an unknown ID fails clearly', true);
    await page.fill('#r-ref', 'jp_older_payment01');
    await page.getByRole('button', { name: /Restore purchase/ }).click();
    await page.getByText(/older JapaPlan payment/).waitFor({ timeout: 10000 });
    ok('older jp_ reference (no legacy key): asked to contact us, not silently lost', true);
    await ctx.close();
  }

  // ---- 10. mobile checkout ----
  {
    const ctx = await newCtx(browser, { ...devices['iPhone 13'] });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page, 'bundle');
    await radio(page, 'Bank Transfer').click();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok('mobile: no horizontal scrolling', overflow <= 0, overflow);
    const box = await page.getByTestId('total').boundingBox();
    ok('mobile: total visible without scrolling', !!box && box.y + box.height < 664, JSON.stringify(box));
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
    const chk = await toBachs(page, 'bundle', 'Bank Transfer', email.replace('@', '+m@'));
    ok('mobile: redirect to hosted checkout works', !!chk);
    await ctx.close();
  }

  // ---- 11. no secrets reach the browser ----
  {
    const files = [];
    const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : files.push(p); } };
    walk(path.join(__dirname, '../../.next/static'));
    const leaks = files.filter((f) => /\.(js|css|html|json)$/.test(f)).filter((f) => { const s = fs.readFileSync(f, 'utf8'); return s.includes(API_KEY) || s.includes(WH_SECRET) || /sk_(live|sandbox)_[A-Za-z0-9]{8}/.test(s) || /whsec_[A-Za-z0-9_]{6}/.test(s); });
    ok(`no API key or webhook secret in ${files.length} browser files`, leaks.length === 0, leaks.join(','));
    const methods = await (await fetch(`${B}/api/payments/methods`)).text();
    ok('methods endpoint contains no secret', !methods.includes(API_KEY) && !/sk_(live|sandbox)/.test(methods) && !methods.includes('whsec_'), methods.slice(0, 120));
  }

  ok('no browser errors', errors.length === 0, errors.join(' | '));
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
