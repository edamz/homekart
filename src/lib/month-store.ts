import { getSupabaseAdmin } from '@/lib/supabase';

// Things that repeat each month have one homekart_settings row for each month
// they were changed in. Months in between use the latest one before them, so
// past months keep what they had.
export interface StoredMonth<T> {
  month: string;
  value: T;
}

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

/** The stored month that applies to a month, if any. */
export function monthFor<T>(stored: StoredMonth<T>[], month: string): StoredMonth<T> | null {
  return stored.filter((other) => other.month <= month).at(-1) ?? null;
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
  change: (value: T) => T | string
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

    const next = change(data ? JSON.parse(data.value) : await start());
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
