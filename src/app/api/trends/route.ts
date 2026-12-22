import { NextResponse } from 'next/server';
import { getSupabaseAdmin, getMaldivesMonthKey } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

function getLastSixMonthKeys(): Array<{ key: string; label: string }> {
  const currentKey = getMaldivesMonthKey(); // YYYY-MM
  const [y, m] = currentKey.split('-').map(Number);
  const months: Array<{ key: string; label: string }> = [];

  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    months.push({ key, label });
  }

  return months;
}

export async function GET() {
  try {
    const lastSix = getLastSixMonthKeys();
    const keys = lastSix.map((m) => m.key);
    const supabase = getSupabaseAdmin();

    // Single query covering all 6 months, excluding soft-deleted entries
    const { data, error } = await supabase
      .from('homekart_entries')
      .select('month_key, amount')
      .is('deleted_at', null)
      .in('month_key', keys);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE_HEADERS });
    }

    const buckets = lastSix.map((m) => ({
      month: m.key,
      label: m.label,
      total: 0,
      count: 0,
    }));
    const bucketMap = new Map(buckets.map((b) => [b.month, b]));

    for (const row of data ?? []) {
      const bucket = bucketMap.get(row.month_key);
      if (bucket) {
        bucket.total += Number(row.amount) || 0;
        bucket.count += 1;
      }
    }

    const currentMonthTotal = buckets[buckets.length - 1]?.total ?? 0;
    const previousMonthTotal = buckets[buckets.length - 2]?.total ?? 0;
    const momDelta = currentMonthTotal - previousMonthTotal;
    const momPercent = previousMonthTotal > 0 ? (momDelta / previousMonthTotal) * 100 : null;

    return NextResponse.json(
      {
        months: buckets,
        currentMonthTotal,
        previousMonthTotal,
        momDelta,
        momPercent,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Server error';
    return NextResponse.json({ error: message }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
