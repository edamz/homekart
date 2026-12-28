import { getSupabaseAdmin } from '@/lib/supabase';

const KEY = 'home:list';

interface HomeInfo {
  /**
   * When everyone's entries were opened to each other, or null while that is off.
   * Entries recorded before then were made as private ones, so they stay private.
   */
  since: string | null;
  /** What the manager named the home budget, or null while it is just Home. */
  name: string | null;
}

export async function readHomeInfo(): Promise<HomeInfo> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('value')
    .eq('key', KEY)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const saved: Partial<HomeInfo> = data ? JSON.parse(data.value) : {};
  return { since: saved.since ?? null, name: saved.name ?? null };
}

export const readHomeListSince = async () => (await readHomeInfo()).since;

async function save(info: HomeInfo): Promise<void> {
  const updated_at = new Date().toISOString();
  const { error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .upsert({ key: KEY, value: JSON.stringify(info), updated_at }, { onConflict: 'key' });
  if (error) throw new Error(error.message);
}

export async function setHomeList(on: boolean): Promise<void> {
  const info = await readHomeInfo();
  if (on === (info.since !== null)) return;
  await save({ ...info, since: on ? new Date().toISOString() : null });
}

/** Renames the home budget for everyone in it. Null goes back to Home. */
export async function setHomeName(name: string | null): Promise<void> {
  await save({ ...(await readHomeInfo()), name });
}
