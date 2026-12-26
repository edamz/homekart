import { NextRequest, NextResponse } from 'next/server';
import { requireApp, requireList } from '@/lib/access';
import { findLastPrices } from '@/lib/prices';
import { parseEnvKey } from '@/lib/shortcut-auth';
import { fetchAllRows, getMaldivesDateKey, getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

const HISTORY_MONTHS = 12;

/** What each thing cost the last time it was bought on its own, from this list only. */
export async function GET(req: NextRequest) {
  const envKey = parseEnvKey(req.nextUrl.searchParams.get('env'));
  const denied = (await requireApp(req)) ?? (await requireList(req, envKey));
  if (denied) return denied;

  const [year, month] = getMaldivesDateKey().split('-').map(Number);
  const months = Array.from({ length: HISTORY_MONTHS }, (_, i) =>
    new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7)
  );
  try {
    const entries = await fetchAllRows((from, to) =>
      getSupabaseAdmin()
        .from('homekart_entries')
        .select('items, amount, entry_date, created_at')
        .eq('env_key', envKey)
        .is('deleted_at', null)
        .in('month_key', months)
        .order('id', { ascending: true })
        .range(from, to)
    );
    return NextResponse.json({ prices: findLastPrices(entries) });
  } catch (err) {
    console.error('Finding last prices failed', err);
    return NextResponse.json({ error: 'Could not load prices.' }, { status: 500 });
  }
}
