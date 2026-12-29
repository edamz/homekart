import React from 'react';
import { ICONS } from '@/components/CategoryIcon';
import { fieldClass, labelClass } from '@/components/TripForm';
import { CATEGORY_COLORS, choicesFor, type Category } from '@/lib/categories';

/** Buttons to choose what it was for when adding. */
export function CategoryPills({
  categories,
  value,
  optional = false,
  onChange,
}: {
  categories: Category[];
  value: string | null;
  /** Tapping the chosen one again takes it off. */
  optional?: boolean;
  onChange: (id: string | null) => void;
}) {
  return (
    <div role="group" aria-label="What It Was For" className="flex flex-wrap gap-1.5">
      {choicesFor(categories, value).map(({ id, name, icon, color }) => {
        const Icon = ICONS[icon];
        const isOn = value === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isOn}
            onClick={() => onChange(isOn && optional ? null : id)}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
              isOn ? 'border-ui-900 bg-ui-900 text-ui-0' : 'border-ui-300 bg-ui-0 text-ui-700'
            }`}
          >
            <Icon className={`h-3.5 w-3.5 ${isOn ? '' : CATEGORY_COLORS[color].text}`} />
            {name}
          </button>
        );
      })}
    </div>
  );
}

/** The same choice in the box that changes an item. */
export function CategorySelect({
  categories,
  value,
  optional = false,
  focusBorder,
  onChange,
}: {
  categories: Category[];
  value: string | null;
  optional?: boolean;
  focusBorder: string;
  onChange: (id: string | null) => void;
}) {
  const choices = choicesFor(categories, value);
  return (
    <label className={labelClass}>
      For
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || null)}
        className={`mt-1 ${fieldClass} ${focusBorder}`}
      >
        {optional && <option value="">No Category</option>}
        {value && !choices.some(({ id }) => id === value) && <option value={value}>Other</option>}
        {choices.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
