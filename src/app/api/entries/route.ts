import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { parseSmartLine, getMaldivesMonthKey } from '@/lib/supabase';
import { isAuthorizedWrite, parseEnvKey } from '@/lib/shortcut-auth';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

interface ParsedEntryLine {
  items: string;
  amount: number;
}

function normalizeSmartLine(line: unknown): ParsedEntryLine | null {
  if (typeof line !== 'string') return null;
  const raw: unknown = parseSmartLine(line);
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { items?: unknown; amount?: unknown };
  if (typeof candidate.items !== 'string') return null;
  const amount = Number(candidate.amount);
  if (!candidate.items.trim() || !Number.isFinite(amount)) return null;
  return { items: candidate.items.trim(), amount };
}

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const envKey = parseEnvKey(searchParams.get('env'));
  const isTrash = searchParams.get('trash') === 'true';
  const isAll = searchParams.get('all') === 'true';
  const monthKey = searchParams.get('month') || getMaldivesMonthKey();

  let query = supabase
    .from('homekart_entries')
    .select('id, env_key, month_key, items, amount, entry_date, deleted_at, created_at')
    .eq('env_key', envKey);

  if (isTrash) {
    query = query.not('deleted_at', 'is', null).order('deleted_at', { ascending: false });
  } else {
    query = query.is('deleted_at', null);
    if (!isAll) {
      query = query.eq('month_key', monthKey);
    }
    query = query.order('created_at', { ascending: true });
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ entries: data ?? [] });
}

export async function POST(req: NextRequest) {
  if (!isAuthorizedWrite(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const envKey = parseEnvKey(body.env_key ?? body.env);
  const monthKey =
    typeof body.month_key === 'string' && body.month_key.trim()
      ? body.month_key.trim()
      : getMaldivesMonthKey();

  if (Array.isArray(body.lines)) {
    const rows = (body.lines as unknown[])
      .map((line: unknown) => normalizeSmartLine(line))
      .filter(
        (parsed: ParsedEntryLine | null): parsed is ParsedEntryLine =>
          parsed !== null
      )
      .map((parsed: ParsedEntryLine) => ({
        env_key: envKey,
        month_key: monthKey,
        items: parsed.items,
        amount: parsed.amount,
        entry_date: null,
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

    return NextResponse.json({ entries: data ?? [] }, { status: 201 });
  }

  let items = typeof body.items === 'string' ? body.items.trim() : '';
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

  const { data, error } = await supabase
    .from('homekart_entries')
    .insert({
      env_key: envKey,
      month_key: monthKey,
      items,
      amount,
      entry_date: entryDate,
    })
    .select('id, env_key, month_key, items, amount, entry_date, deleted_at, created_at')
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ entry: data }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!isAuthorizedWrite(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json();
  const id = typeof body.id === 'string' ? body.id : '';

  if (!id) {
    return NextResponse.json({ error: 'Missing entry id.' }, { status: 400 });
  }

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
    updates.entry_date = body.entry_date || null;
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

  return NextResponse.json({ entry: data });
}

export async function DELETE(req: NextRequest) {
  if (!isAuthorizedWrite(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const searchParams = req.nextUrl.searchParams;
  const envKey = parseEnvKey(searchParams.get('env'));
  const emptyTrash = searchParams.get('empty_trash') === 'true';
  const permanent = searchParams.get('permanent') === 'true';
  const id = searchParams.get('id');

  if (emptyTrash) {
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
