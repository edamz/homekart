import { billsToPay } from '@/lib/bill-reminders';
import { billsAccess } from '@/lib/bills';
import { claimValue } from '@/lib/budget';
import { readHomeListSince } from '@/lib/home-list';
import { isWaiting } from '@/lib/home-part';
import { inHome } from '@/lib/home-rules';
import type { StoredNote } from '@/lib/inbox-store';
import { INBOX_DAYS, type InboxData, type InboxItem } from '@/lib/inbox-types';
import { readMyParts, readPartsToReceive } from '@/lib/parts';
import { canOpen, type Person } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';
import { fetchAllRows, getMaldivesDateKey, getSupabaseAdmin } from '@/lib/supabase';
import { readTripIds } from '@/lib/trips';
import { INBOX } from '@/lib/inbox-store';

const seenKey = (id: EnvKey) => `inbox-seen:${id}`;
const DAY_MS = 86400000;

const money = (amount: number) => amount.toLocaleString('en-US');
const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
const dayText = (date: string) =>
  new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const startOfDay = (date: string) => new Date(`${date}T00:00:00+05:00`).toISOString();

async function readSeen(id: EnvKey): Promise<string> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('value')
    .eq('key', seenKey(id))
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data?.value ?? '';
}

/** Marks everything up to `until` as seen, and never goes back. */
export async function markInboxSeen(id: EnvKey, until: string): Promise<void> {
  await claimValue(seenKey(id), until, (seen) => (seen ?? '') < until);
}

/** The messages about what this person may still open. */
async function readNotes(
  me: Person,
  people: Person[]
): Promise<Array<StoredNote & { id: string }>> {
  const oldest = new Date(Date.now() - INBOX_DAYS * DAY_MS).toISOString();
  const rows = await fetchAllRows<{ key: string; value: string }>((from, to) =>
    getSupabaseAdmin()
      .from('homekart_settings')
      .select('key, value')
      .like('key', `${INBOX}${me.id}:%`)
      .order('key')
      .range(from, to)
  );
  const notes = rows
    .map(({ key, value }) => ({ ...(JSON.parse(value) as StoredNote), id: key.split(':')[2] }))
    .filter(({ at }) => at >= oldest);
  const [since, trips] = await Promise.all([
    notes.some(({ about }) => about.home) ? readHomeListSince() : null,
    notes.some(({ about }) => about.trip) ? readTripIds(me.id) : ([] as string[]),
  ]);
  return notes
    .filter(
      ({ about }) =>
        (!about.list || canOpen(me, about.list, people)) &&
        (!about.trip || trips.includes(about.trip)) &&
        (!about.home || (inHome(me) && since !== null)) &&
        (!about.bills || billsAccess(me) !== 'none')
    )
    .sort((a, b) => b.at.localeCompare(a.at));
}

/** Puts what one person added to one place on one day into one line. */
function groupNotes(notes: Array<StoredNote & { id: string }>, seen: string): InboxItem[] {
  const groups = new Map<string, Array<StoredNote & { id: string }>>();
  for (const note of notes) {
    const { added, at } = note;
    // Shared, taken back and shared again is still one message.
    const group = added
      ? [added.who, added.where, getMaldivesDateKey(new Date(at)), at > seen].join('|')
      : note.kind === 'shared'
        ? `shared|${note.url}`
        : note.id;
    groups.set(group, [...(groups.get(group) ?? []), note]);
  }
  return [...groups.values()].map((group) => {
    const [{ id, kind, title, body, url, at, added }] = group;
    const item = { id, kind, title, body, url, at, isNew: at > seen };
    const count = group.reduce((sum, note) => sum + (note.added?.count ?? 0), 0);
    if (!added || group.length === 1) return item;
    const total = Math.round(group.reduce((sum, n) => sum + (n.added?.total ?? 0), 0) * 100) / 100;
    return {
      ...item,
      title: `${added.who} added ${count} items`,
      body: total > 0 ? `${added.where} · ${money(total)}` : added.where,
    };
  });
}

/** What waits for this person now, straight from the home budget. */
async function readNeeds(me: Person, people: Person[], seen: string): Promise<InboxItem[]> {
  if (!inHome(me)) return [];
  const today = getMaldivesDateKey();
  const paysBills = ['pay', 'manage'].includes(billsAccess(me));
  const [parts, toReceive, bills] = await Promise.all([
    readMyParts(me, today, people),
    readPartsToReceive(me, today, people),
    paysBills ? billsToPay(today) : [],
  ]);
  const needs = [
    ...parts.filter(isWaiting).map(({ month, owed, holder, at }) => ({
      id: `part-${month}`,
      kind: 'part' as const,
      title:
        owed > 0
          ? `Send ${holder} ${money(owed)}`
          : owed < 0
            ? `${holder} sends you ${money(-owed)}`
            : `Your Part for ${monthName(month)}`,
      body: owed === 0 ? 'Nothing to send' : `Your part for ${monthName(month)}`,
      url: `/?tab=part&month=${month}`,
      at,
    })),
    ...toReceive.map(({ id, name, month, amount, at }) => ({
      id: `receive-${month}-${id}`,
      kind: 'part' as const,
      title: `${name} sent ${money(amount)}`,
      body: `For ${monthName(month)}. When you have it, tap Confirm Received.`,
      url: `/?tab=home&view=budget&month=${month}`,
      at,
    })),
    ...bills.map(({ bill, month, due }) => {
      const when = due < today ? 'overdue' : due === today ? 'due today' : 'due tomorrow';
      const warned = new Date(Date.parse(due) + (due < today ? DAY_MS : -DAY_MS));
      return {
        id: `bill-${month}-${bill.id}`,
        kind: 'bill' as const,
        title: `${bill.name} is ${when}`,
        body: [
          'Bill Pay',
          ...(bill.amount === null ? [] : [money(bill.amount)]),
          ...(due < today ? [`was due ${dayText(due)}`] : []),
        ].join(' · '),
        url: `/?tab=home&view=bills&month=${month}`,
        at: startOfDay(warned.toISOString().slice(0, 10)),
      };
    }),
  ];
  return needs
    .map((need) => ({ ...need, isNew: need.at > seen }))
    .sort((a, b) => b.at.localeCompare(a.at));
}

export async function readInbox(me: Person, people: Person[]): Promise<InboxData> {
  const now = new Date().toISOString();
  const seen = await readSeen(me.id);
  const [needs, notes] = await Promise.all([readNeeds(me, people, seen), readNotes(me, people)]);
  return { now, needs, messages: groupNotes(notes, seen) };
}
