/** Manually maintained public snapshots. Never expose real-time usage telemetry here. */
export const stats = {
  // Replace the illustrative figures with reviewed values before removing the sample flag.
  platform: {
    sample: true,
    updatedAt: null as string | null, // ISO date (YYYY-MM-DD), when reviewed
    datasets: 50,
    records: 100_000,
    publishers: 10,
    queries: 10_000,
    queryWindowDays: 30,
  },
  accessibility: {
    score: 100,
    maximum: 100,
    updatedAt: null as string | null,
  },
} as const;

export function roundedCount(locale: string, lowerBound: number): string {
  return `${new Intl.NumberFormat(locale, {
    notation: lowerBound >= 1000 ? 'compact' : 'standard',
    maximumFractionDigits: 1,
  }).format(lowerBound)}+`;
}

export function snapshotDate(locale: string, value: string | null): string | undefined {
  if (!value) return;
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}
