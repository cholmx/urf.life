import type { Announcement } from '../types';

export const CALENDAR_GRID_CELLS = 42;
export const WEEK_LENGTH = 7;

export function getMonthGrid(year: number, month: number): string[] {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysInPrev = new Date(year, month, 0).getDate();
  const cells: string[] = [];

  for (let i = firstDay - 1; i >= 0; i--) {
    const d = new Date(year, month - 1, daysInPrev - i);
    cells.push(d.toISOString().split('T')[0]);
  }
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(new Date(year, month, d).toISOString().split('T')[0]);
  }
  const remaining = CALENDAR_GRID_CELLS - cells.length;
  for (let d = 1; d <= remaining; d++) {
    cells.push(new Date(year, month + 1, d).toISOString().split('T')[0]);
  }
  return cells;
}

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function daysBetween(a: string, b: string): number {
  const da = new Date(a + 'T12:00:00').getTime();
  const db = new Date(b + 'T12:00:00').getTime();
  return Math.round((db - da) / (1000 * 60 * 60 * 24));
}

// Day-of-month for the Nth (or last) occurrence of a weekday in a given
// month, or null if that position doesn't exist (e.g. a "fifth Friday"
// in a month with only four). position is 1-4 for first..fourth, or
// 'last' for the final occurrence regardless of how many there are.
function nthWeekdayOfMonth(year: number, month: number, weekdayIdx: number, position: 1 | 2 | 3 | 4 | 'last'): number | null {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  if (position === 'last') {
    for (let d = daysInMonth; d >= daysInMonth - 6; d--) {
      if (new Date(year, month, d).getDay() === weekdayIdx) return d;
    }
    return null;
  }
  const firstWeekdayIdx = new Date(year, month, 1).getDay();
  const offset = (weekdayIdx - firstWeekdayIdx + 7) % 7;
  const day = 1 + offset + (position - 1) * 7;
  return day <= daysInMonth ? day : null;
}

// Weekly/date-range items only ever store their first session in event_date
// (see AnnouncementForm's recurrence handling) - the actual calendar
// occurrences have to be derived from recurrence_type/recurrence_day/
// recurrence_end_date, not read off a literal date list. Exported so other
// "does this happen on/around day X" consumers (e.g. CalendarTab) can reuse
// this instead of re-deriving occurrences themselves.
export function occursOn(a: Announcement, day: string): boolean {
  if (a.recurrence_type === 'weekly' && a.event_date) {
    if (day < a.event_date) return false;
    if (a.recurrence_end_date && day > a.recurrence_end_date) return false;
    const targetDay = a.recurrence_day || WEEKDAY_NAMES[new Date(a.event_date + 'T12:00:00').getDay()];
    return WEEKDAY_NAMES[new Date(day + 'T12:00:00').getDay()] === targetDay;
  }
  if (a.recurrence_type === 'biweekly' && a.event_date) {
    if (day < a.event_date) return false;
    if (a.recurrence_end_date && day > a.recurrence_end_date) return false;
    const targetDay = a.recurrence_day || WEEKDAY_NAMES[new Date(a.event_date + 'T12:00:00').getDay()];
    if (WEEKDAY_NAMES[new Date(day + 'T12:00:00').getDay()] !== targetDay) return false;
    return Math.round(daysBetween(a.event_date, day) / 7) % 2 === 0;
  }
  if (a.recurrence_type === 'monthly' && a.event_date) {
    if (day < a.event_date) return false;
    if (a.recurrence_end_date && day > a.recurrence_end_date) return false;
    const d = new Date(day + 'T12:00:00');
    if (a.recurrence_week_of_month) {
      const weekdayIdx = WEEKDAY_NAMES.indexOf(a.recurrence_day || WEEKDAY_NAMES[new Date(a.event_date + 'T12:00:00').getDay()]);
      // Supports multiple positions per month (e.g. "first,third" for the
      // 1st and 3rd Wednesday) - matches if the day is any of them.
      const positions = a.recurrence_week_of_month.split(',').filter(Boolean);
      return positions.some(p => {
        const position = p === 'last' ? 'last' : (['first', 'second', 'third', 'fourth'].indexOf(p) + 1) as 1 | 2 | 3 | 4;
        const targetDom = nthWeekdayOfMonth(d.getFullYear(), d.getMonth(), weekdayIdx, position);
        return targetDom !== null && d.getDate() === targetDom;
      });
    }
    const targetDom = new Date(a.event_date + 'T12:00:00').getDate();
    const lastDayOfMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    return d.getDate() === Math.min(targetDom, lastDayOfMonth);
  }
  if (a.recurrence_type === 'date_range' && a.event_date && a.recurrence_end_date) {
    return day >= a.event_date && day <= a.recurrence_end_date;
  }
  if (a.event_dates?.length) return a.event_dates.includes(day);
  return a.event_date === day;
}

export function getEventItems(day: string, announcements: Announcement[]): Announcement[] {
  return announcements.filter(a => occursOn(a, day));
}

// The next date (today or later) a recurring item actually happens on,
// derived from its recurrence pattern via occursOn rather than read off
// event_date directly - weekly/biweekly/monthly items store only their
// very first session in event_date (see occursOn's own comment above),
// so that field goes stale the moment the first occurrence passes.
// Anything that displays "when does this happen" for a recurring item
// (as opposed to editing its stored first-session anchor, which should
// keep reading event_date directly) should use this instead.
//
// Walks forward day by day rather than jumping by the recurrence's own
// interval, since a monthly weekday-position pattern ("first Sunday")
// doesn't land on a fixed day-of-month and is simplest to find by
// scanning. Capped at just over a year out - long enough for every
// supported pattern (including biweekly, whose occurrences are at most
// 14 days apart) to find its next date, or correctly find none for an
// item whose recurrence_end_date has already passed.
const MAX_LOOKAHEAD_DAYS = 370;

export function getNextOccurrenceDate(a: Announcement, today: string): string | null {
  // Keyed off recurrence_type, same as occursOn itself, rather than the
  // separate is_recurring flag - occursOn doesn't consult is_recurring
  // at all, so an item whose flag drifted out of sync with its type
  // would otherwise get treated differently by the two functions.
  if (a.recurrence_type === 'one_time') {
    // A one-time item can carry several dates (event_dates), with
    // event_date holding only the earliest for sorting purposes (see
    // syncDatesFromArray in AnnouncementForm) - returning event_date
    // unconditionally meant every caller of this function (the public
    // Events page's displayed date, the Happenings email, and the
    // Monthly Flyer's active-this-month check) kept showing/using the
    // first date forever, even once a later one was the one still
    // upcoming - the flyer in particular would drop the item entirely
    // once that first date passed, despite a real date still ahead.
    if (a.event_dates?.length) {
      const upcoming = [...a.event_dates].filter(d => d >= today).sort();
      if (upcoming.length) return upcoming[0];
      return [...a.event_dates].sort().pop() ?? a.event_date;
    }
    return a.event_date;
  }
  if (!a.event_date) return null;
  if (a.recurrence_end_date && a.recurrence_end_date < today) return null;

  const start = today > a.event_date ? today : a.event_date;
  const cursor = new Date(start + 'T12:00:00');
  for (let i = 0; i < MAX_LOOKAHEAD_DAYS; i++) {
    const iso = cursor.toISOString().split('T')[0];
    if (a.recurrence_end_date && iso > a.recurrence_end_date) return null;
    if (occursOn(a, iso)) return iso;
    cursor.setDate(cursor.getDate() + 1);
  }
  return null;
}

// The one place a public page should get the date it displays for an
// event - never a.event_date directly, which only ever holds a recurring
// item's very first session and goes stale the moment that occurrence
// passes (exactly what showed a months-old date on the public Events
// page: it read event_date straight off the row instead of calling
// getNextOccurrenceDate itself, and nothing forced it to). Call this
// right after fetching/filtering and render .displayDate from here on,
// so a future page can't reintroduce the same bug by hand-rolling the
// same "read event_date" shortcut again.
export function withDisplayDate<T extends Announcement>(rows: T[], today: string): (T & { displayDate: string | null })[] {
  return rows.map(a => ({ ...a, displayDate: getNextOccurrenceDate(a, today) }));
}

export function getRangeItems(
  day: string,
  announcements: Announcement[],
): Array<{ a: Announcement; isStart: boolean; isEnd: boolean }> {
  return announcements
    .filter(a => !a.event_date && (a.happenings_start_date || a.happenings_end_date))
    .filter(a => {
      const start = a.happenings_start_date || '2000-01-01';
      const end   = a.happenings_end_date   || '2099-12-31';
      return day >= start && day <= end;
    })
    .map(a => ({
      a,
      isStart: a.happenings_start_date === day,
      isEnd:   a.happenings_end_date   === day,
    }));
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function dayIndexInWeek(weekStart: string, date: string): number {
  const ws = new Date(weekStart + 'T12:00:00').getTime();
  const d  = new Date(date      + 'T12:00:00').getTime();
  return Math.round((d - ws) / (1000 * 60 * 60 * 24));
}

export interface RangeRowEntry {
  a: Announcement;
  row: number;
  startCol: number;
  span: number;
}

export function computeRangeRows(
  announcements: Announcement[],
  weekStart: string,
  weekEnd: string,
): RangeRowEntry[] {
  const active = announcements.filter(a => {
    if (a.event_date) return false;
    const s = a.happenings_start_date || '2000-01-01';
    const e = a.happenings_end_date   || '2099-12-31';
    return s <= weekEnd && e >= weekStart;
  });

  if (active.length === 0) return [];

  const result: RangeRowEntry[] = [];
  const rowOccupancy: boolean[][] = [];

  for (const a of active) {
    const s = a.happenings_start_date || '2000-01-01';
    const e = a.happenings_end_date   || '2099-12-31';

    const startCol = clamp(dayIndexInWeek(weekStart, s), 0, WEEK_LENGTH - 1);
    const endCol   = clamp(dayIndexInWeek(weekStart, e), 0, WEEK_LENGTH - 1);
    const span = endCol - startCol + 1;

    let row = 0;
    while (true) {
      if (!rowOccupancy[row]) rowOccupancy[row] = new Array(WEEK_LENGTH).fill(false);
      const occupied = rowOccupancy[row].slice(startCol, startCol + span).some(Boolean);
      if (!occupied) {
        for (let c = startCol; c <= endCol; c++) rowOccupancy[row][c] = true;
        result.push({ a, row, startCol, span });
        break;
      }
      row++;
    }
  }

  return result;
}
