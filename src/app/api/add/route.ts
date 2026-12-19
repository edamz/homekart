import { NextResponse } from 'next/server';
import { getSupabaseAdmin, parseSmartLine, getMaldivesMonthKey } from '@/lib/supabase';

export async function POST(request: Request) {
  try {
    const expectedSecret = process.env.SHORTCUT_API_SECRET;
    const providedKey = request.headers.get('x-api-key');

    if (expectedSecret && providedKey !== expectedSecret) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const rawEntry = body?.entry;

    if (!rawEntry || typeof rawEntry !== 'string') {
      return NextResponse.json({ error: 'Missing entry text' }, { status: 400 });
    }

    const parsed = parseSmartLine(rawEntry);
    if (!parsed) {
      return NextResponse.json(
        { error: 'Entry must end with price, e.g. "Eggs, chicken 210"' },
        { status: 400 }
      );
    }

    const monthKey = body.month_key || getMaldivesMonthKey();
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from('homekart_entries')
      .insert([
        {
          month_key: monthKey,
          items: parsed.items,
          amount: parsed.amount,
        },
      ])
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      message: `HomeKart Added: ${parsed.items} (${parsed.amount})`,
      entry: data,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Invalid request';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
