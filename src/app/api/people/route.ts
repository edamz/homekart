import { round } from '@/lib/money';
import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { monthName } from '@/lib/home-notices';
import { budgetBillsAccess } from '@/lib/bills';
import { leavePlans, readBudget } from '@/lib/home-plan';
import { inHome } from '@/lib/home-rules';
import { saveToInbox } from '@/lib/inbox-store';
import {
  claimAttempt,
  clearAttempts,
  clearPinAttempts,
  getMineAccess,
  getPeople,
  getPerson,
  grantPersonCookie,
  hasMineCookie,
  requireApp,
  requireList,
  safeEqual,
} from '@/lib/access';
import { homeBudgetStart } from '@/lib/month-store';
import { findOwnBudget } from '@/lib/budget-link';
import { setHomeList, setHomeName } from '@/lib/home-list';
import {
  allNames,
  budgetRole,
  canOpen,
  codeProblem,
  findBudget,
  isAdmin,
  newCode,
  newBudgetKey,
  newShortcutKey,
  pastNamesAfter,
  PERSON_PREFIX,
  starterCode,
  updatePerson,
  type Person,
  type SeparateBudget,
} from '@/lib/people';
import {
  APP_THEMES,
  BILLS_ACCESS,
  canSeeHome,
  COLORS,
  isBudgetRole,
  ROLES,
  withRole,
  type BillsAccess,
  type BudgetRole,
  type EnvKey,
  type Role,
} from '@/lib/people-types';
import { getMaldivesMonthKey, getSupabaseAdmin } from '@/lib/supabase';
import { isId, readTrip } from '@/lib/trips';

export const dynamic = 'force-dynamic';

/** The home budget, where a budget is asked for. */
const HOME = 'home';
const MAX_PEOPLE = 12;
const MAX_BUDGETS = 10;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
const isBillsAccess = (value: unknown): value is BillsAccess =>
  BILLS_ACCESS.includes(value as BillsAccess);
const isRole = (value: unknown): value is Role => ROLES.includes(value as Role);

/** Someone new, with a starter code they must replace when they first sign in. */
function newPerson(
  details: Pick<Person, 'id' | 'name' | 'color' | 'role'>,
  order = 0
): { person: Person; code: string } {
  const code = starterCode();
  return {
    code,
    person: {
      ...details,
      canRecord: true,
      active: true,
      sharedWith: [],
      ...newCode(code),
      mustChange: true,
      added: new Date(Date.now() + order).toISOString(),
    },
  };
}

async function insertPeople(people: Person[]): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .insert(
      people.map((person) => ({
        key: PERSON_PREFIX + person.id,
        value: JSON.stringify(person),
        updated_at: person.added,
      }))
    );
  if (error) throw new Error(error.message);
}

const newId = (kind: 'p' | 'b' = 'p') => `${kind}${randomBytes(6).toString('hex')}`;

/** A tidy name, or null if it can't be used. Backups write budgets as "Adam / Holiday". */
function cleanName(raw: unknown): string | null {
  const name = String(raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 20);
  return name && !/[,"/]|^[=+\-@]/.test(name) ? name : null;
}

/** Replaces the household passcode and Adam's PIN with a sign-in for each person. */
async function turnOn(req: NextRequest, body: Record<string, unknown>): Promise<NextResponse> {
  const denied = (await requireApp(req, true)) ?? (await requireList(req, 'mine', true));
  if (denied) return denied;

  const { pin, shared } = await getMineAccess();
  // While Adam's list is shared it opens without the PIN, so ask unless this phone has given it.
  if (pin && !hasMineCookie(req, pin)) {
    if (!(await claimAttempt('mine'))) {
      return fail('Too many attempts. Try again in 15 minutes.', 429);
    }
    if (!safeEqual(String(body.pin ?? '').trim(), pin)) {
      return fail("That isn't Adam's current PIN. If you forgot it, set a new one in Settings first.");
    }
    await clearAttempts('mine');
  }
  const code = String(body.code ?? '').trim();
  const problem = codeProblem(code);
  if (problem) return fail(problem);

  const adam: Person = {
    id: 'mine',
    name: 'Adam',
    color: 'emerald',
    role: 'admin',
    canRecord: true,
    active: true,
    sharedWith: shared ? ['spouse'] : [],
    ...newCode(code),
    added: new Date().toISOString(),
  };
  const others = [
    newPerson({ id: 'spouse', name: 'Amee', color: 'violet', role: 'manager' }, 1),
    newPerson({ id: newId(), name: 'Kudey', color: 'pink', role: 'member' }, 2),
  ];
  await insertPeople([adam, ...others.map(({ person }) => person)]);

  const res = NextResponse.json({
    ok: true,
    codes: others.map((other) => ({ name: other.person.name, code: other.code })),
  });
  grantPersonCookie(res, adam);
  return res;
}

/** Makes, renames, puts away or brings back one of the person's separate budgets. */
async function changeBudget(
  me: Person,
  people: Person[],
  body: Record<string, unknown>
): Promise<NextResponse> {
  const budgets = me.budgets ?? [];
  const isTaken = (name: string, list: SeparateBudget[], except?: unknown) =>
    list.some(
      (budget) =>
        budget.id !== except &&
        [budget.name, ...(budget.pastNames ?? [])].some(
          (other) => other.toLowerCase() === name.toLowerCase()
        )
    );

  if (body.action === 'create_budget') {
    if (!me.betaBudgets) return fail('Ask an admin to turn on separate budgets for you.', 403);
    const name = cleanName(body.name);
    if (!name) return fail('Enter a name using letters and numbers.');
    if (isTaken(name, budgets)) return fail('You already have a budget with that name.');
    if (budgets.length >= MAX_BUDGETS) return fail(`You can have up to ${MAX_BUDGETS} budgets.`);

    const amount = round(Number(body.amount ?? 0));
    const id = newId('b');
    if (Number.isFinite(amount) && amount > 0) {
      const { error } = await getSupabaseAdmin().from('homekart_settings').insert({
        key: `${id}:monthly_budget`,
        value: String(amount),
        updated_at: new Date().toISOString(),
      });
      if (error) throw new Error(error.message);
    }
    // Not a person's colour, so a budget isn't mistaken for their list.
    const mine = [me.color, ...budgets.map((budget) => budget.color)];
    const used = [...mine, ...people.map((person) => person.color)];
    const color =
      COLORS.find((option) => !used.includes(option)) ??
      COLORS.find((option) => !mine.includes(option)) ??
      COLORS[mine.length % COLORS.length];
    await updatePerson(me.id, (latest) => ({
      ...latest,
      budgets: [...(latest.budgets ?? []), { id, name, color, sharedWith: [] }],
    }));
    return NextResponse.json({ ok: true, id });
  }

  // One that was put away can still be brought back by whoever made it.
  const target = findBudget(String(body.id), people);
  const isOwn = target?.owner.id === me.id;
  if (!target || (!isOwn && budgetRole(me, target.id, people) !== 'manager')) {
    return fail('That budget was not found.', 404);
  }
  if (typeof body.removed === 'boolean' && !isOwn && !isAdmin(me)) {
    return fail('Only who made this budget can remove it.', 403);
  }
  const name = body.name === undefined ? target.name : cleanName(body.name);
  if (!name) return fail('Enter a name using letters and numbers.');
  if (isTaken(name, target.owner.budgets ?? [], target.id)) {
    return fail('There is already a budget with that name.');
  }
  await updatePerson(target.owner.id, (latest) => ({
    ...latest,
    budgets: latest.budgets?.map((budget) =>
      budget.id === target.id
        ? {
            ...budget,
            name,
            pastNames: pastNamesAfter(budget, name),
            ...(typeof body.removed === 'boolean' ? { removed: body.removed } : {}),
            ...(typeof body.bill_pay === 'boolean' ? { billsOff: !body.bill_pay } : {}),
            ...(typeof body.everyones === 'boolean' ? { everyonesOff: !body.everyones } : {}),
          }
        : budget
    ),
  }));
  return NextResponse.json({ ok: true });
}

/** The same, with nothing for one person. */
function without<T>(all: Record<EnvKey, T> | undefined, id: EnvKey): Record<EnvKey, T> {
  const { [id]: _, ...others } = all ?? {};
  return others;
}

/** Whether someone may change the home budget's settings and people. */
const runsHome = (person: Person) => canSeeHome(person.role) && person.canRecord;

/** Adds someone to a budget, changes what they may do in it, or with null, removes them. */
async function changeRole(
  me: Person,
  people: Person[],
  other: Person,
  list: string,
  role: BudgetRole | null
): Promise<NextResponse> {
  if (list === HOME) {
    if (!runsHome(me)) return fail('Only a manager of the home budget can do that.', 403);
    if (isAdmin(other)) {
      return fail(`${other.name} is an admin, so they always manage the home budget.`);
    }
    if (role === null && inHome(other)) {
      const problem = await stillPaying(other);
      if (problem) return fail(problem);
    }
    await updatePerson(other.id, (latest) => ({
      ...latest,
      role: role === null ? 'separate' : role === 'manager' ? 'manager' : 'member',
      canRecord: role !== 'viewer',
      // Someone added again starts afresh.
      ...(role === null ? { bills: undefined } : {}),
    }));
    return NextResponse.json({ ok: true });
  }

  const budget = findBudget(list, people);
  if (!budget || budgetRole(me, list, people) !== 'manager') {
    return fail('Only a manager of this budget can do that.', 403);
  }
  if (other.id === budget.owner.id) {
    return fail(`${other.name} made this budget, so they always manage it.`);
  }
  await updatePerson(budget.owner.id, (latest) => ({
    ...latest,
    budgets: latest.budgets?.map((one) =>
      one.id === list
        ? {
            ...one,
            ...withRole(one, other.id, role),
            // Someone added again starts afresh.
            ...(role === null ? { bills: without(one.bills, other.id) } : {}),
            sharedWith: [
              ...one.sharedWith.filter((id) => id !== other.id),
              ...(role ? [other.id] : []),
            ],
          }
        : one
    ),
  }));
  if (role && !budget.sharedWith.includes(other.id)) {
    await saveToInbox([other.id], {
      kind: 'shared',
      title: `${me.name} shared ${budget.name} with you`,
      body: 'Tap to open it',
      url: `/?list=${list}`,
      about: { list },
    });
  }
  return NextResponse.json({ ok: true });
}

/** Why someone can't leave the home budget yet, or null. */
async function stillPaying(person: Person): Promise<string | null> {
  const now = getMaldivesMonthKey();
  const start = homeBudgetStart();
  const month = await leavePlans(person.id, now > start ? now : start);
  return (
    month &&
    `${person.name} has a contribution or budget in ${monthName(month)}. Open that month in Budget, tap their name under Contributions and remove it first.`
  );
}

/** Changes a person makes for themselves, or in a budget they manage. */
async function changeSelf(
  me: Person,
  people: Person[],
  body: Record<string, unknown>
): Promise<NextResponse | null> {
  if (body.action === 'home_name') {
    if (!runsHome(me)) {
      return fail('Only the admin or manager can name the home budget.', 403);
    }
    const typed = String(body.name ?? '').trim();
    const name = cleanName(typed);
    if (typed && !name) return fail('Enter a name using letters and numbers.');
    await setHomeName(name && name.toLowerCase() !== 'home' ? name : null);
    return NextResponse.json({ ok: true });
  }
  if (body.action === 'share') {
    const other = people.find((person) => person.id === body.id && person.id !== me.id);
    if (!other) return fail('That person was not found.', 404);
    const list = String(body.list ?? me.id);
    // From an app opened before budgets had roles.
    if (list !== me.id) {
      return changeRole(me, people, other, list, body.on === true ? 'member' : null);
    }
    // All of someone's spending is no longer shared, but earlier sharing can be stopped.
    const others = me.sharedWith.filter((id) => id !== other.id);
    await updatePerson(me.id, (latest) => ({
      ...latest,
      sharedWith: [...others, ...(body.on === true ? [other.id] : [])],
    }));
    if (body.on === true && !me.sharedWith.includes(other.id)) {
      await saveToInbox([other.id], {
        kind: 'shared',
        title: `${me.name} shared their spending with you`,
        body: 'Tap to open it',
        url: `/?list=${list}`,
        about: { list },
      });
    }
    return NextResponse.json({ ok: true });
  }
  if (body.action === 'set_role' || body.action === 'home_bills') {
    const other = people.find((person) => person.id === body.id && person.id !== me.id);
    if (!other) return fail('That person was not found.', 404);
    if (body.action === 'set_role') {
      const role = body.role === null ? null : isBudgetRole(body.role) && body.role;
      if (role === false) return fail('Nothing to change.');
      return changeRole(me, people, other, String(body.list), role);
    }
    const { bills } = body;
    const budget = typeof body.list === 'string' ? findBudget(body.list, people) : null;
    if (budget) {
      if (budgetRole(me, budget.id, people) !== 'manager') {
        return fail('Only a manager of this budget can do that.', 403);
      }
      const theirs = budgetRole(other, budget.id, people);
      if (!isBillsAccess(bills) || !theirs || theirs === 'manager')
        return fail('Nothing to change.');
      await updatePerson(budget.owner.id, (latest) => ({
        ...latest,
        budgets: latest.budgets?.map((one) =>
          one.id === budget.id ? { ...one, bills: { ...one.bills, [other.id]: bills } } : one
        ),
      }));
      return NextResponse.json({ ok: true });
    }
    if (!runsHome(me)) return fail('Only a manager of the home budget can do that.', 403);
    if (!isBillsAccess(bills) || !inHome(other) || isAdmin(other)) {
      return fail('Nothing to change.');
    }
    await updatePerson(other.id, (latest) => ({ ...latest, bills }));
    return NextResponse.json({ ok: true });
  }
  if (body.action === 'home_list') {
    if (!runsHome(me)) return fail('Only a manager of the home budget can do that.', 403);
    await setHomeList(body.on === true);
    return NextResponse.json({ ok: true });
  }
  if (body.action === 'theme') {
    // Null goes back to their own colour.
    const theme = APP_THEMES.find((option) => option === body.theme);
    if (!theme && body.theme !== null) return fail('Choose one of the themes.');
    if (body.budget === undefined) {
      await updatePerson(me.id, (latest) => ({ ...latest, theme }));
      return NextResponse.json({ ok: true });
    }
    // Their own look for a budget, which can be someone else's that is shared with them.
    const id = String(body.budget);
    const isBudget = findBudget(id, people) !== null && canOpen(me, id, people);
    const isTrip =
      !isBudget && isId(id) && (await readTrip(id))?.members.includes(me.id);
    if (!isBudget && !isTrip) return fail('That budget was not found.', 404);
    await updatePerson(me.id, (latest) => {
      const { [id]: _, ...others } = latest.themes ?? {};
      return { ...latest, themes: theme ? { ...others, [id]: theme } : others };
    });
    return NextResponse.json({ ok: true });
  }
  if (body.action === 'create_budget' || body.action === 'update_budget') {
    return changeBudget(me, people, body);
  }
  if (body.action === 'shortcut_key') {
    const { key, shortcutHash } = newShortcutKey(me.id);
    await updatePerson(me.id, (latest) => ({ ...latest, shortcutHash }));
    return NextResponse.json({ ok: true, key });
  }
  if (body.action === 'budget_key') {
    const budget = await findOwnBudget(me, people, body.budget);
    if (!budget) return fail('That budget was not found.', 404);
    const turnOn = body.on === true;
    if (turnOn && !budget.canAdd) return fail('You can look at this but not change it.', 403);
    if (turnOn && budget.trip?.end) return fail('This budget has ended.');
    const id = String(body.budget);
    const made = turnOn ? newBudgetKey(me.id) : null;
    await updatePerson(me.id, (latest) => {
      const { [id]: _, ...others } = latest.budgetKeys ?? {};
      return { ...latest, budgetKeys: made ? { ...others, [id]: made.hash } : others };
    });
    return NextResponse.json({ ok: true, ...(made ? { key: made.key } : {}) });
  }
  return null;
}

/** Makes someone an admin, or puts them back to what they were. Admins are always in Home. */
function changeAdmin(person: Person, on: boolean, mustStay: boolean): Partial<Person> {
  if (on === isAdmin(person)) return {};
  if (on) return { role: 'admin', roleBefore: person.role, canRecord: true };
  const before = person.roleBefore ?? 'member';
  return { role: before === 'separate' && mustStay ? 'member' : before, roleBefore: undefined };
}

/** Why someone can't have this name, or null. */
function nameTaken(name: string, people: Person[], except?: EnvKey): string | null {
  const others = people.filter((person) => person.id !== except);
  const same = (other: string) => other.toLowerCase() === name.toLowerCase();
  if (others.some((person) => same(person.name))) return 'Someone already has that name.';
  // They can still sign in with it, and older backups mean them.
  const before = others.find((person) => allNames(person).some(same));
  return before ? `${before.name} had that name before. Choose another.` : null;
}

/** Changes only an admin can make. */
async function changeOthers(
  me: Person,
  people: Person[],
  body: Record<string, unknown>
): Promise<NextResponse> {
  if (me.role !== 'admin') return fail('Only an admin can do that.', 403);

  if (body.action === 'add') {
    const name = cleanName(body.name);
    if (!name) return fail('Enter a name using letters and numbers.');
    const taken = nameTaken(name, people);
    if (taken) return fail(taken);
    if (people.length >= MAX_PEOPLE) return fail('That is as many people as HomeKart can hold.');
    const color =
      COLORS.find((option) => !people.some((person) => person.color === option)) ??
      COLORS[people.length % COLORS.length];
    // In no budget until someone adds them to one.
    const role = isRole(body.role) ? body.role : 'separate';
    const { person, code } = newPerson({ id: newId(), name, color, role });
    await insertPeople([person]);
    return NextResponse.json({ ok: true, codes: [{ name, code }] });
  }

  const target = people.find((person) => person.id === body.id);
  if (!target) return fail('That person was not found.', 404);
  // An admin may change this and the details for themselves too.
  if (body.action === 'beta_budgets') {
    await updatePerson(target.id, (latest) => ({ ...latest, betaBudgets: body.on === true }));
    return NextResponse.json({ ok: true });
  }
  if (body.action === 'details') {
    const name = cleanName(body.name);
    if (!name) return fail('Enter a name using letters and numbers.');
    const taken = nameTaken(name, people, target.id);
    if (taken) return fail(taken);
    const color = COLORS.find((option) => option === body.color);
    if (!color) return fail('Choose one of the colors.');
    await updatePerson(target.id, (latest) => ({
      ...latest,
      name,
      pastNames: pastNamesAfter(latest, name),
      color,
    }));
    return NextResponse.json({ ok: true });
  }
  // So there is always an admin who can get in.
  if (target.id === me.id) return fail("You can't change your own access.");

  if (body.action === 'reset_code') {
    const code = starterCode();
    await updatePerson(target.id, (latest) => ({
      ...latest,
      ...newCode(code),
      mustChange: true,
      // A reset may be for a lost phone.
      passkeys: [],
    }));
    await clearPinAttempts(target.id);
    return NextResponse.json({ ok: true, codes: [{ name: target.name, code }] });
  }
  if (body.action === 'update') {
    const leaves = body.role === 'separate' || (body.admin === false && isAdmin(target));
    const problem = leaves && inHome(target) ? await stillPaying(target) : null;
    if (problem && body.role === 'separate') return fail(problem);
    await updatePerson(target.id, (latest) => ({
      ...latest,
      ...(isRole(body.role) ? { role: body.role } : {}),
      ...(typeof body.can_record === 'boolean' ? { canRecord: body.can_record } : {}),
      ...(typeof body.active === 'boolean' ? { active: body.active } : {}),
      ...(isBillsAccess(body.bills) ? { bills: body.bills } : {}),
      ...(body.role === 'separate' ? { bills: undefined } : {}),
      ...(typeof body.admin === 'boolean' ? changeAdmin(latest, body.admin, problem !== null) : {}),
    }));
    return NextResponse.json({ ok: true });
  }
  return fail('Nothing to change.');
}

export async function GET(req: NextRequest) {
  const denied = await requireApp(req);
  if (denied) return denied;
  try {
    const people = await getPeople(req);
    if (people.length === 0) return NextResponse.json({ on: false });
    const me = await getPerson(req);
    if (!me) return fail('Sign in first.', 401);
    const seesAll = isAdmin(me);
    const runs = runsHome(me);
    const month = getMaldivesMonthKey();
    const amounts = await Promise.all(
      people
        .flatMap((person) => person.budgets ?? [])
        .filter((budget) => canOpen(me, budget.id, people))
        .map(async ({ id }) => [id, (await readBudget(id, month, month, people)).amount])
    );
    return NextResponse.json({
      on: true,
      budget_amounts: Object.fromEntries(amounts),
      shared_with: {
        [me.id]: me.sharedWith,
        ...Object.fromEntries(
          (me.budgets ?? []).map((budget) => [budget.id, budget.sharedWith])
        ),
      },
      // Everyone in the separate budgets they can open, and what they may do there.
      budget_roles: Object.fromEntries(
        people
          .flatMap((owner) => (owner.budgets ?? []).map(({ id }) => id))
          .filter((id) => canOpen(me, id, people))
          .map((id) => [
            id,
            Object.fromEntries(
              people.flatMap((person) => {
                const role = budgetRole(person, id, people);
                return role ? [[person.id, role]] : [];
              })
            ),
          ])
      ),
      // For those who manage it, what each person may do with its bills.
      budget_bills: Object.fromEntries(
        people
          .flatMap((owner) => (owner.budgets ?? []).map(({ id }) => id))
          .filter((id) => budgetRole(me, id, people) === 'manager')
          .map((id) => [
            id,
            Object.fromEntries(
              people.map((person) => [person.id, budgetBillsAccess(person, id, people)])
            ),
          ])
      ),
      removed_budgets: (me.budgets ?? [])
        .filter((budget) => budget.removed)
        .map(({ id, name }) => ({ id, name })),
      has_shortcut_key: Boolean(me.shortcutHash),
      budget_keys: Object.keys(me.budgetKeys ?? {}),
      has_passkey: (me.passkeys ?? []).length > 0,
      people: people
        .filter((person) => seesAll || person.active)
        .map((person) => ({
          id: person.id,
          name: person.name,
          color: person.color,
          admin: isAdmin(person),
          in_home: inHome(person),
          home_role:
            inHome(me) && inHome(person) ? budgetRole(person, person.id, people) : null,
          ...(seesAll || (runs && inHome(person)) ? { bills: person.bills ?? 'none' } : {}),
          ...(seesAll
            ? {
                active: person.active,
                beta_budgets: person.betaBudgets === true,
                waiting: person.mustChange === true,
                role: person.role,
                can_record: person.canRecord,
              }
            : {}),
        })),
    });
  } catch (err) {
    console.error('Loading people failed', err);
    return fail('Could not load people.', 500);
  }
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) ?? {};
  try {
    const people = await getPeople(req);
    if (body.action === 'turn_on') {
      if (people.length > 0) return fail('Personal sign-ins are already on.', 409);
      return await turnOn(req, body);
    }
    const denied = await requireApp(req, true);
    if (denied) return denied;
    const me = await getPerson(req);
    if (!me) return fail('Sign in first.', 401);
    return (await changeSelf(me, people, body)) ?? (await changeOthers(me, people, body));
  } catch (err) {
    console.error('Changing people failed', err);
    return fail('Could not save. Try again.', 500);
  }
}
