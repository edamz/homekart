import { entryMarks } from '@/lib/entry-marks';
import { findBudget, readPeople, type Person } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';

/**
 * Who recorded each item of a separate budget, by item. In the home budget it is
 * whoever's spending the item is in, and a short-term budget keeps it in the item.
 */
export const recorders = entryMarks('entry-by:');

/** They are added already, so a problem here only leaves out the name. */
export async function saveRecorder(
  envKey: EnvKey,
  ids: string[],
  by: EnvKey | undefined,
  people?: Person[]
): Promise<void> {
  if (!by) return;
  try {
    if (!findBudget(envKey, people ?? (await readPeople()))) return;
    await recorders.save(new Map(ids.map((id) => [id, by])));
  } catch (err) {
    console.error('Saving who recorded it failed', err);
  }
}
