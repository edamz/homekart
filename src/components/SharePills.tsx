import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { PersonColor } from '@/lib/people-types';
import { DOTS, NAME_PILLS } from '@/lib/themes';

const pillClass =
  'flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold disabled:opacity-50';

/** Who it is shared with, in their own colours. Everyone else is behind Add People. */
export default function SharePills({
  people,
  sharedWith,
  disabled = false,
  canAdd = true,
  onShare,
}: {
  people: Array<{ id: string; name: string; color: PersonColor }>;
  sharedWith: string[];
  disabled?: boolean;
  /** Off for sharing from before, which can only be stopped. */
  canAdd?: boolean;
  onShare: (id: string, on: boolean) => void;
}) {
  const [adding, setAdding] = useState(false);
  const shared = people.filter(({ id }) => sharedWith.includes(id));
  const others = canAdd ? people.filter(({ id }) => !sharedWith.includes(id)) : [];
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {shared.map((person) => (
          <button
            key={person.id}
            type="button"
            disabled={disabled}
            aria-label={`Remove ${person.name}`}
            onClick={() => onShare(person.id, false)}
            className={`${pillClass} border-current ${NAME_PILLS[person.color]}`}
          >
            <span className="truncate">{person.name}</span>
            <X className="h-3.5 w-3.5 shrink-0" />
          </button>
        ))}
        {others.length > 0 && (
          <button
            type="button"
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
            className={`${pillClass} border-dashed border-ui-400 text-ui-700`}
          >
            {!adding && <Plus className="h-3.5 w-3.5 shrink-0" />}
            {adding ? 'Done' : 'Add People'}
          </button>
        )}
      </div>
      {adding && others.length > 0 && (
        <div
          role="group"
          aria-label="People to Add"
          className="flex flex-wrap gap-1.5 rounded-xl bg-ui-100 p-2"
        >
          {others.map((person) => (
            <button
              key={person.id}
              type="button"
              disabled={disabled}
              aria-label={`Add ${person.name}`}
              onClick={() => onShare(person.id, true)}
              className={`${pillClass} border-ui-300 bg-ui-0 text-ui-700`}
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${DOTS[person.color]}`} />
              <span className="truncate">{person.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
