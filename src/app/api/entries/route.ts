import { NextResponse } from 'next/server';
import { getSupabaseAdmin, parseSmartLine, getMaldivesMonthKey } from '@/lib/supabase';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const monthKey = searchParams.get('month') || getMaldivesMonthKey();
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from('homekart_entries')
      .select('*')
      .eq('month_key', monthKey)
      .order('created_at', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ entries: data || [] });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const monthKey = body.month_key || getMaldivesMonthKey();
    const supabase = getSupabaseAdmin();

    if (Array.isArray(body.lines)) {
      const rows = body.lines
        .map((line: string) => parseSmartLine(line))
        .filter((item: { items: string; amount: number } | null): item is { items: string; amount: number } => item !== null)
        .map((item: { items: string; amount: number }) => ({
          month_key: monthKey,
          items: item.items,
          amount: item.amount,
        }));

      if (rows.length === 0) {
        return NextResponse.json({ error: 'No valid lines found' }, { status: 400 });
      }

      const { data, error } = await supabase
        .from('homekart_entries')
        .insert(rows)
        .select();

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ entries: data || [] });
    }

    const items = typeof body.items === 'string' ? body.items.trim() : '';
    const amount = Number(body.amount);

    if (!items || isNaN(amount)) {
      return NextResponse.json({ error: 'Invalid items or amount' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('homekart_entries')
      .insert([{ month_key: monthKey, items, amount }])
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ entry: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id, items, amount } = body;

    if (!id || typeof items !== 'string' || !items.trim() || isNaN(Number(amount))) {
      return NextResponse.json({ error: 'Invalid update payload' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('homekart_entries')
      .update({ items: items.trim(), amount: Number(amount) })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ entry: data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Missing entry id' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from('homekart_entries')
      .delete()
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
