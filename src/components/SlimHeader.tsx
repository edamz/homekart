'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useScrolledDown } from '@/lib/use-scroll';
import { useWide } from '@/lib/use-wide';

/** The height of the one line that is left. */
const LINE_PX = 34;

/**
 * The top of the app. On a phone, scrolling down leaves one line and the part marked
 * data-stays. It moves up instead of shrinking, so the page under it doesn't jump. Its
 * colour goes on above it, so pulling the page down never shows a gap there.
 */
export default function SlimHeader({
  line,
  color,
  className = '',
  children,
}: {
  /** Left out keeps all of it. */
  line?: React.ReactNode;
  /** Its background. */
  color: string;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const wide = useWide();
  const isDown = useScrolledDown();
  /** How much is above the part that stays. */
  const [above, setAbove] = useState(0);
  useEffect(() => {
    const header = ref.current;
    if (!header) return;
    const observer = new ResizeObserver(() =>
      setAbove(header.querySelector<HTMLElement>('[data-stays]')?.offsetTop ?? 0)
    );
    observer.observe(header);
    return () => observer.disconnect();
  }, []);
  const isSlim = !!line && !wide && isDown && above > LINE_PX * 2;
  return (
    <header
      ref={ref}
      style={isSlim ? { top: LINE_PX - above } : undefined}
      className={`sticky top-0 z-20 ${color} text-white shadow-md before:absolute before:inset-x-0 before:bottom-full before:h-screen before:bg-inherit before:content-[''] transition-[top,background-color] duration-200 has-[:focus-visible]:!top-0 ${className}`}
    >
      {children}
      {isSlim && (
        <div
          data-slim
          style={{ height: above }}
          className={`absolute inset-x-0 top-0 flex items-end px-4 [header:has(:focus-visible)>&]:hidden ${color}`}
        >
          <div
            style={{ height: LINE_PX }}
            className="flex min-w-0 flex-1 items-center justify-between gap-3 text-xs"
          >
            {line}
          </div>
        </div>
      )}
    </header>
  );
}
