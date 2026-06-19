'use client';

import { SPECIES } from '@/lib/constants';
import FishIcon from './FishIcon';

// Species grid (§7). The AI guess is pre-selected by the parent and badged
// "AI suggestion — tap to confirm or change"; nothing saves until confirmed.
export default function SpeciesPicker({
  value,
  aiGuess,
  onChange,
}: {
  value: string | null;
  aiGuess?: string | null;
  onChange: (key: string) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {SPECIES.map((s) => {
        const selected = value === s.key;
        const isGuess = aiGuess === s.key;
        return (
          <button
            key={s.key}
            type="button"
            onClick={() => onChange(s.key)}
            aria-pressed={selected}
            className={`relative flex flex-col items-center gap-1 rounded-xl border p-2.5 transition active:scale-[0.97] ${
              selected
                ? 'border-teal bg-teal/10'
                : 'border-line bg-deep/40 hover:border-ink-faint'
            }`}
            style={selected ? { borderColor: s.color, boxShadow: `0 0 0 1px ${s.color}` } : undefined}
          >
            {isGuess && (
              <span className="absolute -top-1.5 right-1 rounded-full bg-gold px-1.5 text-[9px] font-bold text-abyss">
                AI
              </span>
            )}
            <FishIcon species={s.key} size={34} />
            <span className="text-center text-[11px] leading-tight text-ink-dim">{s.label}</span>
          </button>
        );
      })}
    </div>
  );
}
