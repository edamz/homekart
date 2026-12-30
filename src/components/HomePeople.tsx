'use client';

import React, { useState } from 'react';
import { noteClass, SettingError, useRowSave } from '@/components/SettingsParts';
import SharePills from '@/components/SharePills';
import type { Account } from '@/lib/use-account';

/** Who is in the home budget, for an admin to choose. Removing someone is asked first. */
export default function HomePeople({
  people,
  homeName,
  seesSpending,
  onChange,
}: {
  people: Account['others'];
  homeName: string;
  seesSpending: boolean;
  onChange: (id: string, role: 'member' | 'separate') => Promise<string | null>;
}) {
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const { busy, error, run } = useRowSave();
  const leaving = people.find((person) => person.id === leavingId && person.in_home);
  const title =
    leaving?.role === 'manager' ? 'Manager' : leaving?.role === 'admin' ? 'Admin' : null;
  return (
    <>
      <p className={noteClass}>
        Tap a name to add them to {homeName} or remove them.
        {seesSpending && ' They can see your new spending, but not your separate budgets.'}
      </p>
      <SharePills
        people={people}
        sharedWith={people.filter((person) => person.in_home).map(({ id }) => id)}
        disabled={busy}
        onShare={(id, on) => {
          setLeavingId(on ? null : id);
          if (on) run(() => onChange(id, 'member'), true);
        }}
      />
      {leaving && (
        <div
          role="group"
          aria-label={`Remove ${leaving.name}`}
          className="space-y-2 rounded-xl border border-ui-200 p-3"
        >
          <p className="text-xs font-semibold text-ui-900">
            Remove {leaving.name} from {homeName}?
          </p>
          <p className={noteClass}>
            They keep their sign-in and all their own spending. {homeName} stops counting what they
            spent, in past months too.
            {title &&
              ` They will no longer be ${title}, and come back as a Member if you add them.`}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const problem = await onChange(leaving.id, 'separate');
                  if (!problem) setLeavingId(null);
                  return problem;
                }, true)
              }
              className="flex-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Remove from {homeName}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setLeavingId(null)}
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
