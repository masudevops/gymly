// Front and rear anatomy figures with the targeted muscles highlighted: primary in volt, secondary in a
// muted olive, the rest neutral. Artwork lives in muscle-map-paths.ts (left half, mirrored here).
// Always paired with a text list so the colors are never the only cue.
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { AppText } from '@/components/ui';
import { regionList, type MuscleRegion } from '@/features/exercises/muscles';
import { colors } from '@/theme/tokens';

import { BACK, FRONT, type FigureArt } from './muscle-map-paths';

const INACTIVE = colors.line;
/** Heatmap shades, light to heavy (tier 1–4). */
export const HEAT_COLORS = ['#3F4D1A', colors['volt-muted'], colors['volt-dim'], colors.volt] as const;
const MIRROR = 'translate(200,0) scale(-1,1)';

type Fill = (r: MuscleRegion) => string;

function Half({ art, fill }: { art: FigureArt; fill: Fill }) {
  return (
    <>
      {art.body.map((d, i) => <Path key={`b${i}`} d={d} fill={colors.raised} />)}
      {art.details?.map((d, i) => <Path key={`d${i}`} d={d} fill={INACTIVE} stroke={colors.surface} strokeWidth={1.2} />)}
      {(Object.keys(art.regions) as MuscleRegion[]).flatMap((r) =>
        art.regions[r]!.map((d, i) => <Path key={`${r}${i}`} d={d} fill={fill(r)} stroke={colors.surface} strokeWidth={1.2} strokeLinejoin="round" />),
      )}
    </>
  );
}

function Figure({ art, label, height, fill }: { art: FigureArt; label: string; height: number; fill: Fill }) {
  return (
    <View className="flex-1 items-center gap-1">
      <Svg width="100%" height={height} viewBox="0 0 200 400">
        <G><Half art={art} fill={fill} /></G>
        <G transform={MIRROR}><Half art={art} fill={fill} /></G>
      </Svg>
      <AppText variant="caption">{label}</AppText>
    </View>
  );
}

function Swatch({ className }: { className: string }) {
  return <View className={`mt-1 h-2.5 w-2.5 rounded-full ${className}`} />;
}

/**
 * Anatomy map for an exercise, a session or a program. `compact` is a smaller figure for inline use.
 * Renders nothing when there's nothing to highlight (for example cardio).
 */
export function MuscleMap({ primary, secondary, compact = false }: { primary: MuscleRegion[]; secondary: MuscleRegion[]; compact?: boolean }) {
  if (primary.length === 0 && secondary.length === 0) return null;
  const p = new Set(primary);
  const s = new Set(secondary.filter((r) => !p.has(r)));
  const height = compact ? 180 : 260;
  const fill: Fill = (r) => (p.has(r) ? colors.volt : s.has(r) ? colors['volt-muted'] : INACTIVE);
  const primaryText = regionList(primary);
  const secondaryText = regionList([...s]);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Muscle map. Primary: ${primaryText || 'none'}.${secondaryText ? ` Secondary: ${secondaryText}.` : ''}`}
    >
      <View className="flex-row">
        <Figure art={FRONT} label="Front" height={height} fill={fill} />
        <Figure art={BACK} label="Back" height={height} fill={fill} />
      </View>
      <View className="mt-3 gap-1.5">
        {primaryText !== '' && (
          <View className="flex-row gap-2">
            <Swatch className="bg-volt" />
            <AppText variant="label" className="flex-1">
              <AppText variant="label" className="font-semibold text-fg">Primary: </AppText>
              {primaryText}
            </AppText>
          </View>
        )}
        {secondaryText !== '' && (
          <View className="flex-row gap-2">
            <Swatch className="bg-volt-muted" />
            <AppText variant="label" className="flex-1">
              <AppText variant="label" className="font-semibold text-fg">Secondary: </AppText>
              {secondaryText}
            </AppText>
          </View>
        )}
      </View>
    </View>
  );
}

/** A "Muscles" link that expands a compact map; collapsed by default so lists stay short. */
export function MuscleMapToggle({ primary, secondary, label = 'Muscles' }: { primary: MuscleRegion[]; secondary: MuscleRegion[]; label?: string }) {
  const [open, setOpen] = useState(false);
  if (primary.length === 0 && secondary.length === 0) return null;
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        className="-mx-1 flex-row items-center gap-1 self-start rounded-lg px-1 py-1 active:bg-raised"
      >
        <AppText variant="label" className="font-semibold text-volt">{label}</AppText>
        <Chevron color={colors.volt} size={16} />
      </Pressable>
      {open && <View className="mt-2"><MuscleMap primary={primary} secondary={secondary} compact /></View>}
    </View>
  );
}

/** Front and back figures shaded by tier (0 = untrained, 1–4 = light to heavy). The caller provides the text list. */
export function MuscleHeatmap({ tiers, label }: { tiers: Partial<Record<MuscleRegion, number>>; label: string }) {
  const fill: Fill = (r) => {
    const t = tiers[r] ?? 0;
    return t > 0 ? HEAT_COLORS[t - 1] : INACTIVE;
  };
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} className="flex-row">
      <Figure art={FRONT} label="Front" height={240} fill={fill} />
      <Figure art={BACK} label="Back" height={240} fill={fill} />
    </View>
  );
}
