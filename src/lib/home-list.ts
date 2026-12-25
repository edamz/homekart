import { getSupabaseAdmin } from '@/lib/supabase';

const KEY = 'home:list';

/**
 * When the shared Home list was turned on, or null while it is off. Entries
 * recorded before then were made as private ones, so they are never in it.
 */
export async function readHomeListSince(): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('value')
    .eq('key', KEY)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? (JSON.parse(data.value) as { since: string | null }).since : null;
}

export async function setHomeList(on: boolean): Promise<void> {
  const since = await readHomeListSince();
  if (on === (since !== null)) return;
  const now = new Date().toISOString();
  const { error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .upsert(
      { key: KEY, value: JSON.stringify({ since: on ? now : null }), updated_at: now },
      { onConflict: 'key' }
    );
  if (error) throw new Error(error.message);
}
