import { NextRequest, NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  parseSmartLine,
  getMaldivesMonthKey,
  getMaldivesDateKey,
} from '@/lib/supabase';

export async function GET(req: NextRequest) {
  try {
    const supabase = getSupabaseAdmin();
    const { searchParams } = new URL(req.url);

    if (searchParams.get('trash') === 'true') {
      const { data, error } = await supabase
        .from('homekart_entries')
        .select('*')
        .not('deleted_at', 'is', null)
        .order('deleted_at', { ascending: false });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ entries: data ?? [] });
    }

    if (searchParams.get('all') === 'true') {
      const { data, error } = await supabase
        .from('homekart_entries')
        .select('*')
        .is('deleted_at', null)
        .order('entry_date', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false });
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ entries: data ?? [] });
    }

    const monthKey = searchParams.get('month') || getMaldivesMonthKey();
    const { data, error } = await supabase
      .from('homekart_entries')
      .select('*')
      .eq('month_key', monthKey)
      .is('deleted_at', null)
      .order('entry_date', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ entries: data ?? [] });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const supabase = getSupabaseAdmin();
    const body = await req.json();
    const monthKey = body.month_key || getMaldivesMonthKey();
    const entryDate = body.entry_date || getMaldivesDateKey();

    if (Array.isArray(body.lines)) {
      const rows = body.lines
        .map((line: string) => parseSmartLine(String(line)))
        .filter((p: { items: string; amount: number } | null): p is { items: string; amount: number } => Boolean(p))
        .map((p: { items: string; amount: number }) => ({
          items: p.items,
          amount: p.amount,
          month_key: monthKey,
          entry_date: entryDate,
          deleted_at: null,
        }));

      if (rows.length === 0) {
        return NextResponse.json({ error: 'No valid lines to insert' }, { status: 400 });
      }

      const { data, error } = await supabase
        .from('homekart_entries')
        .insert(rows)
        .select();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ entries: data ?? [] }, { status: 201 });
    }

    const items = String(body.items ?? '').trim();
    const amount = Number(body.amount);
    if (!items || Number.isNaN(amount)) {
      return NextResponse.json({ error: 'Invalid items or amount' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('homekart_entries')
      .insert({
        items,
        amount,
        month_key: monthKey,
        entry_date: entryDate,
        deleted_at: null,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ entry: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const supabase = getSupabaseAdmin();
    const body = await req.json();
    const id = String(body.id ?? '').trim();
    if (!id) {
      return NextResponse.json({ error: 'Missing entry id' }, { status: 400 });
    }

    if (body.restore === true) {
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

    const updates: Record<string, unknown> = {};
    if (typeof body.items === 'string') updates.items = body.items.trim();
    if (body.amount !== undefined) updates.amount = Number(body.amount);
    if ('entry_date' in body) updates.entry_date = body.entry_date || null;

    const { data, error } = await supabase
      .from('homekart_entries')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ entry: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const supabase = getSupabaseAdmin();
    const { searchParams } = new URL(req.url);

    if (searchParams.get('empty_trash') === 'true') {
      const { error } = await supabase
        .from('homekart_entries')
        .delete()
        .not('deleted_at', 'is', null);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({ ok: true });
    }

    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Missing id' }, { status: 400 });
    }

    if (searchParams.get('permanent') === 'true') {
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
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Server error' },
      { status: 500 }
    );
  }
}
