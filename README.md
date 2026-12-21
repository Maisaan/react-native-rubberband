# react-native-rubberband

Pull-to-refresh with your own spinner. Android gets the iOS rubber-band pull, so the same spinner follows the finger on both platforms.

```tsx
import { PullToRefresh } from 'react-native-rubberband';

<PullToRefresh onRefresh={refetch}>
  <FlatList data={items} renderItem={renderItem} />
</PullToRefresh>
```

If `onRefresh` returns a promise, the list stays open until it settles. Otherwise pass `refreshing`, as you would to `RefreshControl`.

Bring your own spinner:

```tsx
<PullToRefresh onRefresh={refetch} renderIndicator={(pull) => <MySpinner {...pull} />}>
  <FlatList data={items} renderItem={renderItem} />
</PullToRefresh>;

function MySpinner({ progress, refreshing }: PullIndicatorProps) {
  const style = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: progress.value }],
  }));
  return <Animated.View style={[styles.spinner, style]} />;
}
```

`progress` and `pullDistance` are Reanimated shared values updated on the UI thread, so the spinner keeps up even when JS is busy.

## Props

| Prop | Default | |
| --- | --- | --- |
| `onRefresh` | required | Return a promise to hold the list open until it settles |
| `refreshing` | `false` | Holds the list open while true. Set it synchronously in `onRefresh` if you don't return a promise |
| `renderIndicator` | fading `ActivityIndicator` | Receives `{ progress, pullDistance, refreshing }` |
| `triggerDistance` | `80` | Android only. Pull needed for a release to refresh, in dp |
| `holdDistance` | `60` | Android only. Gap kept open while refreshing, in dp |
| `style` | | Style for the container, which is `flex: 1` |

The child is one vertical, non-inverted list: `ScrollView`, `FlatList`, `SectionList`, or a component that passes its props and `ref` to one. Its own `ref` and `onScroll` keep working. Don't give it its own `refreshControl` or `onRefresh`. On Android, `onScroll` now reports negative offsets during a pull, as it does on iOS.

## Platform differences

iOS uses the stock `RefreshControl` with its spinner hidden, so UIKit decides when to refresh and how far to stay open.

| | Android | iOS |
| --- | --- | --- |
| Refreshes | When you let go past the trigger | As soon as you pull far enough |
| `triggerDistance`, `holdDistance` | Used | Ignored |
| Refresh started from code while scrolled down | List stays put | List shifts by the gap |

## Install

```bash
npx expo install react-native-rubberband react-native-reanimated react-native-worklets
```

Needs Expo SDK 58+ and a development build. It does not run in Expo Go.

## Status

- Android: covered by the end-to-end suite on an Android 17 emulator.
- iOS: no native code. Not run yet. `contentInsetAdjustmentBehavior="automatic"` is not supported.

## Example

```bash
pnpm install
cd example && npx expo run:android
```

## End-to-end tests

They drive a running emulator with [`agent-device`](https://www.npmjs.com/package/agent-device). Set `AGENT_DEVICE` to its path if it isn't on your `PATH`, and `E2E_DENSITY` if the screen isn't 420 dpi.

```bash
cd example
npx expo prebuild -p android
pnpm e2e:build   # then install app-release.apk
pnpm e2e
```
