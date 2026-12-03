# CIAGARS V2.0

## Run locally
Use Node.js 22. Copy `.env.example` to `.env.local` and restore your existing Supabase project URL, publishable key and optional application URL. Never use a service-role key in the browser.

```sh
npm ci
npm run typecheck
npm run dev
```

Open http://localhost:3000. For production run `npm run build` then `npm start`.

## Changes
Responsive dashboard, quick navigation, persistent theme, earnings/advance comparison, paginated history (15 rows), filtered CSV export, spreadsheet formula escaping, explicit refresh, batched database reads, ownership-scoped deletion and improved keyboard focus. Existing schema, roles, historical periods and balance semantics are retained. No new migration is required for an already working installation. Do not rerun schema scripts on a live database without reviewing them.

## Verification
TypeScript passed in the upgrade environment. Production build was attempted but blocked by unavailable Linux SWC dependency and network access. Browser and live Supabase integration tests were not performed. Before deploying, verify worker login, owner approval and read-only access, add/edit/delete, historical dates, CSV exports, password recovery, mobile layout and dark mode. Review existing Supabase RLS policies and audit triggers separately. No database changes or deployment were performed.

The archive excludes local environment configuration, Git history, installed dependencies and generated build output. Restore your existing configuration locally.
