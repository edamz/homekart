import { readBudget } from '@/lib/home-plan';
import { saveToInbox } from '@/lib/inbox-store';
import { findBudget, peopleOf, readPeople } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';
import { notifyEnv } from '@/lib/push';
import { getMaldivesMonthKey, getSupabaseAdmin } from '@/lib/supabase';

const alertKey = (envKey: EnvKey) => `${envKey}:budget_alert`;
const PAGE_SIZE = 1000; // Supabase returns at most this many rows per request.

export async function getMonthTotal(
  envKey: EnvKey,
  monthKey: string
): Promise<{ total: number; count: number }> {
  let total = 0;
  let count = 0;
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await getSupabaseAdmin()
      .from('homekart_entries')
      .select('id, amount')
      .eq('env_key', envKey)
      .eq('month_key', monthKey)
      .is('deleted_at', null)
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(error.message);
    for (const row of data ?? []) total += Number(row.amount || 0);
    count += (data ?? []).length;
    if ((data ?? []).length < PAGE_SIZE) break;
  }
  return { total: Math.round(total * 100) / 100, count };
}

/**
 * Stores a new value only if `allow` accepts the current one and nobody else
 * changed it meanwhile, so two requests cannot both send the same notification.
 */
export async function claimValue(
  key: string,
  value: string,
  allow: (current: string | null) => boolean
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const updated_at = new Date().toISOString();
  const { data, error } = await supabase
    .from('homekart_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!allow(data ? data.value : null)) return false;

  if (!data) {
    const { error: insertError } = await supabase
      .from('homekart_settings')
      .insert({ key, value, updated_at });
    return !insertError;
  }
  const { data: updated, error: updateError } = await supabase
    .from('homekart_settings')
    .update({ value, updated_at })
    .eq('key', key)
    .eq('value', data.value)
    .select('key');
  if (updateError) throw new Error(updateError.message);
  return (updated ?? []).length > 0;
}

/** 0 below 80%, 1 from 80%, 2 over budget. */
function budgetLevel(total: number, budget: number): number {
  if (!(budget > 0)) return 0;
  if (total > budget) return 2;
  return total >= budget * 0.8 ? 1 : 0;
}

/** Tells a list's owner once per month at 80% and once when over. Never throws. */
export async function alertIfNearBudget(envKey: EnvKey, origin: string): Promise<void> {
  try {
    const people = await readPeople();
    // Without personal sign-ins these are only for Adam.
    if (envKey !== 'mine' && people.length === 0) return;
    const separate = findBudget(envKey, people);
    const monthKey = getMaldivesMonthKey();
    const { amount: budget } = await readBudget(envKey, monthKey, monthKey, people);
    if (!(budget > 0)) return;
    const { total } = await getMonthTotal(envKey, monthKey);
    const level = budgetLevel(total, budget);
    if (level === 0) return;

    const isNew = await claimValue(alertKey(envKey), `${monthKey}:${level}`, (current) => {
      const [month, sent] = (current ?? '').split(/:/);
      return month !== monthKey || Number(sent) < level;
    });
    if (!isNew) return;

    const spent = `${total.toLocaleString('en-US')} of ${budget.toLocaleString('en-US')} spent`;
    const gap = Math.abs(Math.round((budget - total) * 100) / 100).toLocaleString('en-US');
    const message =
      level === 2
        ? { title: separate ? `Over the ${separate.name} budget` : 'Over your monthly budget', body: `${spent}, ${gap} over.` }
        : {
            title: `${Math.floor((total / budget) * 100)}% of ${separate ? `the ${separate.name}` : 'your'} budget used`,
            body: `${spent}, ${gap} left.`,
          };
    await Promise.all([
      notifyEnv(envKey, message, origin),
      saveToInbox(peopleOf(envKey, people), {
        ...message,
        kind: 'budget',
        url: `/?list=${envKey}`,
        about: { list: envKey },
      }),
    ]);
  } catch (err) {
    console.error('Budget alert failed', err);
  }
}

/** After a budget change, start again from where spending stands now. */
export async function resetBudgetAlert(envKey: EnvKey): Promise<void> {
  try {
    const monthKey = getMaldivesMonthKey();
    const { total } = await getMonthTotal(envKey, monthKey);
    const { amount } = await readBudget(envKey, monthKey, monthKey, await readPeople());
    const level = budgetLevel(total, amount);
    await claimValue(alertKey(envKey), `${monthKey}:${level}`, () => true);
  } catch (err) {
    console.error('Budget alert reset failed', err);
  }
}
