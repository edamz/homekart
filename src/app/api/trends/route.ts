import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

function shiftMonthKey(monthKey: string, delta: number): string {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(year, month - 1 + delta, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const baseMonth = searchParams.get('month');
    if (!baseMonth || !/^\d{4}-\d{2}$/.test(baseMonth)) {
      return NextResponse.json({ error: 'Invalid month' }, { status: 400 });
    }

    const keys = [-5, -4, -3, -2, -1, 0].map((offset) =>
      shiftMonthKey(baseMonth, offset)
    );

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('homekart_entries')
      .select('month_key, amount')
      .in('month_key', keys)
      .is('deleted_at', null);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const totalsMap: Record<string, { total: number; count: number }> = {};
    for (const k of keys) {
      totalsMap[k] = { total: 0, count: 0 };
    }

    for (const row of data || []) {
      if (totalsMap[row.month_key]) {
        totalsMap[row.month_key].total += Number(row.amount || 0);
        totalsMap[row.month_key].count += 1;
      }
    }

    return NextResponse.json(
      { keys, totals: totalsMap },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
