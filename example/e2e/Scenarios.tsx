import { useCallback, useEffect, useRef, useState, type Ref } from 'react';
import {
  FlatList,
  Linking,
  Pressable,
  ScrollView,
  SectionList,
  StatusBar,
  StyleSheet,
  Text,
  View,
  type HostInstance,
} from 'react-native';
import {
  FlatList as GestureHandlerFlatList,
  GestureHandlerRootView,
} from 'react-native-gesture-handler';
import { PullToRefresh } from 'react-native-rubberband';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

import { TickSpinner } from '../TickSpinner';

const ROWS = Array.from({ length: 40 }, (_, index) => `Row ${index + 1}`);
const LATE_REFRESH_MS = 50;
const JS_BLOCK_MS = 5000;

type Params = Record<string, string | undefined>;

export function Scenarios() {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    Linking.getInitialURL().then((initialUrl) => setUrl(initialUrl ?? null));
    const subscription = Linking.addEventListener('url', (event) => setUrl(event.url));
    return () => subscription.remove();
  }, []);
  if (!url) {
    return (
      <View style={styles.screen}>
        <Text>waiting for a scenario</Text>
      </View>
    );
  }
  return <Scenario key={url} params={parseParams(url)} />;
}

function parseParams(url: string): Params {
  const query = url.split('?')[1] ?? '';
  return Object.fromEntries(query.split('&').map((pair) => pair.split('=')));
}

function Scenario({ params }: { params: Params }) {
  const [refreshing, setRefreshing] = useState(params.mounted === '1');
  const [listKind, setListKind] = useState(params.list ?? 'long');
  const [listKey, setListKey] = useState(0);
  const [rows, setRows] = useState(ROWS.slice(0, Number(params.rows ?? ROWS.length)));
  const [holdDistance, setHoldDistance] = useState(Number(params.hold ?? 60));
  const [lastTapped, setLastTapped] = useState('none');
  const [probe, setProbe] = useState('none');
  const [refreshCount, setRefreshCount] = useState(0);
  const lowestOffset = useRef(0);
  const attachedRefs = useRef(0);
  const list = useRef<any>(null);
  const firstRow = useRef<HostInstance>(null);
  const listTop = useRef<HostInstance>(null);
  const resolveRefresh = useRef<(() => void) | null>(null);
  const pull = useRef<SharedValue<number> | null>(null);
  const progress = useRef<SharedValue<number> | null>(null);
  const indicatorRenders = useRef(0);

  const trackList = useCallback((instance: any) => {
    list.current = instance;
    attachedRefs.current += 1;
    return () => {
      list.current = null;
      attachedRefs.current -= 1;
    };
  }, []);

  const onRefresh = () => {
    setRefreshCount((count) => count + 1);
    switch (params.refresh) {
      case 'promise':
        return new Promise<void>((resolve) => (resolveRefresh.current = resolve));
      case 'noop':
        return;
      case 'late':
        setTimeout(() => setRefreshing(true), LATE_REFRESH_MS);
        return;
      case 'throw':
        throw new Error('onRefresh failed on purpose');
      default:
        setRefreshing(true);
    }
  };

  const end = () => {
    setRefreshing(false);
    resolveRefresh.current?.();
  };

  const actions: Record<string, () => void> = {
    refresh: () => setRefreshing(true),
    end,
    scroll: () => list.current?.scrollToOffset({ offset: 512, animated: false }),
    scrollAnimated: () => list.current?.scrollToOffset({ offset: 512, animated: true }),
    remount: () => setListKey((key) => key + 1),
    remove: () => setListKind('none'),
    restore: () => setListKind('long'),
    short: () => setListKind('short'),
    relayout: () => setRows((current) => ['Row 0', ...current]),
    hold100: () => setHoldDistance(100),
    block: blockJsThread,
  };

  const go = () => {
    for (const step of (params.go ?? '').split(',')) {
      const [name, delay] = step.split('@');
      setTimeout(actions[name], Number(delay));
    }
  };

  const takeProbe = () => {
    listTop.current?.measureInWindow((_x, topY, _w, topHeight) => {
      const report = (gap: string) =>
        setProbe(
          `measuredGap=${gap} pull=${Math.round(pull.current?.value ?? 0)} ` +
            `lowest=${Math.round(lowestOffset.current)} refs=${attachedRefs.current} ` +
            `renders=${indicatorRenders.current} ` +
            `progress=${Math.round((progress.current?.value ?? 0) * 100)}`
        );
      if (!firstRow.current) report('none');
      firstRow.current?.measureInWindow((_rowX, rowY) =>
        report(String(Math.round(rowY - topY - topHeight)))
      );
    });
  };

  return (
    <GestureHandlerRootView style={styles.screen}>
      <View style={styles.toolbar}>
        <Button label="Go" onPress={go} />
        <Button label="End" onPress={end} />
        <Button label="Probe" onPress={takeProbe} />
      </View>
      <Text style={styles.status}>
        {`refreshes=${refreshCount} refreshing=${refreshing} tapped=${lastTapped}`}
      </Text>
      <Text style={styles.status}>{`probe ${probe}`}</Text>
      <View ref={listTop} accessible accessibilityLabel="list top" style={styles.listTop} />

      <PullToRefresh
        refreshing={refreshing}
        onRefresh={onRefresh}
        holdDistance={holdDistance}
        triggerDistance={params.trigger ? Number(params.trigger) : undefined}
        style={params.height ? { flex: 0, height: Number(params.height) } : undefined}
        renderIndicator={
          params.spinner === 'default'
            ? undefined
            : (indicator) => {
                pull.current = indicator.pullDistance;
                progress.current = indicator.progress;
                indicatorRenders.current += 1;
                return <TickSpinner {...indicator} />;
              }
        }>
        <ScenarioList
          key={`${listKind}${listKey}`}
          ref={trackList}
          kind={listKind}
          rows={rows}
          firstRow={firstRow}
          onTap={setLastTapped}
          onOffset={(y) => (lowestOffset.current = Math.min(lowestOffset.current, y))}
        />
      </PullToRefresh>
    </GestureHandlerRootView>
  );
}

type ScenarioListProps = {
  ref?: Ref<any>;
  kind: string;
  rows: string[];
  firstRow: Ref<HostInstance>;
  onTap: (row: string) => void;
  onOffset: (y: number) => void;
};

function ScenarioList({ ref, kind, rows, firstRow, onTap, onOffset, ...rest }: ScenarioListProps) {
  const renderRow = (row: string) => (
    <Row key={row} ref={row === 'Row 1' ? firstRow : undefined} label={row} onTap={onTap} />
  );
  switch (kind) {
    case 'none':
      return <View />;
    case 'sections':
      return (
        <SectionList
          {...rest}
          ref={ref}
          stickySectionHeadersEnabled
          sections={[{ title: 'Section', data: rows }]}
          keyExtractor={(row) => row}
          renderSectionHeader={() => <Text style={styles.header}>Header</Text>}
          renderItem={({ item }) => renderRow(item)}
        />
      );
    case 'gestureHandler':
    case 'gestureHandlerShort':
      return (
        <GestureHandlerFlatList
          {...rest}
          ref={ref}
          data={kind === 'gestureHandlerShort' ? rows.slice(0, 3) : rows}
          keyExtractor={(row) => row}
          renderItem={({ item }) => renderRow(item)}
        />
      );
    case 'innerVertical':
      return (
        <ScrollView {...rest} ref={ref}>
          {renderRow('Row 1')}
          <ScrollView style={styles.innerVertical}>
            {rows.map((row) => (
              <Row key={row} label={`Inner ${row}`} onTap={onTap} />
            ))}
          </ScrollView>
        </ScrollView>
      );
    case 'innerHorizontal':
      return (
        <ScrollView {...rest} ref={ref}>
          {renderRow('Row 1')}
          <ScrollView horizontal>
            {rows.map((row) => (
              <Text key={row} style={styles.card}>{`Card ${row}`}</Text>
            ))}
          </ScrollView>
        </ScrollView>
      );
    default:
      return (
        <FlatList
          {...rest}
          ref={ref}
          scrollEnabled={kind !== 'disabled'}
          data={kind === 'short' ? rows.slice(0, 3) : rows}
          keyExtractor={(row) => row}
          onScroll={(event) => onOffset(event.nativeEvent.contentOffset.y)}
          renderItem={({ item }) => renderRow(item)}
        />
      );
  }
}

type RowProps = { ref?: Ref<HostInstance>; label: string; onTap: (row: string) => void };

function Row({ ref, label, onTap }: RowProps) {
  return (
    <Pressable ref={ref} style={styles.row} onPress={() => onTap(label)}>
      <Text>{label}</Text>
    </Pressable>
  );
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.button} onPress={onPress}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

function blockJsThread() {
  const end = Date.now() + JS_BLOCK_MS;
  while (Date.now() < end);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f4f4f5', paddingTop: StatusBar.currentHeight ?? 60 },
  toolbar: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  button: { backgroundColor: '#18181b', borderRadius: 8, paddingHorizontal: 20, paddingVertical: 10 },
  buttonText: { color: 'white', fontWeight: '600' },
  status: { height: 20, paddingHorizontal: 16, fontSize: 12 },
  listTop: { height: 4, backgroundColor: '#18181b' },
  row: {
    height: 64,
    justifyContent: 'center',
    paddingHorizontal: 16,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderColor: '#d4d4d8',
  },
  header: { height: 32, backgroundColor: 'orange' },
  innerVertical: { height: 256, backgroundColor: '#e0f2fe' },
  card: { width: 160, height: 96, margin: 4, backgroundColor: '#bbf7d0' },
});
