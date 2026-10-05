import * as Haptics from 'expo-haptics';
import { useRef, type ComponentProps, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon, T } from './ui';

// `leaves`: the action takes the row out of the list, so it stays open and the list animates it away.
export type SwipeAction = { key: string; label: string; icon: ComponentProps<typeof Icon>['name']; color: string; leaves?: boolean; onPress: () => void };

const BUTTON = 74;

// Only one row is open at a time, like Mail. Returns true if a row was open, so a tap on the list
// just closes it instead of opening the conversation.
let openRow: SwipeableMethods | null = null;
export function closeOpenRow() {
  if (!openRow) return false;
  openRow.close();
  openRow = null;
  return true;
}

const haptic = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});

function ActionButton({ action, edge, side, armed, onPress }: { action: SwipeAction; edge: boolean; side: 1 | -1; armed: SharedValue<number>; onPress: () => void }) {
  // On a full swipe the edge action takes the whole panel and the others fold away.
  const expand = useDerivedValue(() => withTiming(armed.value === side ? 1 : 0, { duration: 160 }));
  const style = useAnimatedStyle(() => ({ flexGrow: edge ? 1 + expand.value * 20 : 1 - expand.value }));
  return (
    <Animated.View style={[{ flexBasis: 0, overflow: 'hidden', backgroundColor: action.color }, style]}>
      <Pressable onPress={onPress} style={{ flex: 1, justifyContent: 'center', alignItems: edge ? (side === 1 ? 'flex-end' : 'flex-start') : 'center' }}>
        <View style={{ width: BUTTON, alignItems: 'center', gap: 4 }}>
          <Icon name={action.icon} size={20} color="#fff" />
          <T size={12} weight="medium" color="#fff" numberOfLines={1}>
            {action.label}
          </T>
        </View>
      </Pressable>
    </Animated.View>
  );
}

// The panel the swipeable measures is a fixed width (one button per action); the buttons live in a
// layer anchored to the row's edge that stretches with the drag, so overshooting fills the gap.
function Panel({ actions, side, drag, armed, rowWidth, run }: { actions: SwipeAction[]; side: 1 | -1; drag: SharedValue<number>; armed: SharedValue<number>; rowWidth: SharedValue<number>; run: (a: SwipeAction) => void }) {
  const total = actions.length * BUTTON;
  useAnimatedReaction(
    () => (rowWidth.value > 0 && drag.value * side > Math.max(total + 48, rowWidth.value * 0.55) ? side : 0),
    (now, prev) => {
      if (prev === null || now === prev) return;
      armed.set(now);
      if (now) scheduleOnRN(haptic);
    },
  );
  const fill = useAnimatedStyle(() => ({ width: Math.max(total, drag.value * side) }));
  return (
    <View style={{ width: total }}>
      <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, flexDirection: side === 1 ? 'row' : 'row-reverse' }, side === 1 ? { left: 0 } : { right: 0 }, fill]}>
        {actions.map((a, i) => (
          <ActionButton key={a.key} action={a} edge={i === 0} side={side} armed={armed} onPress={() => run(a)} />
        ))}
      </Animated.View>
    </View>
  );
}

// A list row with swipe actions on either side. Actions are listed from the row's edge inwards; the
// first is also the full-swipe action (drag past about half the row and let go).
export function SwipeRow({ leading = [], trailing = [], enabled = true, background, children }: { leading?: SwipeAction[]; trailing?: SwipeAction[]; enabled?: boolean; background: string; children: ReactNode }) {
  const ref = useRef<SwipeableMethods>(null);
  const armed = useSharedValue(0);
  const rowWidth = useSharedValue(0);

  function run(a: SwipeAction) {
    armed.set(0);
    if (!a.leaves) ref.current?.close();
    if (openRow === ref.current) openRow = null;
    a.onPress();
  }

  return (
    <ReanimatedSwipeable
      ref={ref}
      enabled={enabled}
      friction={1}
      overshootFriction={1}
      leftThreshold={BUTTON / 2}
      rightThreshold={BUTTON / 2}
      childrenContainerStyle={{ backgroundColor: background }}
      onSwipeableOpenStartDrag={() => {
        if (openRow && openRow !== ref.current) closeOpenRow();
      }}
      onSwipeableWillOpen={() => {
        openRow = ref.current;
        const a = armed.get() === 1 ? leading[0] : armed.get() === -1 ? trailing[0] : undefined;
        if (a) run(a);
      }}
      onSwipeableClose={() => {
        if (openRow === ref.current) openRow = null;
      }}
      renderLeftActions={leading.length ? (_p, drag) => <Panel actions={leading} side={1} drag={drag} armed={armed} rowWidth={rowWidth} run={run} /> : undefined}
      renderRightActions={trailing.length ? (_p, drag) => <Panel actions={trailing} side={-1} drag={drag} armed={armed} rowWidth={rowWidth} run={run} /> : undefined}>
      <View onLayout={(e) => rowWidth.set(e.nativeEvent.layout.width)} style={StyleSheet.absoluteFill} pointerEvents="none" />
      {children}
    </ReanimatedSwipeable>
  );
}
