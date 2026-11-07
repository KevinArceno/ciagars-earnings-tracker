import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'Sublimation Earnings Tracker',
  description: 'Personal work earnings and cash advance ledger'
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
