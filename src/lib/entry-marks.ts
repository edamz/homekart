import { fetchAllRows, getSupabaseAdmin } from '@/lib/supabase';

/** Ids in one request, so its address doesn't get too long. */
const CHUNK = 100;
/** With more ids than this, reading them all takes fewer requests. */
const MANY = 500;

const table = () => getSupabaseAdmin().from('homekart_settings');
export const chunksOf = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
    list.slice(i * size, (i + 1) * size)
  );

/** One fact about each item that has it, in a homekart_settings row of its own. */
export function entryMarks(prefix: string) {
  return {
    /** Of these items, for those that have it. */
    async read(ids: string[]): Promise<Map<string, string>> {
      if (ids.length === 0) return new Map();
      const rows =
        ids.length > MANY
          ? await fetchAllRows<{ key: string; value: string }>((from, to) =>
              table()
                .select('key, value')
                .like('key', `${prefix}%`)
                .order('key', { ascending: true })
                .range(from, to)
            )
          : (
              await Promise.all(
                chunksOf(ids, CHUNK).map(async (chunk) => {
                  const { data, error } = await table()
                    .select('key, value')
                    .in(
                      'key',
                      chunk.map((id) => prefix + id)
                    );
                  if (error) throw new Error(error.message);
                  return (data ?? []) as Array<{ key: string; value: string }>;
                })
              )
            ).flat();
      return new Map(rows.map(({ key, value }) => [key.slice(prefix.length), value]));
    },

    async save(marks: Map<string, string>): Promise<void> {
      if (marks.size === 0) return;
      const updated_at = new Date().toISOString();
      const { error } = await table().upsert(
        [...marks].map(([id, value]) => ({ key: prefix + id, value, updated_at })),
        { onConflict: 'key' }
      );
      if (error) throw new Error(error.message);
    },

    async remove(ids: string[]): Promise<void> {
      for (const chunk of chunksOf(ids, CHUNK)) {
        const { error } = await table()
          .delete()
          .in(
            'key',
            chunk.map((id) => prefix + id)
          );
        if (error) throw new Error(error.message);
      }
    },
  };
}
