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
  totalPaid,
  yearMonth,
  type BillsMonth,
  type HomeMember,
  type HomePlan,
  type StoredMonth,
} from '@/lib/home-rules';
import type { Bill, EnvKey, HomeData } from '@/lib/people-types';

/** The months to practise with. The first one is already over. */
export const PRACTICE_MONTHS = ['2027-01', '2027-02', '2027-03'];
const [START] = PRACTICE_MONTHS;
const KEEPS = 3000;

/** How the first month went. The numbers are what each contributor bought, in turn. */
export const PRACTICE_EXAMPLES = {
  one_over: { name: 'One Spent Over', bought: [2200, 3450], electricity: 800 },
  both_under: { name: 'Bills Over', bought: [2500, 2800], electricity: 2300 },
  short: { name: 'Money Is Short', bought: [3000, 3200], electricity: 2600 },
} as const;
export type PracticeExample = keyof typeof PRACTICE_EXAMPLES;

/** Who is in the real home budget, with whoever pays the bills as its manager. */
export function practicePeople({ people, holder }: HomeData): HomeMember[] {
  return people
    .filter((person) => person.active)
    .map(({ id, name, color }) => ({
      id,
      name,
      color,
      role: id === holder ? 'manager' : 'member',
      active: true,
    }));
}

export interface Practice {
  /** Stands in for the server, for the same screens. It never sends anything. */
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  bought: (month: string, id: EnvKey) => number;
  setBought: (month: string, id: EnvKey, amount: number) => void;
}

/** A made-up home budget, kept in memory only and gone once practice mode closes. */
export function startPractice(
  people: HomeMember[],
  /** Who is practising, so paid bills show their name. */
  who: string,
  example: PracticeExample
): Practice {
  const { bought: amounts, electricity } = PRACTICE_EXAMPLES[example];
  const others = people.filter((person) => person.role !== 'manager');
  const payers = others.length > 0 ? others : people;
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
    paid: { amount: paid, by: who, on: `${START}-${String(due_day).padStart(2, '0')}` },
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
  const spent: Record<string, Record<EnvKey, number>> = {
    [START]: Object.fromEntries(payers.map(({ id }, index) => [id, amounts[index] ?? KEEPS])),
  };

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
    const result = monthResult(planFor(last), resolveBills(bills, last), spent[last] ?? {}, people);
    return lastMonthFrom(last, false, result);
  };

  const answer = (url: string, init?: RequestInit): unknown => {
    const { pathname, searchParams } = new URL(url, 'http://practice');
    const body = init?.method === 'POST' ? JSON.parse(String(init.body)) : null;
    const month: string = body?.month ?? searchParams.get('month') ?? '';
    const newId = crypto.randomUUID();

    if (pathname === '/api/home' && !body) {
      return homeData({
        month,
        start: START,
        today: `${month}-01`,
        people,
        spent: new Map(
          Object.entries(spent[month] ?? {})
            .filter(([, total]) => total > 0)
            .map(([id, total]) => [id, { total, count: 1 }])
        ),
        plan: planFor(month),
        bills: resolveBills(bills, month),
        last: lastMonth(month),
      });
    }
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
      const checked = billChange(body, who, `${month}-01`, newId);
      if ('error' in checked) return checked;
      const next = checked.change(resolveBills(bills, month));
      if (typeof next === 'string') return { error: next };
      store(bills, month, { bills: next });
      return { ok: true, id: newId };
    }
    if (pathname === '/api/home/year') {
      const current = searchParams.get('current') ?? START;
      return {
        year: START.slice(0, 4),
        current,
        starts: START,
        months: PRACTICE_MONTHS.filter((key) => key <= current).map((key) =>
          yearMonth(
            key,
            planFor(key),
            Object.values(spent[key] ?? {}).reduce((sum, amount) => sum + amount, 0),
            totalPaid(resolveBills(bills, key))
          )
        ),
      };
    }
    return { error: 'That is not part of practice mode.' };
  };

  return {
    fetch: async (url, init) => {
      // A copy, like an answer from the server, so screens can't change what is kept here.
      const json = JSON.stringify(answer(url, init));
      return new Response(json, { status: 'error' in JSON.parse(json) ? 400 : 200 });
    },
    bought: (month, id) => spent[month]?.[id] ?? 0,
    setBought: (month, id, amount) => {
      spent[month] = { ...spent[month], [id]: amount };
    },
  };
}
