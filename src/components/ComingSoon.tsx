import Link from 'next/link';

// Illustrated placeholder for screens scheduled in later build-order steps.
// Keeps "no blank screens" (§17): every empty state is inviting with one action.
export default function ComingSoon({
  emoji,
  title,
  blurb,
  step,
  cta = { href: '/today', label: 'Back to Today' },
}: {
  emoji: string;
  title: string;
  blurb: string;
  step?: string;
  cta?: { href: string; label: string };
}) {
  return (
    <div
      className="reveal flex min-h-dvh flex-col items-center justify-center px-8 text-center"
      style={{ paddingBottom: '6rem' }}
    >
      <div className="mb-4 text-6xl">{emoji}</div>
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="mt-2 max-w-xs text-sm text-ink-dim">{blurb}</p>
      {step && (
        <p className="mt-3 rounded-full border border-line bg-deep/50 px-3 py-1 text-[11px] text-ink-faint">
          {step}
        </p>
      )}
      <Link
        href={cta.href}
        className="mt-6 rounded-lg bg-gradient-to-b from-teal to-teal-deep px-5 py-2.5 font-semibold text-abyss"
      >
        {cta.label}
      </Link>
    </div>
  );
}
