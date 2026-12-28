import { inHome, monthAfter, settledWith } from '@/lib/home-rules';
import { claimValue } from '@/lib/budget';
import { readHomeInfo } from '@/lib/home-list';
import { findHolder } from '@/lib/home-money';
import { readMonthResult } from '@/lib/home-month';
import { readPlan } from '@/lib/home-plan';
import { homeBudgetStart } from '@/lib/month-store';
import type { Person } from '@/lib/people';
import { canSeeHome, type EnvKey } from '@/lib/people-types';
import { saveToInbox } from '@/lib/inbox-store';
import { notifyPeople, type PushMessage } from '@/lib/push';

/** A few days for everyone to pay, then a few more to catch up if a run is missed. */
const REMIND_FROM_DAY = 5;
const REMIND_UNTIL_DAY = 9;

/** The days before a month ends when its next budget should be checked. */
const NEW_MONTH_DAYS = 5;

const round = (value: number) => Math.round(value * 100) / 100;
const money = (amount: number) => amount.toLocaleString('en-US');
const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });

/** On their phones, and in their inboxes. */
async function tell(
  ids: EnvKey[],
  message: PushMessage & { url: string },
  origin: string
): Promise<void> {
  await Promise.all([
    notifyPeople(ids, message, origin),
    saveToInbox(ids, { ...message, kind: 'month', about: {} }),
  ]);
}

/** Tells those who see the Home dashboard how last month came out, once. */
export async function sendHomeSummary(
  month: string,
  people: Person[],
  origin: string
): Promise<void> {
  if (month < homeBudgetStart()) return;
  const result = await readMonthResult(month, people);
  const spent = round(result.people.reduce((sum, person) => sum + person.spent, result.bills));
  if (spent === 0 && result.sent === 0) return;
  if (!(await claimValue('home:month_summary', month, (sent) => sent !== month))) return;

  const leftOrOver = (amount: number) =>
    amount < 0 ? `${money(-amount)} over` : `${money(amount)} left`;
  const notSent = round(result.toSend - result.sent);
  const { left } = settledWith(result.inPot, result);
  const lines = [
    ...(result.sent > 0 ? [`Bills and other: ${leftOrOver(result.inPot)}`] : []),
    ...result.people
      .filter((person) => person.budget > 0)
      .map((person) => `${person.name}: ${leftOrOver(round(person.budget - person.spent))}`),
    ...result.people
      .filter((person) => person.budget <= 0 && person.spent > 0)
      .map((person) => `${person.name} spent ${money(person.spent)}`),
    ...(notSent > 0 ? [`${money(notSent)} was not marked received`] : []),
    ...(result.sent > 0 && left !== 0
      ? [left > 0 ? `Tap to share out ${money(left)}` : `Tap to make up ${money(-left)}`]
      : []),
  ];
  await tell(
    people.filter((person) => person.active && canSeeHome(person.role)).map((person) => person.id),
    {
      title: `${(await readHomeInfo()).name ?? 'Home'}, ${monthName(month)}: ${money(spent)} spent${
        result.estimate > 0 ? ` of ${money(result.estimate)}` : ''
      }`,
      body: lines.length > 0 ? `${lines.join('. ')}.` : 'Tap to see it.',
      // The month is settled at the top of the next one.
      url: `/?tab=home&view=budget&month=${result.sent > 0 && left !== 0 ? monthAfter(month) : month}`,
    },
    origin
  );
}

/** Tells the manager what is still to be sent, once a month. */
export async function remindAboutCollection(
  today: string,
  people: Person[],
  origin: string
): Promise<void> {
  const day = Number(today.slice(8));
  if (day < REMIND_FROM_DAY || day > REMIND_UNTIL_DAY) return;
  const month = today.slice(0, 7);
  const { planned, waiting } = await readMonthResult(month, people);
  const holder = findHolder(people.filter(inHome));
  if (!holder || !planned || waiting.length === 0) return;
  if (!(await claimValue('home:collect_reminder', month, (sent) => sent !== month))) return;

  const total = round(waiting.reduce((sum, { amount }) => sum + amount, 0));
  await tell(
    [holder.id],
    {
      title: `${money(total)} still to come for ${monthName(month)}`,
      body: `Not marked received: ${waiting.map(({ name, amount }) => `${name} ${money(amount)}`).join(', ')}`,
      url: `/?tab=home&view=budget&month=${month}`,
    },
    origin
  );
}

/**
 * Tells the manager near the end of a month that the next one will be copied
 * from it, once, unless they have saved it already.
 */
export async function remindAboutNewMonth(
  today: string,
  people: Person[],
  origin: string
): Promise<void> {
  const next = monthAfter(today.slice(0, 7));
  const daysLeft = (Date.parse(`${next}-01`) - Date.parse(today)) / 86400000;
  if (daysLeft > NEW_MONTH_DAYS || next < homeBudgetStart()) return;
  const holder = findHolder(people.filter(inHome));
  if (!holder) return;
  const plan = await readPlan(next, people);
  if (plan.from === next) return;
  if (!(await claimValue('home:month_reminder', next, (sent) => sent !== next))) return;

  const total = plan.estimate ?? round(plan.shares.reduce((sum, { amount }) => sum + amount, 0));
  await tell(
    [holder.id],
    {
      title: `Check ${monthName(next)}'s budget`,
      body: plan.from
        ? `It will be the same as ${monthName(plan.from)}${total > 0 ? `, ${money(total)}` : ''}, unless you change it. Save it, then send everyone their part.`
        : 'It is not set yet. Tap to set it up, then send everyone their part.',
      url: `/?tab=home&view=budget&month=${next}`,
    },
    origin
  );
}
