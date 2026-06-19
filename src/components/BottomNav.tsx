'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

// Bottom tab bar (§14): Today · Map · Log (center +) · Leaderboard · Insights.
const TABS = [
  { href: '/today', label: 'Today', icon: SunIcon },
  { href: '/map', label: 'Map', icon: PinIcon },
  { href: '/log', label: 'Log', icon: PlusIcon, center: true },
  { href: '/leaderboard', label: 'Ranks', icon: TrophyIcon },
  { href: '/insights', label: 'Insights', icon: ChartIcon },
];

export default function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-deep/90 backdrop-blur-lg"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      aria-label="Primary"
    >
      <ul className="mx-auto flex max-w-md items-end justify-around px-2 pt-2 pb-1">
        {TABS.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(tab.href + '/');
          const Icon = tab.icon;
          if (tab.center) {
            return (
              <li key={tab.href} className="-mt-7">
                <Link
                  href={tab.href}
                  aria-label="Log a catch"
                  className="flex h-16 w-16 flex-col items-center justify-center rounded-full border-4 border-deep bg-gradient-to-b from-teal to-teal-deep text-abyss shadow-lg shadow-teal/30 transition active:scale-95"
                >
                  <Icon className="h-7 w-7" />
                </Link>
              </li>
            );
          }
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={`flex w-16 flex-col items-center gap-1 rounded-lg py-1 text-[10px] font-medium transition ${
                  active ? 'text-teal' : 'text-ink-faint hover:text-ink-dim'
                }`}
              >
                <Icon className="h-6 w-6" />
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

type IconProps = { className?: string };

function SunIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="4" />
      <path strokeLinecap="round" d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" />
    </svg>
  );
}
function PinIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinejoin="round" d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}
function PlusIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
      <path strokeLinecap="round" d="M12 5v14M5 12h14" />
    </svg>
  );
}
function TrophyIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinejoin="round" d="M7 4h10v4a5 5 0 0 1-10 0V4Z" />
      <path strokeLinecap="round" d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M9 20h6M12 13v7" />
    </svg>
  );
}
function ChartIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 20V10M10 20V4M16 20v-6M4 20h16" />
    </svg>
  );
}
