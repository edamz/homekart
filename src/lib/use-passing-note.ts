import { useCallback, useEffect, useRef, useState } from 'react';

const SHOWN_MS = 2500;

/** A short message that goes by itself, and how to show one. */
export function usePassingNote(): [string | null, (text: string) => void] {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const show = useCallback((next: string) => {
    window.clearTimeout(timer.current);
    setText(next);
    timer.current = window.setTimeout(() => setText(null), SHOWN_MS);
  }, []);
  return [text, show];
}
