import type { Metadata } from 'next';
import HomeKartApp from '../page';

// Added to the Home Screen from here, the icon opens straight to To Buy.
export const metadata: Metadata = {
  title: 'To Buy',
  manifest: '/buy.webmanifest',
  icons: { apple: '/buy-180.png' },
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'To Buy' },
};

export default function BuyPage() {
  return <HomeKartApp />;
}
