import { round } from '@/lib/money';
import { after, NextRequest, NextResponse } from 'next/server';
import { alertIfNearBudget } from '@/lib/budget';
import { rearrange } from '@/lib/rearrange';
import { isCategoryId } from '@/lib/categories';
import { removeTypes, saveTypes, withTypes } from '@/lib/category-store';
import { capitalizeItems } from '@/lib/item-name';
import { fetchAllRows, getSupabaseAdmin, parseSmartLine, getMaldivesDateKey, getMaldivesMonthKey } from '@/lib/supabase';
import { databaseProblem } from '@/lib/problems';
import { notifyHomeEntries } from '@/lib/push';
import { getPeople, getPerson, requireApp, requireList, findEntryEnv } from '@/lib/access';
import type { EnvKey } from '@/lib/people-types';
import { recorders, saveRecorder } from '@/lib/recorders';
import { parseEnvKey } from '@/lib/shortcut-auth';

/** More than anyone buys in a day, and still a short enough address to ask for. */
const MAX_ARRANGED = 150;

interface ParsedEntryLine {
  items: string;
  amount: number;
}

/** Runs once the reply is sent, so saving stays quick. */
function checkBudgetAfter(req: NextRequest, envKey: EnvKey) {
  const { origin } = req.nextUrl;
  after(() => alertIfNearBudget(envKey, origin));
}

/** Tells the others in the home budget, once the reply is sent. */
async function tellHomeAfter(
  req: NextRequest,
  envKey: EnvKey,
  monthKey: string,
  entries: ParsedEntryLine[]
) {
  const { origin } = req.nextUrl;
  const by = (await getPerson(req))?.id ?? envKey;
  after(() => notifyHomeEntries({ by, envKey, monthKey, entries, origin }));
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function invalidDate(value: string) {
  return NextResponse.json({ error: `${value} is not a valid date.` }, { status: 400 });
}

/** Says what an added item went on. It is added already, so a problem here only leaves that out. */
async function withType<T extends { id: string }>(entry: T, type: unknown): Promise<T & { type?: string }> {
  if (!isCategoryId(type)) return entry;
  try {
    await saveTypes(new Map([[entry.id, type]]));
    return { ...entry, type };
  } catch (err) {
    console.error('Saving the category failed', err);
    return entry;
  }
}

function normalizeSmartLine(line: unknown): ParsedEntryLine | null {
  if (typeof line !== 'string') return null;
  const raw: unknown = parseSmartLine(line);
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { items?: unknown; amount?: unknown };
  if (typeof candidate.items !== 'string') return null;
  const amount = round(Number(candidate.amount));
  if (!candidate.items.trim() || !Number.isFinite(amount)) return null;
  return { items: capitalizeItems(candidate.items.trim()), amount };
}

/** What was deleted for good leaves nothing behind. Nothing shows it, so a problem can wait. */
const forgetTypes = (ids: string[]) =>
  Promise.all([removeTypes(ids), recorders.remove(ids)]).catch((err) =>
    console.error('Clearing categories failed', err)
  );

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const envKey = parseEnvKey(searchParams.get('env'));
  const denied = (await requireApp(req)) ?? (await requireList(req, envKey));
  if (denied) return denied;
  const supabase = getSupabaseAdmin();

  const isTrash = searchParams.get('trash') === 'true';
  const isAll = searchParams.get('all') === 'true';
  const monthKey = searchParams.get('month') || getMaldivesMonthKey();

  const buildQuery = () => {
    const query = supabase
      .from('homekart_entries')
      .select('id, env_key, month_key, items, amount, entry_date, deleted_at, created_at')
      .eq('env_key', envKey);
    if (isTrash) {
      return query.not('deleted_at', 'is', null).order('deleted_at', { ascending: false });
    }
    const live = query.is('deleted_at', null);
    return (isAll ? live : live.eq('month_key', monthKey)).order('created_at', { ascending: true });
  };

  try {
    const loading = fetchAllRows<{ id: string }>((from, to) => {
      const query = buildQuery();
      // Reading in pages needs a fixed order. A month fits on one page, and older
      // pasted entries share a time, so there an id order would shuffle them.
      const ordered = isAll || isTrash ? query.order('id', { ascending: true }) : query;
      return ordered.range(from, to);
    });
    return NextResponse.json(await withTypes(envKey, loading));
  } catch (err) {
    console.error('Loading entries failed', err);
    return NextResponse.json({ error: 'Could not load spending.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const denied = await requireApp(req, true);
  if (denied) return denied;
  const supabase = getSupabaseAdmin();

  const body = await req.json();
  const envKey = parseEnvKey(body.env_key ?? body.env);
  const envDenied = await requireList(req, envKey, true);
  if (envDenied) return envDenied;

  const monthKey =
    typeof body.month_key === 'string' && body.month_key.trim()
      ? body.month_key.trim()
      : getMaldivesMonthKey();

  if (Array.isArray(body.lines)) {
    // Today, unless pasting into another month, where the day isn't known.
    const today = getMaldivesDateKey();
    const entryDate = today.startsWith(monthKey) ? today : null;
    const now = Date.now();
    const rows = (body.lines as unknown[])
      .map((line: unknown) => normalizeSmartLine(line))
      .filter(
        (parsed: ParsedEntryLine | null): parsed is ParsedEntryLine =>
          parsed !== null
      )
      .map((parsed: ParsedEntryLine, i) => ({
        env_key: envKey,
        month_key: monthKey,
        items: parsed.items,
        amount: parsed.amount,
        entry_date: entryDate,
        // A moment apart, so they stay in the order pasted.
        created_at: new Date(now + i).toISOString(),
      }));

    if (rows.length === 0) {
      return NextResponse.json({ entries: [] });
    }

    const { data, error } = await supabase
      .from('homekart_entries')
      .insert(rows)
      .select('id, env_key, month_key, items, amount, entry_date, deleted_at, created_at');

    if (error) {
      return databaseProblem(error, 'add these');
    }

    await saveRecorder(
      envKey,
      (data ?? []).map((row) => row.id),
      (await getPerson(req))?.id,
      await getPeople(req)
    );
    checkBudgetAfter(req, envKey);
    await tellHomeAfter(req, envKey, monthKey, rows);
    return NextResponse.json({ entries: data ?? [] }, { status: 201 });
  }

  let items = typeof body.items === 'string' ? capitalizeItems(body.items.trim()) : '';
  let amount = round(Number(body.amount));

  if ((!items || !Number.isFinite(amount)) && typeof body.text === 'string') {
    const parsed = normalizeSmartLine(body.text);
    if (parsed) {
      items = parsed.items;
      amount = parsed.amount;
    }
  }

  if (!items || !Number.isFinite(amount)) {
    return NextResponse.json(
      { error: 'Provide valid items and amount (or text).' },
      { status: 400 }
    );
  }

  const entryDate =
    typeof body.entry_date === 'string' && body.entry_date.trim()
      ? body.entry_date.trim()
      : null;
  if (entryDate && !isRealDate(entryDate)) return invalidDate(entryDate);

  const id = typeof body.id === 'string' ? body.id : null;
  if (id && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ error: 'Invalid entry id.' }, { status: 400 });
  }

  const { data, error } = await supabase
    .from('homekart_entries')
    .insert({
      ...(id ? { id } : {}),
      env_key: envKey,
      month_key: monthKey,
      items,
      amount,
      entry_date: entryDate,
    })
    .select('id, env_key, month_key, items, amount, entry_date, deleted_at, created_at')
    .single();

  // The same entry sent again, because the first reply never reached the phone.
  if (id && error?.code === '23505') {
    const { data: existing } = await supabase
      .from('homekart_entries')
      .select('id, env_key, month_key, items, amount, entry_date, deleted_at, created_at')
      .eq('id', id)
      .maybeSingle();
    if (existing && parseEnvKey(existing.env_key) === envKey) {
      return NextResponse.json({ entry: await withType(existing, body.type) });
    }
    return NextResponse.json({ error: 'Entry id already used.' }, { status: 409 });
  }

  if (error) {
    return databaseProblem(error, 'add this');
  }

  await saveRecorder(envKey, [data.id], (await getPerson(req))?.id, await getPeople(req));
  checkBudgetAfter(req, envKey);
  await tellHomeAfter(req, envKey, monthKey, [{ items, amount }]);
  return NextResponse.json({ entry: await withType(data, body.type) }, { status: 201 });
}

/** Puts a day's items in another order, which is the one they were added in. */
async function arrange(req: NextRequest, body: { env_key?: unknown; order: unknown[] }) {
  const envKey = parseEnvKey(body.env_key);
  const envDenied = await requireList(req, envKey, true);
  if (envDenied) return envDenied;
  const ids = body.order.filter((id): id is string => typeof id === 'string');
  if (ids.length < 2 || ids.length > MAX_ARRANGED) {
    return NextResponse.json({ error: 'Nothing to change.' }, { status: 400 });
  }
  const table = () => getSupabaseAdmin().from('homekart_entries');
  const { data, error } = await table()
    .select('id, created_at')
    .eq('env_key', envKey)
    .is('deleted_at', null)
    .in('id', ids);
  if (error) return databaseProblem(error, 'save the order');
  const rows = (data ?? []).map((row) => ({ id: row.id, added: String(row.created_at) }));
  // The app shows the first one added at the top here, and the last one in a short-term budget.
  const times = rearrange(rows, [...ids].reverse());
  const results = await Promise.all(
    rows
      .filter(({ id, added }) => Date.parse(times.get(id) ?? '') !== Date.parse(added))
      .map(({ id }) =>
        table()
          .update({ created_at: times.get(id) })
          .eq('id', id)
          .eq('env_key', envKey)
      )
  );
  const failed = results.find((result) => result.error)?.error;
  return failed ? databaseProblem(failed, 'save the order') : NextResponse.json({ ok: true });
}

export async function PATCH(req: NextRequest) {
  const denied = await requireApp(req, true);
  if (denied) return denied;
  const supabase = getSupabaseAdmin();

  const body = await req.json();
  if (Array.isArray(body.order)) return arrange(req, body);
  const id = typeof body.id === 'string' ? body.id : '';

  if (!id) {
    return NextResponse.json({ error: 'Missing entry id.' }, { status: 400 });
  }

  const target = await findEntryEnv(id);
  if (target.error) {
    return databaseProblem(target.error, 'find this');
  }
  if (!target.envKey) {
    return NextResponse.json({ error: 'This was not found.' }, { status: 404 });
  }
  const envDenied = await requireList(req, target.envKey, true);
  if (envDenied) return envDenied;

  if (body.restore === true) {
    const { data, error } = await supabase
      .from('homekart_entries')
      .update({ deleted_at: null })
      .eq('id', id)
      .select('id, env_key, month_key, items, amount, entry_date, deleted_at, created_at')
      .single();

    if (error) {
      return databaseProblem(error, 'bring this back');
    }

    checkBudgetAfter(req, target.envKey);
    return NextResponse.json({ entry: data });
  }

  // Left out by a change that says nothing about it.
  if (body.type !== undefined) {
    try {
      if (isCategoryId(body.type)) await saveTypes(new Map([[id, body.type]]));
      else await removeTypes([id]);
    } catch (err) {
      console.error('Saving the category failed', err);
      return NextResponse.json({ error: 'Could not save the change. Try again.' }, { status: 500 });
    }
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.items === 'string' && body.items.trim()) {
    updates.items = body.items.trim();
  }
  if (body.amount !== undefined && Number.isFinite(Number(body.amount))) {
    updates.amount = round(Number(body.amount));
  }
  if (body.entry_date !== undefined) {
    if (body.entry_date && !isRealDate(String(body.entry_date))) {
      return invalidDate(String(body.entry_date));
    }
    updates.entry_date = body.entry_date || null;
  }
  if (typeof body.month_key === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(body.month_key)) {
    updates.month_key = body.month_key;
  }

  const { data, error } = await supabase
    .from('homekart_entries')
    .update(updates)
    .eq('id', id)
    .select('id, env_key, month_key, items, amount, entry_date, deleted_at, created_at')
    .single();

  if (error) {
    return databaseProblem(error, 'save the change');
  }

  checkBudgetAfter(req, target.envKey);
  return NextResponse.json({ entry: data });
}

export async function DELETE(req: NextRequest) {
  const denied = await requireApp(req, true);
  if (denied) return denied;
  const supabase = getSupabaseAdmin();

  const searchParams = req.nextUrl.searchParams;
  const envKey = parseEnvKey(searchParams.get('env'));
  const emptyTrash = searchParams.get('empty_trash') === 'true';
  const permanent = searchParams.get('permanent') === 'true';
  const id = searchParams.get('id');

  if (emptyTrash) {
    const envDenied = await requireList(req, envKey, true);
    if (envDenied) return envDenied;

    const { data, error } = await supabase
      .from('homekart_entries')
      .delete()
      .eq('env_key', envKey)
      .not('deleted_at', 'is', null)
      .select('id');

    if (error) {
      return databaseProblem(error, 'empty the Recycle Bin');
    }
    await forgetTypes((data ?? []).map((row) => row.id));

    return NextResponse.json({ ok: true });
  }

  if (!id) {
    return NextResponse.json({ error: 'Missing entry id.' }, { status: 400 });
  }

  const target = await findEntryEnv(id);
  if (target.error) {
    return databaseProblem(target.error, 'find this');
  }
  // Already gone, e.g. removed from another device.
  if (!target.envKey) return NextResponse.json({ ok: true });
  const envDenied = await requireList(req, target.envKey, true);
  if (envDenied) return envDenied;

  if (permanent) {
    const { error } = await supabase
      .from('homekart_entries')
      .delete()
      .eq('id', id);

    if (error) {
      return databaseProblem(error, 'delete this');
    }
    await forgetTypes([id]);

    return NextResponse.json({ ok: true });
  }

  const { error } = await supabase
    .from('homekart_entries')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id);

  if (error) {
    return databaseProblem(error, 'delete this');
  }

  return NextResponse.json({ ok: true });
}
