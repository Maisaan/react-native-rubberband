import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import type { PullIndicatorProps } from 'react-native-rubberband';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

const TICKS = Array.from({ length: 12 }, (_, index) => index);

export function TickSpinner({ progress, refreshing }: PullIndicatorProps) {
  const turns = useSharedValue(0);

  useEffect(() => {
    if (!refreshing) return;
    turns.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1);
    return () => {
      cancelAnimation(turns);
      turns.value = 0;
    };
  }, [refreshing, turns]);

  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turns.value * 360}deg` }] }));

  return (
    <Animated.View style={[styles.spinner, spin]}>
      {TICKS.map((index) => (
        <Tick key={index} index={index} progress={progress} refreshing={refreshing} />
      ))}
    </Animated.View>
  );
}

type TickProps = { index: number; progress: SharedValue<number>; refreshing: boolean };

function Tick({ index, progress, refreshing }: TickProps) {
  const appear = useAnimatedStyle(() => {
    const trailOpacity = (index + 1) / TICKS.length;
    if (refreshing) return { opacity: trailOpacity };
    return { opacity: progress.value >= trailOpacity ? 1 : 0 };
  });
  return (
    <View style={[styles.tickArm, { transform: [{ rotate: `${index * 30}deg` }] }]}>
      <Animated.View style={[styles.tick, appear]} />
    </View>
  );
}

const styles = StyleSheet.create({
  spinner: { width: 32, height: 32 },
  tickArm: { ...StyleSheet.absoluteFill, alignItems: 'center' },
  tick: { width: 3, height: 9, borderRadius: 2, backgroundColor: '#e5484d' },
});
