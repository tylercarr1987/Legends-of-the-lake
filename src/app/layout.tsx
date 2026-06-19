import type { Metadata, Viewport } from 'next';
import './globals.css';
import OfflineBootstrap from '@/components/OfflineBootstrap';

export const metadata: Metadata = {
  title: 'Legends of the Lake',
  description:
    'Bite forecast, catch log, and GPS-aware Ontario regulations for freshwater anglers.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Legends' },
};

export const viewport: Viewport = {
  themeColor: '#04121c',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased">
        <OfflineBootstrap />
        {children}
      </body>
    </html>
  );
}
