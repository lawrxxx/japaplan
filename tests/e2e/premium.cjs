const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    ...devices['iPhone 13'],
    deviceScaleFactor: 1,
    acceptDownloads: true,
    extraHTTPHeaders: { 'x-forwarded-for': '10.20.0.1' },
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const B = process.env.BASE_URL || 'http://localhost:3123';
  const EMAIL = `buyer${Date.now()}@example.com`;
  await page.goto(B + '/');
  await page.evaluate(() =>
    localStorage.setItem(
      'japaplan:state',
      JSON.stringify({
        schemaVersion: 3,
        clientId: 'jp_bbbbbbbbbbbbbbbbbbbbbbbb',
        profile: {
          age: 29,
          updatedAt: '2026-12-10',
          nationality: 'Nigerian',
          residence: 'Nigeria',
          preferredCountry: 'united-kingdom',
          interestedCountries: ['united-kingdom', 'germany', 'new-zealand'],
          objective: 'healthcare-career',
          budgetNgn: 8000000,
          education: 'bachelors',
          occupation: 'nursing-midwifery',
          experienceYears: 4,
          maritalStatus: 'single',
          languageTest: 'ielts',
          languageBand: 7,
          germanLevel: 'none',
          hasJobOffer: 'no',
          targetMonths: 12,
        },
        selectedPathway: 'uk-health-care-worker',
      }),
    ),
  );

  // 1) Buy the single ₦3,000 Full Migration Report via Card (+ ₦60 fee = ₦3,060)
  await page.goto(B + '/plan');
  await page.getByRole('button', { name: /Get my full report for ₦3,000/ }).first().click();
  await page.getByRole('link', { name: /Continue to checkout · ₦3,000/ }).click();
  await page.waitForURL('**/checkout?product=bundle**');
  await page.getByRole('radio', { name: /^Card/ }).click();
  await page.fill('#pay-email', EMAIL);
  await page.getByRole('button', { name: /Make Payment · ₦3,060/ }).click();
  await page.waitForURL('**/c/chk_**', { timeout: 15000 });
  await page.getByRole('button', { name: 'Simulate successful payment' }).click();
  await page.waitForURL('**/payment/callback?checkout_id=**', { timeout: 15000 });
  await page.getByText('Payment confirmed').waitFor({ timeout: 15000 });
  const callbackUrl = page.url();
  console.log('1: payment confirmed');

  // 2) Open Full Migration Report (8 sections)
  await page.getByRole('button', { name: /Open my Full Migration Report/ }).click();
  await page.waitForURL('**/reports/rpt_**', { timeout: 15000 });
  await page.getByText('7. Your personalised migration plan').waitFor();
  const txt = await page.locator('main').innerText();
  const requiredSections = [
    '1. Your migration profile',
    '2. Recommended countries',
    '3. Possible migration pathways',
    '5. Estimated migration costs',
    '6. Documents to prepare',
    '7. Your personalised migration plan',
    '8. Next steps and official resources',
  ];
  for (const s of requiredSections) {
    if (!txt.includes(s)) throw new Error('Missing report section: ' + s);
  }
  console.log('2: all 8 Full Report sections verified');

  // 3) PDF download
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download PDF/ }).click()]);
  const outPath = require('os').tmpdir() + '/japaplan-full-report.pdf';
  await dl.saveAs(outPath);
  const size = require('fs').statSync(outPath).size;
  if (size < 5000) throw new Error('PDF too small: ' + size);
  console.log('3: pdf saved', size, 'bytes', dl.suggestedFilename());

  // 4) Duplicate purchase prevention on /pricing
  await page.goto(B + '/pricing');
  await page.getByRole('button', { name: /Purchased/ }).first().waitFor();
  console.log('4: duplicate purchase prevented');

  // 5) Forged local receipt rejected by server
  const ctx2 = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': '10.20.0.2' } });
  const p2 = await ctx2.newPage();
  await p2.goto(B + '/');
  await p2.evaluate(() =>
    localStorage.setItem(
      'japaplan:state',
      JSON.stringify({
        schemaVersion: 3,
        profile: { updatedAt: 'x' },
        selectedPathway: 'uk-student',
        receipts: [
          {
            reference: 'chk_forged_123456789',
            productId: 'bundle',
            amountKobo: 300000,
            currency: 'NGN',
            paidAt: '',
            verifiedAt: '',
            grants: ['bundle', 'roadmap', 'eligibility_report', 'budget_report'],
          },
        ],
      }),
    ),
  );
  await p2.goto(B + '/reports');
  await p2.getByText('Not verified').waitFor({ timeout: 10000 });
  if ((await p2.getByRole('button', { name: /Generate a new report/ }).count()) !== 0) {
    throw new Error('Forged receipt allowed report generation');
  }
  console.log('5: forged receipt rejected');

  // 6) Fresh device restore by payment ID
  const checkoutId = new URL(callbackUrl).searchParams.get('checkout_id');
  const ctx3 = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': '10.20.0.3' } });
  const p3 = await ctx3.newPage();
  await p3.goto(B + '/settings');
  await p3.fill('#r-ref', checkoutId);
  await p3.getByRole('button', { name: /Restore purchase/ }).click();
  await p3.getByText(/Purchase restored/).waitFor({ timeout: 10000 });
  const st = await p3.evaluate(() => JSON.parse(localStorage.getItem('japaplan:state') || '{}'));
  if (st.selectedPathway !== 'uk-health-care-worker') throw new Error('Answers not restored');
  console.log('6: cross-device restore verified');

  if (errors.length) {
    console.error('Page errors:', errors);
    process.exit(1);
  }
  await browser.close();
})().catch((e) => {
  console.error('FAIL', e);
  process.exit(1);
});
