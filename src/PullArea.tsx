import { cloneElement, useCallback } from 'react';
import { RefreshControl } from 'react-native';
import { useAnimatedScrollHandler } from 'react-native-reanimated';

import type { PullAreaProps } from './PullArea.types';
import { uikitTrigger } from './uikitTrigger';
import { useFollowedList, useListRef } from './useFollowedList';

/** UIKit owns the pull, trigger, hold and close. Its own spinner is invisible, so ours shows instead. */
export function PullArea({
  children: list,
  pullDistance,
  triggerPoint,
  refreshing,
  onTrigger,
}: PullAreaProps) {
  const listRef = useListRef();
  const restingInset = list.props.contentInset?.top ?? 0;

  const trackPull = useAnimatedScrollHandler((event) => {
    triggerPoint.value = uikitTrigger(event.layoutMeasurement.height);
    pullDistance.value = Math.max(0, -(event.contentOffset.y + restingInset));
  });
  const clearPull = useCallback(() => {
    pullDistance.value = 0;
  }, [pullDistance]);
  const onAttach = useCallback(() => {
    if (!refreshing) clearPull();
  }, [refreshing, clearPull]);
  const ref = useFollowedList({
    listRef,
    userRef: list.props.ref,
    handler: trackPull,
    onAttach,
    onRemove: clearPull,
  });

  return cloneElement(list, {
    ref,
    scrollEventThrottle: 1,
    refreshControl: (
      <RefreshControl refreshing={refreshing} onRefresh={onTrigger} tintColor="transparent" />
    ),
  });
}
