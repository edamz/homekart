import { after, NextResponse } from 'next/server';
import { alertIfNearBudget } from '@/lib/budget';
import { notifyMine } from '@/lib/push';
import { parseEnvKey } from '@/lib/shortcut-auth';
import {
  getMaldivesDateKey,
  getMaldivesMonthKey,
  getSupabaseAdmin,
  parseSmartLine,
} from '@/lib/supabase';

async function saveEntry(
  origin: string,
  rawEntry: string | null,
  secret: string | null,
  monthKeyParam?: string | null,
  env?: string | null
) {
  const expectedSecret = process.env.SHORTCUT_API_SECRET;
  if (expectedSecret && secret !== expectedSecret) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!expectedSecret && process.env.HOMEKART_PASSCODE?.trim()) {
    return NextResponse.json(
      { error: 'Set SHORTCUT_API_SECRET to use Shortcuts when a passcode is on.' },
      { status: 401 }
    );
  }

  if (!rawEntry || typeof rawEntry !== 'string') {
    return NextResponse.json({ error: 'Missing entry text' }, { status: 400 });
  }

  const parsed = parseSmartLine(rawEntry);
  if (!parsed) {
    return NextResponse.json(
      { error: 'Format must end with price, e.g. "Eggs, chicken 210"' },
      { status: 400 }
    );
  }

  const monthKey = monthKeyParam || getMaldivesMonthKey();
  const today = getMaldivesDateKey();
  const envKey = parseEnvKey(env);
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('homekart_entries')
    .insert([
      {
        env_key: envKey,
        month_key: monthKey,
        items: parsed.items,
        amount: parsed.amount,
        // The day isn't known when adding to another month.
        entry_date: today.startsWith(monthKey) ? today : null,
      },
    ])
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (envKey === 'mine') {
    await notifyMine(
      {
        title: "Added to Adam's list",
        body: `${parsed.items} — ${parsed.amount.toLocaleString('en-US')}`,
      },
      origin
    );
    after(() => alertIfNearBudget(origin));
  }

  return NextResponse.json({
    ok: true,
    message: `Added: ${parsed.items} (${parsed.amount})`,
    entry: data,
  });
}

// Supports reliable GET requests for iPhone Shortcuts on 4G
export async function GET(request: Request) {
  const { origin, searchParams } = new URL(request.url);
  const entry = searchParams.get('entry');
  const key = searchParams.get('key') || request.headers.get('x-api-key');
  const month = searchParams.get('month');
  return saveEntry(origin, entry, key, month, searchParams.get('env'));
}

// Still supports POST requests as well
export async function POST(request: Request) {
  try {
    const apiKey = request.headers.get('x-api-key');
    const body = await request.json();
    const { origin } = new URL(request.url);
    return saveEntry(origin, body?.entry, apiKey, body?.month_key, body?.env_key ?? body?.env);
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
