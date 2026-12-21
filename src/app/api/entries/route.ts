import { NextResponse } from 'next/server';
import { getSupabaseAdmin, parseSmartLine } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const isTrash = searchParams.get('trash') === 'true';
    const supabase = getSupabaseAdmin();

    if (isTrash) {
      const { data, error } = await supabase
        .from('homekart_entries')
        .select('*')
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false })
        .limit(50);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json(
        { entries: data || [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const month = searchParams.get('month');
    if (!month) {
      return NextResponse.json({ error: 'Missing month parameter' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('homekart_entries')
      .select('*')
      .eq('month_key', month)
      .is('deleted_at', null)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { entries: data || [] },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { month_key, items, amount, lines } = body;

    if (!month_key) {
      return NextResponse.json({ error: 'Missing month_key' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    if (Array.isArray(lines)) {
      const baseTime = Date.now();
      const rows = lines
        .map((line: string) => parseSmartLine(line))
        .filter((parsed): parsed is { items: string; amount: number } => parsed !== null)
        .map((parsed, idx) => ({
          month_key,
          items: parsed.items,
          amount: parsed.amount,
          created_at: new Date(baseTime + idx * 10).toISOString(),
        }));

      if (rows.length === 0) {
        return NextResponse.json({ entries: [] });
      }

      const { data, error } = await supabase
        .from('homekart_entries')
        .insert(rows)
        .select();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ entries: data });
    }

    if (!items || typeof amount !== 'number' || isNaN(amount)) {
      return NextResponse.json({ error: 'Invalid items or amount' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('homekart_entries')
      .insert([{ month_key, items: items.trim(), amount }])
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ entry: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid request';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id, items, amount, restore } = body;

    if (!id) {
      return NextResponse.json({ error: 'Missing entry id' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    if (restore === true) {
      const { data, error } = await supabase
        .from('homekart_entries')
        .update({ deleted_at: null })
        .eq('id', id)
        .select()
        .single();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ entry: data });
    }

    if (!items || typeof amount !== 'number' || isNaN(amount)) {
      return NextResponse.json({ error: 'Invalid update payload' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('homekart_entries')
      .update({ items: items.trim(), amount })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ entry: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid request';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const permanent = searchParams.get('permanent') === 'true';
    const emptyTrash = searchParams.get('empty_trash') === 'true';
    const supabase = getSupabaseAdmin();

    if (emptyTrash) {
      const { error } = await supabase
        .from('homekart_entries')
        .delete()
        .not('deleted_at', 'is', null);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    if (!id) {
      return NextResponse.json({ error: 'Missing entry id' }, { status: 400 });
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

    // Soft-delete: move entry to Recycle Bin
    const { error } = await supabase
      .from('homekart_entries')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid request';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
