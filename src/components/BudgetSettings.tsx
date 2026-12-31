'use client';

import { figure, figureOf, round } from '@/lib/money';
import React, { useEffect, useState } from 'react';
import BudgetPeople, { type BudgetPerson, type SaveRole } from '@/components/BudgetPeople';
import BackupSection from '@/components/BackupSection';
import CategorySettings, { type SaveCategory } from '@/components/CategorySettings';
import BudgetShortcut from '@/components/BudgetShortcut';
import { postPeople } from '@/components/PeopleModal';
import {
  actionClass,
  ActionRow,
  Choices,
  DangerRow,
  FieldRow,
  noteClass,
  SaveButton,
  SettingError,
  SettingRow,
  SettingsGroup,
  SettingsWindow,
  SwitchRow,
  Toggle,
  useRowSave,
  type PushSetting,
  type Save,
} from '@/components/SettingsParts';
import { putters } from '@/components/MoneyIn';
import ThemeRow from '@/components/ThemeRow';
import { CurrencyFields, fieldClass, splitFor, SPLITS, SplitPicker } from '@/components/TripForm';
import { titleOf } from '@/lib/budget-name';
import type { Category } from '@/lib/categories';
import { mainLook, type Look } from '@/lib/budget-look';
import {
  canSeeHome,
  roleIn,
  type AppTheme,
  type BillsAccess,
  type Me,
  type OpenList,
} from '@/lib/people-types';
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

const BILLS: Record<BillsAccess, { label: string; about: string }> = {
  none: { label: 'Off', about: 'Can’t open the bills.' },
  see: { label: 'See', about: 'Can look at the bills.' },
  pay: { label: 'Pay', about: 'Can also mark bills as paid.' },
  manage: { label: 'Manage', about: 'Can also add, change and remove bills.' },
};

/** What someone may do with the bills, in a monthly budget. */
function BillPay({
  name,
  looksOnly,
  value,
  onSave,
}: {
  name: string;
  looksOnly: boolean;
  value: BillsAccess;
  onSave: Save<BillsAccess>;
}) {
  const { busy, error, run } = useRowSave();
  const { none, see } = BILLS;
  return (
    <>
      <Choices
        title="Bill Pay"
        label={`Bill Pay for ${name}`}
        options={looksOnly ? { none, see } : BILLS}
        value={looksOnly && value !== 'none' ? 'see' : value}
        disabled={busy}
        onChange={(bills) => run(() => onSave(bills), true)}
      />
      <SettingError text={error} />
    </>
  );
}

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

/** Whether a monthly budget has the list of what each person recorded. */
function EveryonesSpending({
  isHome,
  on,
  onChange,
}: {
  isHome: boolean;
  on: boolean;
  onChange: Save<boolean>;
}) {
  const { busy, error, run } = useRowSave();
  return (
    <SwitchRow
      label="Everyone’s Spending"
      about={
        !isHome
          ? 'Shows who recorded what, and how much each person spent. All spending stays in Spending either way.'
          : on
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

/** Whether a separate budget has bills. */
function BillPaySwitch({ on, onChange }: { on: boolean; onChange: Save<boolean> }) {
  const { busy, error, run } = useRowSave();
  return (
    <SwitchRow
      label="Bill Pay"
      about={
        on
          ? 'For bills that repeat. A paid bill counts as spending here. Turning it off hides the bills but keeps them.'
          : 'For bills that repeat. A paid bill counts as spending here.'
      }
      on={on}
      disabled={busy}
      error={error}
      onToggle={() => run(() => onChange(!on), true)}
    />
  );
}

interface HomeBudget {
  amount: number | null;
  /** Someone set this month, instead of it being like the one before. */
  isSet: boolean;
  paidBills: number;
}

/** Clears a month of the home budget, such as after trying it out. */
function ResetMonth({
  monthKey,
  paidBills,
  apiFetch,
  onReset,
}: {
  monthKey: string;
  paidBills: number;
  apiFetch: ApiFetch;
  onReset: () => Promise<void>;
}) {
  const [withBills, setWithBills] = useState(false);
  const month = new Date(`${monthKey}-01T00:00:00Z`).toLocaleDateString('en-US', {
    month: 'long',
    timeZone: 'UTC',
  });
  return (
    <DangerRow
      label={`Reset ${month}`}
      confirm={`Reset ${month}`}
      note={`Clears the budget amount, contributions, grocery money, settling, and everything marked as sent or received in ${month}, for everyone. Spending, bills and people stay. This can’t be undone.`}
      onConfirm={async () => {
        try {
          const res = await apiFetch('/api/home', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'reset', month: monthKey, bills: withBills }),
          });
          const json = await res.json().catch(() => null);
          if (!res.ok) return json?.error || 'Could not reset it. Try again.';
          await onReset();
          return null;
        } catch {
          return 'Could not reset it. Check your connection.';
        }
      }}
    >
      {paidBills > 0 && (
        <div className="flex items-center justify-between gap-3">
          <span>
            <span className="block text-sm font-semibold text-ui-900">
              Also Mark Bills as Not Paid
            </span>
            <span className={`block ${noteClass}`}>{figure(paidBills)} is marked as paid.</span>
          </span>
          <Toggle
            label="Also Mark Bills as Not Paid"
            on={withBills}
            onToggle={() => setWithBills(!withBills)}
          />
        </div>
      )}
    </DangerRow>
  );
}

/** What the home budget is set to in a month. Undefined until that is known. */
function useHomeBudget(wanted: boolean, monthKey: string, apiFetch: ApiFetch) {
  const [budget, setBudget] = useState<HomeBudget | undefined>(undefined);
  useEffect(() => {
    if (!wanted) return;
    let closed = false;
    apiFetch(`/api/home?month=${encodeURIComponent(monthKey)}`, { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok || closed) return;
        setBudget({
          amount: json.estimate ?? null,
          isSet: json.starts === null && json.plan_from === monthKey,
          paidBills: json.starts === null ? json.bills.paid : 0,
        });
      })
      // Without it, the row that opens the budget is simply left out.
      .catch(() => undefined);
    return () => {
      closed = true;
    };
  }, [wanted, monthKey, apiFetch]);
  return budget;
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
  const { account, failed, reload } = useAccount(apiFetch);
  const isSeparate = list.budget_of !== undefined;
  const isMine = list.own;
  const canAdd = list.my_role !== 'viewer';
  const isManager = list.my_role === 'manager';
  const namesHome = list.id === me.id && canSeeHome(me.role) && me.can_record;
  /** Looking only stops at their own list, as when it is saved. */
  const canSave = canAdd || list.id === me.id;
  const setsAmount = budget !== null && (isSeparate ? isManager : canSave);
  /** Their own spending shared before only budgets could be. */
  const sharedWith = isSeparate ? [] : (account?.sharedWith[list.id] ?? []);
  const isHome = list.id === me.id && me.role !== 'separate';
  const roles = account?.budgetRoles[list.id] ?? {};
  const inBudget: BudgetPerson[] = (account?.people ?? []).map((person) => ({
    id: person.id,
    name: person.name,
    color: person.color,
    admin: person.admin,
    role: isHome ? person.home_role : (roles[person.id] ?? null),
    isOwner: isSeparate && person.name === list.budget_of,
  }));
  const homeBudget = useHomeBudget(isHome && canSeeHome(me.role), monthKey, apiFetch);
  const saveRole =
    (budgetId: string): SaveRole =>
    async (id, role) => {
      const body = { action: 'set_role', list: budgetId, id, role };
      const result = await postPeople(apiFetch, body);
      if (result.error) return result.error;
      await Promise.all([reload(), onChanged()]);
      return null;
    };
  const change = async (body: Record<string, unknown>) => {
    const result = await postPeople(apiFetch, { action: 'update_budget', id: list.id, ...body });
    if (!result.error) await onChanged();
    return result.error ?? null;
  };

  return (
    <SettingsWindow title={`${titleOf(list)} Settings`} startOpen={startOpen} onClose={onClose}>
      {failed && <SettingError text="Could not load everything. Check your connection." />}
      {((isSeparate && isManager) || namesHome || setsAmount) && (
        <SettingsGroup title="Budget">
          {isSeparate && isManager && (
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
          {setsAmount && (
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
          {homeBudget && budget === null && (
            <ActionRow
              label="Monthly Budget"
              value={homeBudget.amount ? figure(homeBudget.amount) : 'Not Set'}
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

      {account && (isHome || isSeparate) && (
        <SettingsGroup title="People">
          <BudgetPeople
            myId={me.id}
            people={inBudget}
            budgetName={titleOf(list)}
            canManage={isHome ? namesHome : isManager}
            alwaysHasAdmins={isHome}
            more={(person) =>
              (isHome || (list.bill_pay && person.role !== 'manager')) && (
                <BillPay
                  name={person.name}
                  looksOnly={person.role === 'viewer'}
                  value={
                    (isHome
                      ? account.people.find(({ id }) => id === person.id)?.bills
                      : account.budgetBills[list.id]?.[person.id]) ?? 'none'
                  }
                  onSave={async (bills) => {
                    const of = isHome ? {} : { list: list.id };
                    const body = { action: 'home_bills', id: person.id, bills, ...of };
                    const result = await postPeople(apiFetch, body);
                    if (!result.error) await reload();
                    return result.error ?? null;
                  }}
                />
              )
            }
            leaveNote={({ role }) =>
              `${
                isHome
                  ? `They keep their sign-in and all their own spending. ${titleOf(list)} stops counting what they spent, in past months too.`
                  : 'They can no longer open it. What they added stays.'
              }${role === 'manager' ? ' If you add them again, they start as a Member.' : ''}`
            }
            onSave={saveRole(isHome ? 'home' : list.id)}
          />
          {isHome && namesHome && (
            <EveryonesSpending
              isHome
              on={me.home_list}
              onChange={async (on) => {
                const result = await postPeople(apiFetch, { action: 'home_list', on });
                if (!result.error) await onChanged();
                return result.error ?? null;
              }}
            />
          )}
          {isSeparate && isManager && (
            <>
              <BillPaySwitch
                on={list.bill_pay === true}
                onChange={async (bill_pay) => {
                  const problem = await change({ bill_pay });
                  if (!problem) await reload();
                  return problem;
                }}
              />
              {list.is_shared && (
                <EveryonesSpending
                  isHome={false}
                  on={list.everyones === true}
                  onChange={(everyones) => change({ everyones })}
                />
              )}
            </>
          )}
          {isHome && !canSeeHome(me.role) && (
            <p className={`px-3 py-2.5 ${noteClass}`}>
              {me.home_list
                ? 'Everyone here can see your new spending, but not your other budgets.'
                : 'Managers can see your monthly total and budget, but not your spending.'}
            </p>
          )}
        </SettingsGroup>
      )}

      {/* Only budgets are shared now. Spending shared before can still be stopped. */}
      {account && sharedWith.length > 0 && (
        <SettingsGroup title="Share All My Spending With">
          <BudgetPeople
            myId={me.id}
            people={account.people
              .filter(({ id }) => sharedWith.includes(id))
              .map(({ id, name, color }) => ({ id, name, color }))}
            budgetName="My Spending"
            canManage
            leaveNote={() => 'They can no longer open it. What they added stays.'}
            onSave={async (id) => {
              const body = { action: 'share', list: list.id, id, on: false };
              const result = await postPeople(apiFetch, body);
              if (!result.error) await reload();
              return result.error ?? null;
            }}
          />
        </SettingsGroup>
      )}

      {canSave && <PinnedRow items={staples} onSave={onSaveStaples} />}

      {canAdd && (list.id === me.id || isManager || me.role === 'admin') && (
        <CategorySettings
          categories={categories}
          optional
          monthly
          onSave={onSaveCategory}
          onRemove={onRemoveCategory}
        />
      )}

      {(isSeparate || list.id === me.id) && canAdd && (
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
        {canAdd && <ActionRow label="Recycle Bin" value={String(binCount)} onClick={onOpenBin} />}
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

      {namesHome && homeBudget && (homeBudget.isSet || homeBudget.paidBills > 0) && (
        <SettingsGroup title="Finish">
          <ResetMonth
            monthKey={monthKey}
            paidBills={homeBudget.paidBills}
            apiFetch={apiFetch}
            onReset={async () => {
              await onChanged();
              onOpenHomeBudget();
            }}
          />
        </SettingsGroup>
      )}

      {isSeparate && (isMine || me.role === 'admin') && (
        <SettingsGroup title="Finish">
          <DangerRow
            label="Remove Budget"
            confirm={`Remove ${list.name}`}
            note={`Everything in it is kept. To bring it back, ${isMine ? 'tap' : `${list.budget_of} taps`} the budget name at the top.`}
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
  const { account, failed, reload } = useAccount(apiFetch);
  const isManager = trip.my_role === 'manager';
  const canAdd = trip.my_role !== 'viewer';
  const hasPlan = Object.keys(trip.put_in).length > 0;
  const change = (changes: Record<string, unknown>) => {
    const { name, budget, start, members, split, currency, rate } = trip;
    const details = { name, budget, start, members, split, currency, rate };
    return onSend({ action: 'change', id: trip.id, ...details, ...changes });
  };
  const ownerName = people.find((person) => person.id === trip.owner)?.name ?? 'Whoever made it';
  // Someone added earlier stays, even if they can no longer sign in.
  const inBudget: BudgetPerson[] = people
    .filter((person) => person.allowed || trip.members.includes(person.id))
    .map((person) => ({
      ...person,
      role: trip.members.includes(person.id)
        ? roleIn(trip, { id: person.id, admin: person.admin === true })
        : null,
      isOwner: person.id === trip.owner,
    }));
  const saveRole: SaveRole = (id, role) => {
    const isIn = trip.members.includes(id);
    if (role && isIn) return onSend({ action: 'set_role', id: trip.id, person: id, role });
    const members = role ? [...trip.members, id] : trip.members.filter((other) => other !== id);
    return change({ members, split: splitFor(members, trip.split) });
  };
  const everyone = (
    <BudgetPeople
      myId={me.id}
      people={inBudget}
      budgetName={trip.name}
      canManage={isManager}
      leaveNote={() => 'They can no longer open it. What they added stays.'}
      onSave={saveRole}
    />
  );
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
      {canAdd && (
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
  const adding = canAdd && !trip.end && (
    <PinnedRow
      items={trip.pinned}
      onSave={(pinned) => onSend({ action: 'save_pinned', id: trip.id, pinned })}
    />
  );
  const notifications = !trip.end && (
    <PushRow push={push} about={`When something happens in ${trip.name}`} />
  );
  const shortcut = canAdd && !trip.end && (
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
      {isManager ? (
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
            {everyone}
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
            monthly={false}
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
            {(trip.owner === me.id || me.role === 'admin') && (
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
            )}
          </SettingsGroup>
        </>
      ) : (
        <>
          {theme}
          <SettingsGroup title="People">{everyone}</SettingsGroup>
          {adding}
          {shortcut}
          {notifications}
          {records}
          <p className={`px-1 ${noteClass}`}>
            {ownerName} started this budget.{' '}
            {canAdd ? 'A manager can change the rest.' : 'You can look at it but not change it.'}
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
