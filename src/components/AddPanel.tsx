import React from 'react';

/** The add box kept open beside a list on a PC. */
export default function AddPanel({ children }: { children: React.ReactNode }) {
  return (
    <section
      aria-label="Add"
      className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm space-y-3"
    >
      {children}
    </section>
  );
}

export function AddKeyHint() {
  return (
    <span className="text-[11px] text-ui-500">
      Press{' '}
      <kbd className="rounded border border-ui-300 px-1.5 py-0.5 font-sans font-semibold">N</kbd> to
      type
    </span>
  );
}
