import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

export type PullIndicatorProps = {
  /** 0 at rest, 1 once a release will refresh. Clamped at 1. On iOS the trigger point is an estimate. */
  progress: SharedValue<number>;
  /** How far the content is pulled down right now, in dp. */
  pullDistance: SharedValue<number>;
  refreshing: boolean;
};

export function DefaultPullIndicator({ progress }: PullIndicatorProps) {
  const fadeIn = useAnimatedStyle(() => ({ opacity: progress.value }));
  return (
    <Animated.View style={fadeIn}>
      <ActivityIndicator />
    </Animated.View>
  );
}

type PullIndicatorSlotProps = {
  pullDistance: SharedValue<number>;
  holdDistance: number;
  children: ReactNode;
};

export function PullIndicatorSlot({ pullDistance, holdDistance, children }: PullIndicatorSlotProps) {
  const centeredInGap = useAnimatedStyle(() => {
    const pastHold = pullDistance.value - holdDistance;
    return { transform: [{ translateY: pastHold < 0 ? pastHold : pastHold / 2 }] };
  });
  // display lives in its own style: it needs a layout pass, which the per-frame transform must not.
  const goneAtRest = useAnimatedStyle(() => ({
    display: pullDistance.value > 0 ? 'flex' : 'none',
  }));
  return (
    <Animated.View style={[styles.slot, { height: holdDistance }, centeredInGap, goneAtRest]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  slot: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
  },
});
