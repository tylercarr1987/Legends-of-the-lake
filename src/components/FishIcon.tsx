import { speciesMeta } from '@/lib/constants';

// One cohesive species silhouette (§17), tinted with each species' accent color.
// Reused in the picker, map pins, and leaderboards. A single shape applied
// consistently — detailed custom artwork can drop in later behind this API.
export default function FishIcon({
  species,
  size = 40,
  className,
}: {
  species: string;
  size?: number;
  className?: string;
}) {
  const { color } = speciesMeta(species);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label={speciesMeta(species).label}
    >
      <g fill={color}>
        {/* body */}
        <path d="M6 32c8-12 24-18 38-16 7 1 12 5 16 8-4 3-9 7-16 8-14 2-30-4-38-8z" />
        {/* tail */}
        <path d="M4 32c-3-5-3-9-2-13 4 3 7 7 8 11-1 4-4 8-8 11-1-4-1-8 2-9z" />
      </g>
      {/* dorsal fin */}
      <path d="M30 18c6-5 12-7 16-6-2 4-6 7-11 9z" fill={color} opacity="0.7" />
      {/* eye */}
      <circle cx="50" cy="30" r="2.4" fill="#04121c" />
      {/* belly highlight */}
      <path d="M14 34c8 5 22 9 34 7-12 4-26 2-34-3z" fill="#ffffff" opacity="0.18" />
    </svg>
  );
}
