'use client';

import React, { useEffect, useRef, useState } from 'react';
import ReportActions from '@/components/ReportActions';
import ReportCard from '@/components/ReportCard';
import { Problem } from '@/components/TripForm';
import { REPORT_THEMES, type ReportThemeKey } from '@/lib/report-themes';
import { tripCsv, tripReport, type TripReportOptions } from '@/lib/trip-report';
import type { TripPerson, TripWithItems } from '@/lib/trip-types';

const OPTIONS_KEY = 'homekart_trip_report_options';
const DEFAULT_OPTIONS: TripReportOptions = { items: true, people: true };

/** A short-term budget's report, with the same buttons as a monthly one. */
export default function TripReport({
  trip,
  people,
  today,
  themeKey,
  onSelectTheme,
  ui,
  formatMonth,
}: {
  trip: TripWithItems;
  people: TripPerson[];
  today: string;
  themeKey: ReportThemeKey;
  onSelectTheme: (key: ReportThemeKey) => void;
  ui: { btnPrimary: string; toggleOn: string };
  formatMonth: (monthKey: string) => string;
}) {
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const theme = REPORT_THEMES[themeKey];
  const report = tripReport({ trip, people, today, options, formatMonth });

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? 'null');
      if (saved) setOptions({ ...DEFAULT_OPTIONS, ...saved });
    } catch {
      // Ignore storage errors
    }
  }, []);
  const setOption = (key: keyof TripReportOptions) => () => {
    const next = { ...options, [key]: !options[key] };
    setOptions(next);
    try {
      localStorage.setItem(OPTIONS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };
  const hasPeople = trip.members.length > 1 || trip.money.length > 0;

  return (
    <div className="pc:grid pc:grid-cols-[22rem_minmax(0,1fr)] pc:items-start pc:gap-6">
      <div className="mb-3 space-y-2">
        <ReportActions
          report={report}
          canShare={report.sections.length > 0}
          fileName={`HomeKart-${trip.name.replace(/[^\p{L}\p{N}]+/gu, '-')}`}
          cardRef={cardRef}
          makeCsv={() => tripCsv(trip, people)}
          switches={[
            { name: 'Show All Items', on: options.items, onChange: setOption('items') },
            ...(hasPeople
              ? [{ name: 'Show Who Paid', on: options.people, onChange: setOption('people') }]
              : []),
          ]}
          themeKey={themeKey}
          onSelectTheme={onSelectTheme}
          ui={ui}
          onError={setError}
        />
        <Problem text={error} />
      </div>
      {/* Kept narrow on a PC, so the picture still reads well on a phone. */}
      <div
        ref={cardRef}
        className={`w-full overflow-hidden rounded-2xl pc:max-w-md ${theme.outerCanvas}`}
      >
        <ReportCard report={report} theme={theme} />
      </div>
    </div>
  );
}
