# JapaPlan

**Thinking about moving abroad? Find out which countries may suit you, how much you might need and what to do next.**

JapaPlan is a mobile-first migration planning web app covering five destination countries: **Canada, the United Kingdom, Australia, New Zealand and Germany**. Users complete a short plain-English assessment to receive a genuinely useful **Free Migration Report (₦0)** (shown immediately and emailed as a secure cross-device link), and can optionally unlock the **Full Migration Report (₦3,000 once)** via Bachs.

> JapaPlan provides planning information and preliminary assessments only. It does not submit visa applications, guarantee approval, replace official government immigration websites or provide regulated immigration advice.

---

## Report options

| Free Migration Report (₦0) | Full Migration Report (₦3,000 once) |
| --- | --- |
| 1. Your profile summary | 1. Detailed migration profile |
| 2. Countries worth exploring (all 5 countries) | 2. Personalised country recommendations |
| 3. General overview of possible visa options | 3. Country-by-country pathway analysis |
| 4. Broad relocation cost estimate in naira | 4. Detailed preliminary requirements breakdown |
| 5. General document checklist | 5. Itemised naira budget & monthly savings plan |
| 6. Recommended next steps + saved report link | 6. Personalised document checklist |
| No payment or marketing opt-in required | 7. Dated step-by-step migration plan + PDF download |
| | 8. Next steps and official government resources |

Processing fees are paid by the customer (Bank Transfer: 1.5% capped at ₦2,000; Card: 2%) and shown alongside the report price and final total before checkout. Previously verified individual purchases remain honoured and count as credit toward the ₦3,000 Full Migration Report.

---

## Architecture

- **Next.js 15** (App Router) + **TypeScript** + **Tailwind CSS v4**
- **5 supported countries**: Canada (`CAD`), United Kingdom (`GBP`), Australia (`AUD`), New Zealand (`NZD`), Germany (`EUR`)
- **Bachs** hosted NGN checkout (`src/lib/server/bachs.ts`, `checkout.ts`, `entitlements.ts`, `webhook.ts`) with server-side verification only
- **Server-side lead, report & analytics store** (`src/lib/server/store.ts`): Upstash Redis / Vercel KV REST API (with local `.japaplan-data/store.json` fallback in dev/test; no Supabase or Firebase)
- **Automated email delivery & consented follow-ups** (`src/lib/server/email.ts`, `followups.ts`): Resend REST API (with safe simulation mode when unconfigured or during testing)
- **Official Meta WhatsApp Business Cloud API** (`src/lib/server/whatsapp.ts`, `/api/whatsapp/webhook`): strictly opt-in only, with `STOP` opt-out handling
- **Daily cron follow-up scheduler** (`vercel.json` -> `GET /api/cron/followups`)
- **Protected Admin Dashboard** (`/admin`): password-authenticated lead table with filters (`country`, `freeReport`, `consent`, `purchased`), conversion/revenue analytics, and manual follow-up trigger

---

## Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `BACHS_API_KEY` | For payments | `sk_live_...` in Production, `sk_sandbox_...` in Preview/dev. Server-side only. |
| `BACHS_BASE_URL` | For payments | `https://api.bachs.io` (Production) or `https://sandbox-api.bachs.io` (Preview/dev). |
| `BACHS_WEBHOOK_SECRET` | For webhooks | Signing secret from Bachs Developer Portal -> Webhooks (`X-Bachs-Signature-V2`). |
| `NEXT_PUBLIC_SITE_URL` | Recommended | Public site URL, e.g. `https://japaplan.vercel.app`. |
| `UPSTASH_REDIS_REST_URL` | Recommended in production | Upstash Redis (or Vercel KV) REST URL for persistent leads, saved report links and analytics. |
| `UPSTASH_REDIS_REST_TOKEN` | Recommended in production | Upstash Redis REST token. |
| `RESEND_API_KEY` | For live emails | Resend API key for report delivery and consented Day 1/3/5/7 follow-ups. |
| `EMAIL_FROM` | For live emails | Verified sender address in Resend, e.g. `JapaPlan <reports@yourdomain.com>`. |
| `WHATSAPP_ACCESS_TOKEN` | Optional | Official Meta WhatsApp Cloud API permanent token (opted-in users only). |
| `WHATSAPP_PHONE_NUMBER_ID` | Optional | Meta WhatsApp Business phone number ID. |
| `WHATSAPP_VERIFY_TOKEN` | Optional | Webhook verify token for `GET /api/whatsapp/webhook`. |
| `ADMIN_PASSWORD` | For `/admin` | Password (8+ chars) to access `/admin`. |
| `APP_SECRET` | Recommended | Random 32+ char secret for signing admin sessions and one-click unsubscribe tokens. |
| `CRON_SECRET` | For Vercel Cron | Secret sent by Vercel Cron in `Authorization: Bearer <CRON_SECRET>` to `/api/cron/followups`. |
| `PAYSTACK_SECRET_KEY` | Optional (legacy only) | Read-only live key (`sk_live_...`) strictly to keep pre-migration `jp_...` purchases verifiable. |

---

## Testing

```bash
npm run typecheck
npm run lint
npm test
npm run build
```

End-to-end Playwright tests run against `tests/e2e/mock-bachs.mjs` (`MOCK_PORT=4556 npm run e2e:mock`) and `next start -p 3123` with `JAPAPLAN_E2E=1` (all emails and WhatsApp messages stay in safe simulated mode during testing).
