import { NextRequest, NextResponse } from 'next/server';
import { parseEnvKey } from '@/lib/shortcut-auth';
import {
  addShoppingItems,
  denyShopping,
  MAIN_LIST,
  readShopping,
  shoppingFailed,
  UUID,
} from '@/lib/shopping';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const envKey = parseEnvKey(req.nextUrl.searchParams.get('env'));
  const denied = await denyShopping(req, envKey);
  if (denied) return denied;
  try {
    return NextResponse.json(await readShopping(envKey));
  } catch (err) {
    return shoppingFailed(err);
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = parseEnvKey(body?.env_key);
  const denied = await denyShopping(req, envKey, true);
  if (denied) return denied;
  const texts = (Array.isArray(body?.items) ? body.items : []).filter(
    (item: unknown): item is string => typeof item === 'string'
  );

  try {
    const result = await addShoppingItems(envKey, body?.list ?? MAIN_LIST, texts);
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(await readShopping(envKey));
  } catch (err) {
    return shoppingFailed(err);
  }
}

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = parseEnvKey(body?.env_key);
  const denied = await denyShopping(req, envKey, true);
  if (denied) return denied;
  const id = typeof body?.id === 'string' && UUID.test(body.id) ? body.id : null;
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 80) : '';
  if (!id || !text) return NextResponse.json({ error: 'Type an item name.' }, { status: 400 });

  try {
    const { items } = await readShopping(envKey);
    const item = items.find((other) => other.id === id);
    if (!item) {
      return NextResponse.json({ error: 'That item was already removed.' }, { status: 404 });
    }
    if (
      items.some(
        (other) =>
          other.id !== id &&
          other.list === item.list &&
          other.text.toLowerCase() === text.toLowerCase()
      )
    ) {
      return NextResponse.json({ error: `${text} is already on the list.` }, { status: 409 });
    }
    const { error } = await getSupabaseAdmin()
      .from('homekart_settings')
      .update({
        value: JSON.stringify({ text, added: item.added, list: item.list }),
        updated_at: new Date().toISOString(),
      })
      .eq('key', item.key);
    if (error) throw new Error(error.message);
    return NextResponse.json(await readShopping(envKey));
  } catch (err) {
    return shoppingFailed(err);
  }
}

export async function DELETE(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = parseEnvKey(body?.env_key);
  const denied = await denyShopping(req, envKey, true);
  if (denied) return denied;
  const ids: string[] = (Array.isArray(body?.ids) ? body.ids : []).filter(
    (id: unknown) => typeof id === 'string' && UUID.test(id)
  );
  if (ids.length === 0) return NextResponse.json({ error: 'Nothing to remove.' }, { status: 400 });

  try {
    const { items } = await readShopping(envKey);
    const keys = items.filter((item) => ids.includes(item.id)).map((item) => item.key);
    if (keys.length > 0) {
      const { error } = await getSupabaseAdmin().from('homekart_settings').delete().in('key', keys);
      if (error) throw new Error(error.message);
    }
    return NextResponse.json(await readShopping(envKey));
  } catch (err) {
    return shoppingFailed(err);
  }
}
