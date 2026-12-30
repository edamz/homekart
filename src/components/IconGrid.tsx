import React from 'react';
import { ICONS } from '@/components/CategoryIcon';
import { CATEGORY_ICONS, type CategoryIconId } from '@/lib/categories';

/** Every icon to choose from. */
export default function IconGrid({
  value,
  onClass,
  columns = 'grid-cols-7',
  onPick,
}: {
  value: CategoryIconId;
  /** The colours of the chosen one. */
  onClass: string;
  columns?: string;
  onPick: (icon: CategoryIconId) => void;
}) {
  return (
    <div role="group" aria-label="Icon" className={`grid gap-1.5 ${columns}`}>
      {CATEGORY_ICONS.map((option) => {
        const Icon = ICONS[option];
        const isOn = value === option;
        return (
          <button
            key={option}
            type="button"
            aria-label={`${option} icon`}
            aria-pressed={isOn}
            onClick={() => onPick(option)}
            className={`flex h-10 items-center justify-center rounded-xl ${
              isOn ? `${onClass} ring-2 ring-current` : 'border border-ui-200 text-ui-600'
            }`}
          >
            <Icon className="h-[18px] w-[18px]" />
          </button>
        );
      })}
    </div>
  );
}
