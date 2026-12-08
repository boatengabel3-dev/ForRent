# Fie – Ghana rental marketplace

React + TypeScript + Vite front end (plain CSS, no Tailwind), Supabase (Auth, Postgres + RLS, Storage, Realtime, Edge Functions) and Paystack payments in GHS.

- Tenants pay **GH₵100** for 30 days of full search and landlord contact.
- Landlords pay **GH₵200 per property listing**; an administrator approves it before it is published.
- Amounts live in `platform_settings` (integer pesewas) and are computed **on the server**; the browser never sends an amount.

> **Status:** this code was written without access to a live Supabase project, a Paystack account or `npm install`, so it has **not been executed or tested end to end**. Follow "First run checklist" below before launch and expect to fix small issues. Nothing here is "live" until you configure and test it.

## Project layout

```
src/            React app (pages/public, tenant, landlord, admin, shared · components · lib · styles)
supabase/migrations/   001 tables · 002 functions+triggers · 003 RLS · 004 storage · 005 RPC/admin/maintenance · seed.sql (dev only)
supabase/functions/    initialize-payment · verify-payment · paystack-webhook · process-subscription · process-property-payment · _shared
```

## 1. Install

```bash
npm install
cp .env.example .env     # fill in the VITE_ values
npm run dev              # http://localhost:5173
npm run typecheck        # run this once and fix anything it reports
```

## 2. Supabase setup

1. Create a project at supabase.com.
2. **Database:** in the SQL Editor run, in order, `001_tables.sql`, `002_functions_triggers.sql`, `003_rls.sql`, `004_storage.sql`, `005_rpc.sql` (or `supabase db push` with the CLI).
3. **Auth → URL configuration:** Site URL = your app URL; add `http://localhost:5173/**` and your Vercel URL `/**` to Redirect URLs. Keep **Confirm email** enabled.
4. **Create the first administrator.** Admin cannot be chosen at signup (blocked by a database trigger). Register a normal account, then in the SQL Editor:
   ```sql
   update public.profiles set role = 'admin', role_locked = true where email = 'you@example.com';
   ```
   (Editor queries have no `auth.uid()`, so the protection trigger lets this through.) Log out and in again.
5. **Expiry job** (listing/subscription expiry + reminders): enable the `pg_cron` extension, then run  
   `select cron.schedule('fie-expiry', '0 * * * *', $$select public.expire_listings_and_subscriptions()$$);`
6. **Realtime:** `005_rpc.sql` adds `notifications` to the realtime publication. Verify under Database → Replication.
7. Optional dev data: after registering a landlord, run `seed.sql`. Rows are flagged `is_seed` and show a "Sample listing" badge. Do not run in production.

## 3. Edge Functions + Paystack

```bash
npm i -g supabase
supabase login && supabase link --project-ref YOUR-REF
supabase secrets set PAYSTACK_SECRET_KEY=sk_test_xxx APP_URL=https://your-site.vercel.app
supabase functions deploy initialize-payment verify-payment process-subscription process-property-payment
supabase functions deploy paystack-webhook --no-verify-jwt
```

In the Paystack dashboard (start in **test mode**):
- Settings → API Keys & Webhooks → **Webhook URL**: `https://YOUR-REF.supabase.co/functions/v1/paystack-webhook`
- Confirm Mobile Money (MTN, Telecel, AirtelTigo) and card channels are enabled for your Ghana business. AirtelTigo availability depends on Paystack.
- Callback URL is sent per transaction (`APP_URL/payment/callback`).

How payment safety works:
1. `initialize-payment` authenticates the user, checks role, reads the fee from `platform_settings`, creates a `pending` payment row with a unique reference and returns Paystack's checkout URL.
2. `verify-payment` (callback page) and `paystack-webhook` both call the same `settle()` which **fetches the transaction from Paystack**, then calls `apply_payment_result()`.
3. `apply_payment_result()` locks the payment row, checks amount, currency, reference and user, and is idempotent. It alone activates the subscription or moves the listing to `pending_approval`.
4. The webhook verifies the HMAC-SHA512 signature over the raw body (constant-time compare), de-duplicates events in `paystack_events`, and returns 500 on processing failure so Paystack retries.
5. Admins have no way to mark a payment successful.

## 4. Google OAuth

1. Google Cloud Console → APIs & Services → Credentials → OAuth client (Web). Authorised redirect URI: `https://YOUR-REF.supabase.co/auth/v1/callback`.
2. Supabase → Authentication → Providers → Google: paste Client ID and Secret, enable.
3. Role for Google sign-ups: chosen on the signup page (stored locally, applied once via `choose_initial_role`, never admin). Google from the login page defaults to tenant.

## 5. Environment variables

| Variable | Where | Notes |
|---|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | frontend / Vercel | public anon key only |
| `VITE_GOOGLE_MAPS_KEY` | frontend (optional) | enables the Maps Embed API; without it a keyless embed is used |
| `VITE_HERO_IMAGE_URL`, `VITE_SIGNUP_IMAGE_URL`, `VITE_TENANT_CARD_IMAGE_URL`, `VITE_LANDLORD_CARD_IMAGE_URL` | frontend (optional) | your own licensed Ghanaian property photos; gradients + Adinkra pattern are used if empty |
| `PAYSTACK_SECRET_KEY`, `APP_URL` | Edge Function secrets | never in the frontend |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | auto-injected into Edge Functions | never in the frontend |

## 6. Deploy to Vercel

Push to GitHub → import in Vercel → framework Vite → add the `VITE_` variables → deploy. `vercel.json` rewrites all routes to `index.html`. Then set `APP_URL` (Edge secret) to the Vercel URL and add it to Supabase redirect URLs.

## 7. First run checklist (do these on a test-mode project)

- [ ] Tenant and landlord signup + email verification, login/logout, forgot password, Google
- [ ] Role redirects; tenant cannot open `/admin` or `/landlord`
- [ ] Tenant pays GH₵100 with a Paystack test card/MoMo → access activates; replay the webhook → no double activation
- [ ] Failed/abandoned payment → no access
- [ ] Landlord adds property + photos → pays GH₵200 → status `Pending approval` → admin approves → appears in search
- [ ] Reject / request changes → landlord notified, can fix and resubmit without paying again
- [ ] Unpaid tenant sees 12 previews, no address, no phone; paid tenant sees all
- [ ] Contact landlord, landlord reply, report listing, admin resolves
- [ ] Try role escalation and direct REST updates from the browser console; they should fail
- [ ] Mobile layout on a real Android phone and iPhone

## Design notes and known limits

- Money is integer pesewas everywhere; `monthly_rent` and `agency_fee` are also stored in pesewas.
- Property photos use a **public** bucket (path contains unguessable UUIDs) so cards load fast; DB rows that reference them are only visible for published listings. Verification documents are in a **private** bucket (admin-only via signed URLs).
- Landlord profile photo/ID are uploaded in Profile Settings after email confirmation (no session exists at signup time).
- The map is a Google embed with a coordinate field and "use my location"; it is not a click-to-pin picker. Swap in Mapbox GL if you need that.
- No stock photos are bundled. Add your own via the env vars above.
- Privacy Policy and Terms are starter templates: have a Ghanaian lawyer review them.
- Rate limiting: payment initialisation (10/hour/user) and inquiries (15/day/tenant) are enforced; add Supabase/Cloudflare edge rate limits for sign-up and contact forms before launch.

## 8. Guided Onboarding Tour & Region Counts (`008_tour_progress.sql`)

1. Run `supabase/migrations/008_tour_progress.sql` in the Supabase SQL Editor after `007_views_reports_fixes.sql`. It adds:
   - `public.public_region_counts()` and expanded `public.get_property_previews()` so guests/unpaid browsers see accurate regional availability and rounded approximate coordinates before checkout.
   - `public.tour_progress` (with RLS for own updates and admin analytics) and `public.admin_tour_stats()` RPC for the Admin Tour Analytics panel.
2. Tour definitions live in `src/features/tour/tours.ts` and anchor IDs live in `src/features/tour/anchors.ts`:
   - Every fee and duration shown in tour copy is dynamically read from `platform_settings` via `useSettings()` and formatted with `ghs()`.
   - Add `data-tour="<anchor-id>"` attributes via `TOUR_ANCHORS` on interactive controls to register new steps.
   - Bump `TOUR_VERSION` in `src/features/tour/tours.ts` whenever onboarding steps change significantly and you want existing users to receive the updated tour once automatically.

