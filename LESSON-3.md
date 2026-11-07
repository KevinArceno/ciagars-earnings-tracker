# Lesson 3 — Editing & dated records

This is a **replacement starter project** built from the original v0.1 ZIP, not a new database.

## Safely upgrade your existing Windows 11 project

1. In your existing app, click **Export CSV backup** and keep the downloaded CSV.
2. Stop `npm run dev` with Ctrl+C.
3. Back up your existing project folder too.
4. Unzip this Lesson 3 archive into a **separate** folder. Copy only these files from the extracted folder into your current project:
   - `app/page.tsx`
   - `app/globals.css`
   - `supabase/lesson3_migration.sql`
   (Do not overwrite `.env.local`, `supabase/schema.sql`, or your Supabase database.)
5. In **your existing Supabase project**, go to SQL Editor and run `supabase/lesson3_migration.sql`. **Do not run `schema.sql` again** or create another project.
6. In VS Code's terminal, run `npm run dev`. Your previously imported 14 ledger records should still be present.

## Test

- Record the balance shown before any test (expected ₱724 if no new transactions have been added).
- Click **Edit** on a historical work batch, read the current values and click **Cancel editing**; the balance must not change.
- To actually test updates, create a **new test work entry**, e.g. 2 pieces × ₱10 = ₱20. It should increase the balance by ₱20.
- Edit that test entry to 3 pieces × ₱10 = ₱30; balance should be ₱10 higher than after original test entry.
- Delete the test entry (confirm) to restore the previous balance. The audit table records pre-change snapshots.
- Date input is blank for imported historical summaries on edit, to avoid making up transaction dates. Preserve blank dates unless you know the real date.
- Search by description, filter by type, or filter by month (month filter excludes undated history). CSV export includes *Balance After PHP*.

## Notes

- The existing edit flow does **not** split imported work batches into their original individual jobs. Doing that requires a separate future migration with reconciliation against the aggregate rows.
- Deleting still removes the active transaction but its previous version is recorded in `ledger_entry_audit`. Audit data is not yet shown in the app.
- Current running balances use original entry/ID order, not an inferred order based on dates. This protects historic import calculations.
- No automatic modification of existing imported data occurs during the migration.
- For real deployments, review RLS, audit controls and sign-in email security before public use.
