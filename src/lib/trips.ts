import { round } from '@/lib/money';
import { isCategoryId, readCategories, TRIP_CATEGORIES } from '@/lib/categories';
import { idsByName } from '@/lib/people';
import type { Person } from '@/lib/people';
import { COLORS } from '@/lib/people-types';
import {
  convert,
  describeMoney,
  TRIP_SPLITS,
  type Trip,
  type TripDeleted,
  type TripItem,
  type TripMoney,
  type TripPayment,
  type TripReturn,
} from '@/lib/trip-types';
import { cleanStaples } from '@/lib/staples';
import { fetchAllRows, getSupabaseAdmin } from '@/lib/supabase';

// One homekart_settings row for each short-term budget, and one for each thing
// bought, so adding from two phones at once can't lose either.
const TRIP = 'trip:';
const ITEM = 'trip-item:';
const PAYMENT = 'trip-pay:';
const MONEY = 'trip-money:';
const RETURN = 'trip-return:';
const BIN = 'trip-bin:';
export const TRIP_BACKUP_LIST = '(Short-term budget)';

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MAX_AMOUNT = 1e9;

/**
 * Starting short-term budgets is part of the beta, which an admin turns on for
 * each person. Anyone can be added to one, and then sees it and adds to it.
 */
export const canStartTrips = (person: Person) => person.betaBudgets === true;

export const isId = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value);

export function isDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** An amount above 0 to two decimals, or null. */
export function readAmount(value: unknown): number | null {
  const amount = round(Number(value));
  return amount > 0 && amount <= MAX_AMOUNT ? amount : null;
}

/** Other money and what one of it is at home, or null. */
export function readCurrency(
  currency: unknown,
  rawRate: unknown
): { currency: string; rate: number } | null {
  if (typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency)) return null;
  const rate = Number(rawRate);
  return rate > 0 && rate <= 1e6 ? { currency, rate } : null;
}

/** An amount in other money, or null when it is unusable or comes to nothing at home. */
export function readForeign(raw: {
  currency?: unknown;
  amount?: unknown;
  rate?: unknown;
}): TripItem['foreign'] | null {
  const money = readCurrency(raw.currency, raw.rate);
  const amount = readAmount(raw.amount);
  if (!money || amount === null || readAmount(convert(amount, money.rate)) === null) return null;
  return { ...money, amount };
}

const itemKey = (tripId: string, itemId: string) => `${ITEM}${tripId}:${itemId}`;
const paymentKey = (tripId: string, id: string) => `${PAYMENT}${tripId}:${id}`;
const moneyKey = (tripId: string, id: string) => `${MONEY}${tripId}:${id}`;
/** One for each person, so marking it from two phones can't count it twice. */
const returnKey = (tripId: string, personId: string) => `${RETURN}${tripId}:${personId}`;

const binKey = (tripId: string, id: string) => `${BIN}${tripId}:${id}`;

/** What each person plans to give, without those who give nothing, or null. */
export function readPutIn(value: unknown): Record<string, number> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const putIn: Record<string, number> = {};
  for (const [id, raw] of Object.entries(value)) {
    if (raw === null || raw === '' || Number(raw) === 0) continue;
    const amount = readAmount(raw);
    if (amount === null) return null;
    putIn[id] = amount;
  }
  return putIn;
}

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

/** Fills in what those from before some of it existed don't have. */
const readStored = (value: string): Trip => ({
  color: 'orange',
  split: 'none',
  currency: null,
  rate: null,
  put_in: {},
  categories: TRIP_CATEGORIES,
  pinned: [],
  ...JSON.parse(value),
});

export async function readTrip(id: string): Promise<Trip | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('value')
    .eq('key', TRIP + id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data && readStored(data.value);
}

export interface StoredTrip {
  trip: Trip;
  items: TripItem[];
  payments: TripPayment[];
  money: TripMoney[];
  returns: TripReturn[];
  bin: TripDeleted[];
}

/** Everything recorded in a short-term budget. */
export async function readRecorded(trip: Trip): Promise<StoredTrip> {
  const read = async <T>(kind: string) =>
    (await readRows(`${kind}${trip.id}:`)).map((row) => JSON.parse(row.value) as T);
  const [items, payments, money, returns, bin] = await Promise.all([
    read<TripItem>(ITEM),
    read<TripPayment>(PAYMENT),
    read<TripMoney>(MONEY),
    read<TripReturn>(RETURN),
    read<TripDeleted>(BIN),
  ]);
  bin.sort((a, b) => b.deleted.localeCompare(a.deleted));
  return { trip, items, payments, money, returns, bin };
}

/** The short-term budgets this person is part of, or everyone's. */
export async function readTrips(personId: string | null): Promise<StoredTrip[]> {
  const trips = (await readRows(TRIP))
    .map((row) => readStored(row.value))
    .filter((trip) => personId === null || trip.members.includes(personId));
  return Promise.all(trips.map(readRecorded));
}

/** Ids of the short-term budgets this person is part of. */
export async function readTripIds(personId: string): Promise<string[]> {
  return (await readRows(TRIP))
    .map((row) => readStored(row.value))
    .filter((trip) => trip.members.includes(personId))
    .map((trip) => trip.id);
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
export const addPayment = (tripId: string, payment: TripPayment) =>
  insertOnce(paymentKey(tripId, payment.id), payment);
export const removePayment = (tripId: string, id: string) => remove('eq', paymentKey(tripId, id));
export const addMoney = (tripId: string, money: TripMoney) =>
  insertOnce(moneyKey(tripId, money.id), money);
export const replaceMoney = (tripId: string, money: TripMoney) =>
  replace(moneyKey(tripId, money.id), money);
export const removeReturn = (tripId: string, personId: string) =>
  remove('eq', returnKey(tripId, personId));

/** Adds a row, or replaces the one that is there. */
async function save(key: string, value: object): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .upsert(
      { key, value: JSON.stringify(value), updated_at: new Date().toISOString() },
      { onConflict: 'key' }
    );
  if (error) throw new Error(error.message);
}
export const saveReturn = (tripId: string, value: TripReturn) =>
  save(returnKey(tripId, value.by), value);

async function readOne<T>(key: string): Promise<T | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('value')
    .eq('key', key)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data && (JSON.parse(data.value) as T);
}
export const readItem = (tripId: string, id: string) => readOne<TripItem>(itemKey(tripId, id));
export const readMoney = (tripId: string, id: string) => readOne<TripMoney>(moneyKey(tripId, id));

/** Moves an item or money to the Recycle Bin. It is kept there first, so it can't be lost between. */
async function moveToBin(tripId: string, deleted: Omit<TripDeleted, 'deleted'>, key: string) {
  await save(binKey(tripId, deleted.id), { ...deleted, deleted: new Date().toISOString() });
  await remove('eq', key);
}
export async function removeItem(tripId: string, id: string): Promise<void> {
  const row = await readItem(tripId, id);
  if (row) await moveToBin(tripId, { id, kind: 'item', row }, itemKey(tripId, id));
}
export async function removeMoney(tripId: string, id: string): Promise<void> {
  const row = await readMoney(tripId, id);
  if (row) await moveToBin(tripId, { id, kind: 'money', row }, moneyKey(tripId, id));
}
export const deleteForever = (tripId: string, id: string) => remove('eq', binKey(tripId, id));
export const emptyBin = (tripId: string) => remove('like', `${BIN}${tripId}:%`);

/** Puts back what was deleted, just as it was, and says whether it was still there. */
export async function restoreDeleted(tripId: string, id: string): Promise<boolean> {
  const found = await readOne<TripDeleted>(binKey(tripId, id));
  if (!found) return false;
  if (found.kind === 'item') await addItem(tripId, found.row);
  else await addMoney(tripId, found.row);
  await deleteForever(tripId, id);
  return true;
}

/** What people were told of the category limits of a budget. */
export const limitKey = (budget: string) => `${budget}:limit_alert`;

export async function removeTrip(id: string): Promise<void> {
  await remove('eq', TRIP + id);
  await remove('like', `${ITEM}${id}:%`);
  await remove('like', `${PAYMENT}${id}:%`);
  await remove('like', `${MONEY}${id}:%`);
  await remove('like', `${RETURN}${id}:%`);
  await emptyBin(id);
  await remove('eq', limitKey(id));
  // Devices that were to hear about it.
  await remove('like', `push:${id}:%`);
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
  return (await readTrips(personId)).flatMap(({ trip, items, payments, money, returns, bin }) => [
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
    ...payments.map((payment) => [
      TRIP_BACKUP_LIST,
      payment.added.slice(0, 7),
      payment.added.slice(0, 10),
      `${trip.name} / settled: ${names[payment.from] ?? 'Someone removed'} sent ${payment.amount} to ${names[payment.to] ?? 'someone removed'}`,
      null,
      payment.added,
      null,
      JSON.stringify({ trip_id: trip.id, payment, names }),
    ]),
    ...money.map((put) => [
      TRIP_BACKUP_LIST,
      put.date.slice(0, 7),
      put.date,
      `${trip.name} / money in: ${put.amount} from ${names[put.by] ?? 'someone removed'}${
        put.to ? `, sent to ${names[put.to] ?? 'someone removed'}` : ''
      }`,
      null,
      put.added,
      null,
      JSON.stringify({ trip_id: trip.id, money: put, names }),
    ]),
    ...returns.map((back) => [
      TRIP_BACKUP_LIST,
      back.added.slice(0, 7),
      back.added.slice(0, 10),
      `${trip.name} / ${Math.abs(back.amount)} ${back.amount < 0 ? 'received from' : 'returned to'} ${names[back.by] ?? 'someone removed'}`,
      null,
      back.added,
      null,
      JSON.stringify({ trip_id: trip.id, returned: back, names }),
    ]),
    ...bin.map((binned) => [
      TRIP_BACKUP_LIST,
      binned.row.date.slice(0, 7),
      binned.row.date,
      `${trip.name} / deleted: ${
        binned.kind === 'item' ? binned.row.items : describeMoney(binned.row, people)
      }`,
      binned.kind === 'item' ? binned.row.amount : null,
      binned.row.added,
      binned.deleted,
      JSON.stringify({ trip_id: trip.id, binned, names }),
    ]),
  ]);
}

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= max;

function parseTrip(raw: Partial<Trip>, idNow: (id: string) => string): Trip | null {
  const { id, name, color, budget, start, end, owner, members, split } = raw;
  if (!isId(id) || !isText(name, 60) || !isDay(start) || !isText(owner, 64)) return null;
  if (budget !== null && readAmount(budget) === null) return null;
  if (end !== null && !isDay(end)) return null;
  if (!Array.isArray(members) || !members.every((other) => isText(other, 64))) return null;
  const idsIn = (ids: unknown) =>
    Array.isArray(ids) ? ids.filter((other) => isText(other, 64)).map(idNow) : [];
  return {
    id,
    name,
    color: COLORS.find((option) => option === color) ?? 'orange',
    budget: budget === null ? null : readAmount(budget),
    start,
    end,
    owner: idNow(owner),
    members: members.map(idNow),
    split: TRIP_SPLITS.find((option) => option === split) ?? 'none',
    ...(readCurrency(raw.currency, raw.rate) ?? { currency: null, rate: null }),
    put_in: Object.fromEntries(
      Object.entries(readPutIn(raw.put_in) ?? {}).map(([other, amount]) => [idNow(other), amount])
    ),
    categories: readCategories(raw.categories) ?? TRIP_CATEGORIES,
    pinned: cleanStaples(raw.pinned) ?? [],
    ...(raw.managers ? { managers: idsIn(raw.managers) } : {}),
    ...(raw.viewers ? { viewers: idsIn(raw.viewers) } : {}),
  };
}

function parseItem(raw: Partial<TripItem>, idNow: (id: string) => string): TripItem | null {
  const { id, items, type, date, by, added } = raw;
  const amount = readAmount(raw.amount);
  if (!isId(id) || !isText(items, 500) || amount === null || !isDay(date)) return null;
  if (!isCategoryId(type) || !isText(by, 64) || !isText(added, 40)) return null;
  const foreign = raw.foreign && readForeign(raw.foreign);
  const sharing = Array.isArray(raw.for) ? raw.for.filter((other) => isText(other, 64)) : [];
  return {
    id,
    items,
    amount,
    type,
    date,
    by: idNow(by),
    added,
    ...(sharing.length > 0 ? { for: sharing.map(idNow) } : {}),
    ...(foreign ? { foreign } : {}),
    ...(raw.cash === true ? { cash: true as const } : {}),
  };
}

function parsePayment(
  raw: Partial<TripPayment>,
  idNow: (id: string) => string
): TripPayment | null {
  const { id, from, to, added } = raw;
  const amount = readAmount(raw.amount);
  if (!isId(id) || !isText(from, 64) || !isText(to, 64) || !isText(added, 40)) return null;
  return amount === null ? null : { id, from: idNow(from), to: idNow(to), amount, added };
}

function parseMoney(raw: Partial<TripMoney>, idNow: (id: string) => string): TripMoney | null {
  const { id, by, to, date, added } = raw;
  const amount = readAmount(raw.amount);
  if (!isId(id) || !isText(by, 64) || !isDay(date) || !isText(added, 40)) return null;
  if (amount === null) return null;
  const sentTo = isText(to, 64) ? { to: idNow(to) } : {};
  return { id, by: idNow(by), ...sentTo, amount, date, added };
}

function parseReturn(raw: Partial<TripReturn>, idNow: (id: string) => string): TripReturn | null {
  const { by, added } = raw;
  const amount = readAmount(Math.abs(Number(raw.amount)));
  if (!isText(by, 64) || !isText(added, 40) || amount === null) return null;
  return { by: idNow(by), amount: Number(raw.amount) < 0 ? -amount : amount, added };
}

function parseDeleted(
  raw: Partial<TripDeleted>,
  idNow: (id: string) => string
): TripDeleted | null {
  const { kind, deleted } = raw;
  if (!raw.row || !isText(deleted, 40)) return null;
  if (kind === 'item') {
    const row = parseItem(raw.row as Partial<TripItem>, idNow);
    return row && { id: row.id, kind, deleted, row };
  }
  const row = kind === 'money' ? parseMoney(raw.row as Partial<TripMoney>, idNow) : null;
  return row && { id: row.id, kind: 'money', deleted, row };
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
  const idsInFile = idsByName(people);
  const known = new Set(people.map((person) => person.id));
  const trips = new Map<string, Trip>();
  const items: Array<{ tripId: string; key: string; value: object }> = [];
  let unreadable = 0;
  for (const row of cells) {
    try {
      const { trip, trip_id, item, payment, money, returned, binned, names } = JSON.parse(
        row[7] ?? ''
      );
      const idNow = (id: string) =>
        known.has(id) ? id : (idsInFile.get(String(names?.[id] ?? '')) ?? id);
      const parsedTrip = trip && parseTrip(trip, idNow);
      const parsedItem = item && isId(trip_id) && parseItem(item, idNow);
      const parsedPayment = payment && isId(trip_id) && parsePayment(payment, idNow);
      const parsedMoney = money && isId(trip_id) && parseMoney(money, idNow);
      const parsedDeleted = binned && isId(trip_id) && parseDeleted(binned, idNow);
      const parsedReturn = returned && isId(trip_id) && parseReturn(returned, idNow);
      if (parsedTrip) trips.set(parsedTrip.id, parsedTrip);
      else if (parsedItem) {
        items.push({ tripId: trip_id, key: itemKey(trip_id, parsedItem.id), value: parsedItem });
      } else if (parsedPayment) {
        const key = paymentKey(trip_id, parsedPayment.id);
        items.push({ tripId: trip_id, key, value: parsedPayment });
      } else if (parsedMoney) {
        const key = moneyKey(trip_id, parsedMoney.id);
        items.push({ tripId: trip_id, key, value: parsedMoney });
      } else if (parsedReturn) {
        const key = returnKey(trip_id, parsedReturn.by);
        items.push({ tripId: trip_id, key, value: parsedReturn });
      } else if (parsedDeleted) {
        const key = binKey(trip_id, parsedDeleted.id);
        items.push({ tripId: trip_id, key, value: parsedDeleted });
      } else unreadable += 1;
    } catch {
      unreadable += 1;
    }
  }

  const stored = await readTrips(null);
  // Who is in it now decides, not who was when the file was made.
  for (const { trip } of stored) trips.set(trip.id, trip);
  const isMine = (id: string) => {
    const trip = trips.get(id);
    return trip?.members.includes(personId) === true && !trip.viewers?.includes(personId);
  };
  const has = new Set(
    stored.flatMap(({ trip, items: kept, payments, money, returns, bin }) => [
      TRIP + trip.id,
      ...kept.map((item) => itemKey(trip.id, item.id)),
      ...payments.map((payment) => paymentKey(trip.id, payment.id)),
      ...money.map(({ id }) => moneyKey(trip.id, id)),
      ...returns.map(({ by }) => returnKey(trip.id, by)),
      // Deleted or put back since the file was made stays that way.
      ...bin.flatMap(({ id }) => [itemKey(trip.id, id), moneyKey(trip.id, id)]),
      ...[...kept, ...money, ...bin].map(({ id }) => binKey(trip.id, id)),
    ])
  );
  const storedOnly = new Set(stored.map(({ trip }) => trip.id));
  const inFile = [
    ...[...trips.values()]
      .filter((trip) => !storedOnly.has(trip.id))
      .map((trip) => ({ id: trip.id, key: TRIP + trip.id, value: trip as object })),
    ...items.map(({ tripId, key, value }) => ({ id: tripId, key, value })),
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
