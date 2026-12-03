# CIAGARS V3 — safe upgrade

Extract into a new folder, not over your working V2. Copy the exact `.env.local` from the working V2 into the new root. Do not create new accounts or Supabase projects. Run `npm ci`, `npm run typecheck`, `npm test`, `npm run dev`. Stop V2 first to use port 3000. Use Node 20.9+ (prefer a supported LTS). Existing SQL does not need to be rerun for reports.

## Features
Reports are computed from the same role-scoped ledger as V2. Date presets are based on browser-local today, Monday–Sunday weeks, inclusive ranges. All-time includes historical entries with missing dates; bounded dates exclude them and disclose the count. Opening balances are separate from work-minus-advances. Owner worker filter controls report scope. Print / Save PDF uses browser print, not a server-generated payroll receipt. No payment is recorded. Category breakdown reflects earnings, not sales or productivity hours. Owner remains read-only.

## Optional audit repair
The bundled Lesson 3 BEFORE UPDATE trigger returns OLD on updates, which can silently prevent edits. If your live database still uses that exact trigger/function, have your administrator review and apply `supabase/optional_audit_update_fix.sql` after backup. Do not rerun schema.sql or reset the database. This repair is optional and has not been applied or tested against your database. Check that an edited test entry persists and that an audit snapshot exists.

## Verification
TypeScript and four report unit tests passed in the authoring environment. Production build, browser printing, live Supabase and role policy integration are not verified. Test both roles, worker selection, date filters, historical entries, dark mode and print preview before production. Root layout retains html/body and narrowly suppresses root HTML hydration warnings (e.g. browser extension attributes). Disable offending extension if needed. No credentials bundled; reuse your original environment. The existing app assumes the live role/access-request schema from later lessons, which is not fully represented in the bundled SQL. This is not a fresh-database installer.

## Deferred
Saved pricing, approvals, full audit viewer and installable/offline PWA are not implemented. They need further requirements and security review. No live database or deployment changes made.
