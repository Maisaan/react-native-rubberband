import { useCallback, useRef, type Ref } from 'react';
import { useAnimatedRef, type ScrollHandlerProcessed } from 'react-native-reanimated';

type RegisterableHandler = {
  workletEventHandler: {
    registerForEvents: (viewTag: number) => void;
    unregisterFromEvents: (viewTag: number) => void;
  };
};

export type ListRef = ReturnType<typeof useListRef>;

export const useListRef = () => useAnimatedRef<any>();

type FollowOptions = {
  listRef: ListRef;
  userRef: Ref<unknown> | undefined;
  handler: ScrollHandlerProcessed;
  onAttach?: () => void;
  onRemove: () => void;
};

/**
 * Returns the ref that listens to whichever list is mounted. It registers by view tag, like
 * Reanimated's useScrollOffset, so the list's own onScroll stays free.
 */
export function useFollowedList({ listRef, userRef, handler, onAttach, onRemove }: FollowOptions) {
  const { workletEventHandler } = handler as unknown as RegisterableHandler;
  const mounted = useRef<unknown>(null);
  const followed = useRef<{ list: unknown; stop: () => void } | null>(null);

  const followMountedList = useCallback(() => {
    const list = mounted.current;
    if (followed.current?.list === list) return;
    followed.current?.stop();
    followed.current = null;
    if (!list) {
      onRemove();
      return;
    }
    listRef(list as never);
    const viewTag = listRef.getTag?.();
    if (!viewTag) return;
    workletEventHandler.registerForEvents(viewTag);
    followed.current = {
      list,
      stop: () => workletEventHandler.unregisterFromEvents(viewTag),
    };
    onAttach?.();
  }, [listRef, workletEventHandler, onAttach, onRemove]);

  return useCallback(
    (list: unknown) => {
      mounted.current = list;
      followMountedList();
      const detachUserRef = attachRef(userRef, list);
      return () => {
        mounted.current = null;
        detachUserRef();
        // Waits for the commit to finish: React also detaches a ref it is about to attach again.
        queueMicrotask(followMountedList);
      };
    },
    [followMountedList, userRef]
  );
}

function attachRef(ref: Ref<unknown> | undefined, value: unknown): () => void {
  if (!ref) return () => {};
  if (typeof ref === 'function') {
    const cleanup = ref(value);
    return typeof cleanup === 'function' ? cleanup : () => ref(null);
  }
  ref.current = value;
  return () => {
    ref.current = null;
  };
}
