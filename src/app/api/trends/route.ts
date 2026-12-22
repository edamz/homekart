import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface EntryRow {
  amount: number;
  created_at: string;
  deleted_at: string | null;
}

const NO_STORE_HEADERS = {
  'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
  Pragma: 'no-cache',
  Expires: '0',
};

function getLastSixMonths(): Array<{ key: string; label: string }> {
  const now = new Date();
  const months: Array<{ key: string; label: string }> = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    months.push({ key, label });
  }
  return months;
}

export async function GET() {
  // Single-query aggregation pattern excluding soft-deleted items (WHERE deleted_at IS NULL)
  // Replace `rows` with your Supabase single query:
  // const { data: rows } = await supabase
  //   .from('entries')
  //   .select('amount, created_at, deleted_at')
  //   .is('deleted_at', null)
  //   .gte('created_at', sixMonthsAgoIso);
  const rows: EntryRow[] = [];

  const buckets = getLastSixMonths().map((m) => ({
    month: m.key,
    label: m.label,
    total: 0,
    count: 0,
  }));

  const bucketMap = new Map(buckets.map((b) => [b.month, b]));

  for (const row of rows) {
    if (row.deleted_at !== null) continue;
    const key = row.created_at.slice(0, 7); // YYYY-MM
    const bucket = bucketMap.get(key);
    if (bucket) {
      bucket.total += Number(row.amount || 0);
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
}
