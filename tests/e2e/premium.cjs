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
        schemaVersion: 2,
        clientId: 'jp_bbbbbbbbbbbbbbbbbbbbbbbb',
        profile: {
          age: 29,
          updatedAt: '2026-12-10',
          nationality: 'Nigerian',
          residence: 'Nigeria',
          preferredCountry: 'united-kingdom',
          objective: 'healthcare-career',
          budgetNgn: 8000000,
          education: 'bachelors',
          occupation: 'nursing-midwifery',
          experienceYears: 4,
          maritalStatus: 'single',
          languageTest: 'ielts',
          languageBand: 7,
          hasJobOffer: 'no',
          targetMonths: 12,
        },
        selectedPathway: 'uk-health-care-worker',
      }),
    ),
  );

  // 1) buy an individual report first (eligibility, ₦1,000 + ₦20 card fee = ₦1,020)
  await page.goto(B + '/plan');
  await page.getByText('Detailed eligibility report').first().waitFor();
  const eligCard = page.locator('div.rounded-2xl', { hasText: 'Detailed eligibility report' }).last();
  await eligCard.getByRole('button', { name: /Unlock for ₦1,000/ }).click();
  await page.getByRole('link', { name: /Choose how to pay · ₦1,000/ }).click();
  await page.waitForURL('**/checkout?product=eligibility_report');
  await page.getByRole('radio', { name: /^Card/ }).click();
  await page.fill('#pay-email', EMAIL);
  await page.getByRole('button', { name: /Make Payment · ₦1,020/ }).click();
  await page.waitForURL('**/c/chk_**', { timeout: 15000 });
  await page.getByRole('button', { name: 'Simulate successful payment' }).click();
  await page.waitForURL('**/payment/callback?checkout_id=**', { timeout: 15000 });
  await page.getByText('Payment confirmed').waitFor({ timeout: 15000 });
  console.log('1:', (await page.locator('main').innerText()).slice(0, 90).replace(/\n/g, ' | '));

  // 2) bundle should now be discounted to ₦2,000 (+ ₦40 card fee = ₦2,040)
  await page.goto(B + '/plan');
  await page.getByText(/Unlocked/).first().waitFor();
  const bundleBtn = page.getByRole('button', { name: /Unlock for ₦2,000/ });
  console.log('2: discounted bundle button visible:', await bundleBtn.count());
  await bundleBtn.first().click();
  await page.getByRole('link', { name: /Choose how to pay · ₦2,000/ }).click();
  await page.getByRole('radio', { name: /^Card/ }).click();
  await page.getByRole('button', { name: /Make Payment · ₦2,040/ }).click();
  await page.waitForURL('**/c/chk_**', { timeout: 15000 });
  await page.getByRole('button', { name: 'Simulate successful payment' }).click();
  await page.waitForURL('**/payment/callback?checkout_id=**', { timeout: 15000 });
  await page.getByText('Payment confirmed').waitFor({ timeout: 15000 });
  const callbackUrl = page.url();
  console.log('2b:', (await page.locator('main').innerText()).slice(0, 90).replace(/\n/g, ' | '));

  // 3) open report
  await page.getByRole('button', { name: 'Open my report' }).click();
  await page.waitForURL('**/reports/rpt_**', { timeout: 15000 });
  await page.getByText('Personalised roadmap').waitFor();
  const txt = await page.locator('main').innerText();
  console.log(
    '3: sections:',
    ['Eligibility assessment', 'Migration cost breakdown', 'Personalised roadmap', 'Document preparation checklist', 'Official references']
      .map((s) => s + '=' + txt.includes(s))
      .join(', '),
  );
  console.log('3: points shown:', /Indicative points/.test(txt));

  // 4) PDF download
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download PDF/ }).click()]);
  const path = require('os').tmpdir() + '/japaplan-report.pdf';
  await dl.saveAs(path);
  console.log('4: pdf saved', require('fs').statSync(path).size, 'bytes', dl.suggestedFilename());

  // 5) duplicate purchase prevention: try bundle again → already owned (button shows Purchased)
  await page.goto(B + '/pricing');
  await page.getByRole('button', { name: /Purchased/ }).first().waitFor();
  console.log('5: purchased buttons on pricing:', await page.getByRole('button', { name: /Purchased/ }).count());

  // 6) local flag tampering: forge a receipt → server must not unlock
  const ctx2 = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': '10.20.0.2' } });
  const p2 = await ctx2.newPage();
  await p2.goto(B + '/');
  await p2.evaluate(() =>
    localStorage.setItem(
      'japaplan:state',
      JSON.stringify({
        schemaVersion: 2,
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
  console.log('6: forged receipt shows Not verified; generate button count:', await p2.getByRole('button', { name: /Generate a new report/ }).count());

  // 7) fresh device: restore purchases + saved plan answers using payment ID (checkout_id)
  const checkoutId = new URL(callbackUrl).searchParams.get('checkout_id');
  const ctx3 = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': '10.20.0.3' } });
  const p3 = await ctx3.newPage();
  await p3.goto(B + '/settings');
  await p3.fill('#r-ref', checkoutId);
  await p3.getByRole('button', { name: /Restore purchase/ }).click();
  await p3.getByText(/Purchase restored/).waitFor({ timeout: 10000 });
  console.log('7b:', await p3.getByText(/Purchase restored/).innerText());
  const st = await p3.evaluate(() => JSON.parse(localStorage.getItem('japaplan:state') || '{}'));
  console.log('7c: answers restored:', st.selectedPathway, st.profile && st.profile.occupation);

  await page.goto(B + '/pricing');
  console.log('errors:', errors);
  if (errors.length) process.exit(1);
  await browser.close();
})().catch((e) => {
  console.error('FAIL', e);
  process.exit(1);
});
