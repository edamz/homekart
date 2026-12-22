import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin, getMaldivesMonthKey } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const monthKey = searchParams.get('month');
    const trashed = searchParams.get('trashed') === 'true';

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from('homekart_entries')
      .select('id, month_key, items, amount, created_at, deleted_at')
      .order('created_at', { ascending: false });

    if (trashed) {
      query = query.not('deleted_at', 'is', null);
    } else {
      query = query.is('deleted_at', null);
      if (monthKey) {
        query = query.eq('month_key', monthKey);
      }
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
    }

    return NextResponse.json({ entries: data ?? [] }, { headers: NO_STORE_HEADERS });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const defaultMonth = getMaldivesMonthKey();
    const baseTime = Date.now();
    const supabase = getSupabaseAdmin();

    // Supports both bulk paste ({ entries: [...] }) and single insert
    const incoming: Array<{ month_key?: string; items: string; amount: number }> = Array.isArray(body.entries)
      ? body.entries
      : [body];

    const rows = incoming
      .filter((item) => item && typeof item.items === 'string' && item.items.trim())
      .map((item, idx) => ({
        month_key: item.month_key || body.month_key || defaultMonth,
        items: item.items.trim(),
        amount: Number(item.amount) || 0,
        // Stagger timestamps by 1s to preserve original paste order
        created_at: new Date(baseTime - idx * 1000).toISOString(),
        deleted_at: null,
      }));

    if (rows.length === 0) {
      return NextResponse.json({ error: 'No valid entries provided' }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const { data, error } = await supabase
      .from('homekart_entries')
      .insert(rows)
      .select('id, month_key, items, amount, created_at, deleted_at');

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
    }

    return NextResponse.json({ ok: true, created: data ?? [] }, { status: 201, headers: NO_STORE_HEADERS });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid request';
    return NextResponse.json({ error: message }, { status: 400, headers: NO_STORE_HEADERS });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, action, items, amount } = body as {
      id?: string;
      action?: 'restore' | 'update';
      items?: string;
      amount?: number;
    };

    if (!id) {
      return NextResponse.json({ error: 'Missing entry id' }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const supabase = getSupabaseAdmin();
    const patch: Record<string, unknown> = {};

    if (action === 'restore') {
      patch.deleted_at = null;
    } else {
      if (typeof items === 'string') patch.items = items.trim();
      if (typeof amount === 'number') patch.amount = amount;
    }

    const { data, error } = await supabase
      .from('homekart_entries')
      .update(patch)
      .eq('id', id)
      .select('id, month_key, items, amount, created_at, deleted_at')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
    }

    return NextResponse.json({ ok: true, entry: data }, { headers: NO_STORE_HEADERS });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid request';
    return NextResponse.json({ error: message }, { status: 400, headers: NO_STORE_HEADERS });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const permanent = searchParams.get('permanent') === 'true';
    const emptyTrash = searchParams.get('emptyTrash') === 'true';

    const supabase = getSupabaseAdmin();

    if (emptyTrash) {
      const { error } = await supabase
        .from('homekart_entries')
        .delete()
        .not('deleted_at', 'is', null);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
      }
      return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
    }

    if (!id) {
      return NextResponse.json({ error: 'Missing entry id' }, { status: 400, headers: NO_STORE_HEADERS });
    }

    if (permanent) {
      const { error } = await supabase
        .from('homekart_entries')
        .delete()
        .eq('id', id);
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
      }
      return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
    }

    // Soft-delete
    const { error } = await supabase
      .from('homekart_entries')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
    }

    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
