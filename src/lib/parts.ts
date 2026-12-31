import { figure } from '@/lib/money';
import {
  partFor,
  partOwed,
  samePart,
  type MyPart,
  type PartStates,
  type SentPart,
} from '@/lib/home-part';
import { findHolder } from '@/lib/home-money';
import { readPlan } from '@/lib/home-plan';
import { inHome, type HomePlan } from '@/lib/home-rules';
import { changeMonth, clearMonth, homeBudgetStart, readMonths } from '@/lib/month-store';
import type { Person } from '@/lib/people';
import type { EnvKey } from '@/lib/people-types';
import { notifyPerson } from '@/lib/push';
import { getMaldivesDateKey } from '@/lib/supabase';

// One homekart_settings row a month, with what each person was last told of
// their own part. The plan itself can change after that.
const PARTS_PREFIX = 'home:parts:';
type SentParts = Record<EnvKey, SentPart>;

const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });

const readSent = async () => readMonths<SentParts>(PARTS_PREFIX);

/** Who has a part in a month. Shares of people who aren't in the app have nobody to tell. */
function partsNow(plan: HomePlan, people: Person[]) {
  const home = people.filter((person) => inHome(person) && person.active);
  const holder = findHolder(home);
  return {
    holder,
    parts: home.flatMap((person) => {
      const part = partFor(plan, person.id, holder?.id ?? null);
      return part ? [{ person, part }] : [];
    }),
  };
}

/** Whether each person was told their part as it is now, and what they answered. */
export async function readPartStates(
  month: string,
  plan: HomePlan,
  people: Person[]
): Promise<PartStates> {
  const sent = (await readSent()).find((other) => other.month === month)?.value ?? {};
  return Object.fromEntries(
    partsNow(plan, people).parts.map(({ person, part }) => {
      const last = sent[person.id];
      const state = !last ? 'new' : samePart(last.part, part) ? 'sent' : 'changed';
      return [person.id, { state, answer: last?.answer ?? null }];
    })
  );
}

function partText(part: SentPart['part'], holder: string, name: string) {
  const owed = partOwed(part, false, false);
  const keep = part.keep > 0 ? `keep ${figure(part.keep)} for groceries` : null;
  if (owed > 0) {
    return `${name} set the budget. Send ${holder} ${figure(owed)}${keep ? ` and ${keep}` : ''}.`;
  }
  const first = owed < 0 ? `${holder} sends you ${figure(-owed)}` : 'You have nothing to send';
  return `${name} set the budget. ${first}.${keep ? ` You ${keep}.` : ''}`;
}

/**
 * Tells everyone whose part is new or changed what it is. Resolves to what went
 * wrong, or to what sends the notifications.
 */
export async function sendParts(
  month: string,
  by: Person,
  people: Person[],
  origin: string
): Promise<string | (() => Promise<void>)> {
  const plan = await readPlan(month, people);
  if (plan.from !== month) return 'Save the budget first, then send it.';
  const { holder, parts } = partsNow(plan, people);
  const at = new Date().toISOString();
  let told: typeof parts = [];
  const problem = await changeMonth<SentParts>(
    PARTS_PREFIX,
    month,
    async () => ({}),
    (sent) => {
      told = parts.filter(({ person, part }) => {
        const last = sent[person.id];
        return !last || !samePart(last.part, part);
      });
      const hasPart = (id: string) => parts.some(({ person }) => person.id === id);
      const kept = Object.entries(sent).filter(([id]) => hasPart(id));
      if (told.length === 0 && kept.length === Object.keys(sent).length) {
        return 'Everyone already has their part.';
      }
      return {
        ...Object.fromEntries(kept),
        ...Object.fromEntries(told.map(({ person, part }) => [person.id, { part, at }])),
      };
    }
  );
  if (problem) return problem;
  return async () => {
    await Promise.all(
      told
        .filter(({ person }) => person.id !== by.id)
        .map(({ person, part }) =>
          notifyPerson(
            person.id,
            person.id,
            {
              title: `Your Part for ${monthName(month)}`,
              body: partText(part, holder?.name ?? 'Home', by.name),
              url: `/?tab=part&month=${month}`,
            },
            origin
          )
        )
    );
  };
}

/** Forgets what everyone was sent and answered in a month. */
export const clearParts = (month: string) => clearMonth(PARTS_PREFIX, month);

/** Forgets one person's, so someone added again starts afresh. */
export async function forgetPart(month: string, id: EnvKey): Promise<void> {
  if (!(await readSent()).some((sent) => sent.month === month && sent.value[id])) return;
  await changeMonth<SentParts>(
    PARTS_PREFIX,
    month,
    async () => ({}),
    ({ [id]: _, ...others }) => others
  );
}

/** Someone's own parts of this month and later ones, as they were sent. */
export async function readMyParts(me: Person, today: string, people: Person[]): Promise<MyPart[]> {
  const current = today.slice(0, 7);
  const sent = (await readSent()).filter(
    ({ month, value }) => month >= current && month >= homeBudgetStart() && value[me.id]
  );
  const found = await Promise.all(
    sent.map(async ({ month, value }) => {
      const mine = value[me.id];
      const plan = await readPlan(month, people);
      const { holder, parts } = partsNow(plan, people);
      // Their contribution was removed after it was sent to them.
      if (!parts.some(({ person }) => person.id === me.id)) return null;
      const received = plan.shares.find((share) => share.id === me.id)?.paid === true;
      const moved = plan.carry?.moves.find((move) => move.id === me.id)?.done === true;
      return {
        ...mine,
        month,
        holder: holder?.name ?? 'Home',
        owed: partOwed(mine.part, received, moved),
        started: received || moved,
      };
    })
  );
  return found.filter((part) => part !== null);
}

/** What others say they sent, while whoever holds the money hasn't marked it received. */
export async function readPartsToReceive(
  me: Person,
  today: string,
  people: Person[]
): Promise<Array<{ id: EnvKey; name: string; month: string; amount: number; at: string }>> {
  if (findHolder(people.filter(inHome))?.id !== me.id) return [];
  const current = today.slice(0, 7);
  const sent = (await readSent()).filter(
    ({ month, value }) =>
      month >= current &&
      month >= homeBudgetStart() &&
      Object.values(value).some((other) => other.answer?.kind === 'sent')
  );
  const found = await Promise.all(
    sent.map(async ({ month, value }) => {
      const plan = await readPlan(month, people);
      return partsNow(plan, people).parts.flatMap(({ person: { id, name }, part }) => {
        const answer = value[id]?.answer;
        // As in Contributions, a changed or removed one has nothing to confirm.
        if (answer?.kind !== 'sent' || !samePart(value[id].part, part)) return [];
        const received = plan.shares.find((share) => share.id === id)?.paid === true;
        const moved = plan.carry?.moves.find((move) => move.id === id)?.done === true;
        const amount = partOwed(value[id].part, received, moved);
        const at = answer.at ?? new Date(`${answer.on}T00:00:00+05:00`).toISOString();
        return amount > 0 ? [{ id, name, month, amount, at }] : [];
      });
    })
  );
  return found.flat();
}

/** They sent the money, or have seen that there is none to send. */
export async function answerPart(
  me: Person,
  month: string,
  at: unknown,
  people: Person[],
  origin: string
): Promise<string | (() => Promise<void>)> {
  const today = getMaldivesDateKey();
  const mine = (await readMyParts(me, today, people)).find((part) => part.month === month);
  if (!mine || mine.at !== at) return 'Your part has changed. Open it again.';
  const kind = mine.owed > 0 ? 'sent' : 'seen';
  let isNew = false;
  const problem = await changeMonth<SentParts>(
    PARTS_PREFIX,
    month,
    async () => ({}),
    (sent) => {
      const last = sent[me.id];
      if (last?.at !== at) return 'Your part has changed. Open it again.';
      isNew = !last.answer;
      const answer = last.answer ?? {
        kind,
        total: mine.owed,
        on: today,
        at: new Date().toISOString(),
      };
      return { ...sent, [me.id]: { ...last, answer } };
    }
  );
  if (problem) return problem;
  const holder = findHolder(people.filter(inHome));
  return async () => {
    if (!isNew || kind !== 'sent' || !holder || holder.id === me.id) return;
    await notifyPerson(
      holder.id,
      holder.id,
      {
        title: `${me.name} sent ${figure(mine.owed)}`,
        body: `For ${monthName(month)}. When you have it, tap Confirm Received.`,
        url: `/?tab=home&view=budget&month=${month}`,
      },
      origin
    );
  };
}
