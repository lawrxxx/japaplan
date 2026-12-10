# JapaPlan

**Plan your move. Know your options. Take the next step.**

JapaPlan is a mobile-first web app that helps people in Nigeria plan an international move to **Canada, the United Kingdom or Australia**. It offers free planning tools and affordable one-time premium reports, paid in naira through Bachs.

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

User journey: home → explore country → select pathway → profile (eligibility) → preview → cost estimate → personalised plan preview → paywall → Bachs hosted checkout → server verification → premium report (HTML + PDF) → dashboard.

## Tech stack

- **Next.js 15** (App Router) + **TypeScript**
- **Tailwind CSS v4** + shadcn/ui-style components (Radix primitives, `class-variance-authority`) in `src/components/ui`
- **lucide-react** icons, **Geist** font (bundled locally, no network fetch at build time)
- **localStorage** for profile and progress, **IndexedDB** for generated reports
- **Bachs** hosted checkout for payments; serverless **route handlers** for initialisation, verification and webhooks
- **jsPDF** for client-side PDF reports
- **zod** for API input validation, **vitest** for tests
- Deploys to **Vercel**. No database, no registration, no Supabase or Firebase.

## Architecture

```
src/
  app/                      pages (App Router) + API route handlers
    api/payments/methods      GET: methods enabled on the Bachs account, with fees
    api/payments/initialize   POST: price computed server-side → Bachs checkout session (hosted checkout)
    api/payments/verify       POST: verify a checkout with Bachs
    api/payments/entitlements POST: re-verify stored payment IDs → unlocked products
    api/payments/recover      POST: restore by payment ID
    api/payments/webhook      POST: signed Bachs webhook events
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
    server/                 server-only: Bachs client, entitlements, webhook, report builder
    pdf.ts                  PDF export
```

### Payment methods and checkout

`/checkout?product=…` shows the order summary (price, processing fee, total) and the payment methods enabled on the Bachs account (`GET /v1/accounts/checkout/settings`): **Bank Transfer** first and selected by default (`NGN_BANK_TRANSFER`), then **Debit or credit card** (`NGN_CARD`). A method the account hasn't enabled isn't listed. The server creates a Bachs checkout session restricted to that one method and redirects to Bachs' hosted page; Bachs returns the buyer to `/payment/callback?checkout_id=chk_…`, and cancelling returns them to checkout.

**Processing fee.** The buyer pays it. Fees shown are Bachs' published NGN checkout rates (bank transfer 1.5% capped at ₦2,000; local cards 2%) from `src/data/payment-methods.ts`, and the session is created with `customer_bears_fee: true` so Bachs adds the fee on its page. The product price sent to Bachs is the price shown; the browser sends the total it displayed and the server refuses (409) if it no longer matches.

Statuses: **success** unlocks after server verification. **Pending** (a bank transfer still arriving) unlocks nothing; the confirmation page re-checks every 5 seconds and the dashboard offers **Continue payment** / **Check status**. **Failed**, **cancelled** and **expired** offer **Try again**. An unfinished checkout is reopened instead of creating a second one.

### Payment security model

- The **browser never sends an amount**. `initialize` looks up the price in `src/data/products.ts`, subtracts credit only for purchases **verified with Bachs** that used the same email, and refuses (HTTP 409) if you already own the product.
- Checkouts carry metadata `{ app: "japaplan", product_id, client_id, payment_method, price_ngn, credited_references, plan_snapshot }`.
- **Verification** (server, secret key, `GET /v1/checkout-sessions/{id}`) requires: checkout `completed`, charge `succeeded` (or `overpaid`), `currency === "NGN"`, `metadata.app === "japaplan"`, a known product, and checkout amount equal to the server price. Pending, failed, expired, cancelled, refunded and underpaid payments never unlock. A discounted bundle's expected price is recalculated from the credited payments, which are re-verified and must belong to the same email.
- **Webhook** (`/api/payments/webhook`): checks `X-Bachs-Signature-V2` (HMAC-SHA256 of `timestamp.raw_body`, 5-minute window, any `v1` during secret rotation) before parsing. Duplicate event IDs are acknowledged without reprocessing. `checkout.completed` / `collection.succeeded` are re-verified with Bachs; if Bachs doesn't show it paid yet the handler returns 503 so Bachs retries.
- **Premium content is generated on the server** (`/api/reports/generate`) only after every payment ID is re-verified. The browser stores receipts only as payment IDs, re-checked on every visit, so a forged local receipt unlocks nothing. A redirect back from Bachs proves nothing by itself.
- **Recovery (cross-device)**: the payment ID (`chk_…`) is the proof. `recover` re-verifies it and returns the receipt plus the plan answers saved in metadata at checkout (profile without name, chosen pathway). Bachs has no documented lookup by email, so there is no email recovery.
- **Older Paystack purchases** (`jp_…` references) keep working through a read-only Paystack verify call, only if `PAYSTACK_SECRET_KEY` (live) is still set. No new Paystack payments are created.
- `BACHS_API_KEY` and `BACHS_WEBHOOK_SECRET` are only read in `server-only` modules, never sent to the browser and never logged.

### Local-first data

- `localStorage` key `japaplan:state` holds a versioned `LocalState` (`schemaVersion`). Migrations live in `MIGRATIONS` in `src/lib/storage/schema.ts`. Each entry upgrades one version, and unknown fields are merged with defaults.
- IndexedDB database `japaplan`, store `reports`, holds generated reports.
- Settings page: **export** (JSON backup with state and reports), **import**, **reset**, **restore purchases**.
- No passport scans or ID documents are stored. The document tracker records status and notes only.

### Adding accounts and a cloud database later

All report and backup access goes through the `DataRepository` interface (`src/lib/storage/repository.ts`). To add accounts:

1. Implement `CloudRepository` against your API and export it instead of `LocalRepository`.
2. Persist `LocalState` (it is already JSON-serialisable) per user, and use `clientId` to merge anonymous local data on first sign-in.
3. Optionally record verified receipts in your database. The Bachs verification logic in `src/lib/server/entitlements.ts` stays the same.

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

Add a Bachs **sandbox** key (`sk_sandbox_…` with `BACHS_BASE_URL=https://sandbox-api.bachs.io`) to `.env.local`, then:

```bash
npm run dev
```

Open http://localhost:3000. The free tools work without a Bachs key. Without one, checkout says payments aren't available yet.

### Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `BACHS_API_KEY` | For payments | `sk_live_…` in production, `sk_sandbox_…` elsewhere. Needs payments read/write and read access to checkout settings. Server-side only. |
| `BACHS_BASE_URL` | For payments | `https://api.bachs.io` for a live key, `https://sandbox-api.bachs.io` for a sandbox key. Any other value, or a mismatch, is refused. A sandbox key on the production deployment is refused. |
| `BACHS_WEBHOOK_SECRET` | For webhooks | Signing secret of the webhook endpoint in the Bachs dashboard. Without it the webhook returns 503. |
| `NEXT_PUBLIC_SITE_URL` | Recommended in production | Used for the Bachs return URLs, e.g. `https://japaplan.vercel.app`. |
| `PAYSTACK_SECRET_KEY` | Optional, legacy | Live key, read-only, to keep verifying purchases made before the move to Bachs. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Optional | Shown on `/contact`. |

## Testing

### Unit and integration tests

```bash
npm test
```

These cover pricing and upgrade credits, never charging twice, eligibility rules and points grids, cost calculations, local data migrations, and **server-side payment verification** against a mocked Bachs API: underpayment, wrong currency, pending, failed, expired and refunded payments, foreign checkouts, forged upgrade credits, malformed IDs, configuration checks and webhook signatures.

```bash
npm run typecheck
```

```bash
npm run lint
```

### End-to-end tests (browser + mock Bachs)

The e2e scripts use Playwright and a local Bachs mock (`tests/e2e/mock-bachs.mjs`) with a fake hosted page whose buttons choose the outcome. No real payments.

```bash
npm run build
```

```bash
MOCK_PORT=4556 WEBHOOK_URL=http://localhost:3123/api/payments/webhook WEBHOOK_SECRET=whsec_e2e_mock_secret npm run e2e:mock
```

In a second terminal:

```bash
JAPAPLAN_E2E=1 BACHS_API_KEY=sk_sandbox_e2emock000000 BACHS_BASE_URL=http://localhost:4556 BACHS_WEBHOOK_SECRET=whsec_e2e_mock_secret npx next start -p 3123
```

In a third terminal:

```bash
node tests/e2e/checkout.cjs
```

```bash
node tests/e2e/premium.cjs
```

```bash
node tests/e2e/rcip.cjs
```

```bash
node tests/e2e/journey.cjs
```

`checkout.cjs` checks method order and default, price/fee/total for all four products with both methods, that the request to Bachs matches what was shown, card and bank-transfer purchases, pending → settled, declined, cancelled, expired and resumed checkouts, webhook signatures (unsigned, wrong secret, stale, tampered), duplicate events, forged receipts, a changed total, outage and invalid-email errors, recovery by payment ID, a mobile layout and that no secret reaches the browser. `premium.cjs` buys a report, then the discounted bundle, generates the report and PDF, rejects a forged receipt and restores on a fresh browser by payment ID. `rcip.cjs` walks the Rural Community Immigration Program, including a bundle purchase. `journey.cjs` walks the free flow. Checkout starts are rate-limited, so wait a minute between runs.

### Manual test with Bachs sandbox

1. Set a sandbox key and URL and run `npm run dev`.
2. Complete the eligibility checker, open **Your plan** and click **Unlock complete plan**.
3. Pay with a Bachs sandbox test card. You return to `/payment/callback`, which verifies the payment before unlocking.
4. Cancel a checkout to see the cancelled state, then use **Data & purchases → Restore purchases** in a private window with the payment ID.

## Deployment (Vercel)

1. Import the repository in Vercel (framework: Next.js; defaults are fine).
2. **Production** environment: `BACHS_API_KEY=sk_live_…`, `BACHS_BASE_URL=https://api.bachs.io`, `BACHS_WEBHOOK_SECRET`, `NEXT_PUBLIC_SITE_URL=https://<your-domain>`. **Preview**: a sandbox key with `https://sandbox-api.bachs.io` and the sandbox webhook secret.
3. In the Bachs dashboard: enable NGN bank transfer and NGN card checkout, set the fee preference to customer pays, and add the webhook `https://<your-domain>/api/payments/webhook` for `checkout.completed`, `collection.succeeded` and `checkout.expired`.
4. Redeploy after changing environment variables. Then open `/api/payments/methods`: it should show `"configured": true`, `"mode": "live"` and both methods.

## Known limitations

- Receipts are tied to Bachs payment IDs. Anyone holding a valid payment ID can unlock its report, so treat it like a receipt code.
- The in-memory rate limiter and verification cache are per serverless instance (best effort).
- Express Entry CRS scores are not calculated, only the FSW 67-point eligibility grid.
