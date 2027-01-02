import { useEffect } from 'react';

/** Less than this is a browser's own bar, not a keyboard. */
const SMALLEST_KEYBOARD = 120;
/** Long enough for the keyboard to have closed. */
const CLOSED_MS = 450;
const NOT_TYPED_IN = ['button', 'checkbox', 'color', 'file', 'radio', 'range', 'submit'];

function isTyping() {
  const at = document.activeElement;
  if (at instanceof HTMLInputElement) return !NOT_TYPED_IN.includes(at.type);
  return at instanceof HTMLTextAreaElement || at instanceof HTMLSelectElement;
}

/**
 * Keeps `--keyboard` on the page as the height the on-screen keyboard covers. iPhones lay it
 * over the page, and only move a box above it when the page is long enough to scroll.
 *
 * Some leave the page moved up after the keyboard closes, and then all that is pinned to the
 * screen scrolls away with it. They are made to put it back, and until they do `--shift` is how
 * far out it is.
 */
export function useKeyboardRoom() {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const root = document.documentElement;
    const set = (name: string, px: number) => {
      const value = `${Math.round(px)}px`;
      if (root.style.getPropertyValue(name) !== value) root.style.setProperty(name, value);
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    /** Closed for long enough that nothing moves by itself any more. */
    let isSettled = false;

    const measure = () => {
      const covered = root.clientHeight - view.offsetTop - view.height;
      // Zooming in also makes the view smaller, and moves it.
      const isZoomed = view.scale >= 1.05;
      const isKeyboard = !isZoomed && covered >= SMALLEST_KEYBOARD;
      set('--keyboard', isKeyboard ? covered : 0);
      const isOut = isSettled && !isZoomed && !isKeyboard && view.offsetTop >= 1;
      set('--shift', isOut ? view.offsetTop : 0);
      return isOut;
    };
    const onFocus = () => {
      if (!isTyping()) return;
      clearTimeout(timer);
      isSettled = false;
      root.dataset.typing = '';
      measure();
    };
    const onBlur = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (isTyping()) return;
        isSettled = true;
        if (measure()) {
          // Any scrolling makes the iPhone look again at where the page is.
          const { scrollX, scrollY } = window;
          window.scrollTo(scrollX, scrollY > 0 ? scrollY - 1 : 1);
          window.scrollTo(scrollX, scrollY);
          measure();
        }
        delete root.dataset.typing;
      }, CLOSED_MS);
    };
    // A box that is taken away while typed in may not say that it lost the cursor.
    const onResize = () => {
      measure();
      if (!isSettled && !isTyping()) onBlur();
    };

    measure();
    view.addEventListener('resize', onResize);
    view.addEventListener('scroll', measure);
    document.addEventListener('focusin', onFocus);
    document.addEventListener('focusout', onBlur);
    return () => {
      clearTimeout(timer);
      view.removeEventListener('resize', onResize);
      view.removeEventListener('scroll', measure);
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('focusout', onBlur);
      root.style.removeProperty('--keyboard');
      root.style.removeProperty('--shift');
      delete root.dataset.typing;
    };
  }, []);
}
