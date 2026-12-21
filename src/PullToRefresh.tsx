import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useDerivedValue, useSharedValue } from 'react-native-reanimated';

import { PullArea } from './PullArea';
import type { ListProps } from './PullArea.types';
import { DefaultPullIndicator, PullIndicatorSlot, type PullIndicatorProps } from './PullIndicator';

export type PullToRefreshProps = {
  /** Return a promise and the list stays open until it settles. */
  onRefresh: () => unknown;
  /** Holds the list open while true. Optional when `onRefresh` returns a promise. */
  refreshing?: boolean;
  /** Draws your spinner. Defaults to an ActivityIndicator that fades in as you pull. */
  renderIndicator?: (pull: PullIndicatorProps) => ReactNode;
  /** Android only: how far the content must be pulled, in dp, for a release to refresh. Default 80. */
  triggerDistance?: number;
  /** Android only: how far the content stays open, in dp, while refreshing. Default 60. */
  holdDistance?: number;
  style?: StyleProp<ViewStyle>;
  /** One vertical list: ScrollView, FlatList, or anything that passes its props and ref to one. */
  children: ReactElement;
};

// UIKit picks its own distances and exposes neither, so these are estimates.
const UIKIT_DISTANCES = { trigger: 80, hold: 60 };

const renderDefaultIndicator = (pull: PullIndicatorProps) => <DefaultPullIndicator {...pull} />;

export function PullToRefresh({
  onRefresh,
  refreshing = false,
  renderIndicator = renderDefaultIndicator,
  triggerDistance = 80,
  holdDistance = 60,
  style,
  children,
}: PullToRefreshProps) {
  const pullDistance = useSharedValue(0);
  const { trigger, hold } =
    Platform.OS === 'ios'
      ? UIKIT_DISTANCES
      : { trigger: Math.max(1, triggerDistance), hold: Math.max(0, holdDistance) };
  const progress = useDerivedValue(() => Math.min(pullDistance.value / trigger, 1));

  const [answeredTriggers, setAnsweredTriggers] = useState(0);
  const [isPending, setIsPending] = useState(false);
  const isRefreshing = refreshing || isPending;

  const latestOnRefresh = useRef(onRefresh);
  useLayoutEffect(() => {
    latestOnRefresh.current = onRefresh;
  });
  const handleTrigger = useCallback(async () => {
    setAnsweredTriggers((count) => count + 1);
    setIsPending(true);
    try {
      await latestOnRefresh.current();
    } finally {
      setIsPending(false);
    }
  }, []);

  return (
    <View style={[styles.container, style]}>
      <PullArea
        pullDistance={pullDistance}
        triggerDistance={trigger}
        holdDistance={hold}
        refreshing={isRefreshing}
        answeredTriggers={answeredTriggers}
        onTrigger={handleTrigger}>
        {children as ReactElement<ListProps>}
      </PullArea>
      <PullIndicatorSlot pullDistance={pullDistance} holdDistance={hold}>
        {renderIndicator({ progress, pullDistance, refreshing: isRefreshing })}
      </PullIndicatorSlot>
    </View>
  );
}

const styles = StyleSheet.create({ container: { flex: 1, overflow: 'hidden' } });
