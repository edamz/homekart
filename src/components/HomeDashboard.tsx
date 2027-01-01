'use client';

import { figure, round } from '@/lib/money';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Users } from 'lucide-react';
import HomeSetup from '@/components/HomeSetup';
import HomeCollection, { PC_COLUMNS, type ChangePlan } from '@/components/HomeCollection';
import { HOME_NAME } from '@/lib/budget-name';
import { homeMoney } from '@/lib/home-money';
import { budgetPacing } from '@/lib/pacing';
import { DOTS, NAME_PILLS } from '@/lib/themes';
import { useWide } from '@/lib/use-wide';
import type { EnvKey, HomeData, OpenList } from '@/lib/people-types';

const REFRESH_MS = 30000;

/** The same figures and colours as the budget bar on each person's own list. */
function BudgetLine({
  monthKey,
  total,
  budget,
  bar,
}: {
  monthKey: string;
  total: number;
  budget: number;
  bar: string;
}) {
  const remaining = round(budget - total);
  const percent = Math.min(100, Math.round((total / budget) * 100));
  const pacing = budgetPacing(monthKey, budget, remaining);
  return (
    <div className="mt-2">
      <div className="flex justify-between gap-2 text-[11px] mb-1 tabular-nums">
        <span className="text-ui-500">
          Budget: <strong className="text-ui-700">{figure(budget)}</strong>
        </span>
        <span
          className={`font-semibold ${
            remaining < 0
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-700 dark:text-emerald-400'
          }`}
        >
          {remaining >= 0 ? `${figure(remaining)} left` : `${figure(Math.abs(remaining))} over`}
          {pacing && <span className="text-ui-500 font-normal"> · {pacing}</span>}
        </span>
      </div>
      <div className="w-full h-1.5 bg-ui-200 rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${
            percent >= 100 ? 'bg-rose-500' : percent >= 80 ? 'bg-amber-400' : bar
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

/** One key figure, with how far it is towards what was planned. */
function Kpi({
  label,
  value,
  of,
  alert,
  onOpen,
}: {
  label: string;
  value: number;
  of: number;
  alert?: string;
  /** Tapping it goes to that part of Home. */
  onOpen?: () => void;
}) {
  const className =
    'min-w-0 flex flex-col bg-ui-0 rounded-xl border border-ui-200 px-3 py-2.5 shadow-sm text-left tabular-nums';
  const content = (
    <>
      <span className="text-[11px] font-semibold text-ui-500">{label}</span>
      <span className="text-base font-extrabold text-ui-900 break-words">{figure(value)}</span>
      <span className="text-[11px] text-ui-500 break-words">
        {of > 0 ? `of ${figure(of)}` : 'Not Set Up'}
      </span>
      <span className="mt-1.5 block w-full h-1 bg-ui-200 rounded-full overflow-hidden">
        <span
          className={`block h-full ${label === 'Groceries' && value > of ? 'bg-rose-500' : 'bg-emerald-500'}`}
          style={{ width: `${of > 0 ? Math.min(100, (value / of) * 100) : 0}%` }}
        />
      </span>
      {alert && (
        <span className="mt-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
          {alert}
        </span>
      )}
    </>
  );
  return onOpen ? (
    <button type="button" onClick={onOpen} className={className}>
      {content}
    </button>
  ) : (
    <div className={className}>{content}</div>
  );
}

interface HomeDashboardProps {
  monthKey: string;
  monthLabel: string;
  /** Lists this person can open. Tapping one of those people opens theirs. */
  lists: OpenList[];
  /** What the home budget is called. */
  homeName?: string | null;
  /** Goes up when the refresh button is tapped. */
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onOpen: (id: EnvKey) => void;
  canEdit: boolean;
  formatMonth: (monthKey: string) => string;
  onOpenMonth: (monthKey: string) => void;
  /** After a change, so the budget bar on the open list is right too. */
  onChanged: () => void;
  /** Opens who is in the home budget, for admins. */
  onChoosePeople?: () => void;
  /** The bills, for those allowed to see them. Gets the money left for them, if known. */
  renderBills?: (leftForBills: number | null) => React.ReactNode;
}

/** Everyone in the home budget, for admins and managers. */
export default function HomeDashboard({
  monthKey,
  monthLabel,
  lists,
  homeName,
  refreshCount,
  apiFetch,
  onOpen,
  canEdit,
  formatMonth,
  onOpenMonth,
  onChanged,
  onChoosePeople,
  renderBills,
}: HomeDashboardProps) {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const billsRef = useRef<HTMLDivElement>(null);
  const wide = useWide();
  /** Goes up with each change, so an older answer can't bring back old figures. */
  const changesRef = useRef(0);

  const load = useCallback(
    async (signal: AbortSignal) => {
      const changes = changesRef.current;
      try {
        const res = await apiFetch(`/api/home?month=${encodeURIComponent(monthKey)}`, {
          cache: 'no-store',
          signal,
        });
        const json = await res.json();
        if (signal.aborted || changes !== changesRef.current) return;
        if (!res.ok) throw new Error(json.error);
        setData(json);
        setError(null);
      } catch {
        if (!signal.aborted) setError('Could not load Home. Check your connection.');
      }
    },
    [apiFetch, monthKey]
  );

  useEffect(() => {
    const controller = new AbortController();
    const refresh = () => {
      if (document.visibilityState === 'visible') load(controller.signal);
    };
    refresh();
    const interval = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller.abort();
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load, refreshCount]);

  const change: ChangePlan = async (body) => {
    if (busy) return false;
    setBusy(true);
    setSaveError(null);
    changesRef.current += 1;
    let saved = false;
    try {
      const res = await apiFetch('/api/home', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, month: monthKey }),
      });
      const json = await res.json().catch(() => null);
      saved = res.ok;
      if (!saved) setSaveError(json?.error || 'Could not save. Try again.');
    } catch {
      setSaveError('Could not save. Check your connection.');
    }
    changesRef.current += 1;
    await load(new AbortController().signal);
    setBusy(false);
    if (saved) onChanged();
    return saved;
  };

  // Never show one month's figures under another's name.
  const people = data?.month === monthKey ? data.people : null;
  const bills = data?.bills ?? { total: 0, paid: 0, overdue: 0, count: 0 };
  const spent = round((people ?? []).reduce((sum, p) => sum + p.total, 0));
  const total = round(spent + bills.paid);
  const shares = data?.shares ?? [];
  const money = homeMoney({
    shares,
    gives: data?.gives ?? {},
    carry: data?.carry ?? null,
    holder: data?.holder ?? null,
    spent: Object.fromEntries((people ?? []).map((person) => [person.id, person.total])),
    billsPaid: bills.paid,
  });
  const needsSetup =
    canEdit && data?.estimate === null && money.contributed === 0 && money.groceries === 0;
  const isPlanned = money.contributed > 0 || money.extra !== 0;
  const kpis = [
    { label: 'Received', value: money.sent, of: money.toSend },
    {
      label: 'Groceries',
      // What someone without a budget buys comes out of the other money.
      value: money.groceries > 0 ? round(spent - money.spentFromPot) : spent,
      of: money.groceries,
    },
    {
      label: 'Bill Pay',
      value: bills.paid,
      of: bills.total,
      alert: bills.overdue > 0 ? `${bills.overdue} overdue` : undefined,
      onOpen: renderBills
        ? () => billsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        : undefined,
    },
  ];
  const keyFigures = (
    <div role="group" aria-label="Key figures" className="grid grid-cols-3 gap-2">
      {kpis.map((kpi) => (
        <Kpi key={kpi.label} {...kpi} />
      ))}
    </div>
  );
  const billsCard = renderBills && (
    // Leaves room for the header, which stays at the top.
    <div ref={billsRef} className="scroll-mt-52 pc:scroll-mt-3">
      {renderBills(isPlanned ? money.forBills : null)}
    </div>
  );
  /** On a PC, everyone in one card. */
  const personRows = (
    <section
      aria-labelledby="by-person"
      className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm"
    >
      <h2 id="by-person" className="text-sm font-bold text-ui-700">
        Groceries by Person
      </h2>
      <ul aria-label="Groceries by person" className="mt-1 divide-y divide-ui-100">
        {(people ?? []).map((person) => {
          const isOver = person.budget > 0 && person.total > person.budget;
          const row = (
            <>
              <span className="flex items-center gap-2 text-xs text-ui-500 tabular-nums">
                <span
                  className={`min-w-0 truncate rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${NAME_PILLS[person.color]}`}
                >
                  {person.name}
                </span>
                {!person.active && '(turned off)'}
                <span className="ml-auto">
                  <strong
                    className={`text-sm ${isOver ? 'text-rose-600 dark:text-rose-400' : 'text-ui-900'}`}
                  >
                    {figure(person.total)}
                  </strong>{' '}
                  {person.budget > 0
                    ? `of ${figure(person.budget)}`
                    : isPlanned && person.total > 0
                      ? 'from the bills money'
                      : 'no budget'}
                </span>
              </span>
              {person.budget > 0 && (
                <span className="mt-1.5 block h-1.5 rounded-full bg-ui-200 overflow-hidden">
                  <span
                    className={`block h-full rounded-full ${isOver ? 'bg-rose-500' : DOTS[person.color]}`}
                    style={{ width: `${Math.min(100, (person.total / person.budget) * 100)}%` }}
                  />
                </span>
              )}
            </>
          );
          return (
            <li key={person.id}>
              {lists.some((list) => list.id === person.id) ? (
                <button
                  type="button"
                  aria-label={`Open ${person.name}'s spending`}
                  onClick={() => onOpen(person.id)}
                  className="block w-full py-2.5 text-left"
                >
                  {row}
                </button>
              ) : (
                <div className="py-2.5">{row}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
  const personCards = (
    <ul aria-label="Groceries by person" className="space-y-2">
      {(people ?? []).map((person) => {
        const canOpen = lists.some((list) => list.id === person.id);
        const card = (
          <>
            <span className="flex items-center gap-2">
              <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${DOTS[person.color]}`} />
              <span className="flex-1 min-w-0 truncate text-sm font-bold text-ui-900">
                {person.name}
                {!person.active && <span className="font-normal text-ui-500"> (turned off)</span>}
              </span>
              <span className="text-lg font-extrabold text-ui-900 tabular-nums">
                {figure(person.total)}
              </span>
              {canOpen && <ChevronRight className="shrink-0 w-4 h-4 text-ui-400" />}
            </span>
            {person.budget > 0 ? (
              <BudgetLine
                monthKey={monthKey}
                total={person.total}
                budget={person.budget}
                bar={DOTS[person.color]}
              />
            ) : (
              <span className="mt-1 block text-[11px] text-ui-500">
                {isPlanned && person.total > 0
                  ? 'From the bills and other money'
                  : 'No grocery budget this month'}
              </span>
            )}
          </>
        );
        const cardClass = 'block w-full text-left';
        return (
          <li
            key={person.id}
            className="bg-ui-0 rounded-xl border border-ui-200 px-4 py-3 shadow-sm"
          >
            {canOpen ? (
              <button
                type="button"
                aria-label={`Open ${person.name}'s spending`}
                onClick={() => onOpen(person.id)}
                className={cardClass}
              >
                {card}
              </button>
            ) : (
              <div className={cardClass}>{card}</div>
            )}
          </li>
        );
      })}
    </ul>
  );

  const choosePeople = onChoosePeople && (
    <button
      type="button"
      onClick={onChoosePeople}
      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-ui-300 px-3 py-2.5 text-xs font-semibold text-ui-700"
    >
      <Users className="h-4 w-4" />
      Add or Remove People
    </button>
  );
  const byPerson = (
    <div className="space-y-2">
      {wide ? personRows : personCards}
      {choosePeople}
    </div>
  );

  const spentCard = (
    <section
      aria-label="Home total"
      className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-ui-700">Spent in {monthLabel}</h2>
        <span className="text-2xl font-extrabold text-ui-900 tabular-nums">{figure(total)}</span>
      </div>
    </section>
  );
  const startNotice = data?.starts && (
    <section
      aria-label="Home budget"
      className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm"
    >
      <h2 className="text-sm font-bold text-ui-700">
        The home budget starts in {formatMonth(data.starts)}
      </h2>
      <p className="mt-0.5 text-xs text-ui-500">
        Contributions and budgets from before then are not counted.
      </p>
      <button
        type="button"
        onClick={() => data.starts && onOpenMonth(data.starts)}
        className="mt-2 w-full py-2 px-3 rounded-xl bg-accent text-accent-ink text-xs font-semibold"
      >
        Open {formatMonth(data.starts).split(' ')[0]}
      </button>
    </section>
  );

  return (
    <main className="flex-1 px-3 pt-3 space-y-3">
      {(saveError || error) && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
          {saveError || error}
        </p>
      )}
      {!people && !error && <p className="py-8 text-center text-xs text-ui-500">Loading...</p>}
      {data && people && (
        <>
          {data.starts ? (
            wide ? (
              <>
                <div className={PC_COLUMNS}>
                  <div className="space-y-3">
                    {spentCard}
                    {startNotice}
                    {byPerson}
                  </div>
                  <div className="space-y-3">
                    {keyFigures}
                    {billsCard}
                  </div>
                </div>
              </>
            ) : (
              <>
                {spentCard}
                {keyFigures}
                {startNotice}
                {byPerson}
                {billsCard}
              </>
            )
          ) : needsSetup ? (
            <>
              <HomeSetup
                key={monthKey}
                month={monthLabel.split(' ')[0]}
                people={people}
                holder={people.find((person) => person.id === data.holder) ?? null}
                spent={total}
                busy={busy}
                onSave={async (plan) => {
                  if (await change({ action: 'setup', ...plan })) {
                    await change({ action: 'send_parts' });
                  }
                }}
                onChoosePeople={onChoosePeople}
              />
              {/* Only what is already there. */}
              {spent > 0 && byPerson}
              {bills.count > 0 && billsCard}
            </>
          ) : (
            <HomeCollection
              key={monthKey}
              homeName={homeName ?? HOME_NAME}
              people={people}
              separate={data.separate ?? []}
              estimate={data.estimate}
              shares={shares}
              gives={data.gives}
              money={money}
              billsTotal={bills.total}
              billsPaid={bills.paid}
              spent={total}
              monthKey={monthKey}
              keyFigures={keyFigures}
              overdue={bills.overdue}
              wide={wide}
              bills={billsCard}
              holder={people.find((person) => person.id === data.holder) ?? null}
              month={monthLabel.split(' ')[0]}
              carriedFrom={
                data.plan_from && data.plan_from !== monthKey ? formatMonth(data.plan_from) : null
              }
              carry={data.carry}
              lastMonth={data.last_month}
              formatMonth={formatMonth}
              onOpenMonth={onOpenMonth}
              canEdit={canEdit}
              busy={busy}
              onChange={change}
              parts={data.parts ?? null}
            >
              {byPerson}
            </HomeCollection>
          )}
        </>
      )}
    </main>
  );
}
