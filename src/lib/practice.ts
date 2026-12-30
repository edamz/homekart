import { sum } from '@/lib/money';
import { findHolder } from '@/lib/home-money';
import {
  partFor,
  partOwed,
  samePart,
  type MyPart,
  type PartStates,
  type SentPart,
} from '@/lib/home-part';
import {
  billChange,
  billsFor,
  homeChange,
  homeData,
  lastMonthFrom,
  monthBefore,
  monthResult,
  resolveBills,
  resolvePlan,
  settleHow,
  yearTotals,
  type BillsMonth,
  type HomeMember,
  type HomePlan,
  type StoredMonth,
} from '@/lib/home-rules';
import { homeTrends, trendMonths } from '@/lib/home-trends';
import { capitalizeItems } from '@/lib/item-name';
import { listTrends } from '@/lib/list-trends';
import type { Bill, EnvKey, HomeData, HomeListItem } from '@/lib/people-types';
import { PRACTICE_SHOP } from '@/lib/shop-storage';
import { practiceShopping } from '@/lib/practice-shopping';
import { monthsUpTo } from '@/lib/trends';

/** The months to practise with. The first one is already over. */
export const PRACTICE_MONTHS = ['2027-01', '2027-02', '2027-03'];
const [START] = PRACTICE_MONTHS;
const KEEPS = 3000;

/** How the first month went. The numbers are what each contributor bought, in turn. */
export const PRACTICE_EXAMPLES = {
  one_over: {
    name: 'One Spent Over',
    note: (names: string[]) => `${names[1] ?? names[0]} spent 450 more than the 3,000`,
    bought: [2200, 3450],
    electricity: 800,
  },
  both_under: {
    name: 'Bills Over',
    note: () => 'Electricity came to 2,300',
    bought: [2500, 2800],
    electricity: 2300,
  },
  short: {
    name: 'Money Is Short',
    note: () => '800 short after bills',
    bought: [3000, 3200],
    electricity: 2600,
  },
} as const;
export type PracticeExample = keyof typeof PRACTICE_EXAMPLES;

/**
 * Who is in the real home budget and what they may do there. Whoever pays the bills
 * is its manager. Others who manage it contribute too, so here they are like the admin.
 */
export function practicePeople({ people, holder, roles }: HomeData, admin: EnvKey): HomeMember[] {
  return people
    .filter((person) => person.active)
    .map(({ id, name, color }) => ({
      id,
      name,
      color,
      role:
        id === holder ? 'manager' : id === admin || roles?.[id] === 'manager' ? 'admin' : 'member',
      looksOnly: roles?.[id] === 'viewer',
      active: true,
    }));
}

/** Everyone in it who contributes. Whoever holds the money doesn't. */
export function practicePayers(people: HomeMember[]): HomeMember[] {
  const others = people.filter((person) => person.role !== 'manager');
  return others.length > 0 ? others : people;
}

export interface PracticeEntry {
  id: string;
  month: string;
  person: EnvKey;
  items: string;
  amount: number;
  date: string;
}

export interface Practice {
  /** Stands in for the server, for the same screens. It never sends anything. */
  fetch: (as: HomeMember, url: string, init?: RequestInit) => Promise<Response>;
  /** What someone's lists go by here, unlike any real one. */
  envKey: (id: EnvKey) => string;
  /** Someone's own entries of a month, the newest first. */
  entries: (month: string, id: EnvKey) => PracticeEntry[];
  addEntry: (month: string, id: EnvKey, items: string, amount: number) => void;
  removeEntry: (id: string) => void;
  /** What someone keeps for groceries. */
  budget: (month: string, id: EnvKey) => number;
  /** Someone's own part of a month, once it was sent to them. */
  part: (month: string, id: EnvKey) => MyPart | null;
  /** They say they sent it, or have seen it. */
  answerPart: (month: string, id: EnvKey) => void;
}

/** What the made-up entries of the first month are for, and how much of the total. */
const BOUGHT: Array<[day: string, items: string, share: number]> = [
  ['03', 'Rice 5kg', 0.1],
  ['06', 'Fish', 0.2],
  ['11', 'Eggs, chicken', 0.25],
  ['17', 'Milk, eggs', 0.15],
  ['24', 'Vegetables', 0.12],
];

/** A made-up home budget, kept in memory only and gone once practice mode closes. */
export function startPractice(people: HomeMember[], example: PracticeExample): Practice {
  const { bought: amounts, electricity } = PRACTICE_EXAMPLES[example];
  const payers = practicePayers(people);
  const holder = findHolder(people);
  const shopId = `${PRACTICE_SHOP}${crypto.randomUUID()}`;
  const shopping = practiceShopping(people);
  const contributions = payers.map((_, index) => Math.max(4000, 6000 - index * 1000));

  const plans: StoredMonth<HomePlan>[] = [
    {
      month: START,
      value: {
        estimate: contributions.reduce((sum, amount) => sum + amount, 0),
        shares: people.map((person) => ({
          id: person.id,
          name: person.name,
          amount: contributions[payers.indexOf(person)] ?? 0,
          paid: payers.includes(person),
        })),
        gives: Object.fromEntries(payers.map(({ id }) => [id, KEEPS])),
      },
    },
  ];
  const bill = (name: string, due_day: number, amount: number, paid = amount): Bill => ({
    id: name.toLowerCase(),
    name,
    amount,
    due_day,
    paid: {
      amount: paid,
      by: holder?.name ?? '',
      on: `${START}-${String(due_day).padStart(2, '0')}`,
    },
  });
  const bills: StoredMonth<BillsMonth>[] = [
    {
      month: START,
      value: {
        bills: [
          bill('Rent', 5, 2500),
          bill('Electricity', 12, 800, electricity),
          bill('Internet', 20, 500),
        ],
      },
    },
  ];
  let entries: PracticeEntry[] = [];
  const addEntry = (month: string, person: EnvKey, items: string, amount: number, date: string) => {
    entries = [{ id: crypto.randomUUID(), month, person, items, amount, date }, ...entries];
  };
  payers.forEach(({ id }, index) => {
    const total = amounts[index] ?? KEEPS;
    const parts = BOUGHT.map(([, , share]) => Math.round((total * share) / 10) * 10);
    BOUGHT.forEach(([day, items], at) => addEntry(START, id, items, parts[at], `${START}-${day}`));
    addEntry(START, id, 'Chicken, cooking oil', total - sum(parts), `${START}-28`);
  });
  const spentIn = (month: string): Record<EnvKey, number> =>
    Object.fromEntries(
      people.map(({ id }) => [
        id,
        sum(
          entries
            .filter((entry) => entry.month === month && entry.person === id)
            .map((entry) => entry.amount)
        ),
      ])
    );
  /** What each person was last told of their own part, by month. */
  const sentParts: Record<string, Record<EnvKey, SentPart>> = {};

  const store = <T>(stored: StoredMonth<T>[], month: string, value: T) => {
    const others = stored.filter((other) => other.month !== month);
    stored.splice(0, stored.length, ...others, { month, value });
    stored.sort((a, b) => a.month.localeCompare(b.month));
  };
  const planFor = (month: string) => resolvePlan(plans, month, START, people, {});
  // Practice always takes place on the 1st of the open month, so those before it are over.
  const lastMonth = (month: string) => {
    const last = monthBefore(month);
    if (last < START) return null;
    const result = monthResult(planFor(last), resolveBills(bills, last), spentIn(last), people);
    return lastMonthFrom(last, false, result);
  };

  const partsIn = (month: string) =>
    people.flatMap((person) => {
      const part = partFor(planFor(month), person.id, holder?.id ?? null);
      return part ? [{ person, part }] : [];
    });
  const partStates = (month: string): PartStates =>
    Object.fromEntries(
      partsIn(month).map(({ person, part }) => {
        const last = sentParts[month]?.[person.id];
        const state = !last ? 'new' : samePart(last.part, part) ? 'sent' : 'changed';
        return [person.id, { state, answer: last?.answer ?? null }];
      })
    );
  const sendParts = (month: string) => {
    if (planFor(month).from !== month) return { error: 'Save the budget first, then send it.' };
    const at = new Date().toISOString();
    const last = sentParts[month] ?? {};
    sentParts[month] = Object.fromEntries(
      partsIn(month).map(({ person, part }) => {
        const old = last[person.id];
        return [person.id, old && samePart(old.part, part) ? old : { part, at }];
      })
    );
    return { ok: true };
  };
  const monthRow = (month: string) => ({
    month,
    plan: planFor(month),
    bills: resolveBills(bills, month),
    spent: spentIn(month),
  });
  const homeList = (month: string, withBills: boolean) => ({
    month,
    since: `${START}-01`,
    people: people.map(({ id, name, color }) => ({ id, name, color })),
    items: [
      ...entries
        .filter((entry) => entry.month === month)
        .map(({ id, person, items, amount, date }) => ({ id, person, items, amount, date })),
      ...resolveBills(bills, month).flatMap((bill): HomeListItem[] =>
        withBills && bill.paid
          ? [
              {
                id: bill.id,
                person: null,
                items: bill.name,
                amount: bill.paid.amount,
                date: bill.paid.on,
                paid_by: bill.paid.by,
              },
            ]
          : []
      ),
    ].sort((a, b) => b.date.localeCompare(a.date)),
  });

  const answer = (as: HomeMember, url: string, init?: RequestInit): unknown => {
    const { pathname, searchParams } = new URL(url, 'http://practice');
    if (pathname.startsWith('/api/shopping')) {
      return shopping(as, pathname, init, `${shopId}:${as.id}`);
    }
    if (pathname === '/api/usual') return { usual: [] };
    const body = init?.method === 'POST' ? JSON.parse(String(init.body)) : null;
    const month: string = body?.month ?? searchParams.get('month') ?? '';
    const newId = crypto.randomUUID();

    if (pathname === '/api/home' && !body) {
      return {
        parts: partStates(month),
        ...homeData({
          month,
          start: START,
          today: `${month}-01`,
          people,
          spent: new Map(
            Object.entries(spentIn(month))
              .filter(([, total]) => total > 0)
              .map(([id, total]) => [id, { total, count: 1 }])
          ),
          plan: planFor(month),
          bills: resolveBills(bills, month),
          last: lastMonth(month),
        }),
      };
    }
    if (pathname === '/api/home' && body.action === 'send_parts') return sendParts(month);
    if (pathname === '/api/home') {
      const last = settleHow(body) ? lastMonth(month) : null;
      const checked = homeChange(body, people, last, newId);
      if ('error' in checked) return checked;
      const { from: _, ...plan } = planFor(month);
      const next = checked.change(plan);
      if (typeof next === 'string') return { error: next };
      store(plans, month, next);
      return { ok: true };
    }
    if (pathname === '/api/bills' && !body) {
      const { bills: shown, unpaidBefore, past } = billsFor(bills, month, START);
      return { month, access: 'manage', bills: shown, unpaid_before: unpaidBefore, past };
    }
    if (pathname === '/api/bills') {
      const checked = billChange(body, as.name, `${month}-01`, newId);
      if ('error' in checked) return checked;
      const next = checked.change(resolveBills(bills, month));
      if (typeof next === 'string') return { error: next };
      store(bills, month, { bills: next });
      return { ok: true, id: newId };
    }
    if (pathname === '/api/home/trends') {
      return homeTrends({
        month,
        // As if the open month is almost over.
        today: `${month}-28`,
        start: START,
        people,
        months: trendMonths(month, month, START).map(monthRow),
        bills,
      });
    }
    if (pathname === '/api/trends') {
      return listTrends({
        envKey: as.id,
        month,
        today: `${month}-28`,
        homeStarted: true,
        entries: entries
          .filter((entry) => entry.person === as.id && entry.month <= month)
          .map((entry) => ({ ...entry, month_key: entry.month })),
        budgets: monthsUpTo(month).map((key) =>
          key < START ? 0 : (planFor(key).gives[as.id] ?? 0)
        ),
      });
    }
    if (pathname === '/api/home/list') return homeList(month, as.role !== 'member');
    if (pathname === '/api/home/year') {
      // Up to the open month, which the address asks for as well.
      const upTo = searchParams.get('until') ?? PRACTICE_MONTHS[PRACTICE_MONTHS.length - 1];
      const months = PRACTICE_MONTHS.filter((key) => key <= upTo).map(monthRow);
      return {
        year: START.slice(0, 4),
        current: upTo,
        starts: START,
        ...yearTotals(months, people),
      };
    }
    if (pathname === '/api/entries') {
      return {
        entries: entries
          .filter((entry) => entry.person === as.id)
          .map(({ id, month: key, items, amount, date }) => ({
            id,
            month_key: key,
            items,
            amount,
            entry_date: date,
          })),
      };
    }
    return { error: 'That is not part of practice mode.' };
  };

  const result: Practice = {
    fetch: async (as, url, init) => {
      // A copy, like an answer from the server, so screens can't change what is kept here.
      const json = JSON.stringify(answer(as, url, init));
      return new Response(json, { status: 'error' in JSON.parse(json) ? 400 : 200 });
    },
    envKey: (id) => `${shopId}:${id}`,
    entries: (month, id) =>
      entries
        .filter((entry) => entry.month === month && entry.person === id)
        .sort((a, b) => b.date.localeCompare(a.date)),
    addEntry: (month, id, items, amount) =>
      addEntry(month, id, capitalizeItems(items), amount, `${month}-01`),
    removeEntry: (id) => {
      entries = entries.filter((entry) => entry.id !== id);
    },
    budget: (month, id) => planFor(month).gives[id] ?? 0,
    part: (month, id) => {
      const mine = sentParts[month]?.[id];
      if (!mine) return null;
      const plan = planFor(month);
      const received = plan.shares.find((share) => share.id === id)?.paid === true;
      const moved = plan.carry?.moves.find((move) => move.id === id)?.done === true;
      return {
        ...mine,
        month,
        holder: holder?.name ?? 'Home',
        owed: partOwed(mine.part, received, moved),
        started: received || moved,
      };
    },
    answerPart: (month, id) => {
      const mine = sentParts[month]?.[id];
      if (!mine || mine.answer) return;
      const total = result.part(month, id)?.owed ?? 0;
      mine.answer = { kind: total > 0 ? 'sent' : 'seen', total, on: `${month}-01` };
    },
  };
  return result;
}
