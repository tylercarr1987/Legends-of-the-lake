'use client';

import dynamic from 'next/dynamic';
import { useProfile } from '@/components/ProfileProvider';

const CatchMap = dynamic(() => import('@/components/CatchMap'), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-dvh items-center justify-center text-ink-faint">Loading map…</div>
  ),
});

export default function MapPage() {
  const { profile } = useProfile();
  return (
    <CatchMap
      home={{ lat: profile.home_lat!, lng: profile.home_lng!, label: profile.home_label ?? undefined }}
    />
  );
}
