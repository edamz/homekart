import type { InboxKind } from '@/lib/inbox-types';
import { INBOX_DAYS } from '@/lib/inbox-types';
import { readPeople } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

// One homekart_settings row for each message to each person, so two that arrive
// together can't lose either.
export const INBOX = 'inbox:';
/** And one for each message someone marked as read, until all of them are. */
export const INBOX_READ = 'inbox-read:';

export interface StoredNote {
  kind: InboxKind;
  title: string;
  body: string;
  url: string;
  at: string;
  /** What someone has to be able to see for it to still show. */
  about: { list?: EnvKey; trip?: string; home?: boolean; bills?: boolean };
  /** For adding several things to be shown as one. */
  added?: { who: string; where: string; count: number; total: number };
}

export type Note = Omit<StoredNote, 'at'>;

/**
 * Keeps a message for each person, whether or not they turned on notifications.
 * Never throws: what it is about is already saved.
 */
export async function saveToInbox(
  ids: EnvKey[],
  note: Note | ((id: EnvKey) => Note)
): Promise<void> {
  try {
    if (ids.length === 0) return;
    // Without personal sign-ins there is nobody to keep them for.
    const active = (await readPeople()).filter((person) => person.active).map(({ id }) => id);
    const at = new Date().toISOString();
    const rows = ids
      .filter((id) => active.includes(id))
      .map((id) => ({
        key: `${INBOX}${id}:${crypto.randomUUID()}`,
        value: JSON.stringify({ ...(typeof note === 'function' ? note(id) : note), at }),
        updated_at: at,
      }));
    if (rows.length === 0) return;
    const { error } = await getSupabaseAdmin().from('homekart_settings').insert(rows);
    if (error) throw new Error(error.message);
  } catch (err) {
    console.error('Could not save to the inbox', err);
  }
}

/** Removes messages that are too old to show, and that they were read. */
export async function clearOldNotes(): Promise<void> {
  const oldest = new Date(Date.now() - INBOX_DAYS * 86400000).toISOString();
  for (const start of [INBOX, INBOX_READ]) {
    const { error } = await getSupabaseAdmin()
      .from('homekart_settings')
      .delete()
      .like('key', `${start}%`)
      .lt('updated_at', oldest);
    if (error) throw new Error(error.message);
  }
}
