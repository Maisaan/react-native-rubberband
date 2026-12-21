import { requireNativeView } from 'expo';
import { cloneElement, useCallback, type ComponentType } from 'react';
import { StyleSheet, type ViewProps } from 'react-native';
import { useAnimatedScrollHandler } from 'react-native-reanimated';

import type { PullAreaProps } from './PullArea.types';
import { uikitTrigger } from './uikitTrigger';
import { useFollowedList, useListRef } from './useFollowedList';

const NativeRubberbandView: ComponentType<
  ViewProps & Omit<PullAreaProps, 'pullDistance' | 'triggerPoint' | 'children'>
> = requireNativeView('Rubberband');

export function PullArea({
  children: list,
  pullDistance,
  triggerPoint,
  ...nativeProps
}: PullAreaProps) {
  const { triggerDistance } = nativeProps;
  const listRef = useListRef();
  const trackPull = useAnimatedScrollHandler((event) => {
    triggerPoint.value = triggerDistance ?? uikitTrigger(event.layoutMeasurement.height);
    pullDistance.value = Math.max(0, -event.contentOffset.y);
  });
  const onRemove = useCallback(() => {
    pullDistance.value = 0;
  }, [pullDistance]);
  const ref = useFollowedList({
    listRef,
    userRef: list.props.ref,
    handler: trackPull,
    onRemove,
  });

  return (
    <NativeRubberbandView {...nativeProps} style={styles.fill}>
      {cloneElement(list, { ref })}
    </NativeRubberbandView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
