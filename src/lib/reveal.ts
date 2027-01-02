import { SLIM_LINE_PX, TOP_PX } from '@/lib/use-scroll';

const KEYBOARD_CLOSE_MS = 400;
/** Left above a part that was jumped to. */
const GAP_PX = 12;
/** Scrolled at least this far, the header has surely slimmed down. */
const SLIM_FROM_PX = TOP_PX + 20;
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

/** Scrolls a part of the page to just under the header, which slims down on the way. */
export function jumpTo(id: string) {
  const part = document.getElementById(id);
  const header = document.querySelector('header');
  if (!part || !header) return;
  const top = part.getBoundingClientRect().top + window.scrollY - GAP_PX;
  // On a PC it is at the side.
  const isBeside = header.getBoundingClientRect().right < window.innerWidth / 2;
  const full = isBeside ? 0 : header.offsetHeight;
  const hidden = header.querySelector<HTMLElement>('[data-stays]')?.offsetTop ?? 0;
  const slimmed = top - (full - hidden + SLIM_LINE_PX);
  const isSlim = !isBeside && slimmed > SLIM_FROM_PX && slimmed > window.scrollY + SLIM_FROM_PX / 4;
  window.scrollTo({ top: isSlim ? slimmed : top - full, behavior: 'smooth' });
}
