'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { onQueueChange, pendingCount, syncQueue } from '@/lib/sync';

// Compact status pill (Today header). Shows offline state and how many catches
// are waiting to sync; tap to sync now or jump to the Downloads screen.
export default function SyncIndicator() {
  const [pending, setPending] = useState(0);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    const refresh = () => pendingCount().then(setPending);
    refresh();
    const off = onQueueChange(refresh);
    const setOn = () => setOnline(navigator.onLine);
    setOn();
    window.addEventListener('online', setOn);
    window.addEventListener('offline', setOn);
    return () => {
      off();
      window.removeEventListener('online', setOn);
      window.removeEventListener('offline', setOn);
    };
  }, []);

  // Nothing to show when online with an empty queue.
  if (online && pending === 0) return null;

  async function syncNow() {
    setSyncing(true);
    await syncQueue();
    setSyncing(false);
  }

  const label = !online
    ? `Offline · ${pending} queued`
    : syncing
      ? 'Syncing…'
      : `${pending} to sync`;

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={online ? syncNow : undefined}
        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
          online ? 'border-teal/40 text-teal' : 'border-gold/40 text-gold'
        }`}
      >
        {online ? '↻ ' : '✈ '}
        {label}
      </button>
      <Link href="/downloads" aria-label="Downloads" className="text-ink-faint">
        ⤓
      </Link>
    </div>
  );
}
