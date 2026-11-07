# Lesson 4 — Monthly summary cards

This is a **single-file patch** for Lesson 3 (fixed version). Replace only `app/page.tsx` in your existing Sublimation Earnings Tracker project.

Changes:
- The Work earnings and Cash advances received dashboard cards use the selected period.
- A Period dropdown includes real dated months (e.g. November 2026) and historical periods with unknown years (e.g. Historical: September (year unspecified)).
- The transaction history uses the same period filter as those two cards.
- Original opening balance and Still owed to you remain cumulative and are explicitly marked `(all periods)`.
- No database migration, new dependency, or changes to the Supabase data are needed.

## Installation (Windows 11)
1. Export a CSV backup of your ledger before changing the UI.
2. Stop the local development server with Ctrl+C.
3. Copy `app/page.tsx` from this ZIP to your existing project's `app/page.tsx`, replacing that file.
4. Run `npm run dev` in the project directory.
5. Select `Historical: September (year unspecified)`: Work ₱14,030.00; CA ₱20,740.00.
6. Select `Historical: October (year unspecified)`: Work ₱16,895.00; CA ₱27,500.00, including the final ₱5,000 CA.
7. Select `All periods`: Work ₱30,925.00; CA ₱48,240.00. Opening ₱18,039.00; Still owed ₱724.00.

If you later add real dated records, those appear under their month and year. Historical records without a year will **not** be silently merged into dated months.

Remember: the history's `Balance after` column remains a cumulative balance, even while filtering the rows.
