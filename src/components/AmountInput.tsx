'use client';

import React, { useLayoutEffect, useRef, useState } from 'react';

/** What is typed, without its commas: digits, and at most one point. */
function clean(text: string, negative: boolean): string {
  const [whole, ...rest] = text.replace(/[^\d.]/g, '').split('.');
  const digits = whole.replace(/^0+(?=\d)/, '');
  const amount = rest.length > 0 ? `${digits || '0'}.${rest.join('')}` : digits;
  return negative && text.trim().startsWith('-') ? `-${amount}` : amount;
}

const withCommas = (amount: string) => {
  const [whole, ...rest] = amount.split('.');
  return [whole.replace(/\B(?=(\d{3})+(?!\d))/g, ','), ...rest].join('.');
};

const meaningful = (text: string) => text.replace(/[^\d.-]/g, '');

/** How many characters of `text` count, so not its commas. */
const countOf = (text: string) => text.replace(/,/g, '').length;

/** A box for an amount, with commas as it is typed. The value has none. */
export default function AmountInput({
  value,
  onValue,
  negative = false,
  ...input
}: Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'type' | 'inputMode'> & {
  value: string;
  onValue: (value: string) => void;
  /** For money back. */
  negative?: boolean;
}) {
  const shown = withCommas(value);
  /** Where the cursor belongs once the commas have moved. */
  const cursor = useRef<{ box: HTMLInputElement; after: number } | null>(null);
  // Typing that changes nothing still has to put the cursor back.
  const [, setTyped] = useState(0);

  useLayoutEffect(() => {
    if (!cursor.current) return;
    const { box, after } = cursor.current;
    cursor.current = null;
    let place = 0;
    while (place < box.value.length && countOf(box.value.slice(0, place)) < after) place += 1;
    box.setSelectionRange(place, place);
  });

  return (
    <input
      autoComplete="off"
      {...input}
      type="text"
      inputMode="decimal"
      value={shown}
      onChange={(e) => {
        const box = e.target;
        let text = box.value;
        let place = box.selectionStart ?? text.length;
        const { inputType } = e.nativeEvent as InputEvent;
        if (inputType === 'insertText' && text[place - 1] === ',' && place === text.length) {
          // Some keyboards only have a comma for the point.
          text = `${text.slice(0, -1)}.`;
        } else if (
          inputType?.startsWith('delete') &&
          text.length === shown.length - 1 &&
          countOf(text) === countOf(shown)
        ) {
          // Only a comma was deleted, so the digit beside it goes instead.
          if (inputType === 'deleteContentForward') {
            text = text.slice(0, place) + text.slice(place + 1);
          } else {
            text = text.slice(0, place - 1) + text.slice(place);
            place -= 1;
          }
        }
        const next = clean(text, negative);
        // Zeros and letters that are left out move the cursor back.
        const left = meaningful(text).length - next.length;
        const before = meaningful(text.slice(0, place)).length;
        cursor.current = { box, after: Math.max(0, Math.min(next.length, before - left)) };
        setTyped((count) => count + 1);
        onValue(next);
      }}
    />
  );
}
