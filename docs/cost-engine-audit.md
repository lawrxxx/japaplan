# Migration cost estimation fix: final report (11 December 2026)

Branch: `claude/project-thread-g0t94n`. Nothing has been deployed.

## What a user now sees

Every cost surface shows the same three figures, worked out by one engine (`src/lib/costs.ts`):

1. **Estimated expenses**: money you will actually spend (government fees, tests, checks, documents, flights, first rent and settling-in costs).
2. **Required proof of funds**: money you must show in your bank account. It stays yours and is never counted as spent.
3. **Total financial preparation target**: expenses + proof of funds, minus the first-weeks living costs that you pay out of the money you showed (so they are not counted twice).

Every line is tagged **Required**, **Depends on your situation** or **Optional**, says how it was worked out ("CAD 990 (you) + CAD 990 (partner) + CAD 270 × 2 (children)"), and anything we could not confirm says **Requires confirmation** and is left out of the totals instead of being guessed.

## Root causes found

1. **Family size was mostly ignored.** Main-applicant fees were charged once whatever the family size (for example Canada PR processing, Australian visa charges). Proof of funds only scaled where a flat "per extra person" figure existed, and none did, so a family of four on Express Entry was shown the 1-person funds (CAD 15,263 instead of CAD 28,362).
2. **Canadian biometrics** were charged once for a whole family, so the CAD 170 family cap never applied.
3. **Proof of funds was added on top of the first rent and settling-in costs**, which are paid out of those same funds. The "total you need" was overstated by up to ₦3.5m for one adult.
4. **Outdated government fees.** Canada PR fees rose on 30 April 2026, UK fees on 8 April 2026, Australian charges on 1 July 2026, and the UK student living-cost figure on 30 November 2026. The data still had the old figures.
5. **Non-government estimates were flat**: one flight, one medical, one police certificate whatever the family size.
6. **Tuition was missing** from every study route.
7. **In-country routes** (PGWP, CEC, UK Graduate, NZ Post Study Work, Australia 485) were charged for a relocation flight, first rent and settling-in costs, although you apply for them after you have already moved.
8. **Several surfaces did their own maths**: the calculator had its own rounding and totals, the country list showed "fees + living funds" as one number, saved calculations added two stored numbers, and the eligibility budget check used a separate helper.
9. **No mandatory / conditional / optional distinction** (the contingency buffer was counted like a required fee).

## Corrections made

- One engine for everything: pathway pages, country pages, the pathways explorer, the country comparison, the plan page, pricing sample, calculator, dashboard saved calculations, free report, full report, full report PDF and the eligibility budget check.
- Families: the calculator asks "Partner moving with you" and "Children moving with you". Reports read this from the questionnaire (a married or partnered applicant's first dependant is treated as the partner). Each fee and funds table uses its own published family rule. Where none is published, a separate "Government fees for your partner / children" or "Extra money to show for your family" line appears as **Requires confirmation**.
- Per-person estimates (flights, medicals, TB tests, health insurance, settling-in) scale with everyone moving; police certificates with adults; language tests and assessments with the main applicant; rent and documents per household.
- Proof of funds rules added where they apply but no amount could be confirmed (Atlantic Immigration Program, Francophone pilot, provincial nominee streams, Quebec, German vocational training, UK Scale-up and Global Business Mobility). These now say "Requires confirmation" instead of looking like "no funds needed". Exemptions (for example Express Entry with a valid job offer) are shown.
- A tuition line for every study route, always "Requires confirmation" (it depends on the school).
- Older saved reports still display correctly (missing fields are filled from the stored totals).

## Figures updated, with sources and review dates

All records remain marked "needs verification" in the data, as before. Exchange rates are unchanged (JapaPlan planning rates dated 10 December 2026; CAD ₦1,100, GBP ₦2,050, AUD ₦1,000, NZD ₦920, EUR ₦1,700).

| Item | Old | New | Source and date |
|---|---|---|---|
| Canada economic PR processing fee | CAD 950 | CAD 990 (partner same, child CAD 270) | canada.ca notice of 27 Mar 2026 (PNP figure, principal); partner/child from secondary sources |
| Canada Right of Permanent Residence Fee | CAD 575 | CAD 600 (children exempt) | canada.ca notice, effective 30 Apr 2026 |
| Canada family class principal fee | in a combined CAD 1,205 | CAD 570 + RPRF CAD 600; sponsorship fee now "requires confirmation" | canada.ca notice |
| Express Entry settlement funds | CAD 15,263 for every family size | Full table: 15,263 / 19,001 / 23,360 / 28,362 / 32,168 / 36,280 / 40,392 + 4,112 per extra person | canada.ca proof-of-funds page, checked 11 Dec 2026 |
| Canada study permit funds | CAD 22,895 | CAD 23,448 (full family table, from 1 Sep 2026) | canada.ca financial-support page, checked 11 Dec 2026 |
| UK Skilled Worker visa fee (≤3 yrs) | £769 | £819 | Home Office fees table of 8 Apr 2026 (via secondary sources) |
| UK Health and Care Worker fee | £304 | £324 | same |
| UK Student visa fee | £524 | £558 | same |
| UK Graduate fee | £880 | £937 | same |
| UK IHS for children | £1,035 | £776 | GOV.UK IHS rates (unchanged since Feb 2024) |
| UK Skilled Worker / Health and Care dependant funds | not applied | £285 partner, £315 first child, £200 each other child | GOV.UK (2024 figures, several sources agree) |
| UK Student living funds | £10,224 | £10,827 outside London (£14,130 London) | applications from 30 Nov 2026, several sources |
| Australia 189 | AUD 4,910 | AUD 6,135, partner 3,070, child 1,540 | 1 Jul 2026 charges, several law-firm sources |
| Australia 190 / 491 / 186 | AUD 4,770 | AUD 6,140 | same |
| Australia 482 | AUD 3,210 | AUD 4,015, partner 4,015, child 1,005 | same |
| Australia 500 | AUD 2,000 | AUD 2,500 | same (one source says 2,050) |
| Australia 500 family funds | not applied | partner AUD 10,394, child AUD 4,449 | 2024 legislative instrument |
| Germany national visa for children | not applied | EUR 37.50 (adults EUR 75) | German visa fee rules |
| New Zealand residence fees | charged per person (never applied) | one fee covers the family | INZ fee set 1 Oct 2024; no later change found |

Changed to **Requires confirmation** because the old figure is known to be out of date and the new one could not be confirmed: UK Innovator Founder, Scale-up, Family (partner) and Global Business Mobility visa fees; Australia 485, 858 and Partner (309/100) charges; Canada sponsorship fee. The last-known figure is shown in the note.

Official sites gov.uk, homeaffairs.gov.au, immigration.govt.nz and ircc.canada.ca are blocked by this environment's network settings, so those figures come from search results and secondary sources. Only canada.ca pages were read directly.

## Files changed

- Engine: `src/lib/costs.ts`, `src/lib/types.ts`, `src/data/estimates.ts`
- Data: `src/data/pathways.ts`, `src/data/pathways-extended.ts`
- Shared display: `src/components/site/cost-figures.tsx` (new)
- Pages: calculator, pathway detail page, country page, countries list, pathways explorer, compare, plan, pricing, dashboard
- Reports: `src/lib/server/report-builder.ts`, `src/lib/server/free-report-builder.ts`, `src/lib/server/report-pdf.ts`, `src/lib/report-types.ts`, `src/components/premium/report-view.tsx`, `src/app/report/[token]/report-token-view.tsx`
- Eligibility budget check: `src/lib/eligibility.ts`
- Tests: new `tests/cost-engine.test.ts`; `tests/costs.test.ts`, `tests/audit-repairs.test.ts`, `tests/rcip.test.ts` updated for the new total formula

No new dependencies. Purchases, payments, report tokens and stored data are untouched.

## Test results

- Unit and integration tests: **512 / 512 pass** (366 are new: every one of the 50 pathways in all 5 countries, each checked for 5 family shapes — 1 adult, couple, single parent, couple + 2 children, couple + 7 children).
- Each check confirms: category subtotals add up to expenses; expenses = government + estimates; required + conditional + optional = expenses; proof of funds is never inside expenses; target = expenses + funds − overlap; every naira figure equals the foreign amount × the planning rate; doubling a rate doubles the figure; unconfirmed lines are ₦0 and flagged; adding family never lowers a figure; the pathway summary, calculator engine, full report, free report and PDF agree.
- Typecheck, lint and production build pass. Pages checked in a browser (pathway page, country page, countries list, compare, pricing, calculator with a family of four, pathways explorer): figures render, no console errors.

## Pathways audited (planning figures)

| Country | Pathway | Expenses (1 adult) | Proof of funds (1 adult) | Target (1 adult) | Target (couple + 2 children) | Items to confirm (1 adult / family) |
|---|---|---:|---:|---:|---:|---:|
| Canada | Federal Skilled Worker | ₦8,852,500 | ₦16,789,300 | ₦22,141,800 | ₦44,147,200 | 0 / 0 |
| Canada | Canada Study Permit | ₦6,818,500 | ₦25,792,800 | ₦29,111,300 | ₦56,501,200 | 1 / 2 |
| Canada | Rural Community Immigration Program | ₦7,010,000 | Requires confirmation | ₦7,010,000 | ₦16,670,000 | 4 / 5 |
| United Kingdom | UK Skilled Worker | ₦14,524,200 | ₦2,603,500 | ₦14,524,200 | ₦44,891,100 | 0 / 0 |
| United Kingdom | UK Health & Care Worker | ₦8,044,200 | ₦2,603,500 | ₦8,044,200 | ₦19,456,800 | 0 / 0 |
| United Kingdom | UK Student | ₦10,805,500 | ₦22,195,350 | ₦29,500,850 | ₦47,397,350 | 1 / 2 |
| Australia | Skilled Independent 189 | ₦13,495,000 | Not required | ₦13,495,000 | ₦29,305,000 | 0 / 0 |
| Australia | Australia Student 500 | ₦9,060,000 | ₦29,710,000 | ₦35,270,000 | ₦59,722,000 | 1 / 2 |
| Australia | Skills in Demand 482 | ₦11,375,000 | Not required | ₦11,375,000 | ₦27,060,000 | 0 / 0 |
| New Zealand | NZ Accredited Employer Work | ₦8,696,800 | Not required | ₦8,696,800 | ₦18,416,800 | 0 / 1 |
| New Zealand | NZ Skilled Migrant Residence | ₦13,214,000 | Not required | ₦13,214,000 | ₦22,934,000 | 0 / 0 |
| New Zealand | NZ Green List Residence | ₦12,514,000 | Not required | ₦12,514,000 | ₦22,234,000 | 0 / 0 |
| Germany | Germany EU Blue Card | ₦7,217,500 | Not required | ₦7,217,500 | ₦17,072,500 | 0 / 1 |
| Germany | Germany Skilled Worker | ₦7,217,500 | Not required | ₦7,217,500 | ₦17,072,500 | 0 / 1 |
| Germany | Germany Opportunity Card | ₦7,047,500 | ₦22,256,400 | ₦25,803,900 | ₦31,158,900 | 0 / 1 |
| Canada | Canadian Experience Class | ₦3,852,500 | Not required | ₦3,852,500 | ₦6,949,000 | 0 / 0 |
| Canada | Federal Skilled Trades | ₦8,852,500 | ₦16,789,300 | ₦22,141,800 | ₦44,147,200 | 0 / 0 |
| Canada | Provincial Nominee (PNP) | ₦8,759,000 | Requires confirmation | ₦8,759,000 | ₦20,762,000 | 2 / 3 |
| Canada | Atlantic Immigration (AIP) | ₦8,852,500 | Requires confirmation | ₦8,852,500 | ₦20,949,000 | 1 / 1 |
| Canada | Francophone Community Pilot | ₦8,759,000 | Requires confirmation | ₦8,759,000 | ₦20,762,000 | 1 / 1 |
| Canada | Canada PGWP | ₦1,490,500 | Not required | ₦1,490,500 | ₦2,150,500 | 0 / 1 |
| Canada | Canada Family Sponsorship | ₦7,940,500 | Not required | ₦7,940,500 | ₦17,694,000 | 1 / 2 |
| Canada | Canada Caregiver Pilots | ₦8,759,000 | Not required | ₦8,759,000 | ₦20,762,000 | 0 / 0 |
| Canada | Canada Work Permit | ₦6,824,000 | Not required | ₦6,824,000 | ₦16,577,500 | 0 / 1 |
| Canada | Quebec Skilled Worker | ₦8,309,000 | Requires confirmation | ₦8,309,000 | ₦20,312,000 | 2 / 3 |
| United Kingdom | UK Graduate visa | ₦7,294,350 | Not required | ₦7,294,350 | ₦24,083,600 | 0 / 0 |
| United Kingdom | UK Global Talent | ₦14,415,550 | Not required | ₦14,415,550 | ₦44,456,500 | 0 / 0 |
| United Kingdom | UK Innovator Founder | ₦12,845,250 | ₦2,603,500 | ₦12,845,250 | ₦38,175,300 | 1 / 2 |
| United Kingdom | UK HPI visa | ₦12,527,500 | ₦2,603,500 | ₦12,527,500 | ₦37,966,200 | 0 / 1 |
| United Kingdom | UK Scale-up Worker | ₦10,723,500 | Requires confirmation | ₦10,723,500 | ₦30,750,200 | 2 / 2 |
| United Kingdom | UK Partner / Family visa | ₦12,845,250 | Not required | ₦12,845,250 | ₦38,175,300 | 1 / 1 |
| United Kingdom | UK Global Business Mobility | ₦10,723,500 | Requires confirmation | ₦10,723,500 | ₦30,750,200 | 2 / 2 |
| Australia | Australia Subclass 190 | ₦13,500,000 | Not required | ₦13,500,000 | ₦29,310,000 | 0 / 0 |
| Australia | Australia Regional 491 | ₦12,700,000 | Not required | ₦12,700,000 | ₦22,360,000 | 0 / 1 |
| Australia | Australia Subclass 186 | ₦13,500,000 | Not required | ₦13,500,000 | ₦26,230,000 | 0 / 1 |
| Australia | Australia Graduate 485 | ₦1,560,000 | Not required | ₦1,560,000 | ₦2,220,000 | 1 / 2 |
| Australia | Australia National Innovation 858 | ₦6,560,000 | Not required | ₦6,560,000 | ₦16,220,000 | 1 / 2 |
| Australia | Australia Partner 309/100 | ₦6,560,000 | Not required | ₦6,560,000 | ₦16,220,000 | 1 / 2 |
| New Zealand | New Zealand Student Visa | ₦7,362,000 | ₦18,400,000 | ₦22,262,000 | ₦27,482,000 | 1 / 3 |
| New Zealand | NZ Post Study Work | ₦2,766,400 | ₦4,600,000 | ₦7,366,400 | ₦8,086,400 | 0 / 2 |
| New Zealand | NZ Partner Route | ₦11,511,200 | Not required | ₦11,511,200 | ₦21,231,200 | 0 / 0 |
| New Zealand | NZ Active Investor Plus | ₦6,580,000 | Not required | ₦6,580,000 | ₦16,300,000 | 1 / 2 |
| New Zealand | NZ RSE Seasonal (Restricted) | ₦6,580,000 | Not required | ₦6,580,000 | ₦16,300,000 | 1 / 2 |
| Germany | Germany Recognition Partnership | ₦7,047,500 | Not required | ₦7,047,500 | ₦16,902,500 | 0 / 0 |
| Germany | Germany Experienced Worker | ₦7,047,500 | Not required | ₦7,047,500 | ₦16,902,500 | 0 / 0 |
| Germany | Germany Ausbildung | ₦6,667,500 | Requires confirmation | ₦6,667,500 | ₦16,522,500 | 1 / 1 |
| Germany | Germany Student Visa | ₦6,667,500 | ₦20,236,800 | ₦23,404,300 | ₦28,759,300 | 1 / 2 |
| Germany | Germany Research Visa | ₦6,667,500 | Not required | ₦6,667,500 | ₦16,522,500 | 0 / 0 |
| Germany | Germany Self-Employment | ₦6,667,500 | Not required | ₦6,667,500 | ₦16,522,500 | 0 / 0 |
| Germany | Germany Family Visa | ₦6,667,500 | Not required | ₦6,667,500 | ₦16,522,500 | 0 / 0 |

## Unresolved issues

1. Figures from gov.uk, Home Affairs and Immigration New Zealand could not be read directly here. Please check the updated UK and Australian amounts against the official pages, or allow those sites in the environment's network settings so they can be checked.
2. Across all 50 pathways, 28 lines are "Requires confirmation" for a single adult (more for families), including the tuition line on each study route. They need an official figure before they can count in totals.
3. Exchange rates are fixed planning rates (10 Dec 2026), not live rates.
4. Non-government figures (tests, flights, rent, settling-in) are JapaPlan planning estimates, as before. Flights use the same figure for children; settling-in uses the same figure per person.
5. The questionnaire asks for "dependants" as one number. We treat a married or partnered applicant's first dependant as the partner. A separate "partner coming?" question would make this exact.
6. UK Student funds use the outside-London figure; London students need more (shown in the note).
