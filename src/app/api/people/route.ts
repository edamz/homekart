import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  claimAttempt,
  clearAttempts,
  getMineAccess,
  getPeople,
  getPerson,
  grantPersonCookie,
  requireApp,
  requireList,
  safeEqual,
} from '@/lib/access';
import {
  codeProblem,
  newCode,
  newShortcutKey,
  PERSON_PREFIX,
  starterCode,
  updatePerson,
  type Person,
} from '@/lib/people';
import { COLORS, ROLES, type Role } from '@/lib/people-types';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const MAX_PEOPLE = 12;
const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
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

const newId = () => `p${randomBytes(6).toString('hex')}`;

/** Replaces the household passcode and Adam's PIN with a sign-in for each person. */
async function turnOn(req: NextRequest, body: Record<string, unknown>): Promise<NextResponse> {
  const denied = (await requireApp(req, true)) ?? (await requireList(req, 'mine', true));
  if (denied) return denied;

  const { pin, shared } = await getMineAccess();
  if (pin) {
    // While Adam's list is shared it opens without the PIN, so always ask here.
    if (!(await claimAttempt('mine'))) {
      return fail('Too many attempts. Try again in 15 minutes.', 429);
    }
    if (!safeEqual(String(body.pin ?? '').trim(), pin)) return fail("Adam's PIN is not right.");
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
    newPerson({ id: newId(), name: 'Amaany', color: 'cyan', role: 'separate' }, 3),
  ];
  await insertPeople([adam, ...others.map(({ person }) => person)]);

  const res = NextResponse.json({
    ok: true,
    codes: others.map((other) => ({ name: other.person.name, code: other.code })),
  });
  grantPersonCookie(res, adam);
  return res;
}

/** Changes a person makes for themselves. */
async function changeSelf(
  me: Person,
  people: Person[],
  body: Record<string, unknown>
): Promise<NextResponse | null> {
  if (body.action === 'share') {
    const other = people.find((person) => person.id === body.id && person.id !== me.id);
    if (!other) return fail('That person was not found.', 404);
    const changed = await updatePerson(me.id, (latest) => ({
      ...latest,
      sharedWith: [
        ...latest.sharedWith.filter((id) => id !== other.id),
        ...(body.on === true ? [other.id] : []),
      ],
    }));
    return NextResponse.json({ ok: true, shared_with: changed?.sharedWith ?? [] });
  }
  if (body.action === 'shortcut_key') {
    const { key, shortcutHash } = newShortcutKey(me.id);
    await updatePerson(me.id, (latest) => ({ ...latest, shortcutHash }));
    return NextResponse.json({ ok: true, key });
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
    const name = String(body.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 20);
    if (!name || /[,"\r\n]/.test(name)) return fail('Enter a name.');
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

  const target = people.find((person) => person.id === body.id);
  if (!target) return fail('That person was not found.', 404);
  // So there is always an admin who can get in.
  if (target.id === me.id) return fail("You can't change your own access.");

  if (body.action === 'reset_code') {
    const code = starterCode();
    await updatePerson(target.id, (latest) => ({ ...latest, ...newCode(code), mustChange: true }));
    await clearAttempts(`person-${target.id}`);
    return NextResponse.json({ ok: true, codes: [{ name: target.name, code }] });
  }
  if (body.action === 'update') {
    await updatePerson(target.id, (latest) => ({
      ...latest,
      ...(isRole(body.role) ? { role: body.role } : {}),
      ...(typeof body.can_record === 'boolean' ? { canRecord: body.can_record } : {}),
      ...(typeof body.active === 'boolean' ? { active: body.active } : {}),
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
    return NextResponse.json({
      on: true,
      shared_with: me.sharedWith,
      has_shortcut_key: Boolean(me.shortcutHash),
      people: people
        .filter((person) => isAdmin || person.active)
        .map((person) => ({
          id: person.id,
          name: person.name,
          color: person.color,
          ...(isAdmin
            ? {
                role: person.role,
                can_record: person.canRecord,
                active: person.active,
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
