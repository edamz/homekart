import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'HomeKart',
  description: 'Monthly grocery tracker and summary generator',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'HomeKart',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#059669',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The layout chosen on a PC is added to this before the app starts.
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} bg-ui-100 dark:bg-ui-50 text-ui-900 antialiased`}>
        {children}
      </body>
    </html>
  );
}
