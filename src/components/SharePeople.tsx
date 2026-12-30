'use client';

import React, { useState } from 'react';
import { noteClass, SettingError, useRowSave } from '@/components/SettingsParts';
import SharePills from '@/components/SharePills';
import type { PersonColor } from '@/lib/people-types';
import { NAME_PILLS } from '@/lib/themes';

interface SharedPerson {
  id: string;
  name: string;
  color: PersonColor;
}

/** Who a budget is shared with. Each tap is saved at once, and removing someone is asked first. */
export default function SharePeople<P extends SharedPerson>({
  people,
  sharedWith,
  budgetName,
  note,
  leaveNote,
  canAdd,
  onShare,
}: {
  people: P[];
  sharedWith: string[];
  budgetName: string;
  note: string;
  /** What happens when this person is removed. */
  leaveNote: (person: P) => string;
  canAdd?: boolean;
  onShare: (id: string, on: boolean) => Promise<string | null>;
}) {
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const { busy, error, run } = useRowSave();
  const leaving = people.find(({ id }) => id === leavingId && sharedWith.includes(id));
  return (
    <>
      <p className={noteClass}>{note}</p>
      <SharePills
        people={people}
        sharedWith={sharedWith}
        disabled={busy}
        canAdd={canAdd}
        onShare={(id, on) => {
          setLeavingId(on ? null : id);
          if (on) run(() => onShare(id, true), true);
        }}
      />
      {leaving && (
        <div
          role="group"
          aria-label={`Remove ${leaving.name}?`}
          className="space-y-2 rounded-xl border border-ui-200 p-3"
        >
          <p className="text-xs font-semibold text-ui-900">
            Remove {leaving.name} from {budgetName}?
          </p>
          <p className={noteClass}>{leaveNote(leaving)}</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const problem = await onShare(leaving.id, false);
                  if (!problem) setLeavingId(null);
                  return problem;
                }, true)
              }
              className="flex-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Remove from {budgetName}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setLeavingId(null);
                // Also clears why it couldn't be done.
                run(async () => null, true);
              }}
              className="flex-1 rounded-xl border border-ui-300 px-3 py-2 text-xs font-semibold text-ui-700 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      <SettingError text={error} />
    </>
  );
}

/** The same names, for someone who can't change them. */
export function SharedNames({ people, note }: { people: SharedPerson[]; note: string }) {
  return (
    <>
      <p className={noteClass}>{note}</p>
      <ul className="flex flex-wrap gap-1.5">
        {people.map((person) => (
          <li
            key={person.id}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${NAME_PILLS[person.color]}`}
          >
            {person.name}
          </li>
        ))}
      </ul>
    </>
  );
}
