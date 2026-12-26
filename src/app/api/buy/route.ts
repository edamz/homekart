import { after, NextRequest, NextResponse } from 'next/server';
import { readPeople } from '@/lib/people';
import { notifyEnv } from '@/lib/push';
import { resolveShortcut } from '@/lib/shortcut-auth';
import {
  addShoppingItems,
  homeShopper,
  MAIN_LIST,
  notifyList,
  readShopping,
  shoppingFailed,
} from '@/lib/shopping';

export const dynamic = 'force-dynamic';

/** Adds to a To Buy list from a Shortcut. Replies with what was added, never the list. */
async function addToBuy(
  req: NextRequest,
  key: string | null,
  entry: unknown,
  env: string | null | undefined,
  listName: unknown
) {
  const access = await resolveShortcut(key, env);
  if ('denied' in access) return access.denied;
  const { envKey } = access;

  // Dictated lists arrive as "milk and eggs". A comma inside 1,5 kg is not a break.
  const texts = (typeof entry === 'string' ? entry : '')
    .split(/[\r\n;]+|,(?!\d)|\s+and\s+/i)
    .map((text) => text.trim().replace(/^and\s+/i, '').replace(/[.!?]+$/, ''))
    .filter(Boolean);
  if (texts.length === 0) {
    return NextResponse.json({ error: 'Say or type what to buy.' }, { status: 400 });
  }

  try {
    const wanted = typeof listName === 'string' ? listName.trim() : '';
    const people = await readPeople();
    const owner = people.find((person) => person.id === envKey) ?? null;
    const home = homeShopper(owner, envKey, people);
    const { lists } = await readShopping(envKey, home);
    const named = lists.filter((other) => other.name.toLowerCase() === wanted.toLowerCase());
    const list = wanted
      ? // Their own list called Home comes before the shared one.
        (named.find((other) => other.owner === envKey) ?? named[0])
      : lists.find((other) => other.id === MAIN_LIST);
    if (!list) {
      return NextResponse.json({ error: `There is no list called ${wanted}.` }, { status: 404 });
    }

    const result = await addShoppingItems(envKey, list.id, texts, home, envKey);
    if ('error' in result) return NextResponse.json({ error: result.error }, { status: 400 });
    const added = result.added.join(', ');
    if (added && envKey !== 'spouse') {
      await notifyEnv(envKey, { title: `Added to buy: ${list.name}`, body: added }, req.nextUrl.origin);
    }
    if (added && list.shared) {
      after(() => notifyList(envKey, list, result.added, home, req.nextUrl.origin));
    }
    return NextResponse.json({
      ok: true,
      message: added ? `Added to ${list.name}: ${added}` : `Already on ${list.name}`,
    });
  } catch (err) {
    return shoppingFailed(err);
  }
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  return addToBuy(
    req,
    params.get('key') || req.headers.get('x-api-key'),
    params.get('entry'),
    params.get('env'),
    params.get('list')
  );
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  return addToBuy(
    req,
    req.headers.get('x-api-key'),
    body?.entry,
    body?.env_key ?? body?.env,
    body?.list
  );
}
