import { execFile } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const AGENT_DEVICE = process.env.AGENT_DEVICE ?? 'agent-device';
const APP_ID = 'expo.modules.rubberband.example';
export const IS_IOS = process.env.E2E_PLATFORM === 'ios';
const PIXELS_PER_DP = IS_IOS ? 1 : Number(process.env.E2E_DENSITY ?? 420) / 160;
const FINGER_X = Math.round(205 * PIXELS_PER_DP);

export { sleep };

let scenarioCount = 0;
let listTopPixels = 0;

export async function agentDevice(...args) {
  const { stdout } = await run(AGENT_DEVICE, args, { maxBuffer: 32 * 1024 * 1024 });
  return stdout;
}

export async function launchApp() {
  await agentDevice('open', APP_ID, '--relaunch');
  await waitForNodes((all) => all.some((node) => node.label === 'waiting for a scenario'));
}

export async function openScenario(params = {}) {
  scenarioCount += 1;
  const query = new URLSearchParams({ ...params, run: `${process.pid}-${scenarioCount}` });
  const url = `rubberband-example://e2e?${decodeURIComponent(query)}`;
  await agentDevice('open', APP_ID, url);
  const nodes = await waitForNodes((all) => all.some((node) => node.label?.startsWith('probe none')));
  const listTop = labelled(nodes, 'list top').rect;
  listTopPixels = listTop.y + listTop.height;
}

async function nodes() {
  const { data } = JSON.parse(await agentDevice('snapshot', '--json'));
  return IS_IOS ? data.nodes : data.nodes.filter((node) => node.bundleId === APP_ID);
}

/** iOS containers repeat their first child's label, so the real element is the innermost match. */
function labelled(all, label) {
  const isMatch = (node) => node.label === label;
  return IS_IOS ? all.findLast(isMatch) : all.find(isMatch);
}

async function waitForNodes(isReady, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const current = await nodes();
    if (isReady(current)) return current;
    if (Date.now() > deadline) {
      throw new Error(`Timed out. On screen: ${current.map((node) => node.label).join(' | ')}`);
    }
  }
}

export const screenPixels = (dp) => String(Math.round(dp * PIXELS_PER_DP));
const toDp = (pixels) => pixels / PIXELS_PER_DP;
const toPixels = (dp) => Math.round(listTopPixels + dp * PIXELS_PER_DP);

/** Where a row starts below the list's top edge, in dp, or null when it is not on screen. */
export async function rowTop(label) {
  const row = labelled(await nodes(), label);
  return row ? toDp(row.rect.y - listTopPixels) : null;
}

export async function status() {
  const labels = (await nodes()).map((node) => node.label ?? '');
  const [, refreshes, refreshing, tapped] = labels
    .map((label) => label.match(/^refreshes=(\d+) refreshing=(\w+) tapped=(.*)$/))
    .find(Boolean);
  return { refreshes: Number(refreshes), refreshing: refreshing === 'true', tapped };
}

export async function probe() {
  await press('Probe');
  const current = await waitForNodes((all) => all.some((node) => /^probe measuredGap/.test(node.label)));
  const { label } = current.find((node) => /^probe measuredGap/.test(node.label));
  return Object.fromEntries(
    label
      .replace('probe ', '')
      .split(' ')
      .map((pair) => pair.split('='))
      .map(([name, value]) => [name, value === 'none' ? null : Number(value)])
  );
}

export async function press(label) {
  const { rect } = labelled(await nodes(), label);
  await agentDevice(
    'press',
    String(Math.round(rect.x + rect.width / 2)),
    String(Math.round(rect.y + rect.height / 2))
  );
}

/** Moves one finger through `[milliseconds, dp below the list top]` steps, starting at `from`. */
export async function drag(from, ...steps) {
  let offsetMs = 0;
  const samples = [{ offsetMs, point: { x: FINGER_X, y: toPixels(from) } }];
  for (const [milliseconds, to] of steps) {
    offsetMs += milliseconds;
    samples.push({ offsetMs, point: { x: FINGER_X, y: toPixels(to) } });
  }
  await agentDevice('gesture', 'path', JSON.stringify({ durationMs: offsetMs, samples }));
}

export const pullPastTrigger = () => drag(100, [500, 540], [150, 540]);
export const settled = () => sleep(1000);
