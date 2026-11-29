// Reminder schedule helpers (pure). Days are ISO weekdays: 1 = Monday … 7 = Sunday.

export const WEEKDAYS = [
  { day: 1, short: 'Mon' },
  { day: 2, short: 'Tue' },
  { day: 3, short: 'Wed' },
  { day: 4, short: 'Thu' },
  { day: 5, short: 'Fri' },
  { day: 6, short: 'Sat' },
  { day: 7, short: 'Sun' },
];

/** Spread training days evenly through the week, for a sensible default. */
export function defaultDays(trainingDays: number | null | undefined): number[] {
  const n = Math.min(7, Math.max(1, trainingDays ?? 3));
  const presets: Record<number, number[]> = { 1: [3], 2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6], 7: [1, 2, 3, 4, 5, 6, 7] };
  return presets[n];
}

/** "18:00:00" → minutes after midnight, and back as "HH:MM". */
export const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};
export const fromMinutes = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/** "6:30 PM". */
export function formatTime(t: string): string {
  const mins = toMinutes(t);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "Mon, Wed, Fri at 6:00 PM", "Every day at 7:00 AM", "Weekdays at …". */
export function scheduleLabel(days: number[], time: string): string {
  const sorted = [...days].sort((a, b) => a - b);
  const when =
    sorted.length === 7 ? 'Every day' : sorted.join() === '1,2,3,4,5' ? 'Weekdays' : sorted.map((d) => WEEKDAYS[d - 1].short).join(', ');
  return `${when} at ${formatTime(time)}`;
}

export const MIN_TIME = 4 * 60; // 04:00
export const MAX_TIME = 23 * 60; // 23:00 (the send window must not cross midnight)
