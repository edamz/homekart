/** To the nearest cent. Half a cent goes up, also where 1.005 is stored as slightly less. */
export function round(value: number): number {
  const cents = Math.round(Math.abs(value) * 100 * (1 + Number.EPSILON));
  return cents === 0 ? 0 : (Math.sign(value) * cents) / 100;
}

export const sum = (values: number[]) => round(values.reduce((total, value) => total + value, 0));

/** An amount as it is shown: whole ones as they are, others always with two decimals. */
export function figure(amount: number): string {
  const rounded = round(amount);
  return rounded.toLocaleString(
    'en-US',
    Number.isInteger(rounded) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 }
  );
}

/** The same for an amount that may not be there. */
export const figureOf = (amount: number | null | undefined) =>
  amount === null || amount === undefined ? undefined : figure(amount);
