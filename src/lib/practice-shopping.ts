import type { HomeMember } from '@/lib/home-rules';
import { capitalizeItems } from '@/lib/item-name';
import { HOME_TO_BUY, type EnvKey } from '@/lib/people-types';

const MAIN = 'main';

interface List {
  id: string;
  name: string;
  keep: boolean;
  shared: boolean;
  owner: EnvKey;
}
interface Item {
  id: string;
  text: string;
  added: string;
  list: string;
  /** Whose it is, or the Home list's. */
  owner: EnvKey;
  ticked: boolean;
  ticked_by?: EnvKey;
}

/** To Buy with made-up lists. It answers like /api/shopping, from memory only. */
export function practiceShopping(people: HomeMember[]) {
  const now = new Date().toISOString();
  const item = (owner: EnvKey, list: string, text: string, ticked = false): Item => ({
    id: crypto.randomUUID(),
    text,
    added: now,
    list,
    owner,
    ticked,
    ...(ticked ? { ticked_by: owner } : {}),
  });
  let lists: List[] = [
    { id: HOME_TO_BUY, name: 'Home', keep: false, shared: true, owner: HOME_TO_BUY },
    ...people.map(({ id }) => ({ id: MAIN, name: 'Main', keep: false, shared: false, owner: id })),
  ];
  let items: Item[] = [
    ...people.flatMap(({ id }) => [
      ...['Bread', 'Tomatoes', 'Dish Soap', 'Bananas'].map((text) => item(id, MAIN, text)),
      item(id, MAIN, 'Milk', true),
    ]),
    ...['Washing Powder', 'Light Bulbs', 'Drinking Water'].map((text) =>
      item(HOME_TO_BUY, HOME_TO_BUY, text)
    ),
  ];

  return (
    as: HomeMember,
    pathname: string,
    init: RequestInit | undefined,
    /** What the screen calls this person's lists. */
    envKey: string
  ): unknown => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const mine = ({ owner }: { owner: EnvKey }) => owner === as.id || owner === HOME_TO_BUY;
    const state = () => ({
      lists: lists
        .filter(mine)
        .sort((a, b) => Number(b.id === MAIN) - Number(a.id === MAIN))
        .map((list) => ({ ...list, owner: list.owner === as.id ? envKey : list.owner })),
      items: items.filter(mine).map(({ owner: _, ticked_by, ...shown }) => {
        const isOther = shown.list === HOME_TO_BUY && shown.ticked && ticked_by !== as.id;
        const got_by = isOther && people.find((person) => person.id === ticked_by)?.name;
        return { ...shown, ...(got_by ? { got_by } : {}) };
      }),
    });
    const listOf = (id: unknown) => lists.find((list) => mine(list) && list.id === id);
    const isOn = (list: List, text: string, except?: string) =>
      items.some(
        (other) =>
          mine(other) &&
          other.list === list.id &&
          other.id !== except &&
          other.text.toLowerCase() === text.toLowerCase()
      );

    if (!init?.method || init.method === 'GET') return state();

    if (pathname.endsWith('/lists')) {
      if (init.method === 'DELETE') {
        const isUsed = items.some((other) => mine(other) && other.list === body.id);
        if (!(body.if_empty && isUsed)) {
          lists = lists.filter((list) => !(mine(list) && list.id === body.id));
          items = items.filter((other) => !(mine(other) && other.list === body.id));
        }
        return state();
      }
      const name = String(body.name ?? '')
        .trim()
        .slice(0, 30);
      if (!name) return { error: 'Type a list name.' };
      if (
        lists.some(
          (list) =>
            mine(list) && list.id !== body.id && list.name.toLowerCase() === name.toLowerCase()
        )
      ) {
        return { error: `There is already a list called ${name}.` };
      }
      const old = listOf(body.id);
      if (body.id !== undefined && !old) return { error: 'That list was already deleted.' };
      const id = old?.id ?? crypto.randomUUID();
      if (old) {
        const next = { ...old, name, keep: body.keep ?? old.keep };
        lists = lists.map((list) => (list === old ? next : list));
      } else {
        lists = [...lists, { id, name, keep: false, shared: false, owner: as.id }];
      }
      return { ...state(), saved_id: id };
    }

    if (init.method === 'POST') {
      const list = listOf(body.list);
      if (!list) return { error: 'That list was deleted.' };
      for (const raw of body.items ?? []) {
        const text = capitalizeItems(String(raw).trim().slice(0, 80));
        if (text && !isOn(list, text)) items = [...items, item(list.owner, list.id, text)];
      }
      return state();
    }
    if (init.method === 'DELETE') {
      items = items.filter((other) => !(mine(other) && body.ids?.includes(other.id)));
      return state();
    }
    if (Array.isArray(body.ticks)) {
      const ticks = new Map<string, boolean>(body.ticks);
      items = items.map((other) => {
        const on = mine(other) ? ticks.get(other.id) : undefined;
        return on === undefined || on === other.ticked
          ? other
          : { ...other, ticked: on, ticked_by: as.id };
      });
      return state();
    }
    const old = items.find((other) => mine(other) && other.id === body.id);
    const list = listOf(body.move_to ?? old?.list);
    const text = String(body.text ?? '').trim();
    if (!old || !list) return { error: 'That item was already removed.' };
    if (!text) return { error: 'Type an item name.' };
    if (isOn(list, text, old.id)) return { error: `${text} is already on ${list.name}.` };
    items = items.map((other) =>
      other === old
        ? {
            ...old,
            text: text === old.text ? text : capitalizeItems(text),
            list: list.id,
            owner: list.owner,
            ticked: list.id === old.list && old.ticked,
          }
        : other
    );
    return state();
  };
}
