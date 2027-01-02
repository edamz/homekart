'use client';

import { useSyncExternalStore } from 'react';

/** Less than this is a finger resting, not scrolling. */
const SLIP_PX = 12;
/** Near the top everything stays as it is. */
export const TOP_PX = 90;
/** The height of the one line that is left of the header. */
export const SLIM_LINE_PX = 34;
/** How long after the last movement it counts as stopped. */
const STOP_MS = 450;

/** Scrolled down, until scrolled up again. */
let isDown = false;
/** Scrolling down right now. */
let isMovingDown = false;
/** Where it last turned around. */
let turned = 0;
let last = 0;
let stopTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function set(down: boolean, movingDown: boolean) {
  if (down === isDown && movingDown === isMovingDown) return;
  isDown = down;
  isMovingDown = movingDown;
  listeners.forEach((listener) => listener());
}

function onScroll() {
  // iPhones bounce past both ends, which isn't scrolling.
  const end = document.documentElement.scrollHeight - window.innerHeight;
  const y = Math.max(0, Math.min(window.scrollY, end));
  // `turned` is the furthest it got in the other direction.
  if (isDown) turned = Math.max(turned, y);
  else turned = Math.min(turned, y);
  const isDownward = y > last;
  last = y;
  if (y < TOP_PX) set(false, false);
  else if (!isDown && y - turned > SLIP_PX) {
    turned = y;
    set(true, true);
  } else if (isDown && turned - y > SLIP_PX) {
    turned = y;
    set(false, false);
  } else if (isDown && isDownward) set(true, true);
  clearTimeout(stopTimer);
  stopTimer = setTimeout(() => set(isDown, false), STOP_MS);
}

function subscribe(onChange: () => void) {
  if (listeners.size === 0) {
    last = turned = window.scrollY;
    isDown = isMovingDown = false;
    window.addEventListener('scroll', onScroll, { passive: true });
  }
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
    if (listeners.size === 0) {
      window.removeEventListener('scroll', onScroll);
      clearTimeout(stopTimer);
    }
  };
}

const never = () => false;

/** Whether the page was scrolled down, and not back up since. */
export function useScrolledDown(): boolean {
  return useSyncExternalStore(subscribe, () => isDown, never);
}

/** Whether the page is being scrolled down right now. */
export function useScrollingDown(): boolean {
  return useSyncExternalStore(subscribe, () => isMovingDown, never);
}
