'use client';

import { useSyncExternalStore } from 'react';

export type Layout = 'pc' | 'phone';

const STORAGE_KEY = 'homekart_layout';
const CHANGED = 'homekart-layout';
/** The same width as the pc: styles. See tailwind.config.ts. */
const WIDE = '(min-width: 1024px)';

// Set as soon as the code loads, so the other layout doesn't flash first.
if (typeof window !== 'undefined') {
  try {
    if (localStorage.getItem(STORAGE_KEY) === 'phone') {
      document.documentElement.dataset.layout = 'phone';
    }
  } catch {
    // Ignore storage errors
  }
}

function subscribe(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener('change', onChange);
  window.addEventListener(CHANGED, onChange);
  return () => {
    query.removeEventListener('change', onChange);
    window.removeEventListener(CHANGED, onChange);
  };
}

/** Whether the PC layout is showing: a wide screen, not switched to the phone layout. */
export function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches && document.documentElement.dataset.layout !== 'phone',
    () => false
  );
}

/** Remembered on this computer. */
export function setLayout(layout: Layout) {
  if (layout === 'phone') document.documentElement.dataset.layout = 'phone';
  else delete document.documentElement.dataset.layout;
  try {
    localStorage.setItem(STORAGE_KEY, layout);
  } catch {
    // Ignore storage errors
  }
  window.dispatchEvent(new Event(CHANGED));
}

const TOUCH = '(pointer: coarse)';

function subscribeTouch(onChange: () => void) {
  const query = window.matchMedia(TOUCH);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** Whether this is a phone or tablet, whichever layout it shows. */
export function useTouch(): boolean {
  return useSyncExternalStore(
    subscribeTouch,
    () => window.matchMedia(TOUCH).matches,
    () => true
  );
}
