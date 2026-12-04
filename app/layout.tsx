import type { Metadata } from 'next';
import './globals.css';
import MobileTools from './mobile';

export const metadata: Metadata = {
  title: 'CIAGARS Earnings Tracker',
  description: 'Personal work earnings and cash advance ledger',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'CIAGARS' },
  icons: {
    icon: '/icon.png',
    apple: '/pwa-192.png',
  },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" suppressHydrationWarning><body>{children}<MobileTools /></body></html>;
}
