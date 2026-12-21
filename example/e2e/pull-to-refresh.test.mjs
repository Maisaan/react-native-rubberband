import assert from 'node:assert/strict';
import { before, test } from 'node:test';

import {
  IS_IOS,
  agentDevice,
  drag,
  launchApp,
  openScenario,
  press,
  probe,
  pullPastTrigger,
  rowTop,
  screenPixels,
  settled,
  sleep,
  status,
} from './device.mjs';

const HOLD = 60;
const androidOnly = (reason) => ({ skip: IS_IOS && reason });
const uikitDecides = androidOnly('UIKit picks its own distances and refreshes mid-pull');
const reactNativeBug = androidOnly('the stock RefreshControl does this too');

before(launchApp);

async function assertRowAt(expected, label = 'Row 1') {
  const actual = await rowTop(label);
  assert.notEqual(actual, null, `${label} is not on screen`);
  assert.ok(Math.abs(actual - expected) <= 1.5, `${label} at ${actual}dp, expected ${expected}dp`);
}

async function assertRefreshes(expected) {
  assert.equal((await status()).refreshes, expected, 'refresh count');
}

test('a pull past the trigger refreshes once, holds open, then closes', async () => {
  await openScenario();
  await pullPastTrigger();
  await settled();
  await assertRefreshes(1);
  await assertRowAt(HOLD);
  const { pull, lowest } = await probe();
  assert.equal(pull, HOLD);
  assert.ok(lowest <= -80, `onScroll reported ${lowest}`);
  await press('End');
  await settled();
  await assertRowAt(0);
});

test('a pull short of the trigger closes without refreshing', async () => {
  await openScenario();
  await drag(100, [300, 200], [150, 200]);
  await settled();
  await assertRefreshes(0);
  await assertRowAt(0);
});

test('a tap neither refreshes nor moves the list', async () => {
  await openScenario();
  await press('Row 3');
  await settled();
  assert.equal((await status()).tapped, 'Row 3');
  await assertRowAt(0);
});

test('scrolling to the top flows into a pull in one drag', async () => {
  await openScenario();
  await drag(300, [300, 200], [300, 200]);
  await drag(100, [700, 680], [150, 680]);
  await settled();
  await assertRefreshes(1);
  await assertRowAt(HOLD);
});

test('pushing back up mid-pull hands the drag to the list', async () => {
  await openScenario();
  await drag(100, [400, 340], [500, 0], [200, 0]);
  await settled();
  await assertRefreshes(0);
  assert.notEqual(await rowTop('Row 3'), 128, 'list scrolled');
});

test('a hard flick up past the trigger scrolls instead of refreshing', uikitDecides, async () => {
  await openScenario();
  await drag(100, [400, 560], [30, 540], [70, 350]);
  await settled();
  await assertRefreshes(0);
  assert.equal(await rowTop('Row 1'), null);
});

test('rows are tappable and measured where they are drawn while held open', async () => {
  await openScenario();
  await pullPastTrigger();
  await settled();
  await press('Row 2');
  assert.equal((await status()).tapped, 'Row 2');
  assert.equal((await probe()).measuredGap, HOLD);
});

test('measurements survive new rows arriving while held open', async () => {
  await openScenario({ go: 'refresh@0,relayout@900' });
  await press('Go');
  await sleep(2000);
  await assertRowAt(HOLD, 'Row 0');
  assert.equal((await probe()).measuredGap, HOLD + 64);
});

test('pulling again while refreshing does not refresh twice', async () => {
  await openScenario();
  await pullPastTrigger();
  await settled();
  await pullPastTrigger();
  await settled();
  await assertRefreshes(1);
  await assertRowAt(HOLD);
});

test('a half-closed gap reopens on a downward flick while refreshing', async () => {
  await openScenario({ go: 'refresh@0' });
  await press('Go');
  await settled();
  await drag(300, [200, 250], [30, 252], [60, 300]);
  await settled();
  await assertRowAt(HOLD);
});

test('scrolling away while refreshing leaves no gap at the top afterwards', async () => {
  await openScenario({ go: 'refresh@0' });
  await press('Go');
  await settled();
  await drag(500, [400, 200], [200, 200]);
  await press('End');
  await settled();
  await drag(200, [500, 445], [200, 445]);
  await settled();
  await assertRowAt(0);
  await assertRefreshes(0);
});

test('a refresh that ends under a resting finger closes on release', reactNativeBug, async () => {
  await openScenario({ go: 'refresh@0,end@2200' });
  await press('Go');
  await sleep(700);
  await drag(300, [2500, 300]);
  await settled();
  await assertRowAt(0);
  await assertRefreshes(0);
});

test('a refresh that starts under a resting finger opens on release', async () => {
  await openScenario({ go: 'refresh@1200' });
  await press('Go');
  await drag(300, [2200, 300]);
  await settled();
  await assertRowAt(HOLD);
});

test('mounting while already refreshing opens the list', async () => {
  await launchApp();
  await openScenario({ mounted: '1' });
  await settled();
  await assertRowAt(HOLD);
  assert.equal((await probe()).pull, HOLD);
});

test('a refresh started from code does not move a scrolled list', androidOnly('RefreshControl shifts it'), async () => {
  await openScenario({ go: 'refresh@0' });
  await drag(500, [400, 200], [300, 200]);
  await settled();
  const before = await rowTop('Row 8');
  await press('Go');
  await settled();
  assert.equal(await rowTop('Row 8'), before);
});

for (const scroll of ['scroll', 'scrollAnimated']) {
  test(`${scroll} during the opening spring leaves no stuck gap`, async () => {
    await openScenario({ go: `refresh@0,${scroll}@120` });
    await press('Go');
    await sleep(1800);
    await assertRowAt(0, 'Row 9');
    assert.equal((await probe()).pull, 0);
  });
}

test('remounting the list keeps the gap open, then closes it', reactNativeBug, async () => {
  await openScenario({ go: 'refresh@0,remount@900' });
  await press('Go');
  await sleep(2000);
  await assertRowAt(HOLD);
  const { pull, refs } = await probe();
  assert.equal(pull, HOLD);
  assert.equal(refs, 1, 'attached refs');
  await press('End');
  await settled();
  await assertRowAt(0);
  assert.equal((await probe()).pull, 0);
});

test('remounting the list mid-spring still settles open', reactNativeBug, async () => {
  await openScenario({ go: 'refresh@0,remount@120' });
  await press('Go');
  await sleep(1800);
  await assertRowAt(HOLD);
});

test('removing the list hides the spinner, and it reopens when a list returns', async () => {
  await openScenario({ go: 'refresh@0,remove@800,restore@4500' });
  await press('Go');
  await sleep(1300);
  const removed = await probe();
  assert.equal(removed.pull, 0);
  assert.equal(removed.refs, 0, 'attached refs');
  await sleep(4000);
  await assertRowAt(HOLD);
});

test('an onRefresh promise holds the list open by itself', async () => {
  await openScenario({ refresh: 'promise' });
  await pullPastTrigger();
  await settled();
  await assertRowAt(HOLD);
  assert.equal((await status()).refreshing, false);
  await press('End');
  await settled();
  await assertRowAt(0);
});

test('an onRefresh that does nothing closes the list', async () => {
  await openScenario({ refresh: 'noop' });
  await pullPastTrigger();
  await settled();
  await assertRefreshes(1);
  await assertRowAt(0);
});

test('an onRefresh that throws closes the list', async () => {
  await openScenario({ refresh: 'throw' });
  await pullPastTrigger();
  await settled();
  await assertRefreshes(1);
  await assertRowAt(0);
});

test('refreshing set late still ends up open', async () => {
  await openScenario({ refresh: 'late' });
  await pullPastTrigger();
  await settled();
  await assertRowAt(HOLD);
});

test('a list shorter than the screen can be pulled from a row or the empty space', async () => {
  await openScenario({ list: 'short' });
  await pullPastTrigger();
  await settled();
  await assertRefreshes(1);
  await assertRowAt(HOLD);
  await press('End');
  await settled();
  await drag(220, [500, 700], [150, 700]);
  await settled();
  await assertRefreshes(2);
});

test('a list shorter than the screen does not move when pushed up', async () => {
  await openScenario({ list: 'short' });
  await drag(500, [300, 200], [150, 200]);
  await assertRowAt(0);
});

test('an inner vertical list keeps its own scrolling', async () => {
  await openScenario({ list: 'innerVertical' });
  await drag(280, [300, 130], [200, 130]);
  assert.equal(await rowTop('Inner Row 1'), null, 'inner list scrolled down');
  await drag(120, [300, 300], [200, 300]);
  await settled();
  await assertRowAt(64, 'Inner Row 1');
  await assertRefreshes(0);
});

test('an inner horizontal list scrolls sideways without pulling', async () => {
  await openScenario({ list: 'innerHorizontal' });
  await agentDevice('swipe', ...[343, 248, 76, 253].map(screenPixels));
  await settled();
  await assertRowAt(0);
  await assertRefreshes(0);
  await pullPastTrigger();
  await settled();
  await assertRefreshes(1);
});

test('sticky headers move with the pull', async () => {
  await openScenario({ list: 'sections' });
  await pullPastTrigger();
  await settled();
  await assertRowAt(HOLD, 'Header');
  await assertRowAt(HOLD + 32);
});

test("Gesture Handler's FlatList pulls, holds and scrolls", async () => {
  await openScenario({ list: 'gestureHandler' });
  await drag(300, [300, 200], [600, 700], [150, 700]);
  await settled();
  await assertRefreshes(1);
  await assertRowAt(HOLD);
  await press('Row 3');
  assert.equal((await status()).tapped, 'Row 3');
});

test("Gesture Handler's FlatList closes after a pull short of the trigger", async () => {
  await openScenario({ list: 'gestureHandler' });
  await drag(100, [300, 200], [150, 200]);
  await settled();
  await assertRefreshes(0);
  await assertRowAt(0);
});

test("a short Gesture Handler FlatList can be pulled", async () => {
  await openScenario({ list: 'gestureHandlerShort' });
  await pullPastTrigger();
  await settled();
  await assertRefreshes(1);
  await assertRowAt(HOLD);
});

test('pulling does not re-render React', async () => {
  await openScenario();
  const { renders: before } = await probe();
  await drag(100, [300, 200], [100, 110], [300, 200], [150, 200]);
  await settled();
  const { renders: after } = await probe();
  assert.equal(after - before, 1, 'only the probe itself may re-render');
});

test('scrollEnabled={false} blocks pulling', async () => {
  await openScenario({ list: 'disabled' });
  await pullPastTrigger();
  await settled();
  await assertRefreshes(0);
  await assertRowAt(0);
});

for (const { height, refreshes, progressAtHold } of [
  { height: '300', refreshes: 1, progressAtHold: 80 },
  { height: '600', refreshes: 0, progressAtHold: 50 },
]) {
  test(`a ${height}dp list triggers at its own distance`, async () => {
    await launchApp();
    await openScenario({ height, go: 'refresh@0' });
    await drag(40, [400, 180], [150, 180]);
    await settled();
    await assertRefreshes(refreshes);
    await press('Go');
    await settled();
    const { progress } = await probe();
    assert.ok(Math.abs(progress - progressAtHold) <= 1, `progress ${progress}%`);
  });
}

test('a hold distance beyond the trigger distance opens fully', uikitDecides, async () => {
  await openScenario({ trigger: '40', hold: '120' });
  await drag(100, [300, 250], [150, 250]);
  await settled();
  await assertRefreshes(1);
  await assertRowAt(120);
});

test('changing the hold distance while open moves the list', uikitDecides, async () => {
  await openScenario({ go: 'refresh@0,hold100@900' });
  await press('Go');
  await sleep(2000);
  await assertRowAt(100);
});

test('pushing a short list up, then down in one drag, pulls it', async () => {
  await openScenario({ list: 'short' });
  await drag(300, [300, 150], [700, 700], [150, 700]);
  await settled();
  await assertRefreshes(1);
});

test('hitting the bottom, then returning to the top in one drag, still pulls', async () => {
  await openScenario({ rows: '14' });
  await drag(300, [300, 80], [900, 700], [150, 700]);
  await settled();
  await assertRefreshes(1);
});

test('the pull works while the JS thread is blocked', async () => {
  await openScenario({ go: 'block@0' });
  await press('Go');
  await pullPastTrigger();
  await sleep(700);
  await assertRowAt(HOLD);
  await assertRefreshes(0);
  await sleep(5000);
  await assertRefreshes(1);
  await assertRowAt(HOLD);
});

test('going home mid-refresh and coming back keeps the gap', async () => {
  await openScenario({ go: 'refresh@0' });
  await press('Go');
  await settled();
  await agentDevice('home');
  await sleep(500);
  await agentDevice('open', 'expo.modules.rubberband.example');
  await settled();
  await assertRowAt(HOLD);
  await press('End');
  await settled();
  await assertRowAt(0);
});

for (const list of ['long', 'short']) {
  test(`two fingers pull a ${list} list`, async () => {
    await openScenario({ list });
    await agentDevice('gesture', 'pan', ...[206, 200, 0, 440].map(screenPixels), '700', '--pointer-count', '2');
    await settled();
    await assertRefreshes(1);
    await assertRowAt(HOLD);
  });
}
