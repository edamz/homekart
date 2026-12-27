import type { Person } from '@/lib/people';
import { COLORS } from '@/lib/people-types';
import { TRIP_TYPES, type Trip, type TripItem } from '@/lib/trip-types';
import { fetchAllRows, getSupabaseAdmin } from '@/lib/supabase';

// One homekart_settings row for each short-term budget, and one for each thing
// bought, so adding from two phones at once can't lose either.
const TRIP = 'trip:';
const ITEM = 'trip-item:';
export const TRIP_BACKUP_LIST = '(Short-term budget)';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MAX_AMOUNT = 1e9;

/** Short-term budgets are part of the beta, which an admin turns on for each person. */
export const canUseTrips = (person: Person) => person.betaBudgets === true;

export const isId = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value);

export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** An amount above 0 to two decimals, or null. */
export function readAmount(value: unknown): number | null {
  const amount = Math.round(Number(value) * 100) / 100;
  return amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}

const itemKey = (tripId: string, itemId: string) => `${ITEM}${tripId}:${itemId}`;

interface Row {
  key: string;
  value: string;
}

const readRows = (prefix: string) =>
  fetchAllRows<Row>((from, to) =>
    getSupabaseAdmin()
      .from('homekart_settings')
      .select('key, value')
      .like('key', `${prefix}%`)
      .order('key', { ascending: true })
      .range(from, to)
  );

/** Those from before they had colours are orange. */
const readStored = (value: string): Trip => ({ color: 'orange', ...JSON.parse(value) });

export async function readTrip(id: string): Promise<Trip | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('value')
    .eq('key', TRIP + id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data && readStored(data.value);
}

/** The short-term budgets this person is part of, or everyone's. */
export async function readTrips(
  personId: string | null
): Promise<Array<{ trip: Trip; items: TripItem[] }>> {
  const trips = (await readRows(TRIP))
    .map((row) => readStored(row.value))
    .filter((trip) => personId === null || trip.members.includes(personId));
  return Promise.all(
    trips.map(async (trip) => ({
      trip,
      items: (await readRows(`${ITEM}${trip.id}:`)).map((row) => JSON.parse(row.value) as TripItem),
    }))
  );
}

/** Adds a row. One that is there already came from the same tap, sent twice. */
async function insertOnce(key: string, value: object): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('homekart_settings')
    .insert({ key, value: JSON.stringify(value), updated_at: new Date().toISOString() });
  if (!error) return;
  const { data } = await supabase
    .from('homekart_settings')
    .select('key')
    .eq('key', key)
    .maybeSingle();
  if (!data) throw new Error(error.message);
}

/** Replaces a row, and says whether it was still there. */
async function replace(key: string, value: object): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .update({ value: JSON.stringify(value), updated_at: new Date().toISOString() })
    .eq('key', key)
    .select('key');
  if (error) throw new Error(error.message);
  return (data ?? []).length > 0;
}

async function remove(column: 'eq' | 'like', key: string): Promise<void> {
  const table = getSupabaseAdmin().from('homekart_settings').delete();
  const { error } = await (column === 'eq' ? table.eq('key', key) : table.like('key', key));
  if (error) throw new Error(error.message);
}

export const addTrip = (trip: Trip) => insertOnce(TRIP + trip.id, trip);
export const replaceTrip = (trip: Trip) => replace(TRIP + trip.id, trip);
export const addItem = (tripId: string, item: TripItem) =>
  insertOnce(itemKey(tripId, item.id), item);
export const replaceItem = (tripId: string, item: TripItem) =>
  replace(itemKey(tripId, item.id), item);
export const removeItem = (tripId: string, id: string) => remove('eq', itemKey(tripId, id));

export async function readItem(tripId: string, id: string): Promise<TripItem | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('value')
    .eq('key', itemKey(tripId, id))
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data && (JSON.parse(data.value) as TripItem);
}

export async function removeTrip(id: string): Promise<void> {
  await remove('eq', TRIP + id);
  await remove('like', `${ITEM}${id}:%`);
}

/**
 * The rows for a backup file, in its column order: everyone's for the scheduled
 * backup, or only those of the person it is for.
 */
export async function tripBackupRows(
  people: Person[],
  personId: string | null
): Promise<unknown[][]> {
  const names = Object.fromEntries(people.map((person) => [person.id, person.name]));
  return (await readTrips(personId)).flatMap(({ trip, items }) => [
    [
      TRIP_BACKUP_LIST,
      trip.start.slice(0, 7),
      trip.start,
      `${trip.name}: ${trip.budget === null ? 'no budget' : `budget ${trip.budget}`}, ${
        trip.end ? `ended ${trip.end}` : 'running'
      }`,
      null,
      null,
      null,
      // Someone added again after a loss has a new id, so their name finds them.
      JSON.stringify({ trip, names }),
    ],
    ...items.map((item) => [
      TRIP_BACKUP_LIST,
      item.date.slice(0, 7),
      item.date,
      `${trip.name} / ${item.items}`,
      item.amount,
      item.added,
      null,
      JSON.stringify({ trip_id: trip.id, item, names }),
    ]),
  ]);
}

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;

function parseTrip(raw: Partial<Trip>, idNow: (id: string) => string): Trip | null {
  const { id, name, color, budget, start, end, owner, members } = raw;
  if (!isId(id) || !isText(name, 60) || !isDay(start) || !isText(owner, 64)) return null;
  if (budget !== null && readAmount(budget) === null) return null;
  if (end !== null && !isDay(end)) return null;
  if (!Array.isArray(members) || !members.every((other) => isText(other, 64))) return null;
  return {
    id,
    name,
    color: COLORS.find((option) => option === color) ?? 'orange',
    budget: budget === null ? null : readAmount(budget),
    start,
    end,
    owner: idNow(owner),
    members: members.map(idNow),
  };
}

function parseItem(raw: Partial<TripItem>, idNow: (id: string) => string): TripItem | null {
  const { id, items, type, date, by, added } = raw;
  const amount = readAmount(raw.amount);
  const known = TRIP_TYPES.find((other) => other === type);
  if (!isId(id) || !isText(items, 500) || amount === null || !known || !isDay(date)) return null;
  if (!isText(by, 64) || !isText(added, 40)) return null;
  return { id, items, amount, type: known, date, by: idNow(by), added };
}

/**
 * Adds back this person's short-term budgets, and what was spent on them, that
 * are in the file but no longer stored. Anything stored now is left as it is.
 */
export async function restoreTrips(
  cells: string[][],
  people: Person[],
  personId: string,
  confirm: boolean
): Promise<{ in_file: number; missing: number; unreadable: number }> {
  if (cells.length === 0) return { in_file: 0, missing: 0, unreadable: 0 };
  const idsByName = new Map(people.map((person) => [person.name, person.id]));
  const known = new Set(people.map((person) => person.id));
  const trips = new Map<string, Trip>();
  const items: Array<{ tripId: string; item: TripItem }> = [];
  let unreadable = 0;
  for (const row of cells) {
    try {
      const { trip, trip_id, item, names } = JSON.parse(row[7] ?? '');
      const idNow = (id: string) =>
        known.has(id) ? id : (idsByName.get(String(names?.[id] ?? '')) ?? id);
      const parsedTrip = trip && parseTrip(trip, idNow);
      const parsedItem = item && isId(trip_id) && parseItem(item, idNow);
      if (parsedTrip) trips.set(parsedTrip.id, parsedTrip);
      else if (parsedItem) items.push({ tripId: trip_id, item: parsedItem });
      else unreadable += 1;
    } catch {
      unreadable += 1;
    }
  }

  const stored = await readTrips(null);
  // Who is in it now decides, not who was when the file was made.
  for (const { trip } of stored) trips.set(trip.id, trip);
  const isMine = (id: string) => trips.get(id)?.members.includes(personId) === true;
  const has = new Set(
    stored.flatMap(({ trip, items: kept }) => [
      TRIP + trip.id,
      ...kept.map((item) => itemKey(trip.id, item.id)),
    ])
  );
  const storedOnly = new Set(stored.map(({ trip }) => trip.id));
  const inFile = [
    ...[...trips.values()]
      .filter((trip) => !storedOnly.has(trip.id))
      .map((trip) => ({ id: trip.id, key: TRIP + trip.id, value: trip as object })),
    ...items.map(({ tripId, item }) => ({
      id: tripId,
      key: itemKey(tripId, item.id),
      value: item as object,
    })),
  ].filter(({ id }) => isMine(id));
  const missing = inFile.filter(({ key }) => !has.has(key));

  if (confirm && missing.length > 0) {
    const updated_at = new Date().toISOString();
    const { error } = await getSupabaseAdmin()
      .from('homekart_settings')
      .upsert(
        missing.map(({ key, value }) => ({ key, value: JSON.stringify(value), updated_at })),
        { onConflict: 'key', ignoreDuplicates: true }
      );
    if (error) throw new Error(error.message);
  }
  return { in_file: inFile.length, missing: missing.length, unreadable };
}
