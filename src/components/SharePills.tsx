import React from 'react';
import type { PersonColor } from '@/lib/people-types';
import { DOTS, NAME_PILLS } from '@/lib/themes';

/** Everyone it can be shared with, in their own colour and ticked when it is. */
export default function SharePills({
  people,
  sharedWith,
  disabled = false,
  onShare,
}: {
  people: Array<{ id: string; name: string; color: PersonColor }>;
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
            className={`max-w-full truncate rounded-full border px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
              on ? `border-current ${NAME_PILLS[person.color]}` : 'border-ui-300 text-ui-600'
            }`}
          >
            {on ? (
              '✓ '
            ) : (
              <span
                className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${DOTS[person.color]}`}
              />
            )}
            {person.name}
          </button>
        );
      })}
    </div>
  );
}
