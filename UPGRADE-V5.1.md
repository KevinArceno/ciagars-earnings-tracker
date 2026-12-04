# CIAGARS 5.1.0 — Monthly carryover

Extract this flat archive to a new directory, e.g. D:\CIAGARS-V5.1. Copy the working V5 `.env.local` into it. Do not overwrite your original project or copy secrets into Git. Run `npm pkg get version` (5.1.0), `npm ci`, `npm run typecheck`, `npm test`, `npm run dev`. For production/PWA, run `npm run build` then `npm start` instead.

## Accounting policy
- Current month follows Asia/Manila automatically, including an open app (clock checked every second and on focus/visibility). Historical selection remains selected until Current month is pressed.
- Carryover is the signed sum of dated transactions strictly before the selected month plus the undated historical baseline. Current month totals use the entry date, not creation/sync time. Closing = carryover + new opening entries + work - advances. No synthetic opening entry or scheduled job, and no new database migration for this feature.
- Undated legacy rows have no reliable year, so they are treated as a baseline for every dated month. This is an explicit accounting assumption; historical months before those actual transactions cannot be reconstructed accurately without assigning verified dates. The original rows remain unchanged.
- New opening entries, work and advances are zero if no confirmed entries exist in the new month. The carryover may be positive or negative. Corrections to earlier dates recalculate subsequent months; these are live calculated statements, not locked month-end snapshots.
- Owner summary separates positive worker balances from excess advances. Combined signed closing is also shown. Month history lists the selected month and 11 preceding months. Transaction filters remain independent, defaulting to all history; the existing running balance column remains entry-ID ordered, not a historical month-end snapshot.
- Monthly printable reports include carryover and closing, including months with no new activity. Other report periods retain their existing activity reporting.
- Offline pending transactions do not count until confirmed. Existing V5 offline sync requires its optional SQL migration and environment flag; no changes to that migration or to authentication.

## Deployment
Update the existing GitHub repository on a preview branch, preserving .git, environment configuration and deployment-specific settings. Copy the changed source files and package files; exclude node_modules, .next and .env.local. Verify the preview with the existing Supabase environment variables before merging to your production branch. Do not rerun database schema scripts.

## Verification
TypeScript and 13 unit tests passed using available dependencies. Production build and live browser/database/mobile checks are not verified in this environment. Verify actual historical baseline and balances against your records before relying on the new monthly reports.
