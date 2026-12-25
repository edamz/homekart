'use client';

import { Monitor, Smartphone } from 'lucide-react';
import { setLayout, useWide, type Layout } from '@/lib/use-wide';

const CHOICES: Array<{ layout: Layout; label: string; Icon: typeof Monitor }> = [
  { layout: 'pc', label: 'PC', Icon: Monitor },
  { layout: 'phone', label: 'Phone', Icon: Smartphone },
];

/** In the same corner in both layouts. Hidden on screens too narrow for the PC one. */
export default function LayoutSwitch() {
  const current: Layout = useWide() ? 'pc' : 'phone';
  return (
    <div
      role="group"
      aria-label="Layout"
      className="fixed bottom-5 left-5 z-30 hidden gap-1 rounded-lg bg-slate-800 p-1 lg:flex"
    >
      {CHOICES.map(({ layout, label, Icon }) => (
        <button
          key={layout}
          type="button"
          aria-pressed={layout === current}
          onClick={() => setLayout(layout)}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
            layout === current ? 'bg-slate-600 text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Icon className="w-3.5 h-3.5" />
          {label}
        </button>
      ))}
    </div>
  );
}
