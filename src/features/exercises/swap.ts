// Replacement suggestions when an exercise isn't available: program alternatives first, then exercises
// that hit the same muscles with equipment the user has.
import { equipmentFits, type EquipmentAccess } from '@/features/programs/recommend';

import { exerciseRegions, type RegionSource } from './muscles';

export type SwapCandidate = RegionSource & { id: string; name: string; kind: 'weight_reps' | 'reps_only' | 'duration'; equipment: string };

/** Names from program notes such as "Alt: Lat Pulldown" or "Alt: Hack Squat or Leg Press". */
export function parseAlternatives(notes: string | null | undefined): string[] {
  const m = notes?.match(/Alt:\s*([^.;]+)/i);
  return m ? m[1].split(/\s+or\s+|,/i).map((s) => s.trim()).filter(Boolean) : [];
}

/**
 * Up to `limit` alternatives, best first: named program alternatives, then by overlap of primary regions,
 * the same main muscle group, secondary overlap, same equipment and same kind of exercise. Excludes the exercise itself and anything that
 * needs equipment the user said they don't have.
 */
export function suggestSwaps<T extends SwapCandidate>(current: T, all: T[], opts: { access?: EquipmentAccess | null; alternatives?: string[]; limit?: number } = {}): T[] {
  const cur = exerciseRegions(current);
  const alt = (opts.alternatives ?? []).map((n) => n.toLowerCase());
  const scored = all
    .filter((e) => e.id !== current.id && equipmentFits([e.equipment], opts.access))
    .map((e) => {
      const r = exerciseRegions(e);
      const primary = r.primary.filter((m) => cur.primary.includes(m)).length / Math.max(cur.primary.length, r.primary.length, 1);
      const secondary = r.secondary.filter((m) => cur.secondary.includes(m)).length * 0.1;
      const named = alt.indexOf(e.name.toLowerCase());
      // Same main muscle group and same equipment keep the movement closest to the original.
      const score =
        (named >= 0 ? 10 - named : 0) +
        primary * 3 +
        secondary +
        (e.primary_muscle === current.primary_muscle ? 1.5 : 0) +
        (e.equipment === current.equipment ? 0.3 : 0) +
        (e.kind === current.kind ? 0.5 : 0);
      return { e, score, primary };
    })
    .filter((x) => x.score >= 10 - alt.length || x.primary > 0)
    .sort((a, b) => b.score - a.score || a.e.name.localeCompare(b.e.name));
  return scored.slice(0, opts.limit ?? 8).map((x) => x.e);
}
