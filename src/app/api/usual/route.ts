import { NextRequest, NextResponse } from 'next/server';
import { parseEnvKey } from '@/lib/shortcut-auth';
import { denyShopping } from '@/lib/shopping';
import { fetchAllRows, getMaldivesDateKey, getSupabaseAdmin } from '@/lib/supabase';
import { findUsual } from '@/lib/usual';

export const dynamic = 'force-dynamic';

const HISTORY_MONTHS = 6;

/** What this person usually buys and is due to buy again. */
export async function GET(req: NextRequest) {
  const envKey = parseEnvKey(req.nextUrl.searchParams.get('env'));
  const denied = await denyShopping(req, envKey);
  if (denied) return denied;

  const today = getMaldivesDateKey();
  const [year, month] = today.split('-').map(Number);
  const months = Array.from({ length: HISTORY_MONTHS }, (_, i) =>
    new Date(Date.UTC(year, month - 1 - i, 1)).toISOString().slice(0, 7)
  );
  try {
    const entries = await fetchAllRows((from, to) =>
      getSupabaseAdmin()
        .from('homekart_entries')
        .select('items, entry_date')
        .eq('env_key', envKey)
        .is('deleted_at', null)
        .in('month_key', months)
        .order('id', { ascending: true })
        .range(from, to)
    );
    return NextResponse.json({ usual: findUsual(entries, today) });
  } catch (err) {
    console.error('Finding usual items failed', err);
    return NextResponse.json({ error: 'Could not load suggestions.' }, { status: 500 });
  }
}
