// Plate math for barbell lifts. Weights in the display unit (kg or lb), matching what the user loads.
import type { Unit } from './fitness';

export const BAR = { kg: 20, lb: 45 } as const;
const PLATES = { kg: [25, 20, 15, 10, 5, 2.5, 1.25], lb: [45, 35, 25, 10, 5, 2.5] } as const;

export type PlateLoad = { bar: number; perSide: number[]; remainder: number; belowBar: boolean };

/** Greedy plates per side for a total bar weight; remainder is what can't be made with standard plates. */
export function platesPerSide(total: number, unit: Unit, bar: number = BAR[unit]): PlateLoad {
  if (!(total > bar)) return { bar, perSide: [], remainder: 0, belowBar: total < bar };
  let side = (total - bar) / 2;
  const perSide: number[] = [];
  for (const p of PLATES[unit]) {
    while (side >= p - 1e-9) {
      perSide.push(p);
      side -= p;
    }
  }
  return { bar, perSide, remainder: Math.round(side * 2 * 100) / 100, belowBar: false };
}

/** "20 + 10 + 2.5" grouped as "2×20 + 2.5" for readability. */
export function formatPlates(perSide: number[]): string {
  const groups: { p: number; n: number }[] = [];
  for (const p of perSide) {
    const last = groups[groups.length - 1];
    if (last && last.p === p) last.n += 1;
    else groups.push({ p, n: 1 });
  }
  return groups.map((g) => (g.n > 1 ? `${g.n}×${g.p}` : String(g.p))).join(' + ');
}
