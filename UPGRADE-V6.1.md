# V6.1.0 GCash-assisted payroll — staging candidate

This release records completed personal GCash transfers; it does not send funds or verify GCash receipts. It includes saved recipient numbers (payroll administrators only), copy helpers, full/half payment shortcuts, explicit confirmation, normalized references and a database unique index for `GCASH:` references. Existing cash payments and payroll accounting remain supported. QR registration, receipt image storage and worker acknowledgment are deferred.

## Installation (Windows PowerShell)
Extract into D:\CIAGARS-V6.1. Use a separate staging Supabase project and its `.env.local`, not production credentials. Run `npm ci`, `npm test`, `npx next typegen`, `npm run typecheck`, `npm run build`, `npm run dev`.

## Database staging
Back up first. On a staging copy with the original schema and V5.2 integrity migration, apply `supabase/v6_payroll.sql` if not already applied, then `supabase/v6_1_gcash.sql`. Grant the verified staging owner explicit payroll administrator permission as documented in UPGRADE-V6.md. Do not run the V6 migration again after V6.1 just for testing. Existing historical unstructured references are not deduplicated by the new index. All clients must support payroll before real payroll records are created. Reference format accepts 6–30 digits after stripping spaces/hyphens; this is an application rule, not a claim about official GCash formats.

## Acceptance checks (fictional data; do not send actual money)
1. Log in as an authorized owner, choose a staging worker with ₱12,500 outstanding. Save a fictional 11-digit number; reload and verify it persists. Check copy number/amount and correct worker selection. Verify a worker and a non-admin viewer cannot read or write recipient data or call the payroll RPC.
2. Select GCash, enter ₱5,000 and reference 001234567890, confirm the simulated transfer and submit. Expected balance ₱7,500 and one payroll entry with `GCASH:001234567890`. No cash advance change. Print receipt.
3. Attempt the same reference with spaces/hyphens and a new request ID; expect a database rejection and no ledger change. Test concurrently in two sessions. Check same request retry returns original ledger ID. For a rejected local draft, independently verify history before discarding it.
4. Try invalid number, missing confirmation, overpayment, zero amount, unauthorized access and offline submission. Verify none creates a new payment. Check monthly carryover and next-month activity reset. Check console for duplicate React keys.
5. Check mobile UI, sign-out, PWA updates and all production build checks before deploying. Never store GCash MPIN, OTP, or password. Receipt/reference is manually asserted, not provider-verified.

## Known limits
The database unique index applies only to references explicitly labeled `GCASH:`; unstructured cash/legacy references cannot reliably be classified. No reversal feature. No automatic transfer or external verification. Existing V6 local retry draft behavior is retained. Do not use experimental payments in production.

## Verification in build environment
28 unit tests passed and TypeScript check passed with dependencies extracted from the supplied original project. These are not database integration tests. The dependency archive contains Windows native Next.js binaries; Linux production build requires a clean compatible install. No live database or actual GCash transfer was tested.
