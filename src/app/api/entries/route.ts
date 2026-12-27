import { after, NextRequest, NextResponse } from 'next/server';
import { alertIfNearBudget } from '@/lib/budget';
import { capitalizeItems } from '@/lib/item-name';
import { fetchAllRows, getSupabaseAdmin, parseSmartLine, getMaldivesDateKey, getMaldivesMonthKey } from '@/lib/supabase';
import { notifyHomeEntries } from '@/lib/push';
import { getPerson, requireApp, requireList, findEntryEnv } from '@/lib/access';
import type { EnvKey } from '@/lib/people-types';
import { parseEnvKey } from '@/lib/shortcut-auth';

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

function normalizeSmartLine(line: unknown): ParsedEntryLine | null {
  if (typeof line !== 'string') return null;
  const raw: unknown = parseSmartLine(line);
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { items?: unknown; amount?: unknown };
  if (typeof candidate.items !== 'string') return null;
  const amount = Number(candidate.amount);
  if (!candidate.items.trim() || !Number.isFinite(amount)) return null;
  return { items: capitalizeItems(candidate.items.trim()), amount };
}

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
    const entries = await fetchAllRows((from, to) => {
      const query = buildQuery();
      // Reading in pages needs a fixed order. A month fits on one page, and older
      // pasted entries share a time, so there an id order would shuffle them.
      const ordered = isAll || isTrash ? query.order('id', { ascending: true }) : query;
      return ordered.range(from, to);
    });
    return NextResponse.json({ entries });
  } catch (err) {
    console.error('Loading entries failed', err);
    return NextResponse.json({ error: 'Could not load entries.' }, { status: 500 });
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
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    checkBudgetAfter(req, envKey);
    await tellHomeAfter(req, envKey, monthKey, rows);
    return NextResponse.json({ entries: data ?? [] }, { status: 201 });
  }

  let items = typeof body.items === 'string' ? capitalizeItems(body.items.trim()) : '';
  let amount = Number(body.amount);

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
      return NextResponse.json({ entry: existing });
    }
    return NextResponse.json({ error: 'Entry id already used.' }, { status: 409 });
  }

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  checkBudgetAfter(req, envKey);
  await tellHomeAfter(req, envKey, monthKey, [{ items, amount }]);
  return NextResponse.json({ entry: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const denied = await requireApp(req, true);
  if (denied) return denied;
  const supabase = getSupabaseAdmin();

  const body = await req.json();
  const id = typeof body.id === 'string' ? body.id : '';

  if (!id) {
    return NextResponse.json({ error: 'Missing entry id.' }, { status: 400 });
  }

  const target = await findEntryEnv(id);
  if (target.error) {
    return NextResponse.json({ error: target.error }, { status: 500 });
  }
  if (!target.envKey) {
    return NextResponse.json({ error: 'Entry not found.' }, { status: 404 });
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
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    checkBudgetAfter(req, target.envKey);
    return NextResponse.json({ entry: data });
  }

  const updates: Record<string, unknown> = {};
  if (typeof body.items === 'string' && body.items.trim()) {
    updates.items = body.items.trim();
  }
  if (body.amount !== undefined && Number.isFinite(Number(body.amount))) {
    updates.amount = Number(body.amount);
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
    return NextResponse.json({ error: error.message }, { status: 500 });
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

    const { error } = await supabase
      .from('homekart_entries')
      .delete()
      .eq('env_key', envKey)
      .not('deleted_at', 'is', null);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  }

  if (!id) {
    return NextResponse.json({ error: 'Missing entry id.' }, { status: 400 });
  }

  const target = await findEntryEnv(id);
  if (target.error) {
    return NextResponse.json({ error: target.error }, { status: 500 });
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
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  }

  const { error } = await supabase
    .from('homekart_entries')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
