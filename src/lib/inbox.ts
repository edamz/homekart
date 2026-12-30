import { figure, round } from '@/lib/money';
import { billsLink, billsToPay } from '@/lib/bill-reminders';
import { billsAccess, budgetBillsAccess } from '@/lib/bills';
import { claimValue } from '@/lib/budget';
import { readHomeListSince } from '@/lib/home-list';
import { isWaiting } from '@/lib/home-part';
import { inHome } from '@/lib/home-rules';
import type { StoredNote } from '@/lib/inbox-store';
import { INBOX_DAYS, type InboxData, type InboxItem } from '@/lib/inbox-types';
import { readMyParts, readPartsToReceive } from '@/lib/parts';
import { canOpen, type Person } from '@/lib/people';
import type { BillsAccess, EnvKey } from '@/lib/people-types';
import { fetchAllRows, getMaldivesDateKey, getSupabaseAdmin } from '@/lib/supabase';
import { readTripIds } from '@/lib/trips';
import { INBOX, INBOX_READ } from '@/lib/inbox-store';

const seenKey = (id: EnvKey) => `inbox-seen:${id}`;
const DAY_MS = 86400000;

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

async function readMarks(id: EnvKey): Promise<Set<string>> {
  const start = `${INBOX_READ}${id}:`;
  const rows = await fetchAllRows<{ key: string }>((from, to) =>
    getSupabaseAdmin()
      .from('homekart_settings')
      .select('key')
      .like('key', `${start}%`)
      .order('key')
      .range(from, to)
  );
  return new Set(rows.map(({ key }) => key.slice(start.length)));
}

/** Marks some messages as read, a row for each so two phones can't lose either's. */
export async function markInboxRead(id: EnvKey, marks: string[]): Promise<void> {
  const updated_at = new Date().toISOString();
  const { error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .upsert(
      [...new Set(marks)].map((mark) => ({
        key: `${INBOX_READ}${id}:${mark}`,
        value: '1',
        updated_at,
      })),
      { onConflict: 'key' }
    );
  if (error) throw new Error(error.message);
}

/** Whether a message is still new. */
type IsNew = (mark: string, at: string) => boolean;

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
function groupNotes(notes: Array<StoredNote & { id: string }>, isNew: IsNew): InboxItem[] {
  const groups = new Map<string, Array<StoredNote & { id: string }>>();
  for (const note of notes) {
    const { added, at, id } = note;
    // Shared, taken back and shared again is still one message.
    const group = added
      ? [added.who, added.where, getMaldivesDateKey(new Date(at)), isNew(id, at)].join('|')
      : note.kind === 'shared'
        ? `shared|${note.url}`
        : note.id;
    groups.set(group, [...(groups.get(group) ?? []), note]);
  }
  return [...groups.values()].map((group) => {
    const [{ id, kind, title, body, url, at, added }] = group;
    const marks = group.map((note) => note.id);
    const item = { id, kind, title, body, url, at, isNew: isNew(id, at), marks };
    const count = group.reduce((sum, note) => sum + (note.added?.count ?? 0), 0);
    if (!added || group.length === 1) return item;
    const total = round(group.reduce((sum, n) => sum + (n.added?.total ?? 0), 0));
    return {
      ...item,
      title: `${added.who} added ${count} items`,
      body: total > 0 ? `${added.where} · ${figure(total)}` : added.where,
    };
  });
}

/** What waits for this person now, straight from the budgets. */
async function readNeeds(me: Person, people: Person[], isNew: IsNew): Promise<InboxItem[]> {
  const today = getMaldivesDateKey();
  const isMember = inHome(me);
  const pays = (access: BillsAccess) => access === 'pay' || access === 'manage';
  const budgets = people
    .flatMap((owner) => owner.budgets ?? [])
    .filter(({ id }) => pays(budgetBillsAccess(me, id, people)));
  const [parts, toReceive, bills] = await Promise.all([
    isMember ? readMyParts(me, today, people) : [],
    isMember ? readPartsToReceive(me, today, people) : [],
    Promise.all([
      ...(isMember && pays(billsAccess(me)) ? [billsToPay(today)] : []),
      ...budgets.map((budget) => billsToPay(today, budget)),
    ]).then((found) => found.flat()),
  ]);
  const needs = [
    ...parts.filter(isWaiting).map(({ month, owed, holder, at }) => ({
      id: `part-${month}`,
      kind: 'part' as const,
      title:
        owed > 0
          ? `Send ${holder} ${figure(owed)}`
          : owed < 0
            ? `${holder} sends you ${figure(-owed)}`
            : `Your Part for ${monthName(month)}`,
      body: owed === 0 ? 'Nothing to send' : `Your part for ${monthName(month)}`,
      url: `/?tab=part&month=${month}`,
      at,
    })),
    ...toReceive.map(({ id, name, month, amount, at }) => ({
      id: `receive-${month}-${id}`,
      kind: 'part' as const,
      title: `${name} sent ${figure(amount)}`,
      body: `For ${monthName(month)}. When you have it, tap Confirm Received.`,
      url: `/?tab=home&view=budget&month=${month}`,
      at,
    })),
    ...bills.map(({ bill, month, due, budget }) => {
      const when = due < today ? 'overdue' : due === today ? 'due today' : 'due tomorrow';
      const warned = new Date(Date.parse(due) + (due < today ? DAY_MS : -DAY_MS));
      return {
        id: `bill-${month}-${bill.id}`,
        kind: 'bill' as const,
        title: `${bill.name} is ${when}`,
        body: [
          budget ? `${budget.name} Bill Pay` : 'Bill Pay',
          ...(bill.amount === null ? [] : [figure(bill.amount)]),
          ...(due < today ? [`was due ${dayText(due)}`] : []),
        ].join(' · '),
        url: billsLink(month, budget),
        at: startOfDay(warned.toISOString().slice(0, 10)),
      };
    }),
  ];
  return needs
    .map((need) => {
      // A bill read when it was due is new again once it is overdue.
      const mark = `${need.id}@${need.at}`;
      return { ...need, isNew: isNew(mark, need.at), marks: [mark] };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

export async function readInbox(me: Person, people: Person[]): Promise<InboxData> {
  const now = new Date().toISOString();
  const [seen, read] = await Promise.all([readSeen(me.id), readMarks(me.id)]);
  const isNew: IsNew = (mark, at) => at > seen && !read.has(mark);
  const [needs, notes] = await Promise.all([readNeeds(me, people, isNew), readNotes(me, people)]);
  // One that arrived while this was loading is covered too.
  const last = notes[0]?.at ?? now;
  return { now: last > now ? last : now, needs, messages: groupNotes(notes, isNew) };
}
