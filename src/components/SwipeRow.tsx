'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useTouch, useWide } from '@/lib/use-wide';

/** How far to swipe before letting go deletes. */
const DELETE_PX = 75;
const BUTTON_PX = 66;
const HINT_KEY = 'homekart_swipe_hint';
/** How many times the app is opened before it stops explaining. */
const HINT_TIMES = 3;

/** Whether rows need buttons, as on a PC. On a phone they are swiped. */
export function useRowButtons(): boolean {
  const wide = useWide();
  const touch = useTouch();
  return wide || !touch;
}

/**
 * What is in a row that can be swiped to the left. It stays where it is, so its name can
 * be read, and the buttons slide over it. The row itself must be relative and overflow-hidden. With `onEdit` a swipe leaves Edit and Delete showing, otherwise
 * letting go deletes.
 */
export default function SwipeRow({
  name,
  enabled = true,
  onEdit,
  onDelete,
  className = '',
  children,
}: {
  name: string;
  enabled?: boolean;
  onEdit?: () => void;
  onDelete: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const actionsRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<{ x: number; y: number; isSwipe: boolean } | null>(null);
  /** The tap that closes it does nothing else. */
  const isClosingRef = useRef(false);
  const [offset, setOffset] = useState(0);
  const [isSwiping, setIsSwiping] = useState(false);
  const openPx = onEdit ? BUTTON_PX * 2 : 0;
  const isOpen = !isSwiping && offset !== 0;
  const willDelete = !onEdit && offset <= -DELETE_PX;

  // Touching anything else closes it.
  useEffect(() => {
    if (!isOpen) return;
    const close = (e: Event) => {
      if (actionsRef.current?.contains(e.target as Node)) return;
      setOffset(0);
      isClosingRef.current = true;
      setTimeout(() => (isClosingRef.current = false), 400);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [isOpen]);

  const settle = (to: number) => {
    startRef.current = null;
    setIsSwiping(false);
    setOffset(to);
  };
  const act = (action: () => void) => () => {
    setOffset(0);
    action();
  };
  const button = 'flex h-full shrink-0 items-center justify-center text-xs font-bold text-white';
  return (
    <>
      <div
        onClickCapture={(e) => {
          if (isClosingRef.current) e.stopPropagation();
          isClosingRef.current = false;
        }}
        onTouchStart={(e) => {
          if (!enabled || e.touches.length !== 1) return;
          const { clientX: x, clientY: y } = e.touches[0];
          startRef.current = { x, y, isSwipe: false };
        }}
        onTouchMove={(e) => {
          const start = startRef.current;
          if (!start) return;
          // Picked up to put it in another place.
          if (e.touches.length !== 1 || e.currentTarget.closest('[data-dragging]')) {
            return settle(0);
          }
          const dx = e.touches[0].clientX - start.x;
          const dy = e.touches[0].clientY - start.y;
          if (!start.isSwipe) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
            // Up or down scrolls.
            if (Math.abs(dy) >= Math.abs(dx)) return settle(0);
            start.isSwipe = true;
            setIsSwiping(true);
          }
          setOffset(Math.max(onEdit ? -openPx : -110, Math.min(0, dx)));
        }}
        onTouchCancel={() => settle(0)}
        onTouchEnd={(e) => {
          if (!startRef.current?.isSwipe) {
            startRef.current = null;
            return;
          }
          // Not also a tap.
          if (e.cancelable) e.preventDefault();
          if (willDelete || (onEdit && offset <= -openPx / 2)) stopHint();
          settle(onEdit && offset <= -openPx / 2 ? -openPx : 0);
          if (willDelete) onDelete();
        }}
        className={`touch-pan-y ${className}`}
      >
        {children}
      </div>
      {onEdit ? (
        enabled && (
          <div
            ref={actionsRef}
            style={{
              width: Math.abs(offset),
              transition: isSwiping ? undefined : 'width 150ms',
            }}
            // For those who have the screen read out, and can't swipe.
            onFocus={() => setOffset(-openPx)}
            className="absolute inset-y-0 right-0 z-10 flex overflow-hidden"
          >
            <button
              type="button"
              aria-label={`Edit ${name}`}
              onClick={act(onEdit)}
              style={{ width: BUTTON_PX }}
              className={`${button} bg-slate-600`}
            >
              Edit
            </button>
            <button
              type="button"
              aria-label={`Delete ${name}`}
              onClick={act(onDelete)}
              style={{ width: BUTTON_PX }}
              className={`${button} bg-rose-600`}
            >
              Delete
            </button>
          </div>
        )
      ) : offset !== 0 ? (
        <span
          aria-hidden
          style={{ width: Math.abs(offset) }}
          className={`absolute inset-y-0 right-0 z-10 flex items-center justify-center gap-1 overflow-hidden whitespace-nowrap text-xs font-bold text-white ${
            willDelete ? 'bg-rose-700' : 'bg-rose-600'
          }`}
        >
          <Trash2 className="h-4 w-4 shrink-0" />
          {willDelete ? 'Let Go' : 'Delete'}
        </span>
      ) : null}
    </>
  );
}

function readTimes(): number {
  try {
    return Number(localStorage.getItem(HINT_KEY)) || 0;
  } catch {
    return HINT_TIMES;
  }
}

function storeTimes(times: number) {
  try {
    localStorage.setItem(HINT_KEY, String(times));
  } catch {
    // Ignore storage errors
  }
}

/** Once swiped, it needs no explaining. */
const stopHint = () => storeTimes(99);

/** Whether this opening of the app was counted. */
let isCounted = false;

/** Says that rows can be swiped, the first few times the app is opened. */
export function SwipeHint({ children }: { children: React.ReactNode }) {
  const buttons = useRowButtons();
  const [shown] = useState(
    () => typeof window !== 'undefined' && readTimes() < HINT_TIMES + (isCounted ? 1 : 0)
  );
  const isShown = shown && !buttons;
  useEffect(() => {
    if (!isShown || isCounted) return;
    isCounted = true;
    storeTimes(readTimes() + 1);
  }, [isShown]);
  if (!isShown) return null;
  return <p className="px-1.5 text-center text-[11px] text-ui-500">{children}</p>;
}
