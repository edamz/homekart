import type { Person } from '@/lib/people';
import type { EnvKey, HomeShare } from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

// One homekart_settings row for each month the manager changed. Months in
// between use the latest one before them, so past months keep their amounts.
const PLAN_PREFIX = 'home:plan:';

export interface HomePlan {
  shares: HomeShare[];
  /** What each person may spend that month. */
  gives: Record<EnvKey, number>;
}

interface StoredPlan extends HomePlan {
  month: string;
}

export const inHome = (person: Person) => person.role !== 'separate';

async function readPlans(): Promise<StoredPlan[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('key, value')
    .like('key', `${PLAN_PREFIX}%`);
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((row) => ({ ...JSON.parse(row.value), month: row.key.slice(PLAN_PREFIX.length) }))
    .sort((a, b) => a.month.localeCompare(b.month));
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

function planFor(plans: StoredPlan[], month: string): StoredPlan | null {
  return plans.filter((plan) => plan.month <= month).at(-1) ?? null;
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
  const plan = planFor(plans, month);
  const amount = plan ? (plan.gives[envKey] ?? 0) : ((await readOwnBudgets([envKey]))[envKey] ?? 0);
  return { amount, managed: planFor(plans, currentMonth) !== null };
}

/** The plan for a month. Until the first change it suggests what people have now. */
function resolvePlan(
  plans: StoredPlan[],
  month: string,
  people: Person[],
  ownBudgets: Record<EnvKey, number>
): HomePlan & { from: string | null } {
  const plan = planFor(plans, month);
  if (plan?.month === month) return { shares: plan.shares, gives: plan.gives, from: month };
  if (plan) {
    return {
      // Nobody has paid for a new month yet.
      shares: plan.shares.map((share) => ({ ...share, paid: false })),
      gives: plan.gives,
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

/**
 * Changes one month's plan without undoing a change made on another phone at the
 * same moment. `change` returns an error message to stop.
 */
export async function changePlan(
  month: string,
  people: Person[],
  change: (plan: HomePlan) => HomePlan | string
): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const key = PLAN_PREFIX + month;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data, error } = await supabase
      .from('homekart_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (error) throw new Error(error.message);

    const current: HomePlan = data ? JSON.parse(data.value) : await readPlan(month, people);
    const next = change({ shares: current.shares, gives: current.gives });
    if (typeof next === 'string') return next;
    const value = JSON.stringify(next);
    const updated_at = new Date().toISOString();

    if (!data) {
      const { error: insertError } = await supabase
        .from('homekart_settings')
        .insert({ key, value, updated_at });
      if (!insertError) return null;
      continue; // Another phone may have just made this month's row.
    }
    const { data: updated, error: updateError } = await supabase
      .from('homekart_settings')
      .update({ value, updated_at })
      .eq('key', key)
      .eq('value', data.value)
      .select('key');
    if (updateError) throw new Error(updateError.message);
    if ((updated ?? []).length > 0) return null;
  }
  throw new Error('The plan kept changing');
}
