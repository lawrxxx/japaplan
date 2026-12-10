# JapaPlan product and usability audit — December 2026

> **December 2026:** payments moved from Paystack to Bachs. The payment rows below describe the Paystack version and are kept for history; see the README's payment sections for the current design. The email lookup described below was removed.

This audit covers the deployed app (japaplan.vercel.app). The live site and the official government sites (gov.uk, canada.ca, homeaffairs.gov.au) were **not reachable from the audit environment**. So every check below was run against a local production build (`next build && next start`) of the same code, with payments going to a Paystack mock (`tests/e2e/mock-paystack.mjs`).

## 1. Problems found in the existing app

### Payments and recovery (security)
1. **Anyone could unlock someone else's purchases.** "Restore by email" returned verified receipts for any email address. Knowing an email is not proof of payment.
2. **Checkout leaked receipts.** When an email had already paid, `/api/payments/initialize` sent those receipts back to the browser (the same leak through another route).
3. **Cross-device restore didn't really work.** On a new device the receipt came back, but the report was rebuilt from an empty profile, so the "restored" report was generic.
4. The confirmation page didn't show the payment reference clearly, even though it's what you need to restore.

### Clarity and onboarding
5. Technical terms (Express Entry, proof of funds, ECA, CoS, CAS, CRS, ITA, IHS…) were used without explanation.
6. The questionnaire never said why each question is asked.
7. Leaving the questionnaire part-way lost your place (answers were kept, the step wasn't).
8. Results listed checks in one block. They didn't separate what's met, unconfirmed and missing, didn't list likely documents, and gave no next steps (those were only in the paid report). The preliminary nature of the result was only in the footer disclaimer.

### Pathway pages, calculator, roadmap
9. Pathway pages had no summary at the top and no plain "who is this for". Verification status appeared once, in the header, rather than per section. Costs were shown only in foreign currency.
10. The calculator grouped costs by "official / estimate / variable" rather than by what you pay for. Official fees couldn't be edited when they change. The exchange-rate date was in small print, and there was no clear "this is an estimate" warning.
11. Roadmap tasks were titles only: no why, no how, no official link, no "next step".

### Homepage and pricing
12. The homepage didn't plainly answer "what is it / who is it for / what's free / what's paid / how do I start" in one place.
13. Pricing called the bundle "Best value", but ₦3,000 is exactly ₦1,000 + ₦500 + ₦1,500. That is misleading.
14. There was no way to see what a report contains before paying.

### Tests
15. The journey e2e test still used the old IELTS label format, so it no longer matched the CELPIP fix.

## 2. Improvements made

| Area | Change |
|---|---|
| Recovery | Restore uses the **payment reference** (re-verified with Paystack). An email lookup only shows **masked hints** (product, date, last 4 characters of the reference) and never unlocks anything. |
| Cross-device | At checkout the plan answers (profile without name, plus chosen pathway; ≤4 KB) are saved in Paystack transaction metadata. Restoring by reference brings them back if the new device has none, so the report can be rebuilt with your real answers. |
| No double charge | Checkout refuses (409) when the references you hold already cover the product. It also refuses when Paystack shows that email already paid for it, and then asks for the reference instead of returning receipts. Bundle credit is still applied only for purchases proven by reference. |
| Confirmation page | Shows the reference in a box with a copy button and "keep this" guidance. |
| Glossary | 35 plain-English terms on the new `/glossary` page (with search). An inline `Term` component opens a short explanation (bottom sheet on mobile). Linked from the header menu and footer. |
| Onboarding | "Why we ask" on every question; the current step is saved locally and restored on return; step chips allow going back and editing. |
| Results | A clear "preliminary check, not a legal eligibility decision" notice. Each pathway is expandable and shows: why it may suit you, appears met, not yet confirmed, gaps to close, likely documents, and next steps. The next-step wording is shared with the paid report (`src/lib/next-actions.ts`). |
| Pathway pages | At-a-glance summary first (where it leads, government fees in naira, funds, English, preparation time, section links). Then the requested sections in order: what it means, who it's for (and not for), basic requirements, financial requirements, documents, process, estimated costs (with naira), official links. Each section has its own verification badge and date. A link to compare with another country. |
| Calculator | "Estimate, not a final bill" banner. Costs are grouped into official visa fees, exams, credential/skills assessments, document processing, medical and police checks, flights, accommodation and settlement. Each line has a type badge. Proof of funds is shown separately as money you hold, not spend. The exchange-rate source and date are prominent (and say when you've overridden them). Every line, official fees included, is editable; edited official fees are labelled, with a "Use the official figure" reset. |
| Roadmap | A "Your next step" card with a "Mark as done" button. Every task has what / why it matters / how to do it / related terms / official links (`src/lib/task-guide.ts`), plus status and completion date. |
| Homepage | Plainer hero, a "JapaPlan in 30 seconds" section answering the five questions, and a "Can you guarantee a visa?" FAQ (answer: no). |
| Pricing | The bundle is described honestly (same total as the three reports, in one payment and one PDF). A clearly labelled **sample report preview**, generated by the real engine for a made-up profile. |
| Bug fixed during QA | The pathway "government fees" summary first included proof of funds (showing ₦18.5m instead of ₦1.8m for Express Entry). It now shows fees only. |

## 3. Remaining limitations

- **No immigration data has been verified against the live official pages** (they were unreachable here). Everything is labelled "Requires verification". See section 5.
- **Access is browser-based.** Purchases and answers live on the device. A new device needs the **payment reference**. Anyone who has the reference can restore that purchase, so treat it like a receipt number. Plan answers saved at checkout reflect the moment of payment, not later edits.
- If a buyer loses the reference and the Paystack email, the email hint shows its last 4 characters only. Full recovery then needs support (contact page).
- Exchange rates are fixed assumptions (dated 10 Dec 2026), not live rates.
- Non-government cost defaults (tests, flights, rent…) are rough starting figures, not quotes.
- Eligibility uses simplified rules. It is a planning aid, not a legal assessment, and cannot predict invitations or approvals.
- No server database (by design). There is no account system and no purchase history beyond what Paystack holds.

## 4. Functionality test report

Run on a local production build, Chromium, iPhone 13 viewport (mobile) and 1366×900 (desktop).

| Check | Result |
|---|---|
| `npm run typecheck` | pass |
| `npm run lint` | pass |
| `npm test` (25 unit tests: products, eligibility, costs incl. edited fees, storage, payment verification incl. plan snapshot) | 25/25 pass |
| `npm run build` | pass |
| Journey e2e: 4 steps → reload keeps step 3 → "why we ask" → glossary term dialog → result with preliminary notice and sections → choose pathway → plan → paywall → calculator edit changes the total (₦9,806,700 → ₦9,956,700) → official fee edit flagged and reset → save → roadmap next-step card and how-to → documents → dashboard → reload persists | pass, 0 console errors |
| Premium e2e: buy ₦1,000 report → bundle discounted to ₦2,000 → buy → report has all sections → PDF (33 KB) → "Purchased" ×4 on pricing → forged local receipt shows "Not verified" → email lookup gives hints and **stores 0 receipts** → restore by reference brings back the purchase **and the answers** → re-buying with a known email is refused **without receipts** | pass, 0 page errors |
| Crawl: 28 internal pages on mobile and desktop | no broken links, no console errors |
| Horizontal overflow | none (the countries table scrolls inside its own container, as intended) |
| Buttons without labels | none (2 flagged items were a checkbox labelled by its `<label>` and a button inside a closed section) |
| Payment API without a key | 503 "Payments are not configured" (unchanged) |

Not tested here: real Paystack (test or live keys) and the deployed Vercel site. After deploying, run one real ₦-test payment with Paystack test keys and one restore by reference on a second browser.

## 5. Immigration information that still needs verification

Every record has `status: "needs-verification"` and `verifiedOn: null`, compiled 10 Dec 2026 from last-known official figures. Check each against its `sourceUrl` before going live.

**Fees and required funds**
- Canada Express Entry (FSW): processing CAD 950, Right of PR fee CAD 575, biometrics CAD 85 (CAD 170 family cap); settlement funds CAD 15,263 for 1 person; FSW 67-point pass mark; CLB 7 minimum.
- Canada study permit: CAD 150 + biometrics CAD 85; funds CAD 22,895 (plus tuition); PAL/TAL requirement and exemptions.
- UK Skilled Worker: £769 (up to 3 years, outside UK); IHS £1,035 per person per year; maintenance £1,270; salary thresholds and eligible occupations.
- UK Health and Care Worker: £304 (up to 3 years; £590 over 3 years); IHS exemption; eligible occupations.
- UK Student: £524; IHS £776 per year; maintenance funds £10,224 (London/outside-London rules, 28-day holding period).
- Australia 189: AUD 4,910; age limit (under 45); points pass mark 65.
- Australia Student 500: AUD 2,000; financial capacity AUD 29,710; Genuine Student requirement.
- Australia Skills in Demand 482: AUD 3,210 (Core Skills stream); stream rules and salary thresholds.

**General statements to confirm** (used in the glossary, task guide and pathway guides)
- UK TB test required for Nigerian residents applying for more than 6 months; certificate validity (about 6 months).
- Language test results generally valid for about 2 years.
- "Paying for a job offer or certificate of sponsorship is not allowed" (UK).
- Routes to settlement or PR described as possible "subject to the rules", with no timings given.
- Express Entry: invitation needed before applying; there is a deadline after the ITA.
- Australia: EOI needed before invitation to apply for the 189.

**Not official at all (estimates, labelled as such)**: exchange rates (CAD ₦1,100, GBP ₦2,050, AUD ₦1,000), the test, assessment, regulator, document, medical, police, flight, accommodation and settlement defaults in `src/data/estimates.ts`, and the planning-time ranges per pathway.

## 6. Deployment-ready updates

All changes are on `main` (and `claude/japaplan-mvp`). Vercel redeploys automatically from `main`. No new environment variables are needed. Existing local data migrates automatically (the new `onboardingStep` field is optional).
