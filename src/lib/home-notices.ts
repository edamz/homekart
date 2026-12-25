import { claimValue } from '@/lib/budget';
import { readMonthResult } from '@/lib/home-month';
import { readPlan } from '@/lib/home-plan';
import type { Person } from '@/lib/people';
import { canSeeHome } from '@/lib/people-types';
import { notifyPeople } from '@/lib/push';

/** A few days for everyone to pay, then a few more to catch up if a run is missed. */
const REMIND_FROM_DAY = 5;
const REMIND_UNTIL_DAY = 9;

const money = (amount: number) => amount.toLocaleString('en-US');
const monthName = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });

/** Tells those who see the Home dashboard how last month came out, once. */
export async function sendHomeSummary(
  month: string,
  people: Person[],
  origin: string
): Promise<void> {
  const result = await readMonthResult(month, people);
  const spent = result.spent.reduce((sum, { total }) => sum + total, 0);
  if (spent === 0 && result.bills === 0 && result.collected === 0) return;
  if (!(await claimValue('home:month_summary', month, (sent) => sent !== month))) return;

  const { left } = result;
  const outcome =
    result.collected === 0
      ? `${money(Math.round((spent + result.bills) * 100) / 100)} spent`
      : left < 0
        ? `${money(-left)} overspent`
        : `${money(left)} left`;
  const lines = [
    ...(result.collected > 0 ? [`Collected ${money(result.collected)}`] : []),
    ...(result.uncollected > 0 ? [`${money(result.uncollected)} not marked paid`] : []),
    ...(result.carried !== 0
      ? [
          result.carried > 0
            ? `${money(result.carried)} from the month before`
            : `${money(-result.carried)} overspent the month before`,
        ]
      : []),
    ...result.spent.map(({ name, total }) => `${name} spent ${money(total)}`),
    ...(result.bills > 0 ? [`Bills ${money(result.bills)}`] : []),
  ];
  await notifyPeople(
    people.filter((person) => person.active && canSeeHome(person.role)).map((person) => person.id),
    {
      title: `Home, ${monthName(month)}: ${outcome}`,
      body: `${lines.join('. ')}.`,
      url: `/?tab=home&view=budget&month=${month}`,
    },
    origin
  );
}

/** Tells the manager who hasn't paid their share yet, once a month. */
export async function remindAboutCollection(
  today: string,
  people: Person[],
  origin: string
): Promise<void> {
  const day = Number(today.slice(8));
  if (day < REMIND_FROM_DAY || day > REMIND_UNTIL_DAY) return;
  const month = today.slice(0, 7);
  const plan = await readPlan(month, people);
  const unpaid = plan.shares.filter((share) => share.amount > 0 && !share.paid);
  if (plan.from === null || unpaid.length === 0) return;
  if (!(await claimValue('home:collect_reminder', month, (sent) => sent !== month))) return;

  // The manager collects. Without one, the admin does.
  const active = people.filter((person) => person.active);
  const managers = active.filter((person) => person.role === 'manager');
  const collectors =
    managers.length > 0 ? managers : active.filter((person) => person.role === 'admin');
  const total = Math.round(unpaid.reduce((sum, share) => sum + share.amount, 0) * 100) / 100;
  await notifyPeople(
    collectors.map((person) => person.id),
    {
      title: `${money(total)} still to collect for ${monthName(month)}`,
      body: `Not marked paid: ${unpaid.map(({ name, amount }) => `${name} ${money(amount)}`).join(', ')}`,
      url: `/?tab=home&view=budget&month=${month}`,
    },
    origin
  );
}
