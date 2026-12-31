import { alertIfNearBudget, claimValue } from '@/lib/budget';
import { byCategory, limitOf, type Category } from '@/lib/categories';
import { readBudgetCategories, readTypes } from '@/lib/category-store';
import { saveToInbox, type Note } from '@/lib/inbox-store';
import { figure, round } from '@/lib/money';
import { spendLevel } from '@/lib/pacing';
import { findBudget, peopleOf, readPeople } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';
import { notifyEnv, notifyTrip } from '@/lib/push';
import { fetchAllRows, getMaldivesMonthKey, getSupabaseAdmin } from '@/lib/supabase';
import type { Trip } from '@/lib/trip-types';
import { limitKey, readRecorded } from '@/lib/trips';

/** What people were last told of each category: 1 from 80%, 2 over its limit. */
interface Told {
  /** The month, or '' for a short-term budget, which has one limit for all of it. */
  month: string;
  levels: Record<string, number>;
}
type Spent = Array<{ id: string; amount: number; type?: string | null }>;

const TRIES = 3;

async function readTold(key: string): Promise<{ raw: string | null; told: Told | null }> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { raw: null, told: null };
  try {
    return { raw: data.value, told: JSON.parse(data.value) };
  } catch {
    return { raw: data.value, told: null };
  }
}

/** Where each category with a limit stands. */
function standing(items: Spent, categories: Category[]) {
  return byCategory(items, categories).flatMap(({ category, amount }) => {
    const limit = category && limitOf(category);
    return limit
      ? [{ id: category.id, name: category.name, amount, limit, level: spendLevel(amount, limit) }]
      : [];
  });
}

/** What to tell people now. Nobody else gets the same ones to send. */
async function claimNews(key: string, month: string, now: ReturnType<typeof standing>) {
  for (let i = 0; i < TRIES; i++) {
    const { raw, told } = await readTold(key);
    const before = told?.month === month ? told.levels : {};
    const news = now.filter(({ id, level }) => level > (before[id] ?? 0));
    if (news.length === 0) return [];
    const levels = { ...before, ...Object.fromEntries(news.map(({ id, level }) => [id, level])) };
    // Someone else's item may have been saved at the same moment.
    if (await claimValue(key, JSON.stringify({ month, levels }), (value) => value === raw)) {
      return news;
    }
  }
  return [];
}

const messageFor = (
  budget: string,
  { name, amount, limit, level }: ReturnType<typeof standing>[number]
) => {
  const gap = figure(Math.abs(round(limit - amount)));
  return {
    title: `${name} is ${level === 2 ? 'over' : 'close to'} its limit`,
    body: `${budget}: ${figure(amount)} of ${figure(limit)} spent, ${gap} ${level === 2 ? 'over' : 'left'}.`,
  };
};

const noteFor = (message: { title: string; body: string }, url: string, about: Note['about']) => ({
  ...message,
  kind: 'budget' as const,
  url,
  about,
});

/** What was spent in a monthly budget this month, or null when it has no limits. */
async function readMonth(envKey: EnvKey, month: string) {
  const categories = await readBudgetCategories(envKey);
  if (!categories?.some(limitOf)) return null;
  const rows = await fetchAllRows<{ id: string; amount: number }>((from, to) =>
    getSupabaseAdmin()
      .from('homekart_entries')
      .select('id, amount')
      .eq('env_key', envKey)
      .eq('month_key', month)
      .is('deleted_at', null)
      .order('id', { ascending: true })
      .range(from, to)
  );
  const types = await readTypes(rows.map(({ id }) => id));
  return standing(
    rows.map((row) => ({ ...row, type: types.get(row.id) })),
    categories
  );
}

async function alertIfNearLimit(envKey: EnvKey, origin: string): Promise<void> {
  try {
    const people = await readPeople();
    // Without personal sign-ins these are only for Adam.
    if (envKey !== 'mine' && people.length === 0) return;
    const month = getMaldivesMonthKey();
    const now = await readMonth(envKey, month);
    if (!now) return;
    const name = findBudget(envKey, people)?.name ?? 'Your spending';
    for (const one of await claimNews(limitKey(envKey), month, now)) {
      const message = messageFor(name, one);
      await Promise.all([
        notifyEnv(envKey, message, origin),
        saveToInbox(
          peopleOf(envKey, people),
          noteFor(message, `/?list=${envKey}`, { list: envKey })
        ),
      ]);
    }
  } catch (err) {
    console.error('Category limit alert failed', err);
  }
}

/** After something was added or changed: whether the budget or a category in it is running out. */
export async function alertSpending(envKey: EnvKey, origin: string): Promise<void> {
  await Promise.all([alertIfNearBudget(envKey, origin), alertIfNearLimit(envKey, origin)]);
}

/** The same for the categories of a short-term budget. Never throws. */
export async function alertTripLimits(trip: Trip, origin: string): Promise<void> {
  if (!trip.categories.some(limitOf)) return;
  try {
    const now = standing((await readRecorded(trip)).items, trip.categories);
    for (const one of await claimNews(limitKey(trip.id), '', now)) {
      const message = messageFor(trip.name, one);
      const url = `/?trip=${trip.id}`;
      await Promise.all([
        notifyTrip(trip, { ...message, url }, origin),
        saveToInbox(trip.members, noteFor(message, url, { trip: trip.id })),
      ]);
    }
  } catch (err) {
    console.error('Category limit alert failed', err);
  }
}

/** After a limit was changed, start again from where spending stands now. */
export async function resetLimitAlerts(budget: EnvKey | Trip): Promise<void> {
  try {
    const isTrip = typeof budget !== 'string';
    const month = isTrip ? '' : getMaldivesMonthKey();
    const now = isTrip
      ? standing((await readRecorded(budget)).items, budget.categories)
      : ((await readMonth(budget, month)) ?? []);
    const levels = Object.fromEntries(now.map(({ id, level }) => [id, level]));
    await claimValue(
      limitKey(isTrip ? budget.id : budget),
      JSON.stringify({ month, levels }),
      () => true
    );
  } catch (err) {
    console.error('Category limit reset failed', err);
  }
}
