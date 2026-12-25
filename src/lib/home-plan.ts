import { changeMonth, monthFor, readMonths, type StoredMonth } from '@/lib/month-store';
import type { Person } from '@/lib/people';
import type { Carry, EnvKey, HomeShare } from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

const PLAN_PREFIX = 'home:plan:';

export interface HomePlan {
  shares: HomeShare[];
  /** What each person may spend that month. */
  gives: Record<EnvKey, number>;
  /** Only for that month. A new month starts without it. */
  carry?: Carry;
}

export const inHome = (person: Person) => person.role !== 'separate';

const readPlans = () => readMonths<HomePlan>(PLAN_PREFIX);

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
  const amount = plan ? (plan.value.gives[envKey] ?? 0) : ((await readOwnBudgets([envKey]))[envKey] ?? 0);
  return { amount, managed: monthFor(plans, currentMonth) !== null };
}

/** The plan for a month. Until the first change it suggests what people have now. */
function resolvePlan(
  plans: StoredMonth<HomePlan>[],
  month: string,
  people: Person[],
  ownBudgets: Record<EnvKey, number>
): HomePlan & { from: string | null } {
  const plan = monthFor(plans, month);
  if (plan?.month === month) return { ...plan.value, from: month };
  if (plan) {
    return {
      // Nobody has paid for a new month yet.
      shares: plan.value.shares.map((share) => ({ ...share, paid: false })),
      gives: plan.value.gives,
      from: plan.month,
    };
  }
  const home = people.filter((person) => inHome(person) && person.active);
  return {
    shares: home.map(({ id, name }) => ({ id, name, amount: 0, paid: false })),
    gives: Object.fromEntries(home.map(({ id }) => [id, ownBudgets[id] ?? 0])),
    from: null,
  };
}

export async function readPlan(month: string, people: Person[]) {
  const [plans, ownBudgets] = await Promise.all([
    readPlans(),
    readOwnBudgets(people.map((person) => person.id)),
  ]);
  return resolvePlan(plans, month, people, ownBudgets);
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
      const { shares, gives } = await readPlan(month, people);
      return { shares, gives };
    },
    change
  );
}
