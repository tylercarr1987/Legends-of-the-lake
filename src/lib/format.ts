// Small display-layer formatters. Times render in the user's local zone.

export function fmtTime(d: Date | null | undefined): string {
  if (!d || isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function fmtLength(inches: number): string {
  return `${inches.toFixed(inches % 1 === 0 ? 0 : 1)}"`;
}

// "2h 14m" / "14m" — for "next peak in …".
export function fmtCountdown(ms: number): string {
  if (ms <= 0) return 'now';
  const totalMin = Math.round(ms / 60000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function fmtDayLabel(date: Date, today = new Date()): string {
  const a = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const b = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((a.getTime() - b.getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return date.toLocaleDateString([], { weekday: 'short' });
}

export function cToF(c: number): number {
  return Math.round((c * 9) / 5 + 32);
}
