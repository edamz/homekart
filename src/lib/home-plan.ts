import { inHome, monthFor, resolvePlan, type HomePlan } from '@/lib/home-rules';
import { changeMonth, clearMonth, homeBudgetStart, readMonths } from '@/lib/month-store';
import { planWithNames } from '@/lib/names-now';
import { readPeople, type Person } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

const PLAN_PREFIX = 'home:plan:';

async function readPlans() {
  const [plans, people] = await Promise.all([readMonths<HomePlan>(PLAN_PREFIX), readPeople()]);
  return plans
    .filter((plan) => plan.month >= homeBudgetStart())
    .map(({ month, value }) => ({ month, value: planWithNames(value, people) }));
}

async function readOwnBudgets(ids: EnvKey[]): Promise<Record<EnvKey, number>> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('key, value')
    .in(
      'key',
      ids.map((id) => `${id}:monthly_budget`)
    );
  if (error) throw new Error(error.message);
  return Object.fromEntries(
    (data ?? []).map((row) => [row.key.split(':')[0], Number(row.value) || 0])
  );
}

/**
 * What someone may spend in a month. From the start of the home budget, only its
 * plan decides that for the people in it.
 */
export async function readBudget(
  envKey: EnvKey,
  month: string,
  currentMonth: string,
  people: Person[]
): Promise<{
  amount: number;
  /** They can't set their own any more. */
  managed: boolean;
  /** The home budget for that month hasn't been set yet. */
  waiting: boolean;
}> {
  const start = homeBudgetStart();
  const person = people.find((other) => other.id === envKey);
  const isHome = person !== undefined && inHome(person);
  const managed = isHome && currentMonth >= start;
  if (!isHome || month < start) {
    return { amount: (await readOwnBudgets([envKey]))[envKey] ?? 0, managed, waiting: false };
  }
  const plan = monthFor(await readPlans(), month);
  return { amount: plan?.value.gives[envKey] ?? 0, managed, waiting: plan === null };
}

/** What someone may spend in each of these months, or 0 where nothing is set. */
export async function readBudgetsFor(
  envKey: EnvKey,
  months: string[],
  people: Person[]
): Promise<number[]> {
  const person = people.find((other) => other.id === envKey);
  const isHome = person !== undefined && inHome(person);
  const [own, plans] = await Promise.all([readOwnBudgets([envKey]), isHome ? readPlans() : []]);
  return months.map((month) =>
    isHome && month >= homeBudgetStart()
      ? (monthFor(plans, month)?.value.gives[envKey] ?? 0)
      : (own[envKey] ?? 0)
  );
}

export async function readPlan(month: string, people: Person[]) {
  const [plans, ownBudgets] = await Promise.all([
    readPlans(),
    readOwnBudgets(people.map((person) => person.id)),
  ]);
  return resolvePlan(plans, month, homeBudgetStart(), people, ownBudgets);
}

/** The plans for several months, in the same order. */
export async function readPlansFor(months: string[], people: Person[]) {
  const plans = await readPlans();
  return months.map((month) => resolvePlan(plans, month, homeBudgetStart(), people, {}));
}

/**
 * Takes someone out of the plans from a month on. Gives the first month that has
 * an amount for them instead, as taking that out would change everyone's figures.
 */
export async function leavePlans(id: EnvKey, from: string): Promise<string | null> {
  const plans = await readPlans();
  const now = monthFor(plans, from);
  const next = [...(now ? [now] : []), ...plans.filter((plan) => plan.month > from)];
  const shareIn = (plan: HomePlan) => plan.shares.find((share) => share.id === id);
  const counts = (plan: HomePlan) => {
    const share = shareIn(plan);
    return Boolean(share?.amount || share?.extra || plan.gives[id]);
  };
  const busy = next.find(({ value }) => counts(value));
  if (busy) return busy.month > from ? busy.month : from;
  for (const { month, value } of next) {
    if (!shareIn(value) && !(id in value.gives)) continue;
    await changePlan(month, [], (plan) => {
      if (counts(plan)) return plan;
      const { [id]: _, ...gives } = plan.gives;
      return { ...plan, gives, shares: plan.shares.filter((share) => share.id !== id) };
    });
  }
  return null;
}

/** Puts a month back to how it was before anyone set it: like the one before, or empty. */
export const clearPlan = (month: string) => clearMonth(PLAN_PREFIX, month);

export function changePlan(
  month: string,
  people: Person[],
  change: (plan: HomePlan) => HomePlan | string
): Promise<string | null> {
  return changeMonth<HomePlan>(
    PLAN_PREFIX,
    month,
    async () => {
      const { from: _, ...plan } = await readPlan(month, people);
      return plan;
    },
    async (plan) => change(planWithNames(plan, await readPeople()))
  );
}
