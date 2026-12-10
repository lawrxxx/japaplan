# JapaPlan

**Plan your move. Know your options. Take the next step.**

JapaPlan is a mobile-first web app that helps people in Nigeria plan an international move to **Canada, the United Kingdom or Australia**. It offers free planning tools and affordable one-time premium reports, paid in naira through Paystack.

> JapaPlan is an educational planning tool. It does not issue visas, guarantee approval, replace official guidance, or provide regulated immigration advice.

---

## Features

| Free (₦0) | Premium (one-time) |
| --- | --- |
| Country and pathway explorer with official sources | Detailed eligibility report: **₦1,000** |
| Multi-step eligibility checker with a preliminary assessment | Migration budget report: **₦500** |
| Cost calculator in naira, with official fees, your estimates and variable costs kept separate | Personalised roadmap: **₦1,500** |
| 7-stage roadmap with task tracking | **Complete migration bundle: ₦3,000** (all of the above plus a PDF) |
| Document tracker, compare-two-destinations, dashboard | Individual purchases are credited towards the bundle |
| Local save, export/import and reset | Regenerating a purchased report is always free |

User journey: home → explore country → select pathway → profile (eligibility) → preview → cost estimate → personalised plan preview → paywall → Paystack → server verification → premium report (HTML + PDF) → dashboard.

## Tech stack

- **Next.js 15** (App Router) + **TypeScript**
- **Tailwind CSS v4** + shadcn/ui-style components (Radix primitives, `class-variance-authority`) in `src/components/ui`
- **lucide-react** icons, **Geist** font (bundled locally, no network fetch at build time)
- **localStorage** for profile and progress, **IndexedDB** for generated reports
- **Paystack** for payments; serverless **route handlers** for initialisation and verification
- **jsPDF** for client-side PDF reports
- **zod** for API input validation, **vitest** for tests
- Deploys to **Vercel**. No database, no registration, no Supabase or Firebase.

## Architecture

```
src/
  app/                      pages (App Router) + API route handlers
    api/payments/initialize   POST: price computed server-side → Paystack initialize (hosted checkout)
    api/payments/charge       POST: bank transfer / USSD in-app → Paystack charge (falls back to hosted)
    api/payments/verify       POST: verify a reference with Paystack
    api/payments/entitlements POST: re-verify stored references → unlocked products
    api/payments/recover      POST: restore by payment reference (email gives masked hints only)
    api/reports/generate      POST: verify, then build the premium report SERVER-SIDE
  components/ui             shadcn-style primitives
  components/site           layout and shared UI
  components/premium        paywall + report renderer
  data/                     countries, pathways, fees, estimates, products (prices)
  lib/
    eligibility.ts          rules engine + Canada FSW / Australia points estimates
    costs.ts                cost lines and totals
    roadmap.ts              7 stages and task generation
    storage/schema.ts       versioned local schema + migrations
    storage/local-store.ts  localStorage external store (useSyncExternalStore)
    storage/idb.ts          IndexedDB wrapper (reports)
    storage/repository.ts   DataRepository interface (swap for a cloud repo later)
    payments-client.ts      checkout, verification, entitlements, recovery
    server/                 server-only: Paystack client, entitlements, report builder
    pdf.ts                  PDF export
```

### Payment methods and checkout

`/checkout?product=…` lists the payment methods this deployment offers (from `GET /api/payments/methods`), and **Make Payment** stays disabled until one is chosen. The server checks that the method is enabled and starts the Paystack transaction with `channels: [that channel]`, so Paystack Checkout opens on that method. Methods are ordered for Nigerian buyers — Bank Transfer (selected by default), Card, USSD, OPay (only when configured), Bank. Bank transfer and USSD run in-app: the server calls Paystack's Charge API and the page shows the one-time account number (with expiry) or the USSD code exactly as Paystack returned them, then checks the payment every 10 seconds and on "I've paid — check status". Nothing unlocks until Paystack verifies it. Reopening checkout resumes an unfinished transfer instead of starting a second one. OPay stays hidden until you set its channel value (see Environment variables). Payment-method logos aren't reproduced; generic icons and letter marks are used instead.

Statuses: **success** unlocks after server verification. **Pending** (common for bank transfer and USSD) unlocks nothing, retries automatically on the confirmation page and stays on the dashboard with **Check status**. **Failed** offers **Try again**. **Abandoned/cancelled** stays checkable in case a transfer arrives late.

### Payment security model

- The **browser never sends an amount**. `initialize` looks up the price in `src/data/products.ts`, subtracts credit only for purchases **verified with Paystack** that used the same email, and refuses (HTTP 409) if you already own the product.
- Transactions carry metadata `{ app: "japaplan", product_id, client_id, credited_references }`.
- **Verification** (server, secret key) requires: `status === "success"`, `currency === "NGN"`, `metadata.app === "japaplan"`, a known product, and `amount === expected price × 100`. For a discounted bundle, the expected price is recalculated from the credited references, which are themselves re-verified and must belong to the same buyer email.
- **Premium content is generated on the server** (`/api/reports/generate`) only after every reference is re-verified. The browser stores receipts only as references. They are re-checked with Paystack on every visit, and a forged local receipt unlocks nothing.
- A Paystack redirect proves nothing by itself: the callback page always calls `/api/payments/verify`.
- **Abandoned or failed** payments are shown as such and the pending reference can be dismissed. **Pending** payments (e.g. bank transfer) are retried automatically and can be re-checked from the dashboard.
- **Recovery (cross-device)**: the payment reference is the proof. `recover` re-verifies it with Paystack and returns the receipt plus the plan answers saved in the transaction metadata at checkout (`plan_snapshot`: profile without name, chosen pathway), so the report can be rebuilt on a new device. Looking up by **email alone never unlocks anything**: it returns masked hints (product, date, last 4 characters of the reference) so the buyer can find the full reference in their Paystack receipt email.
- **No double charging**: `initialize` refuses with 409 when the references sent already cover the product, and also when Paystack shows that email already paid for it (in that case it asks for the reference instead of returning receipts).
- `PAYSTACK_SECRET_KEY` is only read in `server-only` modules and never sent to the browser.

### Local-first data

- `localStorage` key `japaplan:state` holds a versioned `LocalState` (`schemaVersion`). Migrations live in `MIGRATIONS` in `src/lib/storage/schema.ts`. Each entry upgrades one version, and unknown fields are merged with defaults.
- IndexedDB database `japaplan`, store `reports`, holds generated reports.
- Settings page: **export** (JSON backup with state and reports), **import**, **reset**, **restore purchases**.
- No passport scans or ID documents are stored. The document tracker records status and notes only.

### Adding accounts and a cloud database later

All report and backup access goes through the `DataRepository` interface (`src/lib/storage/repository.ts`). To add accounts:

1. Implement `CloudRepository` against your API and export it instead of `LocalRepository`.
2. Persist `LocalState` (it is already JSON-serialisable) per user, and use `clientId` to merge anonymous local data on first sign-in.
3. Optionally record verified receipts in your database. The Paystack verification logic in `src/lib/server/entitlements.ts` stays the same.

## Immigration data: read before launch

All fees and rules live in `src/data/pathways.ts` and `src/data/countries.ts`, with an official source URL for each item.

**Status: every record is `needs-verification` with `verifiedOn: null`.** The data was compiled from last-known figures published on the official sites (IRCC, UK Visas and Immigration, Department of Home Affairs), but it could not be re-checked against the live pages while building. The UI shows a "Requires verification" badge and the official link next to every figure.

Before launch, for each record:

1. Open every `sourceUrl` and `sources` link.
2. Confirm or correct each fee, funds amount and rule.
3. Set `status: "verified"` and `verifiedOn: "YYYY-MM-DD"`, and update `DATASET_COMPILED_ON` in `src/data/meta.ts`.

Other figures:

- The non-government cost estimates (`src/data/estimates.ts`) are rough starting points. They are labelled "your estimate" or "variable", and users can edit them.
- Exchange rates (`src/lib/rates.ts`) are editable assumptions, not live rates.
- Points estimates follow the published Canada FSW six-factor grid and the Australian points test, simplified (adaptability, partner and bonus points are not fully modelled). The UI says so and links to the official calculators.
- Planning months are JapaPlan's planning estimates, not official processing times.

### Canada: Rural Community Immigration Program (RCIP)

Program data lives in `src/data/rcip.ts` (requirements, the pilot-to-program transition notice, the community directory and the 11-stage roadmap); the pathway record is `canada-rcip` in `src/data/pathways.ts`. The assessment is in `src/lib/rcip-assessment.ts` and never says "eligible": it returns *potentially suitable*, *requirements still outstanding*, *currently missing key requirements* or *insufficient information to assess*, with reasons.

It was written from a brief summarising IRCC's November 2026 announcement. canada.ca could not be reached while building, so:

- No minimum language scores, education levels, exemptions, wage rules or occupation lists are stored.
- Government fees and settlement funds for this program are flagged `amountUnverified` and count as ₦0 until the user enters them in the calculator; the UI and reports say so.
- The 14 communities are `expected` participants with no website, sectors, occupations, employers or vacancies. Fill those fields only from official community or IRCC pages, then set `verifiedOn`. A designated employer needs a source link and a verified date, or it won't be listed.
- The official links in `RCIP_SOURCES` have not been confirmed to open. Check each one and set `RCIP_VERIFICATION.linksChecked`.

## Getting started

Requirements: Node.js 20+ and npm.

```bash
npm install
```

```bash
cp .env.example .env.local
```

Add your Paystack **test** secret key to `.env.local`, then:

```bash
npm run dev
```

Open http://localhost:3000. The free tools work without a Paystack key. Without one, purchase buttons show "Payments are not configured on this server yet."

### Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `PAYSTACK_SECRET_KEY` | For payments | `sk_test_…` or `sk_live_…`. Server-side only. Never prefix with `NEXT_PUBLIC_`. |
| `NEXT_PUBLIC_SITE_URL` | Recommended in production | Used for the Paystack callback URL, e.g. `https://japaplan.example`. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Optional | Shown on `/contact`. |
| `PAYSTACK_PAYMENT_METHODS` | Optional | Comma-separated methods to offer at checkout, shown in this fixed order: `bank_transfer`, `card`, `ussd`, `opay`, `bank`. Default `bank_transfer,card,ussd,bank`. List only what is switched on for your Paystack business. |
| `PAYSTACK_CHANNEL_OPAY` | Optional | The Paystack `channels` value for OPay. No value is built in, because we didn't guess one: confirm with Paystack that OPay is enabled for your account and NGN, and get the exact value. Without it OPay is never shown, even if listed above. |
| `PAYSTACK_INAPP_TRANSFER` | Optional | Bank transfer shows Paystack's one-time account number inside JapaPlan (Charge API). Set `0` to use Paystack's hosted checkout instead. If Paystack doesn't return account details, the app falls back to hosted checkout automatically. |
| `PAYSTACK_USSD_BANKS` | Optional | Banks for in-app USSD, e.g. `GTBank:737,UBA:919` (name and 3-digit Paystack USSD type). Confirm each code with Paystack. Empty = USSD opens Paystack's hosted checkout. |
| `PAYSTACK_API_BASE` | Tests only | Points the server at the local Paystack mock. Ignored in production builds unless `JAPAPLAN_E2E=1`. |

## Testing

### Unit and integration tests

```bash
npm test
```

These cover pricing and upgrade credits, never charging twice, eligibility rules and points grids, cost calculations, local data migrations, and **server-side payment verification** against a mocked Paystack: underpayment, wrong currency, failed and abandoned payments, foreign transactions, forged upgrade credits and malformed references.

```bash
npm run typecheck
```

```bash
npm run lint
```

### End-to-end tests (browser + mock Paystack)

The e2e scripts use Playwright (`npm i -D playwright && npx playwright install chromium` if you don't have it).

```bash
npm run build
```

```bash
MOCK_PORT=4555 npm run e2e:mock
```

In a second terminal:

```bash
JAPAPLAN_E2E=1 PAYSTACK_API_BASE=http://localhost:4555 PAYSTACK_SECRET_KEY=sk_test_e2emock000000000000 PAYSTACK_USSD_BANKS=GTBank:737 npx next start -p 3123
```

In a third terminal:

```bash
node tests/e2e/journey.cjs
```

```bash
node tests/e2e/premium.cjs
```

```bash
node tests/e2e/checkout.cjs
```

```bash
node tests/e2e/rcip.cjs
```

`checkout.cjs` runs on mobile and desktop. It checks the method order (Bank Transfer, Card, USSD, Bank) with bank transfer selected by default, and that removed or unconfigured methods aren't listed. It covers an in-app bank transfer (account details shown, not unlocked while pending, unlocks automatically once settled), an expired transfer, resuming an unfinished transfer instead of creating a duplicate, in-app USSD with a failed verification, declined / cancelled / successful card, direct bank, and the owned-product guard. Server checks: disabled or removed methods, unlisted USSD banks and browser-supplied amounts are refused, an unpaid transfer doesn't verify, missing account details fall back to hosted checkout, and the webhook rejects bad signatures and re-verifies idempotently. It waits a minute between runs because checkout starts are rate-limited.

`payment-errors.cjs` checks the failure paths. It needs four more servers alongside the one on 3123, all pointed at the mock with `JAPAPLAN_E2E=1 PAYSTACK_API_BASE=http://localhost:4555`:
- 3124 with no `PAYSTACK_SECRET_KEY`
- 3125 with a `pk_test_…` key
- 3126 with `sk_test_rejected000000000000` (the mock answers 401)
- 3127 with a valid-looking key but `PAYSTACK_API_BASE=http://localhost:4999`, where nothing is listening

It checks that each problem is reported by reason (missing / public_key / rejected / unreachable) and never echoes the key. It also covers a Paystack outage and a Paystack email rejection returning retryable errors, invalid email and unsupported method being refused, the "Check again" and "Try again" buttons, three rapid clicks starting only one initialization, and a retry after an outage going through to a verified payment.

```bash
node tests/e2e/payment-errors.cjs
```

`rcip.cjs` walks the Rural Community Immigration Program on mobile and desktop: discovery from the home and Canada pages, the landing page and community directory filters, the eligibility checker's RCIP questions and result, the 11-stage roadmap, the calculator's unverified amounts and separate settlement funds, the compare row, and (on mobile) a bundle purchase with the RCIP report and PDF.

`journey.cjs` walks the free flow on an iPhone viewport: eligibility in 4 steps, result, choose pathway, plan, paywall, calculator, roadmap, documents, dashboard, and reload persistence. `premium.cjs` buys a ₦1,000 report, checks the bundle is discounted to ₦2,000, buys it, generates the report, downloads the PDF, checks duplicate prevention, rejects a forged local receipt, checks that an email lookup only shows masked hints, restores purchases and plan answers on a fresh browser with the payment reference, and checks that re-buying with a known email is refused without leaking receipts.

### Manual test with Paystack test mode

1. Set `PAYSTACK_SECRET_KEY=sk_test_…` and run `npm run dev`.
2. Complete the eligibility checker, open **Your plan** and click **Unlock complete plan**.
3. Pay with a Paystack test card. You return to `/payment/callback`, which verifies the payment before unlocking.
4. Try cancelling a checkout to see the abandoned state, then use **Data & purchases → Restore purchases** in a private window.

## Deployment (Vercel)

1. Push the repository to GitHub and import it in Vercel (framework: Next.js; defaults are fine).
2. Add `PAYSTACK_SECRET_KEY` (live key for production, test key for preview deployments) and `NEXT_PUBLIC_SITE_URL`.
3. Deploy. API routes run as Node.js serverless functions.
4. Optional: in the Paystack dashboard set the webhook URL to `https://<your-domain>/api/payments/webhook`. It checks the `x-paystack-signature` HMAC-SHA512 signature, then re-verifies `charge.success` references with the Paystack API (idempotent, safe to receive repeatedly). With no database it only pre-verifies; access is always granted when the buyer's browser presents a verified reference, so the app works without it.
5. Set `PAYSTACK_PAYMENT_METHODS` to match the channels switched on in your Paystack dashboard.

## Known limitations

- Receipts are tied to Paystack references. Anyone holding a valid reference can unlock its report, so treat references like a receipt code.
- The in-memory rate limiter and verification cache are per serverless instance (best effort).
- Express Entry CRS scores are not calculated, only the FSW 67-point eligibility grid.
