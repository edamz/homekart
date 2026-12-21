import { NextResponse } from 'next/server';
import { getSupabaseAdmin, parseSmartLine } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const month = searchParams.get('month');

    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json({ error: 'Valid month (YYYY-MM) is required' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('homekart_entries')
      .select('*')
      .eq('month_key', month)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { entries: data || [] },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const monthKey = body?.month_key;

    if (!monthKey || !/^\d{4}-\d{2}$/.test(monthKey)) {
      return NextResponse.json({ error: 'Valid month_key is required' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    // Bulk paste mode
    if (Array.isArray(body?.lines)) {
      const baseTime = Date.now();
      const rows = body.lines
        .map((line: unknown, idx: number) => {
          if (typeof line !== 'string') return null;
          const parsed = parseSmartLine(line);
          if (!parsed) return null;
          return {
            month_key: monthKey,
            items: parsed.items,
            amount: parsed.amount,
            created_at: new Date(baseTime + idx * 10).toISOString(),
          };
        })
        .filter(Boolean);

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

    // Single item mode
    const items = typeof body?.items === 'string' ? body.items.trim() : '';
    const amount = Number(body?.amount);

    if (!items || isNaN(amount)) {
      return NextResponse.json({ error: 'Valid items and amount are required' }, { status: 400 });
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
    const message = err instanceof Error ? err.message : 'Invalid request';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const id = body?.id;
    const items = typeof body?.items === 'string' ? body.items.trim() : '';
    const amount = Number(body?.amount);

    if (!id || !items || isNaN(amount)) {
      return NextResponse.json({ error: 'Valid id, items, and amount are required' }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('homekart_entries')
      .update({ items, amount })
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

    if (!id) {
      return NextResponse.json({ error: 'Entry id is required' }, { status: 400 });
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
