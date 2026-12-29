const DAY = 86_400_000;

interface Day {
  year: number;
  month: number;
  day: number;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
}

/** The calendar day of a Date, or of text written as 2026-03-04; null for anything else. */
function dayOf(value: unknown): Day | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return { year: value.getFullYear(), month: value.getMonth(), day: value.getDate() };
  }
  const match = typeof value === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]) - 1, Number(match[3])];
  return month >= 0 && month < 12 && day >= 1 && day <= daysInMonth(year, month) ? { year, month, day } : null;
}

/** The step between neighbours when it is the same all the way and not zero; else null. */
function evenStep(values: number[]): number | null {
  const step = values[1]! - values[0]!;
  if (step === 0) return null;
  for (let i = 2; i < values.length; i++) {
    const expected = values[0]! + step * i;
    // Decimals such as 0.1 are not exact, so steps are compared with a little room.
    if (Math.abs(values[i]! - expected) > 1e-9 * Math.max(1, Math.abs(expected))) return null;
  }
  return step;
}

function numberSeries(values: number[]): ((index: number) => unknown) | null {
  const step = evenStep(values);
  if (step === null) return null;
  const whole = values.every(Number.isInteger);
  return (index) => {
    const value = values[0]! + step * index;
    return whole ? value : Number(value.toPrecision(12));
  };
}

function dateSeries(values: unknown[], days: Day[]): ((index: number) => unknown) | null {
  const first = values[0];
  const start = days[0]!;
  const write = ({ year, month, day }: Day): unknown => {
    if (first instanceof Date) {
      const date = new Date(first);
      date.setFullYear(year, month, day);
      return date;
    }
    const pad = (n: number, length: number) => String(n).padStart(length, '0');
    return `${pad(year, 4)}-${pad(month + 1, 2)}-${pad(day, 2)}`;
  };

  // The same day of each month steps by months: 1 January, 1 February, 1 March.
  if (days.every((d) => d.day === start.day)) {
    const months = evenStep(days.map((d) => d.year * 12 + d.month));
    if (months !== null) {
      return (index) => {
        const at = start.year * 12 + start.month + months * index;
        const year = Math.floor(at / 12);
        const month = at - year * 12;
        return write({ year, month, day: Math.min(start.day, daysInMonth(year, month)) });
      };
    }
  }

  // Counted in UTC, where every day has 24 hours.
  const numbers = days.map((d) => Date.UTC(d.year, d.month, d.day) / DAY);
  const step = evenStep(numbers);
  if (step === null) return null;
  return (index) => {
    const date = new Date((numbers[0]! + step * index) * DAY);
    return write({ year: date.getUTCFullYear(), month: date.getUTCMonth(), day: date.getUTCDate() });
  };
}

/**
 * Finds the series a run of values belongs to: numbers or dates that go up or down in even steps.
 * The result gives the value at any place, where 0 is the first value and -1 the one before it.
 * Null when the values make no series; one value alone never does.
 */
export function findSeries(values: unknown[]): ((index: number) => unknown) | null {
  if (values.length < 2) return null;
  if (values.every((v): v is number => typeof v === 'number' && Number.isFinite(v))) return numberSeries(values);
  if (values.some((v) => v instanceof Date !== values[0] instanceof Date)) return null;
  const days = values.map(dayOf);
  return days.every((d): d is Day => d !== null) ? dateSeries(values, days) : null;
}
