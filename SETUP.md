# Mirror: accounts + payments setup

Do these in order. Use Stripe **test mode** until step 8.

## 1. Install
    npm install
Local testing needs the Vercel CLI because Vite alone does not run `/api`:
    npx vercel dev

## 2. Supabase (login + database)
1. Create a project at supabase.com.
2. SQL Editor > New query > paste `supabase/schema.sql` > Run.
3. Authentication > Emails > "Magic Link" template: edit the body so it contains
   `{{ .Token }}` (the 6-digit code). Example body: `Your Mirror sign-in code: {{ .Token }}`.
   The app asks members to type that code, so they never leave the page.
4. Project Settings > API: copy the Project URL, the `anon` key, and the `service_role` key.

## 3. Stripe (test mode)
1. Products: you already have two Payment Links. Open each in the dashboard and note its
   Price ID (`price_...`): the $11.99/mo recurring one and the $4.99 one-time one.
   (Or create two new prices.)
2. Settings > Billing > Customer portal: turn it on (cancel, update card).
3. Create promotion codes (Products > Coupons) to replace the old hardcoded `MIRROR2026`.
   A 100% off code works for free testers and friends.

## 4. Deploy to Vercel + environment variables
Project Settings > Environment Variables (see `.env.example` for names):
- `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (the anon key is safe to expose)
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (secret, server only)
- `STRIPE_SECRET_KEY`, `STRIPE_PRICE_SUBSCRIPTION`, `STRIPE_PRICE_ONE_TIME`
- `SITE_URL` (your live address, no trailing slash)
Redeploy after adding them.

## 5. Stripe webhook
Developers > Webhooks > Add endpoint: `https://YOUR-SITE/api/stripe-webhook`
Events: `checkout.session.completed`, `customer.subscription.created`,
`customer.subscription.updated`, `customer.subscription.deleted`.
Copy the signing secret (`whsec_...`) into Vercel as `STRIPE_WEBHOOK_SECRET`, then redeploy.

## 6. Test end to end (test mode, card 4242 4242 4242 4242)
- Guest: upload a chat, buy the $4.99 option, finish in the new tab, original tab unlocks.
- Member: log in with email code, subscribe, original tab unlocks, "billing" link opens the portal.
- Cancel in the portal, confirm access is removed after the webhook fires.
- Check Stripe > Webhooks shows 200s, and Vercel > Logs shows no errors.

## 7. Update your copy and policies
The app no longer says "no data stored". Saved analyses (counts, percentages, dates, names)
live in your database; raw chat text never leaves the browser. Say so in a privacy policy
and terms before taking real payments.

## 8. Go live
Swap Stripe test keys/prices/webhook for live ones in Vercel and redeploy.

## Known limits
- The paywall hides content in the browser; someone technical can unhide it, because the
  analysis runs locally. Real protection means computing the paid sections server-side.
- "This chat only" resets when the page reloads or a new chat is analyzed. A one-time
  checkout link isn't single-use, so don't treat it as strict enforcement.
- `past_due` subscribers keep access (Stripe retries the card); change `ACTIVE_STATUSES`
  in `api/_lib/clients.js` and `src/account.jsx` to be stricter.
