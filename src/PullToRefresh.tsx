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
  /** Draws your spinner. Defaults to an ActivityIndicator that fades in as you pull; `null` draws none. */
  renderIndicator?: ((pull: PullIndicatorProps) => ReactNode) | null;
  /** Android only: how far the content must be pulled, in dp, for a release to refresh. Defaults to iOS's distance. */
  triggerDistance?: number;
  /** Android only: how far the content stays open, in dp, while refreshing. Default 60. */
  holdDistance?: number;
  style?: StyleProp<ViewStyle>;
  /** One vertical list: ScrollView, FlatList, or anything that passes its props and ref to one. */
  children: ReactElement;
};

const UIKIT_HOLD_DISTANCE = 60;

const renderDefaultIndicator = (pull: PullIndicatorProps) => <DefaultPullIndicator {...pull} />;

export function PullToRefresh({
  onRefresh,
  refreshing = false,
  renderIndicator = renderDefaultIndicator,
  triggerDistance,
  holdDistance = 60,
  style,
  children,
}: PullToRefreshProps) {
  const hold = Platform.OS === 'ios' ? UIKIT_HOLD_DISTANCE : Math.max(0, holdDistance);
  const pullDistance = useSharedValue(0);
  const triggerPoint = useSharedValue(Infinity);
  const progress = useDerivedValue(() => Math.min(pullDistance.value / triggerPoint.value, 1));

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
        triggerPoint={triggerPoint}
        triggerDistance={triggerDistance === undefined ? undefined : Math.max(1, triggerDistance)}
        holdDistance={hold}
        refreshing={isRefreshing}
        answeredTriggers={answeredTriggers}
        onTrigger={handleTrigger}>
        {children as ReactElement<ListProps>}
      </PullArea>
      {renderIndicator && (
        <PullIndicatorSlot pullDistance={pullDistance} holdDistance={hold}>
          {renderIndicator({ progress, pullDistance, refreshing: isRefreshing })}
        </PullIndicatorSlot>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ container: { flex: 1, overflow: 'hidden' } });
