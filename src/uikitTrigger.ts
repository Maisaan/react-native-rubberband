// UIKit doesn't expose its trigger. Measured on iOS 27.2, at list heights from 300 to 717 pt.
const TRIGGER_PER_LIST_HEIGHT = 0.2;
const MIN_TRIGGER = 75;

export function uikitTrigger(listHeight: number) {
  'worklet';
  return Math.max(MIN_TRIGGER, listHeight * TRIGGER_PER_LIST_HEIGHT);
}
