import { inHome } from '@/lib/home-rules';
import { NextRequest, NextResponse } from 'next/server';
import {
  claimAttempt,
  claimPinAttempt,
  clearAttempts,
  clearMineCookie,
  clearPersonCookie,
  clearPinAttempts,
  getAppPasscode,
  getMineAccess,
  getPeople,
  getPerson,
  grantCookie,
  grantPersonCookie,
  isAppUnlocked,
  isMineLocked,
  renewAppCookie,
  requireApp,
  safeEqual,
} from '@/lib/access';
import { billsAccess, budgetBillsAccess } from '@/lib/bills';
import { readHomeInfo } from '@/lib/home-list';
import { budgetRole, codeProblem, hashCode, newCode, updatePerson, type Person } from '@/lib/people';
import { ownTitle } from '@/lib/budget-name';
import { HOME_PUSH, type OpenList } from '@/lib/people-types';
import { removeSubscription } from '@/lib/push';

export const dynamic = 'force-dynamic';

const MIN_RECOVERY_LENGTH = 16;

/** Who is signed in on this device and which lists they can open. */
async function describeSession(req: NextRequest, people: Person[]): Promise<NextResponse> {
  const person = await getPerson(req);
  if (!person) return NextResponse.json({ signin_required: true });
  const home = await readHomeInfo();
  const lists: OpenList[] = people
    .flatMap((owner) => [
      {
        id: owner.id,
        name: owner.name,
        title: owner.id === person.id ? ownTitle(person.role, home.name) : `${owner.name}’s Spending`,
        color: owner.color,
        own: owner.id === person.id,
      },
      ...(owner.budgets ?? []).map(({ id, name, color, sharedWith, billsOff, everyonesOff }) => ({
        id,
        name,
        color,
        own: owner.id === person.id,
        budget_of: owner.name,
        bills: budgetBillsAccess(person, id, people),
        bill_pay: billsOff !== true,
        everyones: everyonesOff !== true,
        is_shared: sharedWith.length > 0,
      })),
    ])
    .flatMap((list) => {
      const my_role = budgetRole(person, list.id, people);
      return my_role ? [{ ...list, my_role }] : [];
    })
    .sort((a, b) => Number(b.own) - Number(a.own));
  const res = NextResponse.json({
    me: {
      id: person.id,
      name: person.name,
      color: person.color,
      theme: person.theme ?? null,
      themes: person.themes ?? {},
      role: person.role,
      can_record: budgetRole(person, person.id, people) !== 'viewer',
      can_create_budgets: person.betaBudgets === true,
      bills: billsAccess(person),
      has_pin: person.hasPin === true,
      home_list: inHome(person) && home.since !== null,
      home_name: inHome(person) ? home.name : null,
    },
    must_change: person.mustChange === true,
    lists,
  });
  // The app calls this each time it opens, so a device in use stays signed in.
  grantPersonCookie(res, person);
  return res;
}

async function signIn(people: Person[], rawName: string, code: string): Promise<NextResponse> {
  const name = rawName.trim().toLowerCase();
  const active = people.filter((other) => other.active);
  const person =
    active.find((other) => other.name.toLowerCase() === name) ??
    active.find((other) => other.pastNames?.some((past) => past.toLowerCase() === name));
  const recovery = (process.env.HOMEKART_RECOVERY_CODE ?? '').trim();
  const isRecovery =
    person?.role === 'admin' && recovery.length >= MIN_RECOVERY_LENGTH && safeEqual(code, recovery);

  let signedIn: Person | null = null;
  if (person && isRecovery) {
    // Too long to guess, so it still works when wrong PINs have locked the admin out.
    signedIn = await updatePerson(person.id, (current) => ({ ...current, mustChange: true }));
  } else {
    const locked = await claimPinAttempt(person?.id ?? 'unknown');
    if (locked) return NextResponse.json({ error: locked }, { status: 429 });
    // The same work and answer for an unknown name, so names can't be found by trying.
    const hash = hashCode(code, person?.salt ?? 'unknown');
    if (person && safeEqual(hash, person.codeHash)) {
      // PINs from before they were told apart from longer codes.
      const unmarked = !person.hasPin && /^\d{4}$/.test(code);
      signedIn = unmarked
        ? await updatePerson(person.id, (current) => ({ ...current, hasPin: true }))
        : person;
    }
  }
  if (!signedIn) {
    return NextResponse.json({ error: 'That name or PIN is not right.' }, { status: 400 });
  }
  await clearPinAttempts(signedIn.id);
  const res = NextResponse.json({ ok: true });
  grantPersonCookie(res, signedIn);
  return res;
}

async function changeCode(person: Person, code: string, current: unknown): Promise<NextResponse> {
  const problem = codeProblem(code);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });

  if (person.mustChange) {
    if (safeEqual(hashCode(code, person.salt), person.codeHash)) {
      return NextResponse.json({ error: 'Choose a different PIN from the one you were given.' }, { status: 400 });
    }
  } else {
    const locked = await claimPinAttempt(person.id);
    if (locked) return NextResponse.json({ error: locked }, { status: 429 });
    const given = typeof current === 'string' ? current.trim() : '';
    if (!safeEqual(hashCode(given, person.salt), person.codeHash)) {
      return NextResponse.json({ error: person.hasPin ? 'Your current PIN is not right.' : 'Your current code is not right.' }, { status: 400 });
    }
    await clearPinAttempts(person.id);
  }

  const changed = await updatePerson(person.id, (latest) => ({
    ...latest,
    ...newCode(code),
    mustChange: false,
  }));
  if (!changed) throw new Error('Person not found');
  const res = NextResponse.json({ ok: true });
  grantPersonCookie(res, changed);
  return res;
}

export async function GET(req: NextRequest) {
  try {
    const people = await getPeople(req);
    if (people.length > 0) return await describeSession(req, people);
  } catch {
    return NextResponse.json({ error: 'Could not check access.' }, { status: 500 });
  }
  if (!isAppUnlocked(req)) {
    return NextResponse.json({ app_locked: true, mine_locked: true });
  }
  try {
    const res = NextResponse.json({ app_locked: false, mine_locked: await isMineLocked(req) });
    // The app calls this each time it opens, so a device in use stays unlocked.
    renewAppCookie(req, res);
    return res;
  } catch {
    return NextResponse.json({ error: 'Could not check access.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);

  try {
    const people = await getPeople(req);
    if (people.length > 0) {
      const person = await getPerson(req);
      if (body?.sign_out === true) {
        if (person && typeof body.endpoint === 'string') {
          const lists = people.flatMap(({ id, budgets = [] }) => [
            id,
            ...budgets.map((budget) => budget.id),
          ]);
          await Promise.all(
            [...lists, HOME_PUSH].map((id) => removeSubscription(id, body.endpoint))
          );
        }
        const res = NextResponse.json({ ok: true });
        clearPersonCookie(res);
        return res;
      }
      if (typeof body?.new_code === 'string') {
        if (!person) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
        return await changeCode(person, body.new_code.trim(), body.current_code);
      }
      if (typeof body?.name === 'string' && typeof body?.code === 'string') {
        return await signIn(people, body.name, body.code.trim());
      }
      return NextResponse.json({ error: 'Sign in with your name and PIN.' }, { status: 400 });
    }
  } catch (err) {
    console.error('Sign-in failed', err);
    return NextResponse.json({ error: 'Could not check access.' }, { status: 500 });
  }

  if (body?.lock_mine === true) {
    const res = NextResponse.json({ ok: true });
    clearMineCookie(res);
    return res;
  }

  const scope = typeof body?.passcode === 'string' ? 'app' : 'mine';
  const guess = scope === 'app' ? body.passcode : body?.pin;
  if (typeof guess !== 'string') {
    return NextResponse.json({ error: 'Missing passcode or PIN.' }, { status: 400 });
  }

  if (scope === 'mine') {
    const denied = await requireApp(req);
    if (denied) return denied;
  }

  try {
    const expected = scope === 'app' ? getAppPasscode() : (await getMineAccess()).pin;
    if (!expected) return NextResponse.json({ ok: true });

    if (!(await claimAttempt(scope))) {
      return NextResponse.json(
        { error: 'Too many attempts. Try again in 15 minutes.' },
        { status: 429 }
      );
    }
    if (!safeEqual(guess.trim(), expected)) {
      return NextResponse.json(
        { error: scope === 'app' ? 'Incorrect passcode' : 'Incorrect PIN' },
        { status: 400 }
      );
    }

    await clearAttempts(scope);
    const res = NextResponse.json({ ok: true });
    grantCookie(res, scope, expected);
    return res;
  } catch {
    return NextResponse.json({ error: 'Could not check access.' }, { status: 500 });
  }
}
