import React, { useLayoutEffect, useRef } from 'react';

/** What was bought, in a box that grows so all of a long one can be seen and changed. */
export default function ItemBox({
  value,
  onChange,
  onEnter,
  onKeyDown,
  className,
  ...rest
}: Omit<React.ComponentProps<'textarea'>, 'value' | 'onChange' | 'ref' | 'rows'> & {
  value: string;
  onChange: (value: string) => void;
  /** Enter saves, as in a one-line box. */
  onEnter: () => void;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const box = ref.current;
    if (!box) return;
    const fit = () => {
      box.style.height = 'auto';
      box.style.height = `${box.scrollHeight + box.offsetHeight - box.clientHeight}px`;
    };
    fit();
    // Turning the phone changes how many lines it takes.
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [value]);

  return (
    <textarea
      {...rest}
      ref={ref}
      rows={1}
      value={value}
      // An item is one line, even when more are pasted in.
      onChange={(e) => onChange(e.target.value.replace(/\s*\n\s*/g, ' '))}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
          e.preventDefault();
          onEnter();
          return;
        }
        onKeyDown?.(e);
      }}
      className={`block resize-none overflow-hidden ${className ?? ''}`}
    />
  );
}
