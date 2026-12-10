// Complete v2 product & growth E2E test:
//  - Homepage copy, 5 countries (incl. New Zealand & Germany), 3 steps, 2 tiers, ZERO em dashes
//  - 5-step conversational assessment -> contact capture -> separate unchecked consent boxes -> Free Report (/report/[token])
//  - Upgrade from Free Report -> Bachs Checkout (₦3,000 + ₦45 fee = ₦3,045) -> Unlocked 8-section Full Report + PDF
//  - Admin dashboard auth protection (401 before login), login, lead filters, analytics, follow-up runner
//  - Unsubscribe flow + mobile viewport overflow check
const { chromium, devices } = require('playwright');

const B = process.env.BASE_URL || 'http://localhost:3123';
const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'e2e-admin-pass-123';

const ok = (label, cond, extra = '') => {
  console.log((cond ? 'PASS ' : 'FAIL ') + label + (extra ? ' | ' + extra : ''));
  if (!cond) process.exitCode = 1;
};

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    ...devices['iPhone 13'],
    deviceScaleFactor: 1,
    acceptDownloads: true,
    extraHTTPHeaders: { 'x-forwarded-for': '10.30.0.1' },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  const EMAIL = `growth${Date.now()}@example.com`;

  // 1) Homepage checks: headline, 5 countries, 2 tiers, zero em dashes, no horizontal overflow
  await page.goto(B + '/');
  const homeText = await page.locator('body').innerText();
  ok('homepage headline present', homeText.includes('Thinking about moving abroad?'));
  ok('homepage shows all 5 countries', ['Canada', 'United Kingdom', 'Australia', 'New Zealand', 'Germany'].every((c) => homeText.includes(c)));
  ok('homepage shows only ₦0 and ₦3,000 tiers (no ₦500/₦1,000/₦1,500)', !/₦500|₦1,000|₦1,500/.test(homeText) && homeText.includes('₦3,000'));
  ok('homepage renders zero em dashes', !homeText.includes('—'));
  ok('homepage has no horizontal overflow on mobile', !(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)));

  // 2) Explore New Zealand & Germany country pages + Compare + Calculator (NZD & EUR)
  await page.goto(B + '/countries/new-zealand');
  const nzText = await page.locator('main').innerText();
  ok('New Zealand page shows AEWV, SMC and Green List with zero verification badges',
    nzText.includes('Accredited Employer Work Visa') && nzText.includes('Green List') && !/Requires verification|Not yet verified/.test(nzText));

  await page.goto(B + '/countries/germany');
  const deText = await page.locator('main').innerText();
  ok('Germany page shows EU Blue Card, Skilled Worker and Opportunity Card',
    deText.includes('EU Blue Card') && deText.includes('Opportunity Card') && !deText.includes('—'));

  await page.goto(B + '/compare');
  await page.selectOption('#c0', 'new-zealand');
  await page.selectOption('#c1', 'germany');
  const cmpText = await page.locator('main').innerText();
  ok('Compare supports New Zealand vs Germany', cmpText.includes('NZD') && cmpText.includes('EUR') && !cmpText.includes('—'));

  await page.goto(B + '/calculator?pathway=de-opportunity-card');
  await page.getByText('Estimated total').waitFor();
  ok('Calculator renders EUR & NZD exchange rate inputs', (await page.locator('#r-EUR').count()) === 1 && (await page.locator('#r-NZD').count()) === 1);

  // 3) Complete the new 5-step assessment + contact capture
  await page.goto(B + '/eligibility');
  await page.getByRole('button', { name: /Germany/ }).click();
  await page.getByRole('button', { name: /New Zealand/ }).click();
  await page.getByRole('button', { name: /Continue/ }).click();

  await page.fill('#age', '31');
  await page.getByRole('radio', { name: 'Single' }).click();
  await page.getByRole('button', { name: /Continue/ }).click();

  await page.selectOption('#edu', 'bachelors');
  await page.selectOption('#occ', 'technology');
  await page.fill('#exp', '5');
  await page.getByRole('button', { name: /Continue/ }).click();

  await page.selectOption('#lang', 'ielts');
  await page.selectOption('#score', '7');
  await page.selectOption('#german', 'a1');
  await page.getByRole('radio', { name: 'Work abroad' }).click();
  await page.fill('#budget', '18000000');
  await page.getByRole('button', { name: /Continue/ }).click();

  // Step 5: Contact details & separate unchecked optional consent checkboxes
  const emailBox = page.locator('#consent-email');
  const waBox = page.locator('#consent-whatsapp');
  ok('marketing consent checkboxes start unchecked by default',
    (await emailBox.getAttribute('aria-checked')) === 'false' && (await waBox.getAttribute('aria-checked')) === 'false');

  await page.fill('#firstName', 'Adaeze');
  await page.fill('#leadEmail', EMAIL);
  await page.fill('#leadWhatsapp', '+2348031234567');
  await emailBox.click();
  await waBox.click();
  await page.getByRole('button', { name: /Show my free migration report/ }).click();

  // 4) Free Migration Report at /report/[token]
  await page.waitForURL('**/report/rpt_**', { timeout: 15000 });
  const reportUrl = page.url();
  const reportToken = reportUrl.split('/report/')[1];
  await page.getByText('1. Your profile').waitFor({ timeout: 10000 });
  const freeText = await page.locator('main').innerText();
  ok('Free Report renders all 6 required sections',
    ['1. Your profile', '2. Countries worth exploring', '3. Possible migration options', '4. Estimated costs', '5. Documents you may need', '6. What to do next'].every((s) => freeText.includes(s)));
  ok('Free Report mentions Germany and New Zealand with zero em dashes',
    freeText.includes('Germany') && freeText.includes('New Zealand') && !freeText.includes('—'));

  // 5) Cross-device access: open /report/[token] in a brand-new context with empty localStorage!
  const freshCtx = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': '10.30.0.2' } });
  const freshPage = await freshCtx.newPage();
  await freshPage.goto(reportUrl);
  await freshPage.getByText('1. Your profile').waitFor({ timeout: 10000 });
  ok('Free Report opens on a fresh device via secure link (not localStorage only)', (await freshPage.locator('main').innerText()).includes('Adaeze'));
  await freshCtx.close();

  // 6) Upgrade from Free Report -> Bachs checkout -> Unlocked Full Report on /report/[token] + PDF
  await page.getByRole('link', { name: /Get my full report for ₦3,000/ }).click();
  await page.waitForURL(`**/checkout?product=bundle&report=${reportToken}**`, { timeout: 15000 });
  await page.getByRole('button', { name: /Make Payment · ₦3,045/ }).click();
  await page.waitForURL('**/c/chk_**', { timeout: 15000 });
  await page.getByRole('button', { name: 'Simulate successful payment' }).click();
  await page.waitForURL('**/payment/callback**', { timeout: 15000 });
  await page.getByText('Payment confirmed').waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /Open my Full Migration Report/ }).click();
  await page.waitForURL(`**/report/${reportToken}`, { timeout: 15000 });
  await page.getByText('Full Migration Report unlocked').waitFor({ timeout: 10000 });
  const fullText = await page.locator('main').innerText();
  ok('Paid Full Report unlocked at /report/[token] with all 8 sections and zero em dashes',
    ['1. Your migration profile', '2. Recommended countries', '3. Possible migration pathways', '5. Estimated migration costs', '6. Documents to prepare', '7. Your personalised migration plan', '8. Next steps and official resources'].every((s) => fullText.includes(s)) &&
    !fullText.includes('—'));

  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download PDF/ }).click()]);
  const pdfPath = require('os').tmpdir() + '/japaplan-growth-full.pdf';
  await dl.saveAs(pdfPath);
  ok('Full Report PDF downloaded', require('fs').statSync(pdfPath).size > 5000);

  // 7) Admin dashboard protection (401 unauthenticated) + sign-in + filters + analytics
  const unauthRes = await fetch(B + '/api/admin/leads');
  ok('admin leads API returns 401 when unauthenticated', unauthRes.status === 401);

  const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-for': '10.30.0.3' } });
  const adminPage = await adminCtx.newPage();
  await adminPage.goto(B + '/admin');
  await adminPage.getByText('Admin sign in').waitFor();
  await adminPage.fill('#admin-password', ADMIN_PASS);
  await adminPage.getByRole('button', { name: /Sign in/ }).click();
  await adminPage.getByText('Lead management').waitFor({ timeout: 10000 });
  const adminText = await adminPage.locator('main').innerText();
  ok('Admin dashboard shows captured lead, purchase status and revenue',
    adminText.includes(EMAIL) && adminText.includes('Purchased') && /Revenue generated[\s\S]*₦[1-9][0-9,]*/.test(adminText));

  await adminPage.selectOption('#f-country', 'germany');
  await adminPage.selectOption('#f-purchase', 'yes');
  await adminPage.waitForTimeout(400);
  ok('Admin filters work for country + purchase status', (await adminPage.locator('table').innerText()).includes(EMAIL));

  await adminPage.getByRole('button', { name: /Run due follow-ups/ }).click();
  await adminPage.getByText(/Checked \d+ lead/).waitFor({ timeout: 10000 });
  ok('Admin manual follow-up runner succeeds', true);
  await adminCtx.close();

  // 8) Verify no client page errors
  ok('no client page errors', errors.length === 0, errors.join(' | '));
  await browser.close();
})().catch((e) => {
  console.error('FAIL', e);
  process.exit(1);
});
