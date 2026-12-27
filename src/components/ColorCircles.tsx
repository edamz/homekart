import React from 'react';
import { Check } from 'lucide-react';

/** The one way colours are chosen: for the app, for a budget and for saved images. */
export default function ColorCircles<T extends string>({
  label,
  options,
  value,
  disabled = false,
  onChange,
}: {
  label: string;
  /** What each is called, and the colour of its circle. */
  options: Array<{ key: T; name: string; className: string }>;
  value: T | null;
  disabled?: boolean;
  onChange: (key: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-4 gap-y-1">
      {options.map(({ key, name, className }) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          disabled={disabled}
          onClick={() => onChange(key)}
          className="flex flex-col items-center gap-1 py-1 text-[11px] font-medium leading-tight text-ui-600"
        >
          <span
            className={`flex h-8 w-8 items-center justify-center rounded-full ${className} ${
              key === value ? 'ring-2 ring-ui-500 ring-offset-2 ring-offset-ui-0' : ''
            }`}
          >
            {key === value && <Check className="h-4 w-4" strokeWidth={3} />}
          </span>
          {name}
        </button>
      ))}
    </div>
  );
}
