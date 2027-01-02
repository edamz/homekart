'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  House,
  List,
  ShoppingBasket,
  TrendingUp,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import Choice from '@/components/Choice';
import HomeBills from '@/components/HomeBills';
import HomeDashboard from '@/components/HomeDashboard';
import HomeList from '@/components/HomeList';
import HomeTrends from '@/components/HomeTrends';
import ListTrends from '@/components/ListTrends';
import MyPartCard from '@/components/MyPartCard';
import PracticeEntries from '@/components/PracticeEntries';
import ReportTab from '@/components/ReportTab';
import ShoppingList from '@/components/ShoppingList';
import { HOME_NAME } from '@/lib/budget-name';
import { isWaiting } from '@/lib/home-part';
import type { HomeMember } from '@/lib/home-rules';
import {
  PRACTICE_EXAMPLES,
  PRACTICE_MONTHS,
  practicePayers,
  practicePeople,
  startPractice,
  type Practice,
  type PracticeExample,
} from '@/lib/practice';
import type { ReportThemeKey } from '@/lib/report-themes';
import { forgetPracticeShop } from '@/lib/shop-storage';
import { NAME_PILLS, SHOP_COLORS, THEMES } from '@/lib/themes';
import type { ListTrends as ListTrendsData } from '@/lib/trends';
import { useWide } from '@/lib/use-wide';

type Tab = 'entries' | 'budget' | 'shop' | 'trends' | 'report';
const EXAMPLES = Object.keys(PRACTICE_EXAMPLES) as PracticeExample[];
const SUGGESTIONS = ['Eggs', 'Rice 5kg', 'Fish', 'Chicken'];
const pillClass =
  'flex min-w-0 items-center gap-1 rounded-full border border-red-300 px-3 py-1.5 text-xs font-bold leading-none text-white hover:bg-red-800';
const closeClass =
  'shrink-0 items-center justify-center gap-1 rounded-full bg-white px-3 text-xs font-bold text-red-800';

/** A small window to choose something in. */
function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      className="pinned fixed inset-0 z-50 flex items-start justify-center bg-slate-900/60 p-4 pt-44 pc:items-center pc:pt-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-ui-0 p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-extrabold text-ui-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="-m-1.5 p-1.5 text-ui-500"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * The home budget with made-up figures, for the admin to try things out as
 * anyone in it. It uses the real screens and sums, but nothing leaves the phone.
 */
export default function PracticeMode({
  myId,
  themeKey,
  formatMonth,
  formatDate,
  formatDay,
  apiFetch,
  onClose,
}: {
  myId: string;
  /** The style reports are shown in. */
  themeKey: ReportThemeKey;
  formatMonth: (monthKey: string) => string;
  formatDate: (date?: string | null) => string | null;
  formatDay: (iso: string) => string;
  /** Only to read who is in the home budget. */
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
}) {
  const wide = useWide();
  const [people, setPeople] = useState<HomeMember[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [example, setExample] = useState<PracticeExample>('one_over');
  const [practice, setPractice] = useState<Practice | null>(null);
  /** Goes up with each start, so every screen begins fresh. */
  const [round, setRound] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [month, setMonth] = useState(PRACTICE_MONTHS[1]);
  const [tab, setTab] = useState<Tab>('budget');
  const [asId, setAsId] = useState(myId);
  const [picking, setPicking] = useState<'person' | 'example' | null>(null);
  /** Trends and Report of the home budget, not of one person's own list. */
  const [ofHome, setOfHome] = useState(true);
  /** The parts were just sent, so whoever sent them isn't interrupted. */
  const [justSent, setJustSent] = useState(false);
  /** Parts put off with Later, by person and sending. */
  const [putOff, setPutOff] = useState<string[]>([]);
  const [trends, setTrends] = useState<ListTrendsData | null>(null);
  const changed = useCallback(() => setRefresh((count) => count + 1), []);
  const closeSheet = useCallback(() => setPicking(null), []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab, asId]);

  useEffect(() => {
    let closed = false;
    setFailed(false);
    apiFetch('/api/home', { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        if (closed) return;
        const found = practicePeople(json, myId);
        setPeople(found);
        setPractice(startPractice(found, 'one_over'));
      })
      .catch(() => {
        if (!closed) setFailed(true);
      });
    return () => {
      closed = true;
      forgetPracticeShop();
    };
  }, [apiFetch, myId, attempt]);

  const as = people?.find((person) => person.id === asId) ?? people?.[0];
  const practiceFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      if (!practice || !as) throw new Error('Not started');
      // A year only goes up to the open month.
      const isYear = url.startsWith('/api/home/year');
      const res = await practice.fetch(as, isYear ? `${url}&until=${month}` : url, init);
      if (res.ok && init?.method === 'POST' && String(init.body).includes('"send_parts"')) {
        setJustSent(true);
      }
      return res;
    },
    [practice, as, month]
  );

  const seesHome = as !== undefined && as.role !== 'member';
  const ownTrends = tab === 'trends' && !(ofHome && seesHome);
  useEffect(() => {
    if (!ownTrends) return;
    let closed = false;
    setTrends(null);
    practiceFetch(`/api/trends?month=${month}`)
      .then((res) => res.json())
      .then((json) => {
        if (!closed) setTrends(json);
      });
    return () => {
      closed = true;
    };
  }, [ownTrends, practiceFetch, month, refresh]);

  if (!practice || !people || !as) {
    return (
      <div className="mx-auto min-h-screen max-w-lg bg-ui-50 shadow-xl pc:max-w-none">
        <header className="flex items-center justify-between bg-red-700 px-4 py-3.5 text-white">
          <h1 className="text-[15px] font-extrabold tracking-wider">PRACTICE</h1>
          <button type="button" onClick={onClose} className={`flex py-2 ${closeClass}`}>
            <X className="h-3.5 w-3.5" />
            Close
          </button>
        </header>
        <div className="py-10 text-center text-xs text-ui-500">
          {failed ? (
            <>
              <p role="alert">Could not start. Check your connection.</p>
              <button
                type="button"
                onClick={() => setAttempt((count) => count + 1)}
                className="mt-3 rounded-xl border border-ui-300 px-4 py-2 font-semibold text-ui-700"
              >
                Try Again
              </button>
            </>
          ) : (
            <p>Loading...</p>
          )}
        </div>
      </div>
    );
  }

  const start = (next: PracticeExample) => {
    forgetPracticeShop();
    setExample(next);
    setPractice(startPractice(people, next));
    setRound((count) => count + 1);
    setMonth(PRACTICE_MONTHS[1]);
    setTab('budget');
    setJustSent(false);
    setPutOff([]);
    setPicking(null);
  };
  const openMonth = (key: string) => {
    if (!PRACTICE_MONTHS.includes(key)) return;
    setMonth(key);
    setJustSent(false);
  };
  const roleName = (person: HomeMember) => {
    if (person.id === myId) return 'Admin';
    if (person.role !== 'member') return 'Manager';
    return person.looksOnly ? 'Look Only' : 'Member';
  };
  const monthAt = PRACTICE_MONTHS.indexOf(month);
  const name = (key: string) => formatMonth(key).split(' ')[0];
  const ui = { name: 'My Spending', owner: null, ...THEMES[as.color] };
  const budget = practice.budget(month, as.id);
  const entries = practice.entries(month, as.id);
  const part = practice.part(month, as.id);
  const partKey = `${as.id}:${part?.at}`;
  const showsPart = part !== null && isWaiting(part) && !justSent && !putOff.includes(partKey);
  const listLabel = as.id === myId ? 'My Spending' : `${as.name}’s Spending`;
  const payers = practicePayers(people).map((person) => person.name);
  const waiting = people.filter((person) => {
    const theirs = practice.part(month, person.id);
    return theirs !== null && isWaiting(theirs) && person.id !== as.id;
  });

  const tabs: Array<{ id: Tab; label: string; Icon: LucideIcon }> = [
    { id: 'entries', label: 'Spending', Icon: List },
    seesHome
      ? { id: 'budget', label: 'Budget', Icon: Wallet }
      : { id: 'budget', label: 'Everyone', Icon: House },
    { id: 'shop', label: 'To Buy', Icon: ShoppingBasket },
    { id: 'trends', label: 'Trends', Icon: TrendingUp },
    { id: 'report', label: 'Report', Icon: FileSpreadsheet },
  ];
  const arrow = (by: -1 | 1) => (
    <button
      type="button"
      aria-label={by < 0 ? 'Previous month' : 'Next month'}
      disabled={!PRACTICE_MONTHS[monthAt + by]}
      onClick={() => openMonth(PRACTICE_MONTHS[monthAt + by])}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg hover:bg-red-800 disabled:opacity-40"
    >
      {by < 0 ? <ChevronLeft className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
    </button>
  );
  const onPickHome = (home: boolean) => setOfHome(home);

  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col bg-ui-50 pb-24 shadow-xl pc:grid pc:max-w-none pc:grid-cols-[20rem_minmax(0,1fr)] pc:items-start pc:pb-0 pc:shadow-none">
      <header className="sticky top-0 z-20 bg-red-700 px-4 pb-3 pt-3.5 text-white shadow-md pc:flex pc:h-screen pc:flex-col pc:overflow-y-auto pc:pb-5 pc:pt-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="shrink-0 text-[15px] font-extrabold tracking-wider">PRACTICE</h1>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setPicking('person')}
              className={pillClass}
            >
              <span className="truncate leading-tight">As {as.name}</span>
              <ChevronDown className="h-3 w-3 shrink-0" />
            </button>
          </div>
          <button type="button" onClick={onClose} className={`flex py-2 pc:hidden ${closeClass}`}>
            <X className="h-3.5 w-3.5" />
            Close
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-2 pc:mt-4 pc:block">
          <div className="-ml-2 flex items-center">
            {arrow(-1)}
            <span className="text-base font-semibold" aria-live="polite">
              {formatMonth(month)}
            </span>
            {arrow(1)}
          </div>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setPicking('example')}
            className={`${pillClass} pc:mt-3`}
          >
            Example
            <ChevronDown className="h-3 w-3 shrink-0" />
          </button>
        </div>
        <nav
          aria-label="Main"
          className="mt-2.5 flex gap-0.5 rounded-xl bg-red-900 p-1 pc:mt-6 pc:flex-col pc:gap-1 pc:bg-transparent pc:p-0"
        >
          {tabs.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={tab === id ? 'page' : undefined}
              onClick={() => setTab(id)}
              className={`flex min-w-0 flex-1 items-center justify-center gap-3 whitespace-nowrap rounded-lg px-1 py-2.5 text-[13px] font-bold pc:flex-none pc:justify-start pc:px-3 pc:text-sm ${
                tab === id ? 'bg-white text-red-800 shadow' : 'text-red-100 hover:text-white'
              }`}
            >
              <Icon className="hidden h-4 w-4 shrink-0 pc:block" />
              {label}
            </button>
          ))}
        </nav>
        <button
          type="button"
          onClick={onClose}
          className={`mt-auto hidden w-full py-3 pc:flex ${closeClass}`}
        >
          <X className="h-3.5 w-3.5" />
          Close Practice
        </button>
      </header>

      <div className="flex min-w-0 flex-1 flex-col pc:pb-10">
        <p className="bg-red-50 px-4 py-2 text-center text-xs text-red-800 dark:bg-red-950 dark:text-red-200">
          Made-up figures. Nothing here is saved or sent.
        </p>
        <div className="flex flex-1 flex-col pc:mx-auto pc:w-full pc:max-w-6xl pc:px-4 2xl:pc:max-w-[96rem]">
          {justSent && waiting.length > 0 && (
            <p
              role="status"
              className="mx-3 mt-3 rounded-lg border border-ui-200 bg-ui-0 px-3 py-2 text-xs text-ui-700"
            >
              Sent, in practice only. Change As {as.name} at the top to{' '}
              {waiting.map((person) => person.name).join(' or ')} to see the card they would get.
            </p>
          )}
          <React.Fragment key={`${round}:${as.id}`}>
            {tab === 'entries' && (
              <PracticeEntries
                key={month}
                name={as.name}
                color={as.color}
                monthName={name(month)}
                entries={entries}
                budget={budget}
                wide={wide}
                canAdd={!as.looksOnly}
                envKey={practice.envKey(as.id)}
                apiFetch={practiceFetch}
                formatDay={formatDay}
                onAdd={(items, amount) => {
                  practice.addEntry(month, as.id, items, amount);
                  changed();
                }}
                onRemove={(id) => {
                  practice.removeEntry(id);
                  changed();
                }}
                onOpenToBuy={() => setTab('shop')}
              />
            )}
            {tab === 'budget' &&
              (seesHome ? (
                <HomeDashboard
                  monthKey={month}
                  monthLabel={formatMonth(month)}
                  lists={[]}
                  refreshCount={refresh}
                  apiFetch={practiceFetch}
                  onOpen={() => {}}
                  canEdit
                  formatMonth={formatMonth}
                  onOpenMonth={openMonth}
                  onChanged={() => {}}
                  renderBills={(leftForBills) => (
                    <HomeBills
                      key={month}
                      monthKey={month}
                      today={`${month}-01`}
                      refreshCount={refresh}
                      leftForBills={leftForBills}
                      apiFetch={practiceFetch}
                      onChanged={changed}
                    />
                  )}
                />
              ) : (
                <main className="flex-1 px-3 pt-3 pc:w-full pc:max-w-3xl">
                  <HomeList monthKey={month} refreshCount={refresh} apiFetch={practiceFetch} />
                </main>
              ))}
            {tab === 'shop' && (
              <ShoppingList
                envKey={practice.envKey(as.id)}
                ui={{ ...ui, ...SHOP_COLORS }}
                suggestions={SUGGESTIONS}
                canAdd={!as.looksOnly}
                apiFetch={practiceFetch}
                onCheckout={async (items, amount) => {
                  practice.addEntry(month, as.id, items, amount);
                  changed();
                  return null;
                }}
              />
            )}
            {tab === 'trends' && (
              <main className="flex-1 space-y-3 px-3 pt-3">
                {seesHome && (
                  <Choice
                    label="Trends of"
                    options={[
                      ['home', HOME_NAME],
                      ['list', listLabel],
                    ]}
                    value={ofHome ? 'home' : 'list'}
                    onPick={(value) => onPickHome(value === 'home')}
                  />
                )}
                {ownTrends ? (
                  <ListTrends
                    data={trends}
                    failed={false}
                    own
                    barColor={ui.bar}
                    wide={wide}
                    formatMonth={formatMonth}
                    formatDate={formatDate}
                    onOpenMonth={(key) => {
                      openMonth(key);
                      setTab('entries');
                    }}
                  />
                ) : (
                  <HomeTrends
                    month={month}
                    refreshCount={refresh}
                    wide={wide}
                    apiFetch={practiceFetch}
                    formatMonth={formatMonth}
                    onOpenMonth={(key) => {
                      openMonth(key);
                      setTab('budget');
                    }}
                  />
                )}
              </main>
            )}
            {tab === 'report' && (
              <ReportTab
                practice
                home={ofHome}
                onPickHome={onPickHome}
                seesHome={seesHome}
                seesBills={seesHome}
                listName={as.name}
                listLabel={listLabel}
                envKey={practice.envKey(as.id)}
                monthKey={month}
                currentMonth={month}
                entries={entries.map((entry) => ({
                  ...entry,
                  month_key: entry.month,
                  entry_date: entry.date,
                }))}
                budget={budget}
                forGroceries
                refreshCount={refresh}
                apiFetch={practiceFetch}
                formatMonth={formatMonth}
                formatDate={formatDate}
                themeKey={themeKey}
                onSelectTheme={() => {}}
                ui={ui}
                onError={() => {}}
              />
            )}
          </React.Fragment>
        </div>
      </div>

      {picking === 'person' && (
        <Sheet title="Practice As" onClose={closeSheet}>
          <ul className="mt-2 divide-y divide-ui-100">
            {people.map((person) => (
              <li key={person.id}>
                <button
                  type="button"
                  aria-pressed={person.id === as.id}
                  onClick={() => {
                    setAsId(person.id);
                    setJustSent(false);
                    setPicking(null);
                  }}
                  className="flex min-h-12 w-full items-center justify-between gap-3 text-left"
                >
                  <span className="min-w-0">
                    <span
                      className={`inline-block max-w-full truncate rounded-full px-2.5 py-0.5 text-[13px] font-semibold ${NAME_PILLS[person.color]}`}
                    >
                      {person.name}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-xs font-semibold text-ui-600">
                    {roleName(person)}
                    {person.id === as.id && (
                      <Check className="h-4 w-4 text-red-700 dark:text-red-300" strokeWidth={3} />
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ui-500">
            You see only what that person can see. Roles are the ones set in Home Settings.
          </p>
        </Sheet>
      )}
      {picking === 'example' && (
        <Sheet title={`How Did ${name(PRACTICE_MONTHS[0])} Go?`} onClose={closeSheet}>
          <ul className="mt-2 divide-y divide-ui-100">
            {EXAMPLES.map((key) => (
              <li key={key}>
                <button
                  type="button"
                  aria-pressed={key === example}
                  onClick={() => start(key)}
                  className="flex w-full items-center justify-between gap-3 py-2.5 text-left"
                >
                  <span>
                    <span className="block text-sm font-bold text-ui-900">
                      {PRACTICE_EXAMPLES[key].name}
                    </span>
                    <span className="block text-xs text-ui-500">
                      {PRACTICE_EXAMPLES[key].note(payers)}
                    </span>
                  </span>
                  {key === example && (
                    <Check className="h-4 w-4 text-red-700 dark:text-red-300" strokeWidth={3} />
                  )}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => start(example)}
            className="mt-3 h-11 w-full rounded-xl border border-red-700 text-sm font-bold text-red-700 dark:border-red-400 dark:text-red-300"
          >
            Start Again
          </button>
        </Sheet>
      )}
      {showsPart && part && picking === null && (
        <MyPartCard
          key={partKey}
          mine={part}
          ui={ui}
          formatMonth={formatMonth}
          onAnswer={async () => {
            practice.answerPart(month, as.id);
            changed();
            return null;
          }}
          onClose={() => setPutOff((keys) => [...keys, partKey])}
        />
      )}
    </div>
  );
}
