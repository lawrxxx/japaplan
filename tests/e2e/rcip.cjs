// Rural Community Immigration Program journey: discovery → landing page → community directory →
// eligibility (RCIP questions) → result → roadmap (11 stages) → calculator → compare → bundle purchase → report + PDF.
const { chromium, devices } = require('playwright');
const assert = (ok, msg) => { if (!ok) { console.error('FAIL:', msg); process.exitCode = 1; } else console.log('ok:', msg); };

(async () => {
  const browser = await chromium.launch();
  const B = process.env.BASE_URL || 'http://localhost:3123';
  const SHOTS = process.env.SHOTS;
  for (const [label, opts] of [['mobile', { ...devices['iPhone 13'], deviceScaleFactor: 1 }], ['desktop', { viewport: { width: 1280, height: 900 } }]]) {
    const ctx = await browser.newContext({ ...opts, acceptDownloads: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const shot = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${label}-${n}.png`, fullPage: true }); };
    console.log(`--- ${label} ---`);

    // discovery: home banner and Canada page
    await page.goto(B + '/');
    assert(await page.getByText('Build your future in rural Canada').count() > 0, 'home shows the RCIP banner');
    await page.goto(B + '/countries/canada');
    assert(await page.getByText('Rural Community Immigration Program (RCIP)').count() > 0, 'Canada page lists the RCIP');
    await page.goto(B + '/rcip');
    await page.waitForURL('**/countries/canada/canada-rcip');

    // landing page content
    const main = () => page.locator('main').innerText();
    let txt = await main();
    assert(txt.includes('Build your future in rural Canada.'), 'landing heading');
    assert(txt.includes('Not an automatic visa route'), 'not-automatic warning');
    assert(txt.includes('Historical notice') && txt.includes('January') && txt.includes('2027'), 'transition notice with pilot closing date');
    for (const r of ['Job offer from a designated employer', 'Community recommendation certificate', 'Recent related work experience', 'Approved English or French test', 'Education', 'Settlement funds, where required']) assert(txt.includes(r), `requirement: ${r}`);
    assert(txt.includes('1,560 hours'), 'experience hours from the brief');
    assert(!/CLB \d|IELTS \d/.test(txt.split('Participating communities')[0]), 'no invented language minimum in requirements');
    assert(txt.includes('No verified designated employers or vacancies yet'), 'no invented employers');
    assert(txt.includes('Showing 14 of 14 communities'), 'directory lists 14 communities');
    assert((await page.getByText('Expected participant — not yet confirmed').count()) === 14, 'every community labelled expected');
    await shot('01-landing');

    // directory search + filters
    await page.fill('#com-q', 'thunder');
    await page.getByText('Showing 1 of 14 communities').waitFor();
    await page.fill('#com-q', '');
    await page.selectOption('#com-prov', 'Ontario');
    assert((await page.getByText('Showing 5 of 14 communities').count()) === 1, 'province filter (Ontario = 5)');
    assert(await page.locator('#com-sector').isDisabled(), 'sector filter disabled without verified data');
    await page.selectOption('#com-prov', 'Manitoba');
    await page.getByRole('button', { name: 'Set as my preferred community' }).nth(2).click(); // Brandon
    assert((await page.getByText('Your preferred community').count()) === 1, 'preferred community saved');

    // eligibility with RCIP focus
    await page.getByRole('link', { name: 'Check my eligibility' }).first().click();
    await page.waitForURL('**/eligibility?**pathway=canada-rcip**');
    await page.fill('#age', '31');
    await page.selectOption('#ms', 'married');
    await page.getByRole('button', { name: /Continue/ }).click();
    await page.selectOption('#edu', 'bachelors');
    await page.getByRole('radio', { name: /Skilled trades/ }).click();
    await page.fill('#exp', '5');
    await page.getByRole('button', { name: /Continue/ }).click();
    await page.selectOption('#lt', 'ielts');
    await page.getByRole('radio', { name: /6\.0/ }).first().click();
    await page.getByRole('button', { name: /Continue/ }).click();
    await page.getByRole('radio', { name: 'Permanent residence' }).click();
    await page.fill('#budget', '12000000');
    await page.selectOption('#job', 'yes');
    assert(await page.locator('#rcip-des').isVisible(), 'RCIP questions open when focused on RCIP');
    assert((await page.locator('#rcip-com').inputValue()) === 'brandon', 'preferred community carried into the checker');
    await page.selectOption('#rcip-des', 'unsure');
    await page.selectOption('#rcip-rec', 'no');
    await page.selectOption('#rcip-exp', 'yes');
    await page.selectOption('#rcip-eca', 'no');
    await page.fill('#rcip-funds', '6000000');
    await shot('02-questions');
    await page.getByRole('button', { name: /See my result/ }).click();
    await page.getByText('Your preliminary results').waitFor();
    const first = page.locator('details').first();
    const firstTxt = await first.innerText();
    assert(firstTxt.includes('Rural Community Immigration Program'), 'RCIP result shown first');
    assert(firstTxt.includes('Requirements still outstanding'), 'verdict: requirements still outstanding');
    assert(/why you got this result/i.test(firstTxt), 'verdict explained');
    assert(!/Strong match|Not eligible yet/.test(firstTxt.split('\n')[0] + firstTxt.split('\n')[1]), 'no eligible/ineligible label on RCIP');
    await shot('03-result');
    await first.getByRole('button', { name: 'Choose this pathway' }).click();
    await page.waitForURL('**/plan');
    assert((await page.locator('#pw').inputValue()) === 'canada-rcip', 'plan uses RCIP');
    txt = await main();
    assert(txt.includes('11 stages'), 'plan preview mentions 11 stages');

    // roadmap
    await page.goto(B + '/roadmap');
    await page.getByText('Your next step').waitFor();
    txt = await main();
    assert(/Stage 1 of 11: Understand the program/.test(txt), 'roadmap next step is stage 1 of 11');
    for (const s of ['Identify suitable participating communities', 'Research designated employers', 'Obtain community recommendation', 'Prepare for relocation and settlement']) assert(txt.includes(s), `stage: ${s}`);
    assert((await page.locator('a', { hasText: 'RCIP eligibility (IRCC)' }).count()) > 0, 'official resources beside tasks');
    const before = (txt.match(/(\d+) of (\d+) tasks complete/) || [])[1];
    await page.getByRole('button', { name: /Mark as done/ }).click();
    await page.getByText(/1 of \d+ tasks complete/).waitFor();
    console.log('   tasks complete before/after:', before, '→ 1');
    await page.reload();
    assert((await page.getByText(/1 of \d+ tasks complete/).count()) === 1, 'completed task persists after reload');
    await shot('04-roadmap');

    // calculator
    await page.goto(B + '/calculator');
    await page.getByText('Estimated total').waitFor();
    assert((await page.locator('#pw').inputValue()) === 'canada-rcip', 'calculator uses RCIP');
    txt = await main();
    assert(txt.includes('Amount not verified — enter it from the official page'), 'unverified official fees flagged');
    assert(/4 official amounts are not verified/.test(txt), 'unverified total warning (3 fees + funds)');
    assert(txt.includes('Money you hold, not spend'), 'proof of funds shown separately');
    assert(/CAD ₦[\d,]+/.test(txt) && txt.includes('10 Dec 2026'), 'exchange rate and date visible');
    await page.fill('#o-ca-rcip-processing', '1000000');
    await page.locator('#o-ca-rcip-processing').blur();
    await page.getByText('Official fee (entered by you)').waitFor();
    await page.fill('#o-official-proof-of-funds', '15000000');
    await page.locator('#o-official-proof-of-funds').blur();
    await page.getByText(/2 official amounts are not verified/).waitFor();
    txt = await page.locator('aside').innerText();
    assert(/\+ Proof of funds to hold\s+₦15,000,000/.test(txt), 'held funds total from user entry');
    await shot('05-calculator');

    // compare
    await page.goto(B + '/compare');
    assert((await page.getByText('Rural / community-based PR route').count()) === 1, 'compare row present');

    assert(errors.length === 0, `no console errors (${errors.join(' | ')})`);

    if (label === 'mobile') {
      // premium: buy the bundle, generate the report, download the PDF
      await page.goto(B + '/plan');
      await page.getByRole('button', { name: /Unlock complete plan/ }).first().click();
      await page.getByRole('link', { name: /Choose how to pay · ₦3,000/ }).click();
      await page.getByRole('radio', { name: /^Card/ }).click();
      await page.fill('#pay-email', `rcip${Date.now()}@example.com`);
      await page.getByRole('button', { name: /Make Payment · ₦3,060/ }).click();
      await page.waitForURL('**/c/chk_**', { timeout: 15000 });
      await page.getByRole('button', { name: 'Simulate successful payment' }).click();
      await page.waitForURL('**/payment/callback?checkout_id=**', { timeout: 15000 });
      await page.getByText('Payment confirmed').waitFor({ timeout: 15000 });
      await page.getByRole('button', { name: 'Open my report' }).click();
      await page.waitForURL('**/reports/rpt_**', { timeout: 15000 });
      await page.getByText('Requirement gap analysis').waitFor();
      txt = await main();
      for (const s of ['Rural Community Immigration Program: your assessment', 'Requirements still outstanding', 'Requirement gap analysis', 'Community selection report', 'Migration cost breakdown', 'Personalised roadmap', 'Obtain community recommendation']) assert(txt.includes(s), `report: ${s}`);
      assert(txt.indexOf('Brandon, Manitoba') < txt.indexOf('Steinbach, Manitoba') || txt.indexOf('Brandon, Manitoba') < txt.indexOf('Altona'), 'preferred community first');
      assert(txt.includes('amount not verified — counted as ₦0'), 'report flags unverified amounts');
      await shot('06-report');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download PDF/ }).click()]);
      const path = require('os').tmpdir() + '/japaplan-rcip.pdf';
      await dl.saveAs(path);
      assert(require('fs').statSync(path).size > 5000, 'PDF downloaded');
      await page.goto(B + '/roadmap');
      assert((await page.getByText('For you').count()) > 0, 'personal RCIP tasks appear in roadmap after purchase');
      assert(errors.length === 0, `no console errors after purchase (${errors.join(' | ')})`);
    }
    await ctx.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
