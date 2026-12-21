import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  FlatList,
  Pressable,
  StatusBar as NativeStatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { PullToRefresh } from 'react-native-rubberband';

import { TickSpinner } from './TickSpinner';

const LONG_LIST = Array.from({ length: 40 }, (_, index) => `Row ${index + 1}`);
const SHORT_LIST = LONG_LIST.slice(0, 3);
const REFRESH_MS = 2500;
const JS_BLOCK_MS = 6000;

export default function App() {
  const [refreshing, setRefreshing] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);
  const [isShort, setIsShort] = useState(false);
  const [lastTapped, setLastTapped] = useState('none');
  const [lowestOffset, setLowestOffset] = useState(0);

  const refresh = () => {
    setRefreshing(true);
    setRefreshCount((count) => count + 1);
    setTimeout(() => setRefreshing(false), REFRESH_MS);
  };

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      <View style={styles.toolbar}>
        <Button label={isShort ? 'Long list' : 'Short list'} onPress={() => setIsShort(!isShort)} />
        <Button label="Refresh" onPress={refresh} />
        <Button label="Block JS" onPress={blockJsThread} />
      </View>
      <Text style={styles.status}>
        refreshes {refreshCount} · tapped {lastTapped} · lowest y {Math.round(lowestOffset)}
      </Text>

      <PullToRefresh
        refreshing={refreshing}
        onRefresh={refresh}
        renderIndicator={(pull) => <TickSpinner {...pull} />}>
        <FlatList
          data={isShort ? SHORT_LIST : LONG_LIST}
          keyExtractor={(row) => row}
          onScroll={(event) => {
            const { y } = event.nativeEvent.contentOffset;
            setLowestOffset((lowest) => Math.min(lowest, y));
          }}
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              onPress={() => setLastTapped(item)}>
              <Text style={styles.rowText}>{item}</Text>
            </Pressable>
          )}
        />
      </PullToRefresh>
    </View>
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
  screen: { flex: 1, backgroundColor: '#f4f4f5', paddingTop: NativeStatusBar.currentHeight ?? 60 },
  toolbar: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  button: { backgroundColor: '#18181b', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 10 },
  buttonText: { color: 'white', fontWeight: '600' },
  status: { paddingHorizontal: 16, paddingBottom: 8, color: '#52525b' },
  row: {
    height: 64,
    justifyContent: 'center',
    paddingHorizontal: 16,
    backgroundColor: 'white',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#d4d4d8',
  },
  rowPressed: { backgroundColor: '#e4e4e7' },
  rowText: { fontSize: 17 },
});
