# Sublimation Earnings Tracker — starter v0.1

A personal earnings/CA ledger using Next.js, Supabase Auth + PostgreSQL (RLS), deployable to Vercel.

## Windows 11 setup

1. Install Node.js LTS and Visual Studio Code.
2. Extract this folder and open it in VS Code.
3. Open a terminal in the project folder and run `npm install`.
4. Create a free project at https://supabase.com/dashboard .
5. Open the Supabase SQL Editor and run `supabase/schema.sql`.
6. In Supabase Auth settings, enable email sign-in (email OTP/magic link) and configure Site URL to `http://localhost:3000` for local testing. Add your Vercel domain as an allowed redirect URL after deployment. Email delivery restrictions may apply on the free tier; a supported email provider may be required for production.
7. Copy `.env.example` to `.env.local` and put in your Supabase project URL and publishable key.
8. Run `npm run dev` and visit http://localhost:3000 .
9. Sign in using the email link. Add a work or CA entry, or if your ledger is empty use **Import my supplied historical totals**.

## Import caveat

Historical imports contain 14 aggregate rows, not all individual jobs. September and October have **no specified year** or individual job dates; this is preserved. August opening balance is user-provided. Final ₱5,000 CA is assumed to have been received. If this is not true, delete that transaction to restore the balance to ₱5,724.

Expected import: opening ₱18,039; earnings ₱30,925; CA ₱48,240; balance ₱724.

## Deployment

Push to a private GitHub repository. Import repository in Vercel as Next.js. Add environment variables `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel's project settings. Deploy, then add deployed URL to Supabase Auth URL configuration and allowed redirect URLs. Use proper email delivery/auth and review security policies before production.

## Accounting model

`balance = opening + sum(work) - sum(advance)`. Amounts are stored as integer centavos. Negative balance means an excess cash advance. `S` and `M` source markers are kept verbatim, not interpreted. Each ledger entry belongs to the authenticated user and RLS blocks other users from reading it.

## Initial limitations

- Legacy job lines are not individually imported; only the verified batch totals are used.
- Only creation and deletion are implemented (no editing or undo), and deletion is permanent.
- No monthly chart yet; a user can export the ledger as CSV.
- Passwordless email authentication must be configured in Supabase.
- This is a starter, not a finished financial product; back up data regularly and reconcile against actual payouts.
