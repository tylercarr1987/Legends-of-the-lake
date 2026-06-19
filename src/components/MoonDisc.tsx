// Crafted moon disc (§17 signature element). Renders the illuminated fraction
// with a real terminator (two elliptical arcs), soft craters, and a glow.
// `phase` is SunCalc's 0..1 (0 new, 0.5 full); `fraction` is illuminated 0..1.

export default function MoonDisc({
  phase,
  fraction,
  size = 96,
}: {
  phase: number;
  fraction: number;
  size?: number;
}) {
  const r = 50;
  const waxing = phase < 0.5;
  const rx = r * Math.abs(1 - 2 * fraction); // terminator half-width
  const outer = waxing ? 1 : 0; // bright limb side
  const inner = fraction > 0.5 ? outer : 1 - outer; // flip for gibbous vs crescent
  const litPath = `M0 ${-r} A ${r} ${r} 0 0 ${outer} 0 ${r} A ${rx} ${r} 0 0 ${inner} 0 ${-r} Z`;
  const uid = `m${Math.round(phase * 1000)}`;

  return (
    <svg
      viewBox="-60 -60 120 120"
      width={size}
      height={size}
      role="img"
      aria-label={`Moon ${Math.round(fraction * 100)}% illuminated`}
    >
      <defs>
        <radialGradient id={`${uid}-lit`} cx="0.38" cy="0.34" r="0.75">
          <stop offset="0" stopColor="#fdfaf0" />
          <stop offset="0.7" stopColor="#e9e2cf" />
          <stop offset="1" stopColor="#b9b29c" />
        </radialGradient>
        <radialGradient id={`${uid}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0.62" stopColor="rgba(245,231,200,0.35)" />
          <stop offset="1" stopColor="rgba(245,231,200,0)" />
        </radialGradient>
        <clipPath id={`${uid}-clip`}>
          <circle cx="0" cy="0" r={r} />
        </clipPath>
      </defs>

      {/* outer glow */}
      <circle cx="0" cy="0" r="58" fill={`url(#${uid}-glow)`} />
      {/* dark side of the disc */}
      <circle cx="0" cy="0" r={r} fill="#1a2330" />
      {/* illuminated portion */}
      <path d={litPath} fill={`url(#${uid}-lit)`} />
      {/* craters (only visible where lit) */}
      <g clipPath={`url(#${uid}-clip)`} opacity="0.18" fill="#6b6452">
        <circle cx="-14" cy="-10" r="7" />
        <circle cx="10" cy="6" r="10" />
        <circle cx="20" cy="-18" r="4" />
        <circle cx="-6" cy="22" r="5" />
        <circle cx="-26" cy="14" r="3" />
      </g>
      {/* rim */}
      <circle cx="0" cy="0" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
    </svg>
  );
}
