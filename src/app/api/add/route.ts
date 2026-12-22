import { NextResponse } from 'next/server';

const NO_STORE = { 'Cache-Control': 'no-store' };
import { getSupabaseAdmin, parseSmartLine, getMaldivesMonthKey } from '@/lib/supabase';

async function saveEntry(rawEntry: string | null, secret: string | null, monthKeyParam?: string | null) {
  const expectedSecret = process.env.SHORTCUT_API_SECRET;
  if (expectedSecret && secret !== expectedSecret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });
  }

  if (!rawEntry || typeof rawEntry !== 'string') {
    return NextResponse.json({ error: 'Missing entry text' }, { status: 400, headers: NO_STORE });
  }

  const parsed = parseSmartLine(rawEntry);
  if (!parsed) {
    return NextResponse.json(
      { error: 'Format must end with price, e.g. "Eggs, chicken 210"' },
      { status: 400, headers: NO_STORE }
    );
  }

  const monthKey = monthKeyParam || getMaldivesMonthKey();
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('homekart_entries')
    .insert([{ month_key: monthKey, items: parsed.items, amount: parsed.amount }])
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500, headers: NO_STORE });
  }

  return NextResponse.json({
    ok: true,
    message: `Added: ${parsed.items} (${parsed.amount})`,
    entry: data,
  });
}

// Supports reliable GET requests for iPhone Shortcuts on 4G
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const entry = searchParams.get('entry');
  const key = searchParams.get('key') || request.headers.get('x-api-key');
  const month = searchParams.get('month');
  return saveEntry(entry, key, month);
}

// Still supports POST requests as well
export async function POST(request: Request) {
  try {
    const apiKey = request.headers.get('x-api-key');
    const body = await request.json();
    return saveEntry(body?.entry, apiKey, body?.month_key);
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400, headers: NO_STORE });
  }
}
