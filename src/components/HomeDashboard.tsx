'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import HomeCollection, { GiveForm, type ChangePlan } from '@/components/HomeCollection';
import { budgetPacing } from '@/lib/pacing';
import { DOTS } from '@/lib/themes';
import type { Carry, EnvKey, HomePerson, HomeShare, LastMonth, OpenList } from '@/lib/people-types';

const REFRESH_MS = 30000;
const round = (value: number) => Math.round(value * 100) / 100;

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
  const remaining = Math.round((budget - total) * 100) / 100;
  const percent = Math.min(100, Math.round((total / budget) * 100));
  const pacing = budgetPacing(monthKey, budget, remaining);
  return (
    <div className="mt-2">
      <div className="flex justify-between gap-2 text-[11px] mb-1 tabular-nums">
        <span className="text-ui-500">
          Budget: <strong className="text-ui-700">{budget.toLocaleString()}</strong>
        </span>
        <span
          className={`font-semibold ${
            remaining < 0
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-700 dark:text-emerald-400'
          }`}
        >
          {remaining >= 0
            ? `${remaining.toLocaleString()} left`
            : `${Math.abs(remaining).toLocaleString()} over`}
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
      <span className="text-base font-extrabold text-ui-900 break-words">
        {value.toLocaleString()}
      </span>
      <span className="text-[11px] text-ui-500 break-words">
        {of > 0 ? `of ${of.toLocaleString()}` : 'Not set up'}
      </span>
      <span className="mt-1.5 block w-full h-1 bg-ui-200 rounded-full overflow-hidden">
        <span
          className={`block h-full ${label === 'Spending' && value > of ? 'bg-rose-500' : 'bg-emerald-500'}`}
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

interface HomeData {
  month: string;
  people: HomePerson[];
  shares: HomeShare[];
  plan_from: string | null;
  carry: Carry | null;
  last_month: LastMonth | null;
  bills: { total: number; paid: number; overdue: number };
}

interface HomeDashboardProps {
  monthKey: string;
  monthLabel: string;
  /** Lists this person can open. Tapping one of those people opens theirs. */
  lists: OpenList[];
  /** Goes up when the refresh button is tapped. */
  refreshCount: number;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onOpen: (id: EnvKey) => void;
  canEdit: boolean;
  formatMonth: (monthKey: string) => string;
  /** After a change, so the budget bar on the open list is right too. */
  onChanged: () => void;
  /** The bills, for those allowed to see them. Gets the money left for them, if known. */
  renderBills?: (leftForBills: number | null) => React.ReactNode;
}

/** Everyone in the home budget, for admins and managers. */
export default function HomeDashboard({
  monthKey,
  monthLabel,
  lists,
  refreshCount,
  apiFetch,
  onOpen,
  canEdit,
  formatMonth,
  onChanged,
  renderBills,
}: HomeDashboardProps) {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Whose spending amount is being changed. */
  const [givingTo, setGivingTo] = useState<EnvKey | null>(null);
  const billsRef = useRef<HTMLDivElement>(null);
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
  const bills = data?.bills ?? { total: 0, paid: 0, overdue: 0 };
  const spent = round((people ?? []).reduce((sum, p) => sum + p.total, 0));
  const total = round(spent + bills.paid);
  const given = round((people ?? []).reduce((sum, p) => sum + p.budget, 0));
  const shares = data?.shares ?? [];
  const carried = data?.carry?.amount ?? 0;
  const toCollect = round(shares.reduce((sum, share) => sum + share.amount, 0));
  const kpis = [
    {
      label: 'Collected',
      value: round(shares.reduce((sum, share) => sum + (share.paid ? share.amount : 0), 0)),
      of: toCollect,
    },
    { label: 'Spending', value: spent, of: given },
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
  const withoutBudget = (people ?? []).filter((person) => person.budget <= 0);
  const budget =
    withoutBudget.length === 0
      ? (people ?? []).reduce((sum, p) => sum + p.budget, bills.total)
      : 0;

  return (
    <main className="flex-1 px-3 pt-3 space-y-3">
      {(saveError || error) && (
        <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-300">
          {saveError || error}
        </p>
      )}
      {!people && !error && <p className="py-8 text-center text-xs text-ui-500">Loading...</p>}
      {people && (
        <>
          <section
            aria-label="Home total"
            className="bg-ui-0 rounded-xl border border-ui-200 p-4 shadow-sm"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-bold text-ui-700">Spent in {monthLabel}</h2>
              <span className="text-2xl font-extrabold text-ui-900 tabular-nums">
                {total.toLocaleString()}
              </span>
            </div>
            {budget > 0 && (
              <BudgetLine monthKey={monthKey} total={total} budget={budget} bar="bg-emerald-500" />
            )}
            {withoutBudget.length > 0 && (
              <p className="mt-1.5 text-[11px] text-ui-500">
                The amount left for the home shows once everyone has a budget. Still needed:{' '}
                {withoutBudget.map((person) => person.name).join(', ')}.
              </p>
            )}
          </section>

          <div role="group" aria-label="Key figures" className="grid grid-cols-3 gap-2">
            {kpis.map((kpi) => (
              <Kpi key={kpi.label} {...kpi} />
            ))}
          </div>

          <div className="space-y-3 pc:grid pc:grid-cols-2 pc:items-start pc:gap-3 pc:space-y-0">
          {data && (
            <HomeCollection
              key={monthKey}
              people={people}
              shares={data.shares}
              given={given}
              billsTotal={bills.total}
              carriedFrom={
                data.plan_from && data.plan_from !== monthKey ? formatMonth(data.plan_from) : null
              }
              carry={data.carry}
              lastMonth={data.last_month}
              formatMonth={formatMonth}
              canEdit={canEdit}
              busy={busy}
              onChange={change}
            />
          )}

          <ul className="space-y-2 pc:only:col-span-2">
            {people.map((person) => {
              const canOpen = lists.some((list) => list.id === person.id);
              const card = (
                <>
                  <span className="flex items-center gap-2">
                    <span className={`shrink-0 w-2.5 h-2.5 rounded-full ${DOTS[person.color]}`} />
                    <span className="flex-1 min-w-0 truncate text-sm font-bold text-ui-900">
                      {person.name}
                      {!person.active && (
                        <span className="font-normal text-ui-500"> (turned off)</span>
                      )}
                    </span>
                    <span className="text-lg font-extrabold text-ui-900 tabular-nums">
                      {person.total.toLocaleString()}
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
                    <span className="mt-1 block text-[11px] text-ui-500">No budget set</span>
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
                      aria-label={`Open ${person.name}'s list`}
                      onClick={() => onOpen(person.id)}
                      className={cardClass}
                    >
                      {card}
                    </button>
                  ) : (
                    <div className={cardClass}>{card}</div>
                  )}
                  {canEdit &&
                    person.active &&
                    (givingTo === person.id ? (
                      <GiveForm
                        name={person.name}
                        amount={person.budget}
                        busy={busy}
                        onSave={async (amount) => {
                          if (await change({ action: 'give', id: person.id, amount })) {
                            setGivingTo(null);
                          }
                        }}
                        onCancel={() => setGivingTo(null)}
                      />
                    ) : (
                      <button
                        type="button"
                        aria-label={`Set ${person.name}'s budget`}
                        // A save closes its form, which would close this one too.
                        disabled={busy}
                        onClick={() => setGivingTo(person.id)}
                        className="mt-1.5 -mb-1 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                      >
                        {person.budget > 0 ? 'Change budget' : 'Set budget'}
                      </button>
                    ))}
                </li>
              );
            })}
          </ul>
          </div>

          {renderBills && (
            // Leaves room for the header, which stays at the top.
            <div ref={billsRef} className="scroll-mt-52 pc:scroll-mt-3">
              {renderBills(toCollect > 0 ? round(toCollect + carried - given) : null)}
            </div>
          )}
        </>
      )}
    </main>
  );
}
