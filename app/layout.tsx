import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'CIAGARS Earnings Tracker',
  description: 'Personal work earnings and cash advance ledger',
  icons: {
    icon: '/icon.png',
    apple: '/apple-icon.png',
  },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><body>{children}</body></html>;
}
