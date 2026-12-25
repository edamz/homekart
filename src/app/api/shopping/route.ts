import { after, NextRequest, NextResponse } from 'next/server';
import { HOME_TO_BUY, type EnvKey } from '@/lib/people-types';
import { parseEnvKey } from '@/lib/shortcut-auth';
import {
  addShoppingItems,
  denyShopping,
  getHomeShopper,
  MAIN_LIST,
  moveItem,
  notifyList,
  patchItem,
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
    const home = await getHomeShopper(req, envKey);
    return NextResponse.json(await readShopping(envKey, home));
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
    const home = await getHomeShopper(req, envKey);
    const result = await addShoppingItems(envKey, body?.list ?? MAIN_LIST, texts, home);
    if ('error' in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    if (result.list.shared && result.added.length > 0) {
      after(() => notifyList(envKey, result.list, result.added, home, req.nextUrl.origin));
    }
    return NextResponse.json(await readShopping(envKey, home));
  } catch (err) {
    return shoppingFailed(err);
  }
}

/** Ticks or unticks items, given as [id, ticked]. Items already removed are skipped. */
async function saveTicks(req: NextRequest, envKey: EnvKey, ticks: unknown[]) {
  try {
    const home = await getHomeShopper(req, envKey);
    const { items } = await readShopping(envKey, home);
    const wanted = new Map(
      ticks.filter(
        (tick): tick is [string, boolean] => Array.isArray(tick) && typeof tick[1] === 'boolean'
      )
    );
    await Promise.all(
      items
        .filter((item) => wanted.has(item.id) && wanted.get(item.id) !== item.ticked)
        .map((item) =>
          patchItem(item.key, {
            ticked: wanted.get(item.id),
            ...(item.list === HOME_TO_BUY && home ? { ticked_by: home.me } : {}),
          })
        )
    );
    return NextResponse.json(await readShopping(envKey, home));
  } catch (err) {
    return shoppingFailed(err);
  }
}

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const envKey = parseEnvKey(body?.env_key);
  const denied = await denyShopping(req, envKey, true);
  if (denied) return denied;
  if (Array.isArray(body?.ticks)) return saveTicks(req, envKey, body.ticks);
  const id = typeof body?.id === 'string' && UUID.test(body.id) ? body.id : null;
  const text = typeof body?.text === 'string' ? body.text.trim().slice(0, 80) : '';
  if (!id || !text) return NextResponse.json({ error: 'Type an item name.' }, { status: 400 });

  try {
    const home = await getHomeShopper(req, envKey);
    const { items, lists } = await readShopping(envKey, home);
    const item = items.find((other) => other.id === id);
    if (!item) {
      return NextResponse.json({ error: 'That item was already removed.' }, { status: 404 });
    }
    const target = lists.find((list) => list.id === (body.move_to ?? item.list));
    if (!target) return NextResponse.json({ error: 'That list was deleted.' }, { status: 404 });
    if (
      items.some(
        (other) =>
          other.id !== id &&
          other.list === target.id &&
          other.text.toLowerCase() === text.toLowerCase()
      )
    ) {
      return NextResponse.json({ error: `${text} is already on ${body.move_to ? target.name : 'the list'}.` }, { status: 409 });
    }
    const isMoving = target.id !== item.list;
    const saved = isMoving
      ? await moveItem(envKey, item, target, text)
      : await patchItem(item.key, { text });
    if (!saved) {
      return NextResponse.json({ error: 'That item was already removed.' }, { status: 404 });
    }
    if (isMoving && target.shared) {
      after(() => notifyList(envKey, target, [text], home, req.nextUrl.origin));
    }
    return NextResponse.json(await readShopping(envKey, home));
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
    const home = await getHomeShopper(req, envKey);
    const { items } = await readShopping(envKey, home);
    const keys = items.filter((item) => ids.includes(item.id)).map((item) => item.key);
    if (keys.length > 0) {
      const { error } = await getSupabaseAdmin().from('homekart_settings').delete().in('key', keys);
      if (error) throw new Error(error.message);
    }
    return NextResponse.json(await readShopping(envKey, home));
  } catch (err) {
    return shoppingFailed(err);
  }
}
