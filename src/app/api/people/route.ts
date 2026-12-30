import { round } from '@/lib/money';
import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { monthName } from '@/lib/home-notices';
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
import { readHomeListSince, setHomeList, setHomeName } from '@/lib/home-list';
import {
  canOpen,
  codeProblem,
  findBudget,
  newCode,
  newBudgetKey,
  newShortcutKey,
  PERSON_PREFIX,
  starterCode,
  updatePerson,
  type Person,
} from '@/lib/people';
import { APP_THEMES, BILLS_ACCESS, canSeeHome, COLORS, ROLES, type BillsAccess, type Role } from '@/lib/people-types';
import { getMaldivesMonthKey, getSupabaseAdmin } from '@/lib/supabase';
import { isId, readTrip } from '@/lib/trips';

export const dynamic = 'force-dynamic';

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
  if (!me.canRecord) return fail('You can look but not change anything.', 403);
  const budgets = me.budgets ?? [];
  const taken = (name: string, except?: unknown) =>
    budgets.some(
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
    if (taken(name)) return fail('You already have a budget with that name.');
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

  const target = budgets.find((budget) => budget.id === body.id);
  if (!target) return fail('That budget was not found.', 404);
  const name = body.name === undefined ? target.name : cleanName(body.name);
  if (!name) return fail('Enter a name using letters and numbers.');
  if (taken(name, target.id)) return fail('You already have a budget with that name.');
  await updatePerson(me.id, (latest) => ({
    ...latest,
    budgets: latest.budgets?.map((budget) =>
      budget.id === target.id
        ? {
            ...budget,
            name,
            pastNames: [...new Set([...(budget.pastNames ?? []), budget.name])].filter(
              (other) => other !== name
            ),
            ...(typeof body.removed === 'boolean' ? { removed: body.removed } : {}),
          }
        : budget
    ),
  }));
  return NextResponse.json({ ok: true });
}

/** Changes a person makes for themselves. */
async function changeSelf(
  me: Person,
  people: Person[],
  body: Record<string, unknown>
): Promise<NextResponse | null> {
  if (body.action === 'home_name') {
    if (!canSeeHome(me.role) || !me.canRecord) {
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
    const list = body.list ?? me.id;
    if (list !== me.id && !me.budgets?.some((budget) => budget.id === list)) {
      return fail('Only the person who made a budget can share it.', 403);
    }
    const toggle = (shared: string[]) => [
      ...shared.filter((id) => id !== other.id),
      ...(body.on === true ? [other.id] : []),
    ];
    await updatePerson(me.id, (latest) =>
      list === me.id
        ? { ...latest, sharedWith: toggle(latest.sharedWith) }
        : {
            ...latest,
            budgets: latest.budgets?.map((budget) =>
              budget.id === list ? { ...budget, sharedWith: toggle(budget.sharedWith) } : budget
            ),
          }
    );
    const budget = me.budgets?.find((other) => other.id === list);
    const before = budget?.sharedWith ?? me.sharedWith;
    if (body.on === true && !before.includes(other.id)) {
      await saveToInbox([other.id], {
        kind: 'shared',
        title: `${me.name} shared ${budget?.name ?? 'their spending'} with you`,
        body: 'Tap to open it',
        url: `/?list=${list}`,
        about: { list: String(list) },
      });
    }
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
    if (turnOn && !me.canRecord) return fail('You can look at this but not change it.', 403);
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
    if (people.some((person) => person.name.toLowerCase() === name.toLowerCase())) {
      return fail('Someone already has that name.');
    }
    if (people.length >= MAX_PEOPLE) return fail('That is as many people as HomeKart can hold.');
    const color =
      COLORS.find((option) => !people.some((person) => person.color === option)) ??
      COLORS[people.length % COLORS.length];
    const role = isRole(body.role) ? body.role : 'member';
    const { person, code } = newPerson({ id: newId(), name, color, role });
    await insertPeople([person]);
    return NextResponse.json({ ok: true, codes: [{ name, code }] });
  }

  if (body.action === 'home_list') {
    await setHomeList(body.on === true);
    return NextResponse.json({ ok: true });
  }

  const target = people.find((person) => person.id === body.id);
  if (!target) return fail('That person was not found.', 404);
  // The one thing an admin may change for themselves.
  if (body.action === 'beta_budgets') {
    await updatePerson(target.id, (latest) => ({ ...latest, betaBudgets: body.on === true }));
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
    if (body.role === 'separate' && inHome(target)) {
      const now = getMaldivesMonthKey();
      const start = homeBudgetStart();
      const month = await leavePlans(target.id, now > start ? now : start);
      if (month) {
        return fail(
          `${target.name} has a contribution or budget in ${monthName(month)}. Open that month in Budget, tap their name under Contributions and remove it first.`
        );
      }
    }
    await updatePerson(target.id, (latest) => ({
      ...latest,
      ...(isRole(body.role) ? { role: body.role } : {}),
      ...(typeof body.can_record === 'boolean' ? { canRecord: body.can_record } : {}),
      ...(typeof body.active === 'boolean' ? { active: body.active } : {}),
      ...(isBillsAccess(body.bills) ? { bills: body.bills } : {}),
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
    const isAdmin = me.role === 'admin';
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
      // Everyone in the separate budgets they can open, whoever made them.
      in_budget: Object.fromEntries(
        people
          .flatMap((owner) => (owner.budgets ?? []).map((budget) => ({ owner, ...budget })))
          .filter(({ id }) => canOpen(me, id, people))
          .map(({ id, owner, sharedWith }) => [id, [owner.id, ...sharedWith]])
      ),
      removed_budgets: (me.budgets ?? [])
        .filter((budget) => budget.removed)
        .map(({ id, name }) => ({ id, name })),
      has_shortcut_key: Boolean(me.shortcutHash),
      budget_keys: Object.keys(me.budgetKeys ?? {}),
      ...(isAdmin ? { home_list: (await readHomeListSince()) !== null } : {}),
      has_passkey: (me.passkeys ?? []).length > 0,
      people: people
        .filter((person) => isAdmin || person.active)
        .map((person) => ({
          id: person.id,
          name: person.name,
          color: person.color,
          in_home: inHome(person),
          ...(isAdmin
            ? {
                role: person.role,
                can_record: person.canRecord,
                active: person.active,
                beta_budgets: person.betaBudgets === true,
                bills: person.bills ?? 'none',
                waiting: person.mustChange === true,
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
