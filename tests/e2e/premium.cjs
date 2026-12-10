const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const B = process.env.BASE_URL || 'http://localhost:3123';
  const EMAIL = `buyer${Date.now()}@example.com`;
  await page.goto(B + '/');
  await page.evaluate(() => localStorage.setItem('japaplan:state', JSON.stringify({schemaVersion:2, clientId:'jp_bbbbbbbbbbbbbbbbbbbbbbbb', profile:{age:29, updatedAt:'2026-12-10', nationality:'Nigerian', residence:'Nigeria', preferredCountry:'united-kingdom', objective:'healthcare-career', budgetNgn: 8000000, education:'bachelors', occupation:'nursing-midwifery', experienceYears:4, maritalStatus:'single', languageTest:'ielts', languageBand:7, hasJobOffer:'no', targetMonths: 12}, selectedPathway:'uk-health-care-worker'})));

  // 1) buy an individual report first (eligibility, ₦1,000)
  await page.goto(B + '/plan');
  await page.getByText('Detailed eligibility report').first().waitFor();
  const eligCard = page.locator('div.rounded-2xl', { hasText: 'Detailed eligibility report' }).last();
  await eligCard.getByRole('button', { name: /Unlock for ₦1,000/ }).click();
  await page.getByRole('link', { name: /Choose how to pay · ₦1,000/ }).click();
  await page.waitForURL('**/checkout?product=eligibility_report');
  await page.getByRole('radio', { name: /^Card/ }).click();
  await page.fill('#pay-email', EMAIL);
  await page.getByRole('button', { name: /Make Payment · ₦1,000/ }).click();
  await page.waitForURL('**/payment/callback**');
  await page.getByText('Payment confirmed').waitFor({ timeout: 15000 });
  console.log('1:', (await page.locator('main').innerText()).slice(0, 90).replace(/\n/g, ' | '));
  await Promise.resolve();

  // 2) bundle should now be discounted to ₦2,000
  await page.goto(B + '/plan');
  await page.getByText(/Unlocked/).first().waitFor();
  const bundleBtn = page.getByRole('button', { name: /Unlock for ₦2,000/ });
  console.log('2: discounted bundle button visible:', await bundleBtn.count());
  await bundleBtn.first().click();
  await page.getByRole('link', { name: /Choose how to pay · ₦2,000/ }).click();
  await page.getByRole('radio', { name: /^Bank Transfer/ }).click();
  await page.getByRole('button', { name: /Make Payment · ₦2,000/ }).click();
  await page.waitForURL('**/payment/callback**');
  await page.getByText('Payment confirmed').waitFor({ timeout: 15000 });
  const callbackUrl = page.url();
  console.log('2b:', (await page.locator('main').innerText()).slice(0, 90).replace(/\n/g, ' | '));

  // 3) open report
  await page.getByRole('button', { name: 'Open my report' }).click();
  await page.waitForURL('**/reports/rpt_**', { timeout: 15000 });
  await page.getByText('Personalised roadmap').waitFor();
  await Promise.resolve();
  const txt = await page.locator('main').innerText();
  console.log('3: sections:', ['Eligibility assessment', 'Migration cost breakdown', 'Personalised roadmap', 'Document preparation checklist', 'Official references'].map(s => s + '=' + txt.includes(s)).join(', '));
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
  const ctx2 = await browser.newContext();
  const p2 = await ctx2.newPage();
  await p2.goto(B + '/');
  await p2.evaluate(() => localStorage.setItem('japaplan:state', JSON.stringify({schemaVersion:2, profile:{updatedAt:'x'}, selectedPathway:'uk-student', receipts:[{reference:'jp_forged_123456789', productId:'bundle', amountKobo:300000, currency:'NGN', paidAt:'', verifiedAt:'', grants:['bundle','roadmap','eligibility_report','budget_report']}]})));
  await p2.goto(B + '/reports');
  await p2.getByText('Not verified').waitFor({ timeout: 10000 });
  console.log('6: forged receipt shows Not verified; generate button count:', await p2.getByRole('button', { name: /Generate a new report/ }).count());

  // 7) a fresh device: email lookup gives only masked hints; the reference restores purchases + answers
  const ref = new URL(callbackUrl).searchParams.get('reference') || new URL(callbackUrl).searchParams.get('trxref');
  const ctx3 = await browser.newContext();
  const p3 = await ctx3.newPage();
  await p3.goto(B + '/settings');
  await p3.getByText(/Can.t find your reference/).click();
  await p3.fill('#r-email', EMAIL);
  await p3.getByRole('button', { name: /Look up/ }).click();
  await p3.getByText(/ending/).first().waitFor({ timeout: 10000 });
  const unlockedByEmail = await p3.evaluate(() => (JSON.parse(localStorage.getItem('japaplan:state') || '{}').receipts || []).length);
  console.log('7a: hints shown, receipts stored from email alone:', unlockedByEmail);
  await p3.fill('#r-ref', ref);
  await p3.getByRole('button', { name: /Restore purchase/ }).click();
  await p3.getByText(/Purchase restored/).waitFor({ timeout: 10000 });
  console.log('7b:', await p3.getByText(/Purchase restored/).innerText());
  const st = await p3.evaluate(() => JSON.parse(localStorage.getItem('japaplan:state') || '{}'));
  console.log('7c: answers restored:', st.selectedPathway, st.profile && st.profile.occupation);

  // 7d) checkout on the fresh device with the same email (no reference) must not unlock or double-charge silently
  const ctx4 = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 });
  const p4 = await ctx4.newPage();
  const r4 = await p4.goto(B + '/');
  const res = await p4.evaluate(async (email) => (await fetch('/api/payments/initialize', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ productId: 'roadmap', method: 'card', email, clientId: 'jp_cccccccccccccccccccccccc', ownedReferences: [] }) })).json().then(b => b), EMAIL);
  console.log('7d: re-buy with known email ->', JSON.stringify(res).slice(0, 160), 'status ok page', !!r4);

  // 8) abandoned payment: initialise, then come back without paying
  await page.goto(B + '/pricing');
  console.log('errors:', errors);
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
