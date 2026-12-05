# CIAGARS V5.2 — Financial reliability and mobile

Based on the flat V5.1 archive. No new npm dependencies. Monthly carryover, Philippine accounting dates, existing accounts, owner read-only access and PWA/offline queue retained.

## Setup
Extract to a new folder (package.json must be directly inside it). Copy the working .env.local from your existing project, never commit it. Run npm ci, npx next typegen, npm run typecheck, npm test, npm run build. For PWA tests use npm start after building.

## Changes
- Header/footer version, sticky top navigation and mobile bottom navigation.
- Exact positive centavo arithmetic, two decimal places, database range checks, real dates; new entries must be dated no later than today (Manila). Existing undated legacy entries may remain undated. This intentionally disallows future-dated entries.
- Duplicate warnings use matching worker, type, date, amount and transaction details in loaded records and local queue. Legitimate repeats can be confirmed; no automatic removal. This is not a cross-device uniqueness guarantee.
- Save/delete in-flight guards; edits compare returned values instead of assuming a successful UPDATE persisted. Unconfirmed results should be checked before retry.
- Ledger reconciliation shows signed total, carryover difference, potential duplicates, arithmetic discrepancies and undated records. It checks loaded records, not bank payments or independent payroll reconciliation. Old records are not rewritten.
- Stale/load status, refresh request ordering, and print button disabled when data is stale. CSV exports still require the user to verify freshness.
- Audit viewer reads previous UPDATE/DELETE snapshots; optional SQL fixes the old trigger that returned OLD and adds read-only viewer access, server validation. Audit records are not full before/after snapshots or tamper-proof against database admins. Existing owner policy assumptions must be reviewed.
- Pending request IDs cannot overwrite different local queued data; existing server receipt mechanism retained. Queue is still browser localStorage, not encrypted; no background sync or remote push.
- Service worker update button asks before reloading; saved pending entries remain in browser storage. Unsaved form text will be lost. Production only.
- GitHub Actions workflow checks typegen, TypeScript, unit tests, service worker syntax, build. No live credentials needed. Workflow has not yet run on GitHub.

## Database hardening (optional but recommended before calling V5.2 fully validated)
Back up database and export ledger CSV; CSV alone is not a full backup. Review supabase/v5_2_integrity.sql with your administrator and run on staging first. It uses existing app_users role model, preserves ledger records and audit snapshots, changes the audit trigger and enforces validation for new/updated entries. Legacy rows with inconsistent math must be corrected before editing; older queued entries with invalid dates/math may fail and remain pending. Sync pending entries before rollout. No need to rerun schema.sql. Existing V5 offline sync migration still required if enabling NEXT_PUBLIC_OFFLINE_SYNC=true. Do not apply either migration blindly to production.

## Deploy
From the existing GitHub-connected repo, clean working tree, switch to main and pull --ff-only, create upgrade-v5.2, copy V5.2 source including .github (exclude .git, .env*, node_modules, .next, .vercel; copy .env.example separately if needed). Review changes, run checks, commit, push, test Vercel preview, merge PR to main, verify production version and records. Do not test destructive writes against real payroll data. Keep production Supabase settings unchanged. No live deployment or database changes were made when packaging.

## Validation
20 unit tests and TypeScript passed using dependencies extracted from original uploaded archive; service worker syntax checked. Production build attempted but Linux SWC download blocked by DNS/network restrictions. Clean npm ci, GitHub workflow, real browser/mobile and live database migration tests remain to be verified. No secure offline storage, MFA, automated database backups or locked payroll periods in this release.
