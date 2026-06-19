import Link from 'next/link';

// Offline fallback served by the service worker when a navigation can't reach
// the network and isn't cached. Solunar + cached forecast + the catch log all
// still work from the tabs below.
export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-8 text-center">
      <div className="mb-4 text-6xl">🌊</div>
      <h1 className="text-xl font-bold">You&apos;re off the grid</h1>
      <p className="mt-2 max-w-xs text-sm text-ink-dim">
        No signal out here — but your bite forecast and catch log still work. Anything you log will
        sync when you&apos;re back.
      </p>
      <Link
        href="/today"
        className="mt-6 rounded-lg bg-gradient-to-b from-teal to-teal-deep px-5 py-2.5 font-semibold text-abyss"
      >
        Back to Today
      </Link>
    </main>
  );
}
