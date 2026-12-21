import { requireNativeView } from 'expo';
import { cloneElement, useCallback, type ComponentType } from 'react';
import { StyleSheet, type ViewProps } from 'react-native';
import { useAnimatedScrollHandler } from 'react-native-reanimated';

import type { PullAreaProps } from './PullArea.types';
import { useFollowedList, useListRef } from './useFollowedList';

const NativeRubberbandView: ComponentType<
  ViewProps & Omit<PullAreaProps, 'pullDistance' | 'children'>
> = requireNativeView('Rubberband');

export function PullArea({ children: list, pullDistance, ...nativeProps }: PullAreaProps) {
  const listRef = useListRef();
  const trackPull = useAnimatedScrollHandler((event) => {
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
