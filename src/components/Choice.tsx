'use client';

import React from 'react';

/** Two sides to switch between, like Month and Year. */
export default function Choice<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: Array<[T, string]>;
  value: T;
  onPick: (value: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-flow-col auto-cols-fr gap-1 rounded-xl bg-ui-200 p-1"
    >
      {options.map(([key, name]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onPick(key)}
          className={`truncate rounded-lg px-1 min-[360px]:px-2 py-1.5 text-[11px] min-[360px]:text-xs font-semibold ${
            key === value ? 'bg-ui-0 text-ui-900 shadow-sm' : 'text-ui-600'
          }`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
