# CIAGARS 6.1.2 — GCash evidence, security and UX (staging candidate)

Do not deploy until database, browser and build validation pass. No production changes were made.

## Changes
- Role-aware dashboard headings, balance priority, shortcuts and mobile payments navigation.
- Worker QR registration, replacement and logical removal; private authenticated downloads and previews.
- Owner guided payment preparation binds a request to worker, actor, approved recipient revision and amount. A previously prepared recipient can be recorded after its profile changes, subject to the existing same-day and outstanding balance checks. Never resend because recording fails.
- Payment recording uses the existing serialized/idempotent ledger RPC through a new wrapper. Evidence is attached separately after recording; retry the attachment, not payment. Historical receipts are backfilled with metadata only; historical ledger rows are untouched.
- Receipt filters, masked mobile snapshot, remarks, evidence and acknowledgment display; print CSS.
- Changed files: app/page.tsx, app/payroll.tsx, app/gcash-profile.tsx, app/globals.css, package.json, package-lock.json, public/sw.js, tests/worker-gcash.test.cjs. New: app/private-image.tsx, lib/private-image.ts, supabase/v6_1_2_payment_evidence.sql, tests/payment-evidence.test.cjs, this guide.

## Install (Windows PowerShell)
Extract flat archive into D:\CIAGARS-V6.1.2. Create .env.local using .env.example and **staging** Supabase URL and publishable key; do not copy production credentials for write tests.

```powershell
cd "D:\CIAGARS-V6.1.2"
npm pkg get version
npm ci
npm test
npx next typegen
npm run typecheck
npm run build
npm run dev
```
Open http://localhost:3000.

## Staging database
Use a separately provisioned Supabase project with synthetic workers. Apply existing schema and migrations in their documented order through V6.1.1, then run `supabase/v6_1_2_payment_evidence.sql` in SQL Editor. Back up and verify restoration before any production migration. Existing admin grants are preserved; do not grant all viewers payroll access. The migration creates private `worker-gcash-qr` and `payroll-payment-evidence` buckets (5 MB, JPEG/PNG/WebP). Workers access their QR and linked evidence; payroll admins access current QR and evidence. Direct image mutation/deletion is denied. The old profile submission and payroll RPC grants are retired; installed V6.1.1 clients must update before payment operations resume. Confirm storage policies in staging with real authenticated sessions; restrictive policies may interact with existing custom policies.

## Validation and limitations
Baseline tests: 31 passed. Updated tests: 38 passed, using globally installed TypeScript via NODE_PATH because npm ci could not obtain dependencies. Existing wiring assertion was updated for the new RPC name. New tests include four image validation unit tests and three SQL source-wiring checks; these are not runtime database security tests. All 17 app/lib TS/TSX files syntax-transpiled with no diagnostics; not a full typecheck. Service worker passed node --check. npm ci offline failed ENOTCACHED (undici-types); online attempt timed out. Full typecheck failed due to missing React/other dependencies; Next build could not run (next not found); typegen unavailable. SQL was inspected and policy parentheses checked, not parsed or executed by PostgreSQL. No staging database or browser test was available. No screenshots of a running app. Verify all these before release.

Known gaps: image signature and decode checks run in browser, while storage only enforces MIME and size; direct API byte validation requires a trusted server-side upload endpoint before production. QR authenticity is not verified. Upload shows indeterminate status rather than byte progress. Prepared transfers still must satisfy original same-day and balance rules; cross-day and changed-balance exceptions require controlled administrative reconciliation not yet implemented. Preparation cancellation is local only; no server cancellation or expiry. Historical QR files and orphan uploads remain private; operator must review and remove unlinked objects using Storage API/dashboard during a maintenance window after checking all current profiles, historical revisions and receipt attachments. Do not delete storage metadata via SQL. Evidence retry path saved locally after successful upload; lost responses can leave orphans. Existing receipt details cannot be replaced by clients. No complete pagination, separate cash/other classifications, or all requested reconciliation metrics. Existing worker view remains a single-page dashboard with role-aware enhancements, not a full redesign. Signed URLs not used; authenticated download to temporary blob URLs. Browser caching behavior needs verification. Verify role isolation, direct RPC bypass, concurrent settlements, duplicate references, recovery after network failure, old-client behavior, QR revision change, image upload, acknowledgment, printing, mobile layout and theme.

## Deployment gate
After staging passes and a restorable backup is verified, pause payroll, coordinate migration and client update; no automatic deploy. In original Git-connected folder:

```powershell
cd "D:\sublimation-earnings-starter (1)\sublimation-earnings-starter"
git status
git switch main
git pull --ff-only origin main
git switch -c upgrade-v6.1.2
robocopy "D:\CIAGARS-V6.1.2" "." /E /XD .git node_modules .next .vercel /XF ".env*" next-env.d.ts *.tsbuildinfo
git status
git diff
git check-ignore .env.local
git ls-files -- .env.local
```
Check robocopy exit code (<8 usually success), review obsolete files and secrets. Run validation again, then git add ., git diff --cached --name-only, commit and push upgrade branch. Configure Vercel preview to staging credentials. Only after authorization and verification merge fast-forward to main and push. Check production logs and balances, permissions and PWA update. Tag v6.1.2 only after successful release; retain v6.1.1. Frontend rollback alone cannot restore retired RPC grants; use reviewed compatible database rollback or restore plan, never blindly restore over new payments.

Roadmap remains V6.2 worker management/custom rates, V6.3 cash advance approvals, V6.4 advanced accounting, V7 job orders, V8 analytics.
