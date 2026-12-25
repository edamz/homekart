const KEYBOARD_CLOSE_MS = 400;
/** Height at the bottom of the screen covered by the + button. */
const ADD_BUTTON_SPACE = 88;
/** Long enough for the heartbeat in globals.css to finish. */
export const HEARTBEAT_MS = 3000;

/** Scrolls to a new row if it is covered, first going to the top if asked. */
export function revealRow(rowId: string | null, { fromTop = false } = {}) {
  const scroll = () => {
    if (fromTop) window.scrollTo(0, 0);
    const row = rowId ? document.getElementById(rowId) : null;
    if (row && row.getBoundingClientRect().bottom > window.innerHeight - ADD_BUTTON_SPACE) {
      row.scrollIntoView({ block: 'center' });
    }
  };
  (document.activeElement as HTMLElement | null)?.blur();
  requestAnimationFrame(scroll);
  // iPhones move the page once more as the keyboard closes. Touching the list stops this.
  const again = setTimeout(scroll, KEYBOARD_CLOSE_MS);
  window.addEventListener('touchstart', () => clearTimeout(again), { once: true });
}
