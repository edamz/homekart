import { useEffect } from 'react';

/** Less than this is a browser's own bar, not a keyboard. */
const SMALLEST_KEYBOARD = 120;

/**
 * Keeps `--keyboard` on the page as the height the on-screen keyboard covers. iPhones lay it
 * over the page, and only move a box above it when the page is long enough to scroll.
 */
export function useKeyboardRoom() {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const root = document.documentElement;
    const measure = () => {
      const covered = root.clientHeight - view.offsetTop - view.height;
      // Zooming in also makes the view smaller.
      const isKeyboard = view.scale < 1.05 && covered >= SMALLEST_KEYBOARD;
      root.style.setProperty('--keyboard', `${isKeyboard ? Math.round(covered) : 0}px`);
    };
    measure();
    view.addEventListener('resize', measure);
    view.addEventListener('scroll', measure);
    return () => {
      view.removeEventListener('resize', measure);
      view.removeEventListener('scroll', measure);
      root.style.removeProperty('--keyboard');
    };
  }, []);
}
