# CIAGARS 6.2.0 — Smart Business Experience Edition (staging)

Baseline: CIAGARS-V6.1.2-login-fix-staging-flat.zip. This is a source-level staging candidate, not a production release.

## Features
- Owner command center and worker earnings-wallet presentation, with real ledger values from the selected worker/month. This is not stored electronic money.
- Realtime INSERT/UPDATE notifications invalidate ledger reads; payload contents are not used. Visible-tab 30-second polling and focus refresh pick up other changes, including deletions. Subscription status is not proof that publication or RLS is configured correctly.
- Interactive six-month chart with earnings, advances and payroll measures; existing accounting reports and 12-month history retained.
- Local rule-based, read-only business assistant for monthly totals, carryover, balances and recorded payroll. It is not an LLM or an external AI integration; no API key or external AI charges. No revenue/cash/profit inference from payroll data.
- Voice-to-draft for workers (existing worker permissions only), with typed fallback: `work 50 at 15 for jerseys` or `advance 500 for supplies`. Positive amount and existing financial checks apply. Review the normal form and explicitly Save; no direct voice writes. Browser speech recognition can process audio remotely; explicit consent is required, availability varies, and no audio is stored by CIAGARS.
- Recent-payment notification center with session-only read state; not push notifications or durable cross-device alerts. Existing notification settings remain.
- Search/command palette (Ctrl/Cmd+K) for authorized loaded ledger rows and navigation, not a server-wide search. Limited to 12 results.
- Per-user device-local widget visibility preferences; no financial data stored in those preferences.
- Fullscreen monitor with in-page fallback; use Exit monitor or Escape. Privacy screen hides the dashboard but is not a security lock. Sign out on shared devices.
- Monthly statement and receipt summary sharing uses native share or clipboard, requires confirmation and omits signed URLs, account numbers and reference numbers from receipt summary. Existing print/save PDF is retained; use authorized recipients only.
- Responsive styles, dark/light theme and reduced-motion support; mobile home points to the smart hub.

## Files
New: app/smart-dashboard.tsx, lib/smart.ts, tests/smart.test.cjs, supabase/v6_2_optional_realtime.sql, this document. Modified: app/page.tsx, app/payroll.tsx (share button only), app/globals.css, package.json, package-lock.json, public/sw.js. Auth config, financial math, offline queue, GCash profile, private image code, and prior SQL migrations are unchanged.

## Windows PowerShell (commands individually)
Extract flat ZIP into D:\CIAGARS-V6.2. Use separate staging Supabase credentials in .env.local (copy .env.example and replace placeholders). The working old .env.local may point at production; do not use it for experimental writes.

```powershell
cd "D:\CIAGARS-V6.2"
npm ci
npm test
npx next typegen
npm run typecheck
npm run build
npm run dev
```
Open http://localhost:3000. Expect package version 6.2.0 and 49 tests. Do not clear browser storage if pending entries exist.

## Database
No required new schema migration for V6.2 if V6.1.2 migration is already installed. For true realtime, verify authenticated worker and viewer SELECT RLS in staging, then run optional `supabase/v6_2_optional_realtime.sql` in staging SQL Editor or enable ledger_entries in the existing supabase_realtime publication. Polling works without publication. No RLS or grant changes. If still on V6.1.1, follow the existing UPGRADE-V6.1.2.md first; old payroll RPC compatibility and rollout restrictions remain. Never execute experimental migrations in production.

## Actual checks
Baseline 41/41; upgraded 49/49 via global TypeScript and Node test runner (`NODE_PATH=$(npm root -g) npm test` in Linux sandbox). Eight new tests (seven unit tests, one source-wiring test). Syntax-only transpilation 20 TS/TSX files, service worker syntax check and archive verification. Offline npm ci failed ENOTCACHED (undici-types); network attempt timed out. Full TypeScript semantic check, Next typegen and build, browser tests, actual auth and Realtime, speech, native share, print and authenticated DB tests not performed. No live database or deployment contacted. Prior V6.1.2 limitations remain, including trusted server-side image byte validation, orphan cleanup, preparation expiry and reconciliation exceptions. Do not consider production-ready.

## Acceptance checks
Verify login for worker and owner; compare old/new ledger totals including positive/negative monthly carry; verify worker isolation with two accounts and viewer permissions; test realtime from two sessions plus polling on deletion; check search scope and exact selected record; check voice draft replace confirmation and duplicate guard; verify payment recording, reference uniqueness, evidence, QR approval, receipt, acknowledgment, sharing and printing; test privacy, fullscreen and browser back/escape; verify mobile layout, dark theme, slow network, logout and PWA update with pending queue. Test concurrent payments and storage RLS before deployment.

## Deployment / rollback
Keep working V6.1.2 login-fix and production baseline. Back up and verify restoration of database; complete staging acceptance and existing V6.1.2 security checks. In original Git-connected folder, check status, switch main, pull --ff-only, create upgrade-v6.2 branch, copy source (exclude .env*, node_modules, .next, .git, .vercel, tsbuildinfo), inspect diff and run all checks. Push branch only and use existing Vercel preview with staging credentials. Merge only after explicit approval and successful staging validation. No force push. Rollback app to prior verified commit; optional publication can be reverted by authorized operator only if no other consumer requires it. Git tags are not database backups. Do not tag as production until verified.
