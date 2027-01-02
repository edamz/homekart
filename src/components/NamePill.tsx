import React from 'react';
import { NAME_PILLS } from '@/lib/themes';
import type { TripPerson } from '@/lib/trip-types';

/** Someone's name on their own colour. */
export default function NamePill({ person }: { person: TripPerson | undefined }) {
  return (
    <span
      className={`inline-block max-w-full truncate rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        person ? NAME_PILLS[person.color] : 'bg-ui-100 text-ui-700'
      }`}
    >
      {person?.name ?? 'Someone Removed'}
    </span>
  );
}
