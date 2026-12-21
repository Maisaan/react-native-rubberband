import type { ReactElement, Ref } from 'react';
import type { ScrollViewProps } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

export type ListProps = Omit<ScrollViewProps, 'ref'> & { ref?: Ref<unknown> };

export type PullAreaProps = {
  children: ReactElement<ListProps>;
  pullDistance: SharedValue<number>;
  /** The pull that refreshes. Each platform sets it along with `pullDistance`. */
  triggerPoint: SharedValue<number>;
  /** Undefined follows UIKit. */
  triggerDistance: number | undefined;
  holdDistance: number;
  refreshing: boolean;
  /** Bumped per trigger, so a refresh that never sets `refreshing` still closes the list. */
  answeredTriggers: number;
  onTrigger: () => void;
};
