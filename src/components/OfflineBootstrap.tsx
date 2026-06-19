'use client';

import { useEffect } from 'react';
import { startAutoSync } from '@/lib/sync';

// Mounted once at the root. Starts the catch-queue auto-sync (reconnect + load)
// and registers the service worker in production. The SW is skipped in dev so
// it doesn't interfere with Next's HMR.
export default function OfflineBootstrap() {
  useEffect(() => {
    startAutoSync();
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        /* registration failed — app still works online */
      });
    }
  }, []);
  return null;
}
