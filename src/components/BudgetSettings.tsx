'use client';

import { figure, figureOf, round } from '@/lib/money';
import React, { useEffect, useState } from 'react';
import BackupSection from '@/components/BackupSection';
import CategorySettings, { type SaveCategory } from '@/components/CategorySettings';
import BudgetShortcut from '@/components/BudgetShortcut';
import { postPeople } from '@/components/PeopleModal';
import {
  actionClass,
  ActionRow,
  DangerRow,
  FieldRow,
  noteClass,
  SaveButton,
  SettingError,
  SettingRow,
  SettingsGroup,
  SettingsWindow,
  SwitchRow,
  useRowSave,
  type PushSetting,
  type Save,
} from '@/components/SettingsParts';
import SharePeople, { SharedNames } from '@/components/SharePeople';
import { putters } from '@/components/MoneyIn';
import ThemeRow from '@/components/ThemeRow';
import { CurrencyFields, fieldClass, splitFor, SPLITS, SplitPicker } from '@/components/TripForm';
import { titleOf } from '@/lib/budget-name';
import type { Category } from '@/lib/categories';
import { mainLook, type Look } from '@/lib/budget-look';
import { canSeeHome, type AppTheme, type Me, type OpenList } from '@/lib/people-types';
import { NAME_PILLS, THEMES } from '@/lib/themes';
import { budgetOf, hasMoneyIn } from '@/lib/trip-money';
import { formatTripDate, type TripPerson, type TripWithItems } from '@/lib/trip-types';
import { useAccount } from '@/lib/use-account';
import type { SendTrip } from '@/lib/use-trips';

type ApiFetch = (url: string, init?: RequestInit) => Promise<Response>;

interface Shared {
  me: Me;
  look: Look;
  /** What else has the same colours, by name. */
  twin?: string;
  onSelectTheme: (budget: string | null, theme: AppTheme | null) => void;
  apiFetch: ApiFetch;
  onClose: () => void;
}

const idsOf = (people: Array<{ id: string }>) => people.map(({ id }) => id);

const namesOf = (people: Array<{ id: string; name: string }>, ids: string[]) =>
  people
    .filter(({ id }) => ids.includes(id))
    .map(({ name }) => name)
    .join(', ') || 'Nobody';

const sharedNote = (more: string) =>
  `Everyone this budget is shared with. Tap a name to remove them. ${more}`;

/** Pinned Items, the same in every budget. */
function PinnedRow({ items, onSave }: { items: string[]; onSave: Save<string[]> }) {
  return (
    <SettingsGroup title="Adding">
      <FieldRow
        label="Pinned Items"
        shown={items.length > 0 ? items.join(', ') : 'None'}
        value={items.join(', ')}
        placeholder="e.g. Eggs, Milk, Chicken, Bread"
        note="Shown first when you add. Put a comma between them."
        onSave={(text) =>
          onSave(
            text
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean)
          )
        }
      />
    </SettingsGroup>
  );
}

/** Notifications, the same in every budget. */
function PushRow({ push, about }: { push: PushSetting | null; about: string }) {
  if (!push?.supported) return null;
  return (
    <SettingsGroup title="Notifications">
      <SwitchRow
        label="Notifications"
        about={about}
        on={push.enabled}
        disabled={push.busy}
        error={push.error}
        onToggle={push.toggle}
      />
    </SettingsGroup>
  );
}

/** Whether people in the home budget see what the others record. Other budgets always show it. */
function EveryonesSpending({ on, onChange }: { on: boolean; onChange: Save<boolean> }) {
  const { busy, error, run } = useRowSave();
  return (
    <SwitchRow
      label="Everyone’s Spending"
      about={
        on
          ? 'Everyone in this budget sees what the others record. Turning it off hides it.'
          : 'Everyone in this budget will see what the others record from now on. Earlier spending stays private.'
      }
      on={on}
      disabled={busy}
      error={error}
      onToggle={() => run(() => onChange(!on), true)}
    />
  );
}

/** What the home budget is set to in a month. Undefined until that is known. */
function useHomeBudget(wanted: boolean, monthKey: string, apiFetch: ApiFetch) {
  const [amount, setAmount] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    if (!wanted) return;
    let closed = false;
    apiFetch(`/api/home?month=${encodeURIComponent(monthKey)}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (res.ok && !closed) setAmount(json.estimate ?? null);
      })
      // Without it, the row that opens the budget is simply left out.
      .catch(() => undefined);
    return () => {
      closed = true;
    };
  }, [wanted, monthKey, apiFetch]);
  return amount;
}

/** Settings for one list: a person's own, or a monthly budget. */
export function ListSettings({
  me,
  list,
  look,
  twin,
  budget,
  staples,
  categories,
  binCount,
  push,
  homePush,
  monthKey,
  onSaveBudget,
  onSaveStaples,
  onSaveCategory,
  onRemoveCategory,
  onSelectTheme,
  onOpenHomeBudget,
  onOpenBin,
  onChanged,
  onRestored,
  startOpen,
  apiFetch,
  onClose,
}: Shared & {
  list: OpenList;
  /** The row that is open to begin with. */
  startOpen?: string | null;
  /** Null when whoever runs the home budget sets it. */
  budget: number | null;
  staples: string[];
  categories: Category[];
  binCount: number;
  /** For a list other than their own, which App Settings has. */
  push: PushSetting | null;
  /** For what others in the home budget buy. Null while they can't see that. */
  homePush: PushSetting | null;
  /** The month that is open. */
  monthKey: string;
  onSaveBudget: Save<number>;
  onSaveStaples: Save<string[]>;
  onSaveCategory: SaveCategory;
  onRemoveCategory: Save<string>;
  onOpenHomeBudget: () => void;
  onOpenBin: () => void;
  /** Loads the lists again. */
  onChanged: () => Promise<void>;
  onRestored: () => void;
}) {
  const { account, failed, reload } = useAccount(me.id, apiFetch);
  const isSeparate = list.budget_of !== undefined;
  const isMine = list.own;
  const namesHome = list.id === me.id && canSeeHome(me.role) && me.can_record;
  /** Looking only stops at their own list, as when it is saved. */
  const canSave = me.can_record || list.id === me.id;
  const sharedWith = account?.sharedWith[list.id] ?? [];
  /** Everyone else in the home budget, when this is that. */
  const isHome = list.id === me.id && me.role !== 'separate';
  const inHome = account?.others.filter((person) => person.in_home) ?? [];
  const members = account?.inBudget[list.id] ?? [];
  const others = account?.others.filter(({ id }) => members.includes(id)) ?? [];
  const homeBudget = useHomeBudget(
    isHome && budget === null && canSeeHome(me.role),
    monthKey,
    apiFetch
  );
  const hasPeople =
    isSeparate ||
    (isHome && (inHome.length > 0 || me.role === 'admin')) ||
    sharedWith.length > 0 ||
    (!canSeeHome(me.role) && me.role !== 'separate');
  const change = async (body: Record<string, unknown>) => {
    const result = await postPeople(apiFetch, { action: 'update_budget', id: list.id, ...body });
    if (!result.error) await onChanged();
    return result.error ?? null;
  };

  return (
    <SettingsWindow title={`${titleOf(list)} Settings`} startOpen={startOpen} onClose={onClose}>
      {failed && <SettingError text="Could not load everything. Check your connection." />}
      {((isSeparate && isMine) || namesHome || budget !== null) && canSave && (
        <SettingsGroup title="Budget">
          {isSeparate && isMine && (
            <FieldRow
              label="Name"
              shown={list.name}
              value={list.name}
              maxLength={20}
              required
              onSave={(name) => change({ name })}
            />
          )}
          {namesHome && (
            <FieldRow
              label="Name"
              shown={me.home_name ?? 'Home'}
              value={me.home_name ?? ''}
              maxLength={20}
              placeholder="Home"
              note="Everyone in the home budget sees this name. Leave it blank to go back to Home."
              onSave={async (name) => {
                const result = await postPeople(apiFetch, { action: 'home_name', name });
                if (!result.error) await onChanged();
                return result.error ?? null;
              }}
            />
          )}
          {budget !== null && canSave && (
            <FieldRow
              label="Monthly Budget"
              shown={budget > 0 ? figure(budget) : 'Not Set'}
              value={budget > 0 ? String(budget) : ''}
              type="number"
              placeholder="e.g. 3000"
              note="Leave it blank or 0 to hide the budget bar."
              onSave={(text) => onSaveBudget(Math.max(0, Number(text) || 0))}
            />
          )}
          {homeBudget !== undefined && (
            <ActionRow
              label="Monthly Budget"
              value={homeBudget ? figure(homeBudget) : 'Not Set'}
              onClick={onOpenHomeBudget}
            />
          )}
        </SettingsGroup>
      )}

      <SettingsGroup title="Look">
        {/* Only budgets have a look of their own. Spending has the one of the app. */}
        <ThemeRow
          budget={isSeparate ? list : null}
          isHome={!isSeparate}
          value={isSeparate ? (me.themes[list.id] ?? null) : me.theme}
          look={isSeparate ? look : mainLook(me)}
          twin={twin}
          onChange={onSelectTheme}
          apiFetch={apiFetch}
        />
      </SettingsGroup>

      {isMine && account && account.others.length > 0 && hasPeople && (
        <SettingsGroup title="People">
          {isHome && me.role === 'admin' && (
            <SettingRow label="Share With" value={namesOf(inHome, idsOf(inHome))}>
              <SharePeople
                people={account.others}
                sharedWith={idsOf(inHome)}
                budgetName={titleOf(list)}
                note={sharedNote(
                  me.home_list
                    ? 'They can see your new spending, but not your other budgets.'
                    : 'They can’t see your other budgets.'
                )}
                leaveNote={({ role }) =>
                  `They keep their sign-in and all their own spending. ${titleOf(list)} stops counting what they spent, in past months too.${
                    role === 'manager' || role === 'admin'
                      ? ` They will no longer be ${role === 'admin' ? 'Admin' : 'Manager'}, and come back as a Member if you add them.`
                      : ''
                  }`
                }
                onShare={async (id, on) => {
                  const role = on ? 'member' : 'separate';
                  const result = await postPeople(apiFetch, { action: 'update', id, role });
                  if (result.error) return result.error;
                  await Promise.all([reload(), onChanged()]);
                  return null;
                }}
              />
            </SettingRow>
          )}
          {isHome && me.role === 'admin' && (
            <EveryonesSpending
              on={me.home_list}
              onChange={async (on) => {
                const result = await postPeople(apiFetch, { action: 'home_list', on });
                if (!result.error) await onChanged();
                return result.error ?? null;
              }}
            />
          )}
          {isHome && me.role !== 'admin' && inHome.length > 0 && (
            <SettingRow label="Share With" value={namesOf(inHome, idsOf(inHome))}>
              <SharedNames
                people={inHome}
                note={`Everyone in this budget. An admin can add or remove people.${
                  me.home_list ? ' They can see your new spending, but not your other budgets.' : ''
                }`}
              />
            </SettingRow>
          )}
          {/* Only budgets are shared now. Entries shared before can still be stopped. */}
          {(isSeparate || sharedWith.length > 0) && (
            <SettingRow
              label={isSeparate ? 'Share With' : 'Share All My Spending With'}
              value={namesOf(account.others, sharedWith)}
            >
              <SharePeople
                people={account.others}
                sharedWith={sharedWith}
                budgetName={isSeparate ? list.name : 'My Spending'}
                canAdd={isSeparate}
                note={
                  isSeparate
                    ? sharedNote(
                        'They can see and change everything in it, but not your other budgets.'
                      )
                    : 'They can see and change all your spending, To Buy and past months. Tap a name to remove them.'
                }
                leaveNote={() => 'They can no longer open it. What they added stays.'}
                onShare={async (id, on) => {
                  const result = await postPeople(apiFetch, {
                    action: 'share',
                    list: list.id,
                    id,
                    on,
                  });
                  if (!result.error) await reload();
                  return result.error ?? null;
                }}
              />
            </SettingRow>
          )}
          {!isSeparate && !me.home_list && !canSeeHome(me.role) && me.role !== 'separate' && (
            <p className={`px-3 py-2.5 ${noteClass}`}>
              Whoever runs the home budget can see your monthly total and budget, but not your
              entries.
            </p>
          )}
        </SettingsGroup>
      )}

      {isSeparate && !isMine && others.length > 0 && (
        <SettingsGroup title="People">
          <SettingRow label="Share With" value={namesOf(others, idsOf(others))}>
            <SharedNames
              people={others}
              note={`Everyone else in this budget. ${list.budget_of} can add or remove people.`}
            />
          </SettingRow>
        </SettingsGroup>
      )}

      {canSave && <PinnedRow items={staples} onSave={onSaveStaples} />}

      {me.can_record && (isMine || me.role === 'admin') && (
        <CategorySettings
          categories={categories}
          optional
          onSave={onSaveCategory}
          onRemove={onRemoveCategory}
        />
      )}

      {(isSeparate || list.id === me.id) && me.can_record && (
        <BudgetShortcut
          id={list.id}
          name={titleOf(list)}
          hasOldKey={list.id === me.id && account?.hasKey}
          isOn={account?.budgetKeys.includes(list.id)}
          apiFetch={apiFetch}
          onChanged={reload}
        />
      )}

      <PushRow
        push={isHome ? homePush : push}
        about={
          isHome
            ? 'When someone else spends, or buys what you added to To Buy'
            : `When something happens in ${titleOf(list)}`
        }
      />

      <SettingsGroup title="Records">
        <ActionRow label="Recycle Bin" value={String(binCount)} onClick={onOpenBin} />
        <SettingRow label="Backup and Restore">
          <BackupSection
            inRow
            envKey={list.id}
            name={list.name}
            withHome={me.role === 'admin' && me.id === list.id}
            apiFetch={apiFetch}
            onRestored={onRestored}
          />
        </SettingRow>
      </SettingsGroup>

      {isSeparate && isMine && me.can_record && (
        <SettingsGroup title="Finish">
          <DangerRow
            label="Remove Budget"
            confirm={`Remove ${list.name}`}
            note="Everything in it is kept. To bring it back, tap the budget name at the top."
            onConfirm={async () => {
              const problem = await change({ removed: true });
              if (!problem) onClose();
              return problem;
            }}
          />
        </SettingsGroup>
      )}
    </SettingsWindow>
  );
}

/** Settings for a short-term budget. */
export function TripSettings({
  me,
  trip,
  people,
  today,
  look,
  twin,
  push,
  onSend,
  onSelectTheme,
  apiFetch,
  onRemoved,
  onRestored,
  onOpenBin,
  onClose,
}: Shared & {
  trip: TripWithItems;
  people: TripPerson[];
  today: string;
  push: PushSetting;
  onSend: SendTrip;
  onRemoved: () => void;
  onRestored: () => void;
  onOpenBin: () => void;
}) {
  const { account, failed, reload } = useAccount(me.id, apiFetch);
  const canChange = trip.can_manage && me.can_record;
  const hasPlan = Object.keys(trip.put_in).length > 0;
  const change = (changes: Record<string, unknown>) => {
    const { name, budget, start, members, split, currency, rate } = trip;
    const details = { name, budget, start, members, split, currency, rate };
    return onSend({ action: 'change', id: trip.id, ...details, ...changes });
  };
  // Someone added earlier stays, even if they can no longer sign in.
  const others = people.filter(
    (person) => person.id !== trip.owner && (person.allowed || trip.members.includes(person.id))
  );
  const ownerName = people.find((person) => person.id === trip.owner)?.name ?? 'Whoever made it';
  const inIt = people.filter(({ id }) => id !== me.id && trip.members.includes(id));
  const theme = (
    <SettingsGroup title="Look">
      <ThemeRow
        budget={trip}
        value={me.themes[trip.id] ?? null}
        look={look}
        twin={twin}
        onChange={onSelectTheme}
        apiFetch={apiFetch}
      />
    </SettingsGroup>
  );
  const records = (
    <SettingsGroup title="Records">
      {me.can_record && (
        <ActionRow label="Recycle Bin" value={String(trip.bin.length)} onClick={onOpenBin} />
      )}
      <SettingRow label="Backup and Restore">
        <BackupSection
          inRow
          about="Short-term budgets are in your own backup, with everything you spend, in one file that opens in Google Sheets or Excel."
          envKey={me.id}
          name="you"
          withHome={false}
          apiFetch={apiFetch}
          onRestored={onRestored}
        />
      </SettingRow>
    </SettingsGroup>
  );
  const adding = me.can_record && !trip.end && (
    <PinnedRow
      items={trip.pinned}
      onSave={(pinned) => onSend({ action: 'save_pinned', id: trip.id, pinned })}
    />
  );
  const notifications = !trip.end && (
    <PushRow push={push} about={`When something happens in ${trip.name}`} />
  );
  const shortcut = me.can_record && !trip.end && (
    <BudgetShortcut
      id={trip.id}
      name={trip.name}
      isTrip
      isOn={account?.budgetKeys.includes(trip.id)}
      apiFetch={apiFetch}
      onChanged={reload}
    />
  );

  return (
    <SettingsWindow title={`${trip.name} Settings`} onClose={onClose}>
      {failed && <SettingError text="Could not load everything. Check your connection." />}
      {canChange ? (
        <>
          <SettingsGroup title="Budget">
            <FieldRow
              label="Name"
              shown={trip.name}
              value={trip.name}
              maxLength={30}
              required
              onSave={(name) => change({ name })}
            />
            {!hasPlan && (
              <FieldRow
                label="Budget"
                shown={trip.budget ? figure(trip.budget) : 'Not Set'}
                value={trip.budget ? String(trip.budget) : ''}
                type="number"
                placeholder="e.g. 15000"
                onSave={(budget) => change({ budget })}
              />
            )}
            <FieldRow
              label="Starts"
              shown={formatTripDate(trip.start)}
              value={trip.start}
              type="date"
              required
              onSave={(start) => change({ start })}
            />
          </SettingsGroup>
          {theme}
          <SettingsGroup title="People">
            {others.length > 0 && (
              <SettingRow label="Share With" value={namesOf(others, trip.members)}>
                <SharePeople
                  people={others}
                  sharedWith={trip.members}
                  budgetName={trip.name}
                  note={sharedNote('They can see and add to it, but not your other budgets.')}
                  leaveNote={() => 'They can no longer open it. What they added stays.'}
                  onShare={(id, on) => {
                    const members = on
                      ? [...trip.members, id]
                      : trip.members.filter((other) => other !== id);
                    return change({ members, split: splitFor(members, trip.split) });
                  }}
                />
              </SettingRow>
            )}
            {trip.members.length > 1 && !hasMoneyIn(trip) && (
              <SettingRow
                label="Split the Cost"
                value={SPLITS.find(({ id }) => id === trip.split)?.label}
              >
                <Split trip={trip} people={people} onSave={(split) => change({ split })} />
              </SettingRow>
            )}
          </SettingsGroup>
          <SettingsGroup title="Money">
            <SettingRow label="Plan" value={hasPlan ? figureOf(budgetOf(trip)) : 'None'}>
              <Plan trip={trip} people={people} onSave={(put_in) => change({ put_in })} />
            </SettingRow>
            <SettingRow
              label="Foreign Currency"
              value={trip.currency ? `${trip.currency} · ${trip.rate}` : 'None'}
            >
              <Currency trip={trip} onSave={change} />
            </SettingRow>
          </SettingsGroup>
          {adding}
          <CategorySettings
            categories={trip.categories}
            optional={false}
            onSave={(category) => onSend({ action: 'save_category', id: trip.id, category })}
            onRemove={(category_id) =>
              onSend({ action: 'remove_category', id: trip.id, category_id })
            }
          />
          {shortcut}
          {notifications}
          {records}
          <SettingsGroup title="Finish">
            {trip.end ? (
              <OpenAgain onOpen={() => onSend({ action: 'open_again', id: trip.id })} />
            ) : (
              <FieldRow
                label="End Budget"
                shown=""
                value={today}
                type="date"
                required
                note="Choose the last day. It stays saved, and you can open it again."
                onSave={(end) => onSend({ action: 'end', id: trip.id, end })}
              />
            )}
            <DangerRow
              label="Delete Budget"
              confirm={`Delete ${trip.name}`}
              note="Everything recorded in it is deleted for everyone. This can’t be undone."
              onConfirm={async () => {
                const problem = await onSend({ action: 'remove', id: trip.id });
                if (!problem) onRemoved();
                return problem;
              }}
            />
          </SettingsGroup>
        </>
      ) : (
        <>
          {theme}
          {inIt.length > 0 && (
            <SettingsGroup title="People">
              <SettingRow label="Share With" value={namesOf(inIt, idsOf(inIt))}>
                <SharedNames
                  people={inIt}
                  note={`Everyone else in this budget. ${ownerName} can add or remove people.`}
                />
              </SettingRow>
            </SettingsGroup>
          )}
          {adding}
          {shortcut}
          {notifications}
          {records}
          <p className={`px-1 ${noteClass}`}>
            {ownerName} started this budget and can change the rest.
          </p>
        </>
      )}
    </SettingsWindow>
  );
}

function OpenAgain({ onOpen }: { onOpen: () => Promise<string | null> }) {
  const { busy, error, run } = useRowSave();
  return (
    <>
      <ActionRow label="Open Again" disabled={busy} onClick={() => run(onOpen)} />
      {error && (
        <div className="px-3 pb-2">
          <SettingError text={error} />
        </div>
      )}
    </>
  );
}

function Split({
  trip,
  people,
  onSave,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  onSave: Save<TripWithItems['split']>;
}) {
  const { busy, error, run } = useRowSave();
  return (
    <>
      <SplitPicker
        members={trip.members}
        people={people}
        value={trip.split}
        disabled={busy}
        onChange={(split) => run(() => onSave(split), true)}
      />
      <SettingError text={error} />
    </>
  );
}

/** What each person plans to give, and their percent of it all. */
function Plan({
  trip,
  people,
  onSave,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  onSave: Save<Record<string, string>>;
}) {
  const { busy, error, run } = useRowSave();
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(trip.put_in).map(([id, amount]) => [id, String(amount)]))
  );
  const numbers = Object.fromEntries(
    Object.entries(amounts)
      .map(([id, amount]): [string, number] => [id, Number(amount)])
      .filter(([, amount]) => amount > 0)
  );
  const total = round(Object.values(numbers).reduce((sum, amount) => sum + amount, 0));
  return (
    <form
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => onSave(amounts));
      }}
    >
      <p className={noteClass}>
        What each person plans to give. This sets the budget only. Real money is added with the +
        button when it arrives.
      </p>
      {putters(trip, people).map(({ id, name, color }) => {
        return (
          <label key={id} className="block">
            <span className="flex items-center gap-2">
              <span className="w-[5.25rem] shrink-0">
                <span
                  className={`inline-block max-w-full truncate rounded-full px-2.5 py-0.5 text-xs font-semibold ${NAME_PILLS[color]}`}
                >
                  {name}
                </span>
              </span>
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                aria-label={`Planned by ${name}`}
                placeholder="0"
                value={amounts[id] ?? ''}
                onChange={(e) => setAmounts({ ...amounts, [id]: e.target.value })}
                className={`${fieldClass} flex-1 focus:border-emerald-600`}
              />
              <strong className="w-12 shrink-0 text-right text-sm tabular-nums text-ui-900">
                {total > 0 ? Math.round(((numbers[id] ?? 0) / total) * 1000) / 10 : 0}%
              </strong>
            </span>
          </label>
        );
      })}
      <div className="flex items-center justify-between gap-3 border-t border-ui-100 pt-2.5 text-sm font-bold text-ui-900">
        <span>
          Budget <span className="tabular-nums">{figure(total)}</span>
        </span>
        <SaveButton busy={busy} />
      </div>
      <p className={noteClass}>
        Leave it empty for no limit. What is left at the end is shared by what each person really
        gave, so Split the Cost isn’t used.
      </p>
      <SettingError text={error} />
    </form>
  );
}

function Currency({
  trip,
  onSave,
}: {
  trip: TripWithItems;
  onSave: Save<{ currency: string; rate: string }>;
}) {
  const { busy, error, run } = useRowSave();
  const [currency, setCurrency] = useState(trip.currency ?? '');
  const [rate, setRate] = useState(trip.rate ? String(trip.rate) : '');
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => onSave({ currency, rate }));
      }}
    >
      <CurrencyFields
        currency={currency}
        rate={rate}
        isNew={!trip.rate}
        onChange={(nextCurrency, nextRate) => {
          setCurrency(nextCurrency);
          setRate(nextRate);
        }}
      />
      <SaveButton busy={busy} />
      <SettingError text={error} />
    </form>
  );
}
