import type { StoredMonth } from '@/lib/home-rules';
import { getSupabaseAdmin } from '@/lib/supabase';

/**
 * The first month of the home budget. What was tried out before it is kept, but
 * isn't copied, carried over or reminded about.
 */
export const homeBudgetStart = () => process.env.HOME_BUDGET_START || '2027-01';

/** Every stored month, oldest first. */
export async function readMonths<T>(prefix: string): Promise<StoredMonth<T>[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('key, value')
    .like('key', `${prefix}%`);
  if (error) throw new Error(error.message);
  return (data ?? [])
    .map((row) => ({ month: row.key.slice(prefix.length), value: JSON.parse(row.value) as T }))
    .sort((a, b) => a.month.localeCompare(b.month));
}

/** Forgets what is stored for one month. */
export async function clearMonth(prefix: string, month: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .delete()
    .eq('key', prefix + month);
  if (error) throw new Error(error.message);
}

/**
 * Changes one month without undoing a change made on another phone at the same
 * moment. `start` gives the value for a month with no row yet. `change` returns
 * an error message to stop.
 */
export async function changeMonth<T extends object>(
  prefix: string,
  month: string,
  start: () => Promise<T>,
  change: (value: T) => T | string | Promise<T | string>
): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const key = prefix + month;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data, error } = await supabase
      .from('homekart_settings')
      .select('value')
      .eq('key', key)
      .maybeSingle();
    if (error) throw new Error(error.message);

    const next = await change(data ? JSON.parse(data.value) : await start());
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
  throw new Error('The month kept changing');
}
