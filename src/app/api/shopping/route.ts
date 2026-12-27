import { after, NextRequest, NextResponse } from 'next/server';
import { boughtBy, tellBought, tellTicked, type StoredItem } from '@/lib/bought';
import type { EnvKey } from '@/lib/people-types';
import { capitalizeItems } from '@/lib/item-name';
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
  shopperId,
  shoppingFailed,
  UUID,
} from '@/lib/shopping';
import { getSupabaseAdmin } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
/** Leaves time to wait for more ticks before telling anyone. */
export const maxDuration = 60;

const idsIn = (list: unknown): string[] =>
  (Array.isArray(list) ? list : []).filter(
    (id: unknown): id is string => typeof id === 'string' && UUID.test(id)
  );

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
    const by = await shopperId(req, envKey);
    const result = await addShoppingItems(envKey, body?.list ?? MAIN_LIST, texts, home, by);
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

async function readStored(keys: string[]): Promise<Array<{ key: string; value: StoredItem }>> {
  if (keys.length === 0) return [];
  const { data, error } = await getSupabaseAdmin()
    .from('homekart_settings')
    .select('key, value')
    .in('key', keys);
  if (error) throw new Error(error.message);
  return (data ?? []).map(({ key, value }) => ({ key, value: JSON.parse(value) }));
}

/**
 * Ticks or unticks items, given as [id, ticked]. Items already removed are skipped.
 * Those in `bought` are unticked because they were bought, not by mistake.
 */
async function saveTicks(req: NextRequest, envKey: EnvKey, ticks: unknown[], bought: string[]) {
  try {
    const home = await getHomeShopper(req, envKey);
    const { items } = await readShopping(envKey, home);
    const wanted = new Map(
      ticks.filter(
        (tick): tick is [string, boolean] => Array.isArray(tick) && typeof tick[1] === 'boolean'
      )
    );
    const by = await shopperId(req, envKey);
    const boughtKeys = items.filter((item) => bought.includes(item.id)).map((item) => item.key);
    const told = (await readStored(boughtKeys)).flatMap(({ key, value }) =>
      boughtBy(key, value, by, true)
    );
    const changed = items.filter(
      (item) => wanted.has(item.id) && wanted.get(item.id) !== item.ticked
    );
    await Promise.all(
      changed.map((item) =>
        patchItem(item.key, {
          ticked: wanted.get(item.id),
          ticked_by: by,
          ticked_at: new Date().toISOString(),
          told: false,
        })
      )
    );
    if (told.length > 0) after(() => tellBought(told, req.nextUrl.origin));
    if (changed.length > 0) after(() => tellTicked(by, req.nextUrl.origin));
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
  if (Array.isArray(body?.ticks)) {
    return saveTicks(req, envKey, body.ticks, idsIn(body.bought));
  }
  const id = typeof body?.id === 'string' && UUID.test(body.id) ? body.id : null;
  const typed = typeof body?.text === 'string' ? body.text.trim().slice(0, 80) : '';
  if (!id || !typed) return NextResponse.json({ error: 'Type an item name.' }, { status: 400 });

  try {
    const home = await getHomeShopper(req, envKey);
    const { items, lists } = await readShopping(envKey, home);
    const item = items.find((other) => other.id === id);
    if (!item) {
      return NextResponse.json({ error: 'That item was already removed.' }, { status: 404 });
    }
    const text = typed === item.text ? typed : capitalizeItems(typed);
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
      return NextResponse.json(
        { error: `${text} is already on ${body.move_to ? target.name : 'the list'}.` },
        { status: 409 }
      );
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
  const ids = idsIn(body?.ids);
  const bought = idsIn(body?.bought);
  if (ids.length === 0) return NextResponse.json({ error: 'Nothing to remove.' }, { status: 400 });

  try {
    const home = await getHomeShopper(req, envKey);
    const { items } = await readShopping(envKey, home);
    const keys = items.filter((item) => ids.includes(item.id)).map((item) => item.key);
    if (keys.length > 0) {
      const { data, error } = await getSupabaseAdmin()
        .from('homekart_settings')
        .delete()
        .in('key', keys)
        .select('key, value');
      if (error) throw new Error(error.message);
      const by = await shopperId(req, envKey);
      // Paid for before there was time to tell about the ticks.
      const told = (data ?? []).flatMap(({ key, value }) =>
        boughtBy(key, JSON.parse(value), by, bought.includes(key.split(':').pop() ?? ''))
      );
      if (told.length > 0) after(() => tellBought(told, req.nextUrl.origin));
    }
    return NextResponse.json(await readShopping(envKey, home));
  } catch (err) {
    return shoppingFailed(err);
  }
}
