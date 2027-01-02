import { Check } from 'lucide-react';
import React from 'react';

/** Says something worked, over the page so that nothing moves. Whoever shows it takes it away. */
export default function PassingNote({ text }: { text: string | null }) {
  return (
    <div
      role="status"
      className="pinned pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center px-4"
    >
      {text && (
        <p className="flex max-w-full items-center gap-1.5 rounded-full bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white shadow-lg">
          <Check className="h-4 w-4 shrink-0" strokeWidth={3} />
          <span className="truncate">{text}</span>
        </p>
      )}
    </div>
  );
}
