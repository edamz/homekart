import { inHome, monthFor, resolvePlan, type HomePlan } from '@/lib/home-rules';
import { changeMonth, homeBudgetStart, readMonths } from '@/lib/month-store';
import type { Person } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

const PLAN_PREFIX = 'home:plan:';

const readPlans = async () =>
  (await readMonths<HomePlan>(PLAN_PREFIX)).filter((plan) => plan.month >= homeBudgetStart());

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

/** What someone may spend in a month, and whether the home plan decides it now. */
export async function readBudget(
  envKey: EnvKey,
  month: string,
  currentMonth: string,
  people: Person[]
): Promise<{ amount: number; managed: boolean }> {
  const person = people.find((other) => other.id === envKey);
  const plans = person && inHome(person) ? await readPlans() : [];
  const plan = monthFor(plans, month);
  const amount = plan
    ? (plan.value.gives[envKey] ?? 0)
    : ((await readOwnBudgets([envKey]))[envKey] ?? 0);
  return { amount, managed: monthFor(plans, currentMonth) !== null };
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
    change
  );
}
