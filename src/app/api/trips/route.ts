import { after, NextRequest, NextResponse } from 'next/server';
import { saveToInbox } from '@/lib/inbox-store';
import { getPeople, getPerson, requireApp } from '@/lib/access';
import { capitalizeItems } from '@/lib/item-name';
import { isPreset, TRIP_CATEGORIES, usedBy, withCategory } from '@/lib/categories';
import { alertTripLimits, resetLimitAlerts } from '@/lib/limit-alerts';
import { isAdmin, type Person } from '@/lib/people';
import { COLORS, isBudgetRole, roleIn, withRole } from '@/lib/people-types';
import { notifyTripAdded } from '@/lib/push';
import { rearrange } from '@/lib/rearrange';
import { cleanStaples } from '@/lib/staples';
import { shareMoney } from '@/lib/trip-money';
import { convert, TRIP_SPLITS, type Trip, type TripItem } from '@/lib/trip-types';
import {
  addItem,
  addMoney,
  addPayment,
  addTrip,
  canStartTrips,
  deleteForever,
  emptyBin,
  isDay,
  isId,
  readAmount,
  readCurrency,
  readForeign,
  readItem,
  readMoney,
  readPutIn,
  readRecorded,
  readTrip,
  readTrips,
  removeItem,
  removeMoney,
  removePayment,
  removeReturn,
  removeTrip,
  replaceItem,
  replaceMoney,
  replaceTrip,
  restoreDeleted,
  saveReturn,
} from '@/lib/trips';

export const dynamic = 'force-dynamic';

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const done = () => NextResponse.json({ ok: true });
// This code makes the app check again what the person may open.
const noAccess = () =>
  NextResponse.json(
    { error: 'Ask an admin to turn on short-term budgets for you.', code: 'not_your_list' },
    { status: 403 }
  );

const roleOf = (trip: Trip, me: Person) => roleIn(trip, { id: me.id, admin: isAdmin(me) });

/** The short-term budgets this person is part of, with everything spent on them. */
export async function GET(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  try {
    const me = await getPerson(req);
    if (!me) return noAccess();
    const [people, trips] = await Promise.all([getPeople(req), readTrips(me.id)]);
    const named = new Set(
      trips.flatMap(({ trip, items, money, bin }) => [
        trip.owner,
        ...trip.members,
        ...items.map((item) => item.by),
        ...Object.keys(trip.put_in),
        ...money.flatMap(({ by, to }) => (to ? [by, to] : [by])),
        ...bin.flatMap(({ kind, row }) =>
          kind === 'money' && row.to ? [row.by, row.to] : [row.by]
        ),
      ])
    );
    return NextResponse.json({
      trips: trips
        .map(({ trip, items, payments, money, returns, bin }) => ({
          ...trip,
          items,
          payments,
          money,
          returns,
          bin,
          my_role: roleOf(trip, me),
        }))
        .sort((a, b) => b.start.localeCompare(a.start) || a.name.localeCompare(b.name)),
      people: people
        .map(({ id, name, color, active, role }) => ({
          id,
          name,
          color,
          allowed: active,
          admin: isAdmin({ role }),
        }))
        .filter((person) => person.allowed || named.has(person.id)),
    });
  } catch (err) {
    console.error('Loading short-term budgets failed', err);
    return fail('Could not load short-term budgets.', 500);
  }
}

/** What a budget is called, how much it is, when it starts and who is in it, or what is wrong. */
function readDetails(
  body: Record<string, unknown>,
  owner: string,
  people: Person[],
  before: string[]
): Pick<Trip, 'name' | 'budget' | 'start' | 'members' | 'split' | 'currency' | 'rate'> | string {
  const name = String(body.name ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 30);
  if (!name) return 'Enter a name, such as Trip to India.';
  const isBlank = body.budget === null || body.budget === undefined || body.budget === '';
  const budget = isBlank || Number(body.budget) === 0 ? null : readAmount(body.budget);
  if (budget === null && !isBlank && Number(body.budget) !== 0)
    return 'Enter the budget as a number.';
  if (!isDay(body.start)) return 'Choose the day it starts.';
  const asked = Array.isArray(body.members) ? body.members : [];
  const members = people
    .filter(
      (person) =>
        person.id === owner ||
        (asked.includes(person.id) && (before.includes(person.id) || person.active))
    )
    .map((person) => person.id);
  const split = TRIP_SPLITS.find((option) => option === body.split) ?? 'none';
  const money = body.currency ? readCurrency(body.currency, body.rate) : null;
  if (body.currency && !money) return `Enter how much 1 ${body.currency} is.`;
  return {
    name: capitalizeItems(name),
    budget,
    start: body.start,
    members,
    split,
    currency: money?.currency ?? null,
    rate: money?.rate ?? null,
  };
}

/** What was bought, or what is wrong with it. */
function readSpending(
  body: Record<string, unknown>,
  trip: Trip,
  /** What it is changed from. Its category may be one that is gone. */
  before?: TripItem
): (Omit<TripItem, 'id' | 'by' | 'added'> & { by?: string }) | string {
  const items = String(body.items ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 200);
  const foreign = body.currency
    ? readForeign({ currency: body.currency, amount: body.amount, rate: body.rate })
    : null;
  const amount = foreign ? convert(foreign.amount, foreign.rate) : readAmount(body.amount);
  if (body.currency && !foreign) return `Enter an amount in ${body.currency}.`;
  if (!items || amount === null) return 'Enter what it was and the amount, such as Taxi 150.';
  const type = body.type;
  if (
    typeof type !== 'string' ||
    (type !== before?.type && !trip.categories.some(({ id }) => id === type))
  )
    return 'Choose what it was for.';
  if (!isDay(body.date)) return 'Choose the day.';
  const by = trip.members.find((id) => id === body.by);
  const asked: unknown[] = Array.isArray(body.for) ? body.for : [];
  const sharing = trip.members.filter((id) => asked.includes(id));
  if (Array.isArray(body.for) && sharing.length === 0) return 'Choose who shares it.';
  return {
    items: capitalizeItems(items),
    amount,
    type,
    date: body.date,
    by,
    // Left out of what is stored when undefined, so everyone shares it.
    for: sharing.length > 0 && sharing.length < trip.members.length ? sharing : undefined,
    foreign: foreign ?? undefined,
    cash: body.cash === true ? true : undefined,
  };
}

/** Starts, changes, ends and deletes a short-term budget, and records what is spent on it. */
/** Lets people find a budget they were just added to. */
const tellAdded = (trip: Trip, me: Person, before: string[]) =>
  saveToInbox(
    trip.members.filter((id) => id !== me.id && !before.includes(id)),
    {
      kind: 'shared',
      title: `${me.name} shared ${trip.name} with you`,
      body: 'Tap to open it',
      url: `/?trip=${trip.id}`,
      about: { trip: trip.id },
    }
  );

export async function POST(req: NextRequest) {
  const denied = await requireApp(req, true);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) ?? {};
  try {
    const me = await getPerson(req);
    if (!me) return noAccess();
    if (!isId(body.id)) return fail('Nothing to change.');
    const people = await getPeople(req);

    if (body.action === 'start') {
      if (!canStartTrips(me)) return noAccess();
      const details = readDetails(body, me.id, people, []);
      if (typeof details === 'string') return fail(details);
      // Not a colour they already have, so it isn't mistaken for another budget.
      const used = [
        me.color,
        ...(me.budgets ?? []).filter((budget) => !budget.removed).map((budget) => budget.color),
        ...(await readTrips(me.id)).filter(({ trip }) => !trip.end).map(({ trip }) => trip.color),
      ];
      const color =
        COLORS.find((option) => !used.includes(option)) ??
        COLORS.find((option) => option !== me.color) ??
        COLORS[0];
      const trip = {
        id: body.id,
        ...details,
        color,
        end: null,
        owner: me.id,
        put_in: {},
        categories: TRIP_CATEGORIES,
        pinned: [],
      };
      await addTrip(trip);
      await tellAdded(trip, me, [me.id]);
      return done();
    }

    const trip = await readTrip(body.id);
    if (!trip?.members.includes(me.id)) return fail('That budget was not found.', 404);
    const myRole = roleOf(trip, me);
    if (myRole === 'viewer') {
      return NextResponse.json(
        { error: 'You can look at this budget but not change it.', code: 'read_only' },
        { status: 403 }
      );
    }
    const gone = () => fail('That was removed on another phone.', 404);
    // Someone taken out of it since can still have paid, or be paid back.
    const known = (id: unknown): id is string =>
      trip.members.some((other) => other === id) || people.some((person) => person.id === id);

    if (body.action === 'add_item' || body.action === 'change_item') {
      if (!isId(body.item_id)) return fail('Nothing to change.');
      const item = body.action === 'add_item' ? null : await readItem(trip.id, body.item_id);
      if (body.action === 'change_item' && !item) return gone();
      const spending = readSpending(body, trip, item ?? undefined);
      if (typeof spending === 'string') return fail(spending);
      if (!item) {
        if (trip.end) return fail('This budget has ended. Open it again to add to it.');
        const added = new Date().toISOString();
        await addItem(trip.id, {
          id: body.item_id,
          ...spending,
          by: spending.by ?? me.id,
          added,
        });
        after(() => notifyTripAdded(trip, me.id, spending, req.nextUrl.origin));
        after(() => alertTripLimits(trip, req.nextUrl.origin));
        return done();
      }
      const next = {
        ...item,
        ...spending,
        by: spending.by ?? item.by,
        // An app opened before there was a choice says nothing about it.
        cash: body.cash === undefined ? item.cash : spending.cash,
      };
      if (!(await replaceItem(trip.id, next))) return gone();
      after(() => alertTripLimits(trip, req.nextUrl.origin));
      return done();
    }
    if (body.action === 'remove_item') {
      if (!isId(body.item_id)) return fail('Nothing to change.');
      await removeItem(trip.id, body.item_id);
      return done();
    }

    // Also in a budget that has ended.
    if (body.action === 'restore_deleted' || body.action === 'delete_forever') {
      if (!isId(body.deleted_id)) return fail('Nothing to change.');
      if (body.action === 'restore_deleted') {
        return (await restoreDeleted(trip.id, body.deleted_id)) ? done() : gone();
      }
      await deleteForever(trip.id, body.deleted_id);
      return done();
    }
    if (body.action === 'empty_bin') {
      await emptyBin(trip.id);
      return done();
    }

    // How an app opened before there was a Recycle Bin undoes a delete.
    if (body.action === 'restore_item') {
      if (!isId(body.item_id)) return fail('Nothing to change.');
      const spending = readSpending({ ...body, for: undefined }, trip);
      if (typeof spending === 'string') return fail(spending);
      const sharing = Array.isArray(body.for) ? body.for.filter(known) : [];
      const when = Date.parse(String(body.added));
      await addItem(trip.id, {
        id: body.item_id,
        ...spending,
        by: known(body.by) ? body.by : me.id,
        for: sharing.length > 0 ? sharing : undefined,
        // Back in its old place in the day.
        added: new Date(when > 0 ? Math.min(when, Date.now()) : Date.now()).toISOString(),
      });
      await deleteForever(trip.id, body.item_id);
      return done();
    }

    if (body.action === 'arrange') {
      const order: unknown[] = Array.isArray(body.order) ? body.order : [];
      if (!isDay(body.date) || order.length > 500 || !order.every(isId)) {
        return fail('Nothing to change.');
      }
      const { items, money } = await readRecorded(trip);
      const onDay = <T extends { date: string }>(rows: T[]) =>
        rows.filter(({ date }) => date === body.date);
      const times = rearrange([...onDay(items), ...onDay(money)], order as string[]);
      const moved = <T extends { id: string; added: string }>(rows: T[]) =>
        rows
          .filter(({ id, added }) => times.has(id) && times.get(id) !== added)
          .map((row) => ({ ...row, added: times.get(row.id) ?? row.added }));
      await Promise.all([
        ...moved(items).map((item) => replaceItem(trip.id, item)),
        ...moved(money).map((put) => replaceMoney(trip.id, put)),
      ]);
      return done();
    }

    // Like the pinned items of any budget, for everyone who adds to it.
    if (body.action === 'save_pinned') {
      const pinned = cleanStaples(body.pinned);
      if (!pinned) return fail('Nothing to change.');
      return (await replaceTrip({ ...trip, pinned })) ? done() : gone();
    }

    if (body.action === 'pay') {
      if (!isId(body.payment_id)) return fail('Nothing to change.');
      const amount = readAmount(body.amount);
      if (amount === null || !known(body.from) || !known(body.to) || body.from === body.to) {
        return fail('That has changed. Check it again.');
      }
      const { from, to } = body;
      const added = new Date().toISOString();
      await addPayment(trip.id, { id: body.payment_id, from, to, amount, added });
      return done();
    }
    if (body.action === 'unpay') {
      if (!isId(body.payment_id)) return fail('Nothing to change.');
      await removePayment(trip.id, body.payment_id);
      return done();
    }

    if (body.action === 'add_money' || body.action === 'change_money') {
      if (!isId(body.money_id)) return fail('Nothing to change.');
      const amount = readAmount(body.amount);
      if (amount === null) return fail('Enter how much was put in.');
      if (!known(body.by)) return fail('Choose who it is from.');
      if (!isDay(body.date)) return fail('Choose the day.');
      const before = body.action === 'add_money' ? null : await readMoney(trip.id, body.money_id);
      if (body.action === 'change_money' && !before) return gone();
      // An app opened before there were transfers says nothing about it.
      const to = body.to === undefined ? before?.to : (body.to ?? undefined);
      if (to !== undefined && (!known(to) || to === body.by)) {
        return fail('Choose who it was sent to.');
      }
      const put = { id: body.money_id, by: body.by, to, amount, date: body.date };
      if (!before) {
        // One that was deleted has the time it was added, and goes back in its old place.
        const when = Date.parse(String(body.added));
        if (trip.end && !(when > 0)) {
          return fail('This budget has ended. Open it again to add to it.');
        }
        const added = new Date(when > 0 ? Math.min(when, Date.now()) : Date.now()).toISOString();
        await addMoney(trip.id, { ...put, added });
        await deleteForever(trip.id, put.id);
        return done();
      }
      return (await replaceMoney(trip.id, { ...before, ...put })) ? done() : gone();
    }
    if (body.action === 'remove_money') {
      if (!isId(body.money_id)) return fail('Nothing to change.');
      await removeMoney(trip.id, body.money_id);
      return done();
    }

    if (body.action === 'return') {
      if (!trip.end) return fail('End the budget first.');
      const share = shareMoney({ ...trip, ...(await readRecorded(trip)) }).people.find(
        ({ id }) => id === body.by
      );
      // Something was changed on another phone since they saw it.
      if (!share || share.due === 0 || share.due !== Number(body.amount)) {
        return fail('That has changed. Check it again.');
      }
      const added = new Date().toISOString();
      await saveReturn(trip.id, { by: share.id, amount: share.due, added });
      return done();
    }
    if (body.action === 'undo_return') {
      if (!known(body.by)) return fail('Nothing to change.');
      await removeReturn(trip.id, body.by);
      return done();
    }

    if (myRole !== 'manager') return fail('Only a manager of this budget can do that.', 403);
    if (body.action === 'remove') {
      if (trip.owner !== me.id && !isAdmin(me)) {
        return fail('Only who started it can delete it.', 403);
      }
      await removeTrip(trip.id);
      return done();
    }
    let next: Trip;
    if (body.action === 'change') {
      const details = readDetails(body, trip.owner, people, trip.members);
      if (typeof details === 'string') return fail(details);
      if (!details.members.includes(me.id)) return fail('You can’t remove yourself.');
      if (trip.end && details.start > trip.end) return fail('It can’t start after it ended.');
      // Left as it was by an app opened before there was any.
      const asked = body.put_in === undefined ? trip.put_in : readPutIn(body.put_in);
      if (!asked) return fail('Enter each amount as a number.');
      const put_in = Object.fromEntries(
        Object.entries(asked).filter(([id]) => known(id) || id in trip.put_in)
      );
      // Someone added again later starts as a member.
      const isIn = (id: string) => details.members.includes(id);
      const managers = trip.managers?.filter(isIn);
      const viewers = trip.viewers?.filter(isIn);
      next = { ...trip, ...details, put_in, managers, viewers };
    } else if (body.action === 'set_role') {
      const person = String(body.person);
      const { role } = body;
      if (!isBudgetRole(role) || !trip.members.includes(person)) return fail('Nothing to change.');
      if (person === me.id || person === trip.owner) return fail('Their role can’t be changed.');
      next = { ...trip, ...withRole(trip, person, role) };
    } else if (body.action === 'end') {
      if (!isDay(body.end)) return fail('Choose the day it ended.');
      if (body.end < trip.start) return fail('It can’t end before it started.');
      next = { ...trip, end: body.end };
    } else if (body.action === 'open_again') {
      next = { ...trip, end: null };
    } else if (body.action === 'save_category' || body.action === 'remove_category') {
      let categories: typeof trip.categories | string;
      if (body.action === 'save_category') {
        categories = withCategory(trip.categories, body.category);
      } else {
        const id = String(body.category_id);
        if (isPreset(id)) return fail('Nothing to change.');
        const { items, bin } = await readRecorded(trip);
        const uses =
          items.filter(({ type }) => type === id).length +
          bin.filter(({ kind, row }) => kind === 'item' && row.type === id).length;
        categories = uses > 0 ? usedBy(uses) : trip.categories.filter((other) => other.id !== id);
      }
      if (typeof categories === 'string') return fail(categories);
      if (!categories.some(({ on }) => on)) return fail('Keep at least one category on.');
      next = { ...trip, categories };
    } else {
      return fail('Nothing to change.');
    }
    if (!(await replaceTrip(next))) return gone();
    if (next.categories !== trip.categories) after(() => resetLimitAlerts(next));
    await tellAdded(next, me, trip.members);
    return done();
  } catch (err) {
    console.error('Changing a short-term budget failed', err);
    return fail('Could not save. Try again.', 500);
  }
}
