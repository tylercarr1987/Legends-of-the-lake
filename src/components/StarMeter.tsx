'use client';

import { useId } from 'react';

// 0–100 rating → up to 5 gold stars (half-steps), matching §4 day-rating labels.
export default function StarMeter({ rating, size = 18 }: { rating: number; size?: number }) {
  const baseId = useId(); // stable across SSR + client (no hydration mismatch)
  const stars = Math.round((rating / 100) * 10) / 2; // nearest 0.5
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating} of 100`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, stars - i)); // 0, 0.5, or 1
        return <Star key={i} id={`${baseId}-${i}`} fill={fill} size={size} />;
      })}
    </div>
  );
}

function Star({ id, fill, size }: { id: string; fill: number; size: number }) {
  const gid = `star-${id}`;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <defs>
        <linearGradient id={gid}>
          <stop offset={`${fill * 100}%`} stopColor="var(--color-gold)" />
          <stop offset={`${fill * 100}%`} stopColor="rgba(255,255,255,0.14)" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.5l2.9 5.9 6.5.95-4.7 4.58 1.1 6.47L12 17.9l-5.8 3.05 1.1-6.47-4.7-4.58 6.5-.95L12 2.5z"
        fill={`url(#${gid})`}
      />
    </svg>
  );
}
