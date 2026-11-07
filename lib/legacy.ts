export type SeedEntry = {
  kind: 'opening' | 'work' | 'advance';
  description: string;
  category: string | null;
  quantity: number | null;
  rate_cents: number | null;
  amount_cents: number;
  entry_date: null;
  period_label: string;
  source_code: string | null;
};

// Periods are deliberately not assigned a year because the source had no year.
// Monthly batches are aggregated, not individual job imports.
const make = (kind: SeedEntry['kind'], description: string, pesos: number, period: string): SeedEntry => ({
  kind, description, category: kind === 'work' ? 'legacy batch' : null,
  quantity: kind === 'work' ? 1 : null,
  rate_cents: kind === 'work' ? Math.round(pesos * 100) : null,
  amount_cents: Math.round(pesos * 100), entry_date: null,
  period_label: period, source_code: null
});
export const legacyEntries: SeedEntry[] = [
  make('opening', 'August opening balance (user-provided)', 18039, 'August (year unspecified)'),
  make('advance', 'September opening CA: 3000 + 1000 + 3240 + 1000', 8240, 'September (year unspecified)'),
  make('work', 'September work batch 1 (23 lines)', 3590, 'September (year unspecified)'),
  make('advance', 'September batch 2 CA (S/M source codes combined)', 12500, 'September (year unspecified)'),
  make('work', 'September work batch 2 (43 lines)', 10440, 'September (year unspecified)'),
  make('advance', 'October opening CA: S4000 + M2000', 6000, 'October (year unspecified)'),
  make('work', 'October work batch 1 (9 lines)', 3000, 'October (year unspecified)'),
  make('advance', 'October batch 2 CA: S2000 + S2000', 4000, 'October (year unspecified)'),
  make('work', 'October work batch 2 (19 lines)', 3200, 'October (year unspecified)'),
  make('advance', 'October batch 3 CA: S1000', 1000, 'October (year unspecified)'),
  make('work', 'October work batch 3 (7 lines)', 2280, 'October (year unspecified)'),
  make('advance', 'October batch 4 CA: M8000+S1500+S500+M500+S1000', 11500, 'October (year unspecified)'),
  make('work', 'October work batch 4 (31 lines)', 8415, 'October (year unspecified)'),
  make('advance', 'Final CA: 5000 (confirm received)', 5000, 'October (year unspecified)')
];
