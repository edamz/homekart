'use client';

import React, { useEffect, useRef } from 'react';

/** How long to hold a row before it can be dragged. */
const HOLD_MS = 350;
/** How far a finger may slip while holding, and a mouse moves before it drags. */
const SLIP_PX = 8;
/** How close to the top or bottom of the screen makes the page scroll. */
const EDGE_PX = 90;
/** Held this long and let go in place, a row is meant to be repeated. */
const REPEAT_MS = 500;
const STEP_PX = 8;

/**
 * A list with rows to put in another order: hold and drag on a phone, drag with a
 * mouse, or Alt with the up and down keys. Each row needs a data-row with its id.
 * Holding a row and letting go of it in place can do something else.
 */
export default function Rearrange({
  enabled,
  canMove = true,
  onOrder,
  onHold,
  className = '',
  children,
}: {
  enabled: boolean;
  /** Without it, rows can only be held. */
  canMove?: boolean;
  /** Gets every row's id, from the top. */
  onOrder: (ids: string[]) => void;
  /** Gets the row that was held on a phone, but not on one of its buttons. */
  onHold?: (id: string) => void;
  className?: string;
  children: React.ReactNode;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const onOrderRef = useRef(onOrder);
  const onHoldRef = useRef(onHold);
  useEffect(() => {
    onOrderRef.current = onOrder;
    onHoldRef.current = onHold;
  });

  useEffect(() => {
    const list = listRef.current;
    if (!list || !enabled) return;
    const rowsOf = () => [...list.querySelectorAll<HTMLElement>(':scope > [data-row]')];
    const idOf = (row: HTMLElement) => row.dataset.row ?? '';
    let hold: ReturnType<typeof setTimeout> | undefined;
    let scroll: ReturnType<typeof setInterval> | undefined;
    let pressed: { row: HTMLElement; x: number; y: number; at: number } | null = null;
    /** Whether the finger went anywhere since the row was picked up. */
    let hasMoved = false;
    let drag: {
      row: HTMLElement;
      rows: HTMLElement[];
      boxes: Array<{ top: number; height: number }>;
      from: number;
      to: number;
      /** Where it was picked up, on the page. */
      startY: number;
      /** Where the finger is, on the screen. */
      y: number;
    } | null = null;

    const place = () => {
      if (!drag) return;
      const { rows, boxes, from } = drag;
      const own = boxes[from];
      const end = boxes[boxes.length - 1];
      const moved = Math.min(
        Math.max(drag.y + window.scrollY - drag.startY, boxes[0].top - own.top),
        end.top + end.height - own.top - own.height
      );
      const top = own.top + moved;
      const middle = (box: { top: number; height: number }) => box.top + box.height / 2;
      // It takes a row's place once it covers the middle of it.
      let to = from;
      while (to > 0 && top < middle(boxes[to - 1])) to -= 1;
      while (to < rows.length - 1 && top + own.height > middle(boxes[to + 1])) to += 1;
      drag.to = to;
      rows.forEach((row, index) => {
        const shift =
          index === from
            ? moved
            : index > from && index <= to
              ? -own.height
              : index < from && index >= to
                ? own.height
                : 0;
        row.style.transform = shift ? `translateY(${shift}px)` : '';
      });
    };
    const start = (row: HTMLElement, y: number) => {
      const rows = canMove ? rowsOf() : [row];
      const from = rows.indexOf(row);
      if (from < 0 || (rows.length < 2 && !onHoldRef.current)) return;
      hasMoved = false;
      const boxes = rows.map((one) => {
        const { top, height } = one.getBoundingClientRect();
        return { top: top + window.scrollY, height };
      });
      drag = { row, rows, boxes, from, to: from, startY: y + window.scrollY, y };
      rows.forEach((one) => (one.style.transition = one === row ? '' : 'transform 150ms'));
      row.dataset.dragging = 'true';
      navigator.vibrate?.(10);
      scroll = setInterval(() => {
        if (!drag) return;
        const step =
          drag.y < EDGE_PX ? -STEP_PX : drag.y > window.innerHeight - EDGE_PX ? STEP_PX : 0;
        // Not past the day it belongs to.
        const box = list.getBoundingClientRect();
        const canGo = step < 0 ? box.top < EDGE_PX : box.bottom > window.innerHeight - EDGE_PX;
        if (!step || !canGo) return;
        window.scrollBy(0, step);
        place();
      }, 16);
    };
    const stop = (isDropped: boolean) => {
      clearTimeout(hold);
      clearInterval(scroll);
      pressed = null;
      if (!drag) return;
      const { row, rows, from, to } = drag;
      drag = null;
      rows.forEach((one) => {
        one.style.transition = '';
        one.style.transform = '';
      });
      delete row.dataset.dragging;
      if (!isDropped || from === to) return;
      const ids = rows.map(idOf);
      ids.splice(to, 0, ...ids.splice(from, 1));
      onOrderRef.current(ids);
    };
    const rowAt = (target: EventTarget | null) =>
      target instanceof Element ? target.closest<HTMLElement>('[data-row]') : null;
    const slipped = (x: number, y: number) =>
      pressed !== null && Math.hypot(x - pressed.x, y - pressed.y) > SLIP_PX;

    const onTouchStart = (e: TouchEvent) => {
      stop(false);
      const row = rowAt(e.target);
      if (!row || e.touches.length !== 1) return;
      const { clientX, clientY } = e.touches[0];
      pressed = { row, x: clientX, y: clientY, at: Date.now() };
      hold = setTimeout(() => start(row, clientY), HOLD_MS);
    };
    const onTouchMove = (e: TouchEvent) => {
      const { clientX, clientY } = e.touches[0];
      if (drag) {
        // Keeps the page still under it.
        e.preventDefault();
        if (slipped(clientX, clientY)) hasMoved = true;
        drag.y = clientY;
        place();
      } else if (slipped(clientX, clientY)) {
        stop(false);
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      const inPlace = drag && !hasMoved && onHoldRef.current ? pressed : null;
      const isHeld =
        inPlace !== null &&
        Date.now() - inPlace.at >= REPEAT_MS &&
        !(e.target as Element).closest('button');
      // Letting go isn't a tap, unless it was only a slow one.
      if (drag && (isHeld || !inPlace) && e.cancelable) e.preventDefault();
      stop(true);
      if (isHeld) onHoldRef.current?.(idOf(inPlace.row));
    };
    const onCancel = () => stop(false);
    const onMenu = (e: Event) => {
      if (drag) e.preventDefault();
    };
    const onMouseDown = (e: MouseEvent) => {
      const row = rowAt(e.target);
      if (e.button === 0 && row) pressed = { row, x: e.clientX, y: e.clientY, at: 0 };
    };
    const onMouseMove = (e: MouseEvent) => {
      if (canMove && !drag && pressed && slipped(e.clientX, e.clientY))
        start(pressed.row, pressed.y);
      if (!drag) return;
      e.preventDefault();
      drag.y = e.clientY;
      place();
    };
    const onMouseUp = () => {
      if (drag) {
        const noClick = (e: Event) => {
          e.stopPropagation();
          e.preventDefault();
        };
        window.addEventListener('click', noClick, true);
        setTimeout(() => window.removeEventListener('click', noClick, true));
      }
      stop(true);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && drag) return stop(false);
      const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
      const row = rowAt(e.target);
      if (!canMove || !e.altKey || !step || !row || !list.contains(row)) return;
      e.preventDefault();
      const ids = rowsOf().map(idOf);
      const from = ids.indexOf(idOf(row));
      if (from + step < 0 || from + step >= ids.length) return;
      ids.splice(from + step, 0, ...ids.splice(from, 1));
      onOrderRef.current(ids);
    };

    list.addEventListener('touchstart', onTouchStart, { passive: true });
    list.addEventListener('touchmove', onTouchMove, { passive: false });
    list.addEventListener('touchend', onTouchEnd);
    list.addEventListener('touchcancel', onCancel);
    list.addEventListener('contextmenu', onMenu);
    list.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      stop(false);
      list.removeEventListener('touchstart', onTouchStart);
      list.removeEventListener('touchmove', onTouchMove);
      list.removeEventListener('touchend', onTouchEnd);
      list.removeEventListener('touchcancel', onCancel);
      list.removeEventListener('contextmenu', onMenu);
      list.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [enabled, canMove]);

  return (
    <ul
      ref={listRef}
      className={`${className} ${enabled ? 'select-none [-webkit-touch-callout:none]' : ''}`}
    >
      {children}
    </ul>
  );
}

/** For each row, so the one being dragged stands out. */
export const dragClass =
  'data-[dragging]:relative data-[dragging]:z-10 data-[dragging]:rounded-lg data-[dragging]:bg-ui-0 data-[dragging]:shadow-lg data-[dragging]:ring-1 data-[dragging]:ring-ui-300';
