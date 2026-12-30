'use client';

import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import {
  Choices,
  noteClass,
  PersonLine,
  PersonRow,
  SettingError,
  useRowSave,
} from '@/components/SettingsParts';
import type { BudgetRole, PersonColor } from '@/lib/people-types';
import { DOTS } from '@/lib/themes';

/** Saves what someone may do in a budget. Null removes them. Resolves to what went wrong. */
export type SaveRole = (id: string, role: BudgetRole | null) => Promise<string | null>;

export interface BudgetPerson {
  id: string;
  name: string;
  color: PersonColor;
  admin?: boolean;
  /** Null for someone who isn't in it. Left out where there are no roles. */
  role?: BudgetRole | null;
  /** Made the budget, so they always manage it. */
  isOwner?: boolean;
}

const ROLES: Record<BudgetRole, { label: string; about: string }> = {
  manager: {
    label: 'Manager',
    about: 'Changes its settings, people and amounts, and adds spending.',
  },
  member: { label: 'Member', about: 'Adds and edits spending.' },
  viewer: { label: 'Look Only', about: 'Can see it, but changes nothing.' },
};

const roleLabel = ({ admin, role }: BudgetPerson) =>
  admin ? 'Admin' : role ? ROLES[role].label : undefined;

/** Everyone in a budget and what they may do there, the same in every budget. */
export default function BudgetPeople({
  myId,
  people,
  budgetName,
  canManage,
  alwaysHasAdmins = false,
  more,
  leaveNote,
  onSave,
}: {
  myId: string;
  /** Those in it, and with a null role, those who can be added. */
  people: BudgetPerson[];
  budgetName: string;
  canManage: boolean;
  /** For the home budget, which admins can't be removed from. */
  alwaysHasAdmins?: boolean;
  /** Other things to set for someone in it. */
  more?: (person: BudgetPerson) => React.ReactNode;
  leaveNote: (person: BudgetPerson) => string;
  onSave: SaveRole;
}) {
  const others = people.filter(({ role }) => role === null);
  return (
    <>
      {people
        .filter(({ role }) => role !== null)
        .map((person) => {
          const isMe = person.id === myId;
          const shown = {
            name: isMe ? `${person.name} (you)` : person.name,
            color: person.color,
            value: roleLabel(person),
          };
          const isFixed = isMe || person.isOwner || (person.admin && alwaysHasAdmins);
          if (!canManage || isFixed) return <PersonLine key={person.id} {...shown} />;
          return (
            <PersonRow key={person.id} {...shown}>
              <Person {...{ person, budgetName, leaveNote, onSave }}>{more?.(person)}</Person>
            </PersonRow>
          );
        })}
      {canManage && others.length > 0 && <AddPeople people={others} onSave={onSave} />}
    </>
  );
}

function Person({
  person,
  budgetName,
  leaveNote,
  onSave,
  children,
}: {
  person: BudgetPerson;
  budgetName: string;
  leaveNote: (person: BudgetPerson) => string;
  onSave: SaveRole;
  children?: React.ReactNode;
}) {
  const [leaving, setLeaving] = useState(false);
  const { busy, error, run } = useRowSave();
  const { id, name, admin, role } = person;
  return (
    <>
      {admin && <p className={noteClass}>An admin manages every budget they are in.</p>}
      {!admin && role && (
        <Choices
          title="In This Budget"
          label={`Role of ${name}`}
          options={ROLES}
          value={role}
          disabled={busy}
          onChange={(next) => run(() => onSave(id, next), true)}
        />
      )}
      {!admin && children}
      {leaving ? (
        <div
          role="group"
          aria-label={`Remove ${name}?`}
          className="space-y-2 rounded-xl border border-ui-200 p-3"
        >
          <p className="text-xs font-semibold text-ui-900">
            Remove {name} from {budgetName}?
          </p>
          <p className={noteClass}>{leaveNote(person)}</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => onSave(id, null))}
              className="flex-1 rounded-xl bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Remove from {budgetName}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setLeaving(false);
                // Also clears why it couldn't be done.
                run(async () => null, true);
              }}
              className="flex-1 rounded-xl border border-ui-300 px-3 py-2 text-xs font-semibold text-ui-700 disabled:opacity-50"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setLeaving(true)}
          className="w-full rounded-xl border border-rose-300 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-800 dark:text-rose-300"
        >
          Remove from {budgetName}
        </button>
      )}
      <SettingError text={error} />
    </>
  );
}

/** Everyone else in the app. Someone added starts as a member. */
function AddPeople({ people, onSave }: { people: BudgetPerson[]; onSave: SaveRole }) {
  const [adding, setAdding] = useState(false);
  const { busy, error, run } = useRowSave();
  const pill =
    'flex max-w-full items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold text-ui-700 disabled:opacity-50';
  return (
    <div className="space-y-2 px-3 py-2.5">
      <button
        type="button"
        aria-expanded={adding}
        onClick={() => setAdding(!adding)}
        className={`${pill} border-dashed border-ui-400`}
      >
        {!adding && <Plus className="h-3.5 w-3.5 shrink-0" />}
        {adding ? 'Done' : 'Add People'}
      </button>
      {adding && (
        <div
          role="group"
          aria-label="People to Add"
          className="flex flex-wrap gap-1.5 rounded-xl bg-ui-100 p-2"
        >
          {people.map(({ id, name, color }) => (
            <button
              key={id}
              type="button"
              disabled={busy}
              aria-label={`Add ${name}`}
              onClick={() => run(() => onSave(id, 'member'), true)}
              className={`${pill} border-ui-300 bg-ui-0`}
            >
              <span className={`h-2 w-2 shrink-0 rounded-full ${DOTS[color]}`} />
              <span className="truncate">{name}</span>
            </button>
          ))}
        </div>
      )}
      <SettingError text={error} />
    </div>
  );
}
