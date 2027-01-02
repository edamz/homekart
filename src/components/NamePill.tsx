import React from 'react';
import { NAME_PILLS } from '@/lib/themes';
import type { TripPerson } from '@/lib/trip-types';

/** Someone's name on their own colour. */
export default function NamePill({
  person,
  small = false,
}: {
  person: TripPerson | undefined;
  /** Beside other small marks, under an item. */
  small?: boolean;
}) {
  return (
    <span
      className={`inline-block max-w-full truncate rounded-full font-semibold ${
        small ? 'px-1.5 text-[10px] leading-4' : 'px-2.5 py-0.5 text-xs'
      } ${person ? NAME_PILLS[person.color] : 'bg-ui-100 text-ui-700'}`}
    >
      {person?.name ?? 'Someone Removed'}
    </span>
  );
}
