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
const MIRROR = 'translate(200,0) scale(-1,1)';

function Half({ art, primary, secondary }: { art: FigureArt; primary: Set<MuscleRegion>; secondary: Set<MuscleRegion> }) {
  const fill = (r: MuscleRegion) => (primary.has(r) ? colors.volt : secondary.has(r) ? colors['volt-muted'] : INACTIVE);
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

function Figure({ art, label, height, primary, secondary }: {
  art: FigureArt;
  label: string;
  height: number;
  primary: Set<MuscleRegion>;
  secondary: Set<MuscleRegion>;
}) {
  return (
    <View className="flex-1 items-center gap-1">
      <Svg width="100%" height={height} viewBox="0 0 200 400">
        <G><Half art={art} primary={primary} secondary={secondary} /></G>
        <G transform={MIRROR}><Half art={art} primary={primary} secondary={secondary} /></G>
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
  const primaryText = regionList(primary);
  const secondaryText = regionList([...s]);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Muscle map. Primary: ${primaryText || 'none'}.${secondaryText ? ` Secondary: ${secondaryText}.` : ''}`}
    >
      <View className="flex-row">
        <Figure art={FRONT} label="Front" height={height} primary={p} secondary={s} />
        <Figure art={BACK} label="Back" height={height} primary={p} secondary={s} />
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
