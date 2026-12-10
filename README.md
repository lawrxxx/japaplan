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

Processing fees are paid by the customer (Bank Transfer: 1.5% capped at ₦2,000; Card: 2%) and shown alongside the report price and total before checkout.

User journey: home → explore country → select pathway → profile (eligibility) → preview → cost estimate → personalised plan preview → paywall → Bachs hosted checkout → server verification → premium report (HTML + PDF) → dashboard.

## Tech stack

- **Next.js 15** (App Router) + **TypeScript**
- **Tailwind CSS v4** + shadcn/ui-style components (Radix primitives, `class-variance-authority`) in `src/components/ui`
- **lucide-react** icons, **Geist** font (bundled locally, no network fetch at build time)
- **localStorage** for profile and progress, **IndexedDB** for generated reports
- **Bachs** for hosted NGN payments; serverless **route handlers** for checkout creation, webhook handling, and verification
- **jsPDF** for client-side PDF reports
- **zod** for API input validation, **vitest** for tests
- Deploys to **Vercel**. No database, no registration, no Supabase or Firebase.

## Architecture

```
src/
  app/                      pages (App Router) + API route handlers
    api/payments/methods      GET: enabled NGN corridors from Bachs checkout settings (cached 5 min)
    api/payments/initialize   POST: price & fee computed server-side → Bachs hosted checkout session
    api/payments/verify       POST: verify a checkout ID (chk_…) with Bachs (or legacy jp_…)
    api/payments/entitlements POST: re-verify stored payment IDs → unlocked products
    api/payments/recover      POST: restore by payment ID (chk_… or legacy jp_…)
    api/payments/webhook      POST: Bachs V2 HMAC-SHA256 webhook receiver (idempotent cache warmer)
    api/reports/generate      POST: verify, then build the premium report SERVER-SIDE
  components/ui             shadcn-style primitives
  components/site           layout and shared UI
  components/premium        paywall + report renderer
  data/                     countries, pathways, fees, estimates, products (prices), Bachs corridors/fees
  lib/
    eligibility.ts          rules engine + Canada FSW / Australia points estimates
    costs.ts                cost lines and totals
    roadmap.ts              7 stages and task generation
    storage/schema.ts       versioned local schema + migrations
    storage/local-store.ts  localStorage external store (useSyncExternalStore)
    storage/idb.ts          IndexedDB wrapper (reports)
    storage/repository.ts   DataRepository interface (swap for a cloud repo later)
    payments-client.ts      checkout, verification, entitlements, recovery
    server/                 server-only: Bachs client, legacy Paystack read-only helper, entitlements, webhook, report builder
    pdf.ts                  PDF export
```

### Payment methods and checkout

`/checkout?product=…` loads enabled NGN payment corridors from `GET /api/payments/methods`, which queries Bachs `GET /v1/accounts/checkout/settings` (cached 5 minutes per server instance) and exposes only corridors enabled on the Bachs account in Nigerian-first order: **Bank Transfer** (`NGN_BANK_TRANSFER`, default when enabled) and **Card** (`NGN_CARD`).

Before redirecting to Bachs Hosted Checkout, the page shows the **report price**, **processing fee**, and **total to pay**:
- The server creates the Bachs session (`POST /v1/checkout-sessions`) with `pricing: { currency: "NGN", name, amount }` set to the base report price only and `customer_bears_fee: true`, restricted to the chosen corridor via `payment_method_types`. Bachs adds the processing fee on top, preventing double-charging.
- The client sends `expectedTotalNgn`, and the server returns HTTP `409` (`code: "total_changed"`) if the total changed.
- Reopening checkout for an unexpired pending session with the same product, method, and email reopens the same `checkout_url` instead of creating a duplicate session. The dashboard also displays a **Continue payment** button for unexpired sessions.

Statuses: **success** unlocks only after server verification. **Pending** (common for bank transfer) unlocks nothing, retries automatically on `/payment/callback`, and stays on the dashboard with **Continue payment** and **Check status**. **Failed**, **expired**, **underpaid**, and **cancelled/abandoned** payments never unlock anything.

### Payment security model

- The **browser never sets the charge amount**. `initialize` looks up the price in `src/data/products.ts`, subtracts bundle upgrade credit only for purchases **verified with Bachs** (or legacy Paystack) that belong to the same buyer email, and refuses (HTTP `409`) if the product is already owned.
- Checkout sessions carry metadata `{ app: "japaplan", product_id, client_id, payment_method, corridor, credited_references?, plan_snapshot? }`.
- **Verification** (`GET /v1/checkout-sessions/{checkout_id}`) requires: checkout `status === "completed"`, charge `status` of `"succeeded"` or `"overpaid"`, `currency === "NGN"`, `metadata.app === "japaplan"`, a known `product_id`, checkout `amount` equal to the server price in kobo, and `amount_paid` at least that price.
- **Premium content is generated on the server** (`/api/reports/generate`) only after every payment ID is re-verified. `localStorage` is never treated as proof of payment.
- A redirect to `/payment/callback?checkout_id=chk_…` proves nothing by itself: the page always calls `/api/payments/verify`.
- **Webhooks** (`POST /api/payments/webhook`): verifies `X-Bachs-Signature-V2` (`t=…,v1=…`, accepting any matching `v1` for secret rotation) with fallback to `X-Bachs-Signature` + `X-Bachs-Timestamp`, using HMAC-SHA256 over `"{t}.{raw}"` with a 300-second replay window. Returns `400` for invalid signatures and `503` when Bachs cannot be reached or the checkout is not paid yet (triggering retries). Deduplicates by event `id`.
- **Recovery (cross-device)**: the payment ID (`chk_…`) is the proof. `recover` re-verifies it with Bachs and returns the receipt plus the plan answers saved in `plan_snapshot` (profile without name, chosen pathway).
- **Earlier purchases**: pre-migration `jp_…` Paystack references remain supported read-only via `src/lib/server/legacy-paystack.ts` when a live `PAYSTACK_SECRET_KEY` (`sk_live_…`) is kept in the environment; otherwise the UI directs the buyer to contact support.
- `BACHS_API_KEY` and `BACHS_WEBHOOK_SECRET` are only read in `server-only` modules and never reach the browser. Sandbox keys are refused when `VERCEL_ENV=production`.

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
cp .env.example .env.local
```

Add your Bachs **sandbox** secret key (`sk_sandbox_…`) and `BACHS_BASE_URL=https://sandbox-api.bachs.io` to `.env.local`, then:

```bash
npm run dev
```

Open http://localhost:3000. The free tools work without a Bachs key. Note that Bachs refuses `localhost` in `success_url`, so local end-to-end callback testing uses the mock server (`tests/e2e/mock-bachs.mjs`) or a public tunnel URL.

### Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `BACHS_API_KEY` | For payments | `sk_sandbox_…` (dev/preview) or `sk_live_…` (production). Server-side only. Never prefix with `NEXT_PUBLIC_`. Sandbox keys are refused when `VERCEL_ENV=production`. |
| `BACHS_BASE_URL` | For payments | `https://api.bachs.io` (production) or `https://sandbox-api.bachs.io` (preview/dev). Must match the key mode. Localhost URLs are allowed only when `JAPAPLAN_E2E=1` and outside production. |
| `BACHS_WEBHOOK_SECRET` | For webhooks | Signing secret from Bachs Developer Portal → Webhooks. Used to verify `X-Bachs-Signature-V2` on `/api/payments/webhook`. |
| `NEXT_PUBLIC_SITE_URL` | Recommended in production | Public site origin for Bachs `success_url` and `cancel_url`, e.g. `https://japaplan.vercel.app`. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Optional | Shown on `/contact`. |
| `PAYSTACK_SECRET_KEY` | Optional (legacy only) | Read-only live key (`sk_live_…`) used solely to keep pre-migration `jp_…` purchases verifiable. Never starts new Paystack payments. |
| `JAPAPLAN_E2E` | Tests only | Set to `1` locally to permit a localhost `BACHS_BASE_URL` pointing to `tests/e2e/mock-bachs.mjs`. Ignored when `VERCEL_ENV=production`. |

## Testing

### Unit and integration tests

```bash
npm test
npm run typecheck
npm run lint
```

These cover pricing and upgrade credits, eligibility rules and points grids, cost calculations, local data migrations, Bachs config and corridor filtering, NGN fee calculation, Bachs V2/V1 webhook signature verification, and **server-side payment verification** against mocked Bachs sessions (and legacy Paystack fallback): underpayment, fee-baked mismatch, wrong currency, pending/failed/expired/cancelled/refunded states, foreign sessions, forged upgrade credits, and malformed IDs.

### End-to-end tests (browser + mock Bachs)

The e2e scripts use Playwright (`npm i -D playwright && npx playwright install chromium` if you don't have it).

```bash
npm run build
```

Terminal 1 — start the Bachs mock:

```bash
MOCK_PORT=4556 npm run e2e:mock
```

Terminal 2 — start the production Next.js server pointed at the mock:

```bash
JAPAPLAN_E2E=1 BACHS_API_KEY=sk_sandbox_e2emock000000000000 BACHS_BASE_URL=http://localhost:4556 BACHS_WEBHOOK_SECRET=whsec_e2e_test_secret npx next start -p 3123
```

Terminal 3 — run the e2e suites:

```bash
node tests/e2e/checkout.cjs
node tests/e2e/premium.cjs
node tests/e2e/rcip.cjs
node tests/e2e/journey.cjs
```

- `checkout.cjs` runs on mobile and desktop: verifies method ordering (Bank Transfer first, then Card), upfront price/fee/total display, base-price-only + `customer_bears_fee: true` request payload, pending checkout resume (banner, dashboard **Continue payment**, and duplicate-click reuse), failed/underpaid/expired/cancelled non-unlocking paths, successful card checkout, owned-product guard, `409 total_changed` check, browser amount tampering rejection, and V2 webhook signature + 503 retry + idempotent deduplication.
- `premium.cjs` buys an individual report, checks the discounted bundle price and fee total, completes the bundle checkout, generates the report, downloads the PDF, checks duplicate prevention, rejects a forged local receipt, and restores purchases + plan answers on a fresh browser using `checkout_id`.
- `rcip.cjs` walks Canada's RCIP flow on mobile and desktop through bundle purchase, report generation, and PDF download.
- `journey.cjs` walks the free planning flow on an iPhone viewport including `/payment/callback?checkout_id=chk_test123456`.

## Deployment (Vercel)

1. Push the repository to GitHub and import it in Vercel (framework: Next.js; defaults are fine).
2. Add environment variables in **Vercel → Project → Settings → Environment Variables**:
   - **Production:**
     - `BACHS_API_KEY=sk_live_…` (scopes: `payments:read`, `payments:write`, and checkout settings access)
     - `BACHS_BASE_URL=https://api.bachs.io`
     - `BACHS_WEBHOOK_SECRET=…` (from the Bachs webhook endpoint)
     - Optional: `NEXT_PUBLIC_SITE_URL=https://japaplan.vercel.app`
     - Optional (only if you have pre-migration Paystack buyers): `PAYSTACK_SECRET_KEY=sk_live_…`
   - **Preview:**
     - `BACHS_API_KEY=sk_sandbox_…`
     - `BACHS_BASE_URL=https://sandbox-api.bachs.io`
     - `BACHS_WEBHOOK_SECRET=…` (sandbox webhook secret)
3. Configure **Bachs** (Developer Portal & Settings):
   - Register webhook endpoint `https://japaplan.vercel.app/api/payments/webhook` subscribed to `checkout.completed`, `collection.succeeded`, and `checkout.expired`.
   - Enable `NGN_BANK_TRANSFER` and `NGN_CARD` corridors.
   - Set **Settings → Checkouts** fee preference to **Customer pays** as an account-level backstop alongside per-session `customer_bears_fee: true`.
4. Redeploy so the environment variables take effect.

## Known limitations

- Receipts are tied to Bachs checkout IDs (`chk_…`). Anyone holding a valid payment ID can unlock its report, so treat payment IDs like a receipt code.
- The in-memory rate limiter, checkout settings cache (5 min), webhook event deduplication set, and verification cache are per serverless instance (best effort).
- Express Entry CRS scores are not calculated, only the FSW 67-point eligibility grid.
