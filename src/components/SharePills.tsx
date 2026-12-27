import React from 'react';

/** Everyone it can be shared with, ticked when it is. */
export default function SharePills({
  people,
  sharedWith,
  disabled = false,
  onShare,
}: {
  people: Array<{ id: string; name: string }>;
  sharedWith: string[];
  disabled?: boolean;
  onShare: (id: string, on: boolean) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {people.map((person) => {
        const on = sharedWith.includes(person.id);
        return (
          <button
            key={person.id}
            type="button"
            disabled={disabled}
            aria-pressed={on}
            aria-label={`Share with ${person.name}`}
            onClick={() => onShare(person.id, !on)}
            className={`max-w-full truncate rounded-lg border px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
              on ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-ui-300 text-ui-600'
            }`}
          >
            {on && '✓ '}
            {person.name}
          </button>
        );
      })}
    </div>
  );
}
