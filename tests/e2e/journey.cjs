const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'] , deviceScaleFactor: 1});
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  const B = process.env.BASE_URL || 'http://localhost:3123';
  const shot = () => Promise.resolve();

  await page.goto(B + '/'); await shot('01-home');
  await page.getByRole('link', { name: 'Start planning' }).first().click();
  await page.waitForURL('**/eligibility');
  await page.fill('#age', '29');
  await page.selectOption('#ms', 'single');
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.selectOption('#edu', 'bachelors');
  await page.getByRole('radio', { name: /Nursing/ }).click();
  await page.fill('#exp', '4');
  await page.getByRole('button', { name: /Continue/ }).click();
  // step persistence: reload on step 3 and come back to the same step
  await page.reload();
  await page.locator('#lt').waitFor();
  console.log('step persisted after reload:', await page.locator('text=/Step 3 of 5/').count() === 1);
  // why-we-ask is available
  await page.getByText('Why we ask').first().click();
  console.log('why-we-ask:', (await page.locator('details[open] p').first().innerText()).slice(0, 50));
  await page.selectOption('#lt', 'ielts');
  await page.getByRole('radio', { name: /7\.0 to 7\.5/ }).click();
  await page.getByRole('button', { name: /Continue/ }).click();
  await page.getByRole('radio', { name: 'United Kingdom' }).click();
  await page.getByRole('radio', { name: 'Healthcare career' }).click();
  // glossary term opens a plain-language explanation
  await page.getByRole('button', { name: /proof of funds: what does this mean/ }).click();
  await page.getByRole('dialog').getByText(/Bank evidence/).waitFor();
  console.log('glossary term dialog ok');
  await page.keyboard.press('Escape');
  await page.fill('#budget', '8000000');
  await page.selectOption('#job', 'no');
  await shot('02-goals');
  await page.getByRole('button', { name: /See my result/ }).click();
  await page.getByText('Your preliminary results').waitFor();
  console.log('preliminary disclaimer:', await page.getByText('not a legal eligibility decision').count());
  console.log('result sections:', ['Appears to be met', 'Documents you will likely need', 'Why this pathway may suit you'].map(t => t + '=' + 0).length && await Promise.all(['Why this pathway may suit you', 'Documents you will likely need'].map(async t => t + '=' + await page.getByText(t).first().isVisible())));
  await shot('03-result');
  const levels = await page.locator('text=/Strong match|Possible match|Needs work|Not eligible yet/').allInnerTexts();
  console.log('levels', levels);
  await page.getByRole('button', { name: 'Choose this pathway' }).first().click();
  await page.waitForURL('**/plan');
  await page.getByText(/Your personalised migration plan is ready/).waitFor();
  await shot('04-plan');
  // open paywall dialog
  await page.getByRole('button', { name: 'Unlock complete plan' }).click();
  await page.getByText('One payment. No subscriptions.').first().waitFor();
  console.log('paywall dialog opened');
  await page.keyboard.press('Escape');

  await page.goto(B + '/calculator');
  await page.getByText('Estimated total').waitFor();
  const total1 = await page.locator('text=Total you need access to').locator('..').innerText();
  await page.fill('#o-est-language-test', '500000'); await page.locator('#o-est-language-test').blur();
  const total2 = await page.locator('text=Total you need access to').locator('..').innerText();
  console.log('calc', total1.replace(/\n/g,' '), '->', total2.replace(/\n/g,' '));
  // official fee is editable and flagged
  const feeInput = page.locator('[id^="o-uk-"]').first();
  await feeInput.fill('1000'); await feeInput.blur();
  console.log('official fee edited flag:', await page.getByText('Official fee (edited by you)').count());
  await page.getByRole('button', { name: 'Use the official figure' }).click();
  console.log('estimate banner:', await page.getByText('This is an estimate, not a final bill.').count());
  await page.getByRole('button', { name: /Save this calculation/ }).click();
  await shot('06-calculator');

  await page.goto(B + '/roadmap');
  const firstBox = page.getByRole('checkbox').first();
  await firstBox.click();
  console.log('roadmap progress:', await page.locator('text=/tasks complete/').innerText());
  console.log('next step card:', await page.getByText('Your next step').count(), '| how-to sections:', await page.getByText('What, why and how').count());
  await shot('07-roadmap');

  await page.goto(B + '/documents');
  await page.locator('select[aria-label^="Status for"]').first().selectOption('ready');
  console.log('docs:', await page.locator('text=/documents ready/').innerText());

  await page.goto(B + '/dashboard');
  await page.getByText('Selected destination').waitFor();
  await shot('08-dashboard');
  console.log('dashboard stats:', (await page.locator('main').innerText()).match(/Roadmap tasks\s+\S+/)?.[0]);

  // persistence across reload
  await page.reload();
  console.log('persisted pathway:', await page.locator('h3').filter({ hasText: 'Health and Care' }).count());

  await page.goto(B + '/countries/united-kingdom/uk-health-care-worker'); await shot('09-pathway');
  await page.goto(B + '/pricing'); await shot('10-pricing');
  await page.goto(B + '/payment/callback?checkout_id=chk_test123456'); await page.waitForTimeout(1500); await shot('11-callback');
  console.log('callback:', (await page.locator('main').innerText()).slice(0, 120).replace(/\n/g, ' | '));
  await page.goto(B + '/settings'); await shot('12-settings');
  await page.goto(B + '/compare'); await shot('13-compare');
  const real = errors.filter(e => !/Failed to load resource/.test(e));
  console.log('errors:', real);
  if (real.length) process.exit(1);
  await browser.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
