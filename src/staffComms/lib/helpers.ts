import type { Announcement, RecurrenceType } from '../types';
import { getNextOccurrenceDate } from './calendar-grid';

export function getScopeLeadWeeks(scope: Announcement['scope']): number {
  if (scope === 'whole_church') return 6;
  if (scope === 'ministry') return 4;
  return 3;
}

export function getSlideStartDate(a: Announcement): string | null {
  if (!a.event_date || !a.show_on_slides) return null;
  const d = new Date(a.event_date + 'T12:00:00');
  d.setDate(d.getDate() - getScopeLeadWeeks(a.scope) * 7);
  return d.toISOString().split('T')[0];
}

export function getSlideEndDate(a: Announcement): string | null {
  if (!a.event_date) return a.happenings_end_date || null;
  return a.event_date;
}

export function getAutoHappeningsStartDate(a: Announcement, today: string): string {
  // Always today for a recurring item, never the stored happenings_start_date.
  // Nothing in the admin UI lets staff intentionally set that field - its only
  // source is EditModal prefilling it with the clicked calendar date when a
  // new item is created from a future cell. Trusting it here meant a
  // recurring series created that way stayed invisible in Happenings/Slides/
  // Stage until that one stored date happened to arrive, even with its
  // destination toggles on and nothing archived.
  if (a.is_recurring) return today;
  if (!a.event_date) return today;
  const leadWeeks = getScopeLeadWeeks(a.scope);
  const d = new Date(a.event_date + 'T12:00:00');
  d.setDate(d.getDate() - leadWeeks * 7);
  const calculated = d.toISOString().split('T')[0];
  return calculated < today ? today : calculated;
}

export function getAutoHappeningsEndDate(a: Announcement): string | null {
  // Always open-ended for a recurring item, never the stored
  // happenings_end_date - see getAutoHappeningsStartDate's own comment.
  // That field can get the same kind of stale value baked in (e.g. a
  // save made while the item was briefly in a non-recurring state writes
  // its event_date in here), and because it's echoed back unchanged on
  // every later save, a recurring series can stay permanently capped at
  // whatever date happened to be stored - URFamily Lunch stuck "active
  // ... -> Sep 13" forever despite recurring every month going forward.
  if (a.is_recurring) return null;
  return a.event_date || a.happenings_end_date || null;
}

export function isSlideActive(a: Announcement, today: string): boolean {
  if (!a.show_on_slides) return false;
  // See isHappeningsActive's own comment - the a.is_recurring branch below
  // used to read back a.happenings_end_date, a field that can carry a
  // stale value forever once set, so without this gate a retired class
  // or series (already gone from every admin list, per isArchived) would
  // silently keep showing on Sunday Slides forever.
  if (isArchived(a, today)) return false;
  // A recurring item's own active window is never something staff can
  // set through the admin UI - see getAutoHappeningsStartDate/EndDate's
  // comments on where happenings_start_date/end_date actually come from.
  // isArchived above is the only real gate for a recurring item.
  if (a.is_recurring) return true;
  // A one-time item with no event_date is "ongoing" (see the form's "no
  // dates set, runs until removed") - isHappeningsActive already treats
  // that as always-active starting today; Slides needs the same fallback,
  // since getSlideStartDate/getSlideEndDate both require event_date and
  // return null without it, which silently dropped every dateless item
  // that had Slides checked.
  if (!a.event_date) return true;
  const start = getSlideStartDate(a);
  const end = getSlideEndDate(a);
  if (!start || !end) return false;
  return today >= start && today <= end;
}

export function isHappeningsActive(a: Announcement, today: string): boolean {
  if (!a.show_in_happenings) return false;
  // isArchived is the one place that already gets every item type's real
  // retirement rule right - a class's 7-day grace window off event_date
  // (regardless of is_recurring), a recurring item's own recurrence_end_date,
  // a one-time item's own date. getAutoHappeningsEndDate's is_recurring
  // branch, by contrast, reads back a.happenings_end_date - a field nothing
  // ever actually populates for a recurring item, so it silently defaulted
  // to the '2099-12-31' fallback below forever. That let real data (a class
  // or recurring series long past its own grace/end date, and already gone
  // from every admin list) keep showing live on the public page with no way
  // for staff to even notice, since admin had already stopped showing it to
  // them. Gating on isArchived first keeps this in lockstep with what admin
  // itself considers still current, on top of (not instead of) the item's
  // own show_in_happenings window below.
  if (isArchived(a, today)) return false;
  const start = getAutoHappeningsStartDate(a, today);
  const end = getAutoHappeningsEndDate(a) || '2099-12-31';
  return today >= start && today <= end;
}

const HAPPENINGS_RECURRING_LABEL_TYPES: RecurrenceType[] = ['weekly', 'biweekly', 'monthly', 'date_range'];

// Mirrors the "when" label shown elsewhere (e.g. the printed weekly
// bulletin) - prefer the human-written recurrence_label for anything that
// repeats, otherwise fall back to the actual date(s). The date fallback
// goes through getNextOccurrenceDate rather than reading a.event_date
// directly - for a one-time item that's a no-op (it just returns
// event_date unchanged), but for a recurring item with no recurrence_label
// written yet, a.event_date is only ever its very first-ever session, so
// reading it straight would show that same date forever, the same bug
// EventRegistration.jsx had on the public Events page.
function happeningsWhenLabel(a: Announcement, today: string): string {
  if (HAPPENINGS_RECURRING_LABEL_TYPES.includes(a.recurrence_type) && a.recurrence_label) return a.recurrence_label;
  if (a.event_date) {
    const next = getNextOccurrenceDate(a, today);
    if (next) return formatDateNice(next);
  }
  if (a.event_dates?.length) return a.event_dates.map(formatDateNice).join(', ');
  return '';
}

// Assembles this week's active items into the Happenings update HTML,
// verbatim - each item's own Description (the same copy used for the
// Monthly Flyer/Bulletin and printed Invite) becomes its body text
// unchanged, with only the title (Title format) and when/where (Bold
// format) added around it. No AI rewriting: what staff already wrote for
// the item is what goes out. Shared by the admin Happenings tab's live
// preview and the public /announcements page's live render, so both
// always show exactly the same thing with no separate build/save step.
//
// classPageSlugs maps a Class Page id to its URL slug - a class announcement
// linked to one (class_page_id) gets a "View Class Content" link under its
// Register Here link. Optional: omitted, or an id with no match (e.g. the
// page was deleted), simply means no such link.
export function buildHappeningsScript(items: Announcement[], today: string, classPageSlugs: Record<string, string> = {}): string {
  if (items.length === 0) {
    return scriptTextToHtml(`Nothing officially scheduled this week, but we'd still love to see you. Check urf.life for anything that might come up.`);
  }
  const renderItem = (a: Announcement) => {
    const description = (a.flyer_text || a.short_version || '').trim();
    const whenWhere = [
      [happeningsWhenLabel(a, today), a.event_time ? formatTime12h(a.event_time) : ''].filter(Boolean).join(' · '),
      a.event_location || '',
    ].filter(Boolean).join(' · ');

    // when/where sits inside the same <h3> as the title (as a trailing
    // span), not in its own paragraph below it - see the CSS for how
    // that's laid out. The literal space before the span keeps plain-text
    // copies (scriptHtmlToText) reading as "Title When · Where" on one
    // line instead of running the two together with no separator.
    let html = `<h3>${escapeHtml(a.title)}`;
    if (whenWhere) html += ` <span class="happening-when">${escapeHtml(whenWhere)}</span>`;
    html += `</h3>`;
    if (description) html += scriptTextToHtml(description);
    if (a.link) html += `<p><a href="${escapeHtml(a.link)}" target="_blank" rel="noopener noreferrer">Register Here</a></p>`;
    const classSlug = a.class_page_id ? classPageSlugs[a.class_page_id] : null;
    if (classSlug) html += `<p><a href="/#/classes/${escapeHtml(classSlug)}">View Class Content</a></p>`;
    return html;
  };

  // Events and classes each get their own headed section so they read as
  // distinct from plain announcements; everything else (announcement,
  // general) falls under Announcements. Original order is kept within each
  // section, and a section with nothing in it is left out entirely.
  const groups: { heading: string; match: (a: Announcement) => boolean }[] = [
    { heading: 'Events', match: a => a.happening_type === 'event' },
    { heading: 'Classes', match: a => a.happening_type === 'class' },
    { heading: 'Announcements', match: a => a.happening_type !== 'event' && a.happening_type !== 'class' },
  ];
  return groups
    .map(({ heading, match }) => {
      // Chronological by each item's next upcoming date (a recurring item
      // sorts by its next session, not its first-ever one); an ongoing
      // item with no date goes last. Array.sort is stable, so ties and
      // dateless items keep their original relative order.
      const group = items.filter(match)
        .map(a => ({ a, next: getNextOccurrenceDate(a, today) }))
        .sort((x, y) => (x.next ?? '9999-12-31').localeCompare(y.next ?? '9999-12-31'))
        .map(({ a }) => a);
      return group.length ? `<h2>${heading}</h2>${group.map(renderItem).join('')}` : '';
    })
    .join('');
}

export function isMonthlyActive(a: Announcement, today: string): boolean {
  if (!a.monthly_include) return false;
  // See isHappeningsActive's own comment - without this, a retired class
  // or recurring series (already gone from every admin list, per
  // isArchived) would silently keep showing on the Monthly Flyer/Bulletin
  // forever, since the a.is_recurring branch below used to read back
  // a.happenings_end_date, a field that can carry a stale value forever
  // once set.
  if (isArchived(a, today)) return false;

  // A recurring item's own active window is never something staff can set
  // through the admin UI - see getAutoHappeningsStartDate/EndDate's
  // comments on where happenings_start_date/end_date actually come from.
  // Trusting them here meant a series could stay permanently capped at
  // whatever month a stale happenings_end_date happened to land in (e.g.
  // URFamily Lunch stuck off the Monthly Flyer from September on). isArchived
  // above is the only real gate for a recurring item.
  if (a.is_recurring) return true;

  // A one-time item with no date at all is "ongoing" (runs until removed) -
  // always include it, same as before. getNextOccurrenceDate, not
  // earliestEventDate, so a one-time item with several event_dates is
  // judged by whichever one is actually next relative to today, not
  // always its earliest - the earliest-only version dropped a multi-date
  // item off the flyer entirely once its first date had passed, even with
  // a later date still due this month (e.g. a retreat on Jan 10 + Mar 14:
  // on the March flyer this returned Jan 10, which read as "not this
  // month" and silently excluded it from March's flyer).
  const eventDate = getNextOccurrenceDate(a, today);
  if (!eventDate) return true;

  // Only the displayed month, plus the first week of the next month - not
  // the full multi-week Happenings promotion lead time the weekly email
  // uses, which used to pull a mid-next-month event onto this month's
  // flyer too. A few days' heads-up into next month is useful; weeks of it
  // just means the same event shows up twice.
  const [y, m] = today.split('-').map(Number);
  const monthStart = `${y}-${String(m).padStart(2, '0')}-01`;
  const cutoffDate = new Date(y, m, 7); // month is 1-based `m` as Date's 0-based arg = next month
  const cutoff = `${cutoffDate.getFullYear()}-${String(cutoffDate.getMonth() + 1).padStart(2, '0')}-${String(cutoffDate.getDate()).padStart(2, '0')}`;

  return eventDate >= monthStart && eventDate <= cutoff;
}

function earliestEventDate(a: Announcement): string | null {
  const candidates: string[] = [];
  if (a.event_date) candidates.push(a.event_date);
  if (a.event_dates?.length) candidates.push(...a.event_dates.filter(Boolean));
  if (!candidates.length) return null;
  return candidates.sort()[0];
}

// event_date/event_dates only ever hold a recurring item's very first-ever
// session (see getNextOccurrenceDate's own comment), so sorting straight
// off earliestEventDate put a recurring item wherever its original
// first-ever session happened to fall, not where it actually prints on
// the flyer - e.g. URFamily Lunch (next occurrence Nov 8) sorting ahead of
// First Steps (Nov 1) and Shine Women's Gathering (Nov 7) because its
// stored event_date predated theirs by months. Falls back to
// earliestEventDate when there's no real next occurrence (recurrence
// already ended) so a retired-but-not-yet-archived item still sorts
// somewhere sensible instead of dropping to "dateless, sorts last".
function monthlySortDate(a: Announcement, today: string): string | null {
  const next = getNextOccurrenceDate(a, today);
  if (next) return next;
  return earliestEventDate(a);
}

// Shared by the Monthly Flyer and the Monthly Bulletin so both always show
// the exact same set of items in the exact same order - filtered by
// isMonthlyActive, then soonest date first (dateless items last), title as
// the tiebreaker.
export function getActiveMonthlyItems(items: Announcement[], today: string): Announcement[] {
  return items
    .filter(a => isMonthlyActive(a, today))
    .sort((a, b) => {
      const da = monthlySortDate(a, today);
      const db = monthlySortDate(b, today);
      if (!da && !db) return a.title.localeCompare(b.title);
      if (!da) return 1;
      if (!db) return -1;
      if (da !== db) return da < db ? -1 : 1;
      return a.title.localeCompare(b.title);
    });
}

export function isStageActive(a: Announcement, today: string): boolean {
  if (!a.show_on_stage) return false;
  // See isHappeningsActive's own comment - the a.is_recurring branch below
  // used to read back a.happenings_end_date, a field that can carry a
  // stale value forever once set, so without this gate a retired class
  // or series (already gone from every admin list, per isArchived) would
  // silently keep getting pulled into the generated Stage Script forever.
  if (isArchived(a, today)) return false;
  // A recurring item's own active window is never something staff can set
  // through the admin UI - see getAutoHappeningsStartDate/EndDate's
  // comments on where happenings_start_date/end_date actually come from.
  // isArchived above is the only real gate for a recurring item.
  if (a.is_recurring) return true;
  if (a.event_date) {
    const start = getSlideStartDate(a) || getAutoHappeningsStartDate(a, today);
    if (today < start) return false;
    // A class stays on the stage script through the same one-week grace
    // window the public listing uses (see isClassListingActive) instead of
    // dropping off the instant it starts - the pastor still needs to
    // mention it isn't too late to join the Sunday right after it began.
    if (a.happening_type === 'class') return isClassListingActive(a.event_date, today);
    return today <= a.event_date;
  }
  const start = getAutoHappeningsStartDate(a, today);
  const end = getAutoHappeningsEndDate(a) || '2099-12-31';
  return today >= start && today <= end;
}

// Shared by isArchived and the Archive tab's own display/sort - all three
// used to independently gather+sort the same three date fields.
export function getLastRelevantDate(a: Announcement): string | null {
  const dates: string[] = [];
  if (a.event_date) dates.push(a.event_date);
  if (a.event_dates?.length) dates.push(...a.event_dates);
  if (a.happenings_end_date) dates.push(a.happenings_end_date);
  if (a.recurrence_end_date) dates.push(a.recurrence_end_date);
  return dates.length ? dates.sort().at(-1)! : null;
}

// How long a class stays listed on the public Classes page (and keeps the
// Home page's Classes button visible) after its first session starts.
// Deliberately separate from the class's own ongoing schedule (which can
// run for months) - this is a grace window so people who don't sign up
// until after it's begun still see it, not a measure of when the class
// itself ends.
export const CLASS_LISTING_GRACE_DAYS = 7;

export function isClassListingActive(eventDate: string | null | undefined, today: string): boolean {
  if (!eventDate) return true;
  const cutoff = new Date(eventDate + 'T12:00:00');
  cutoff.setDate(cutoff.getDate() + CLASS_LISTING_GRACE_DAYS);
  return today <= cutoff.toISOString().split('T')[0];
}

export function isArchived(a: Announcement, today: string): boolean {
  // A class's sign-up window is always anchored to when it first meets,
  // never to how many weeks it keeps running or when a recurring series
  // ends (see isClassListingActive's own comment) - so it archives a week
  // after event_date regardless of is_recurring/recurrence_end_date. A
  // still-running weekly class is exactly the case this covers: it stays
  // on the calendar/public site, it just doesn't need to keep taking
  // sign-ups or space on the admin Manage list once that week has passed.
  if (a.happening_type === 'class') {
    if (!a.event_date) return false;
    return !isClassListingActive(a.event_date, today);
  }
  // Everything else: an open-ended recurring item (no recurrence_end_date -
  // an ongoing gathering with no planned end) is exempt from archiving.
  // One with an end date archives once that date has passed, same as a
  // one-time item's own date.
  if (a.is_recurring && !a.recurrence_end_date) return false;
  const last = getLastRelevantDate(a);
  if (last === null) return false;
  return last < today;
}

// Recurring items only ever store their first session in event_date, so
// flyer_text's wording (e.g. "meets Sunday, October 4") goes stale the
// moment that occurrence passes - flyer_text_date records which occurrence
// it was last written for, so this just compares that against the real
// next one. Only fires for text that was actually AI-generated before
// (flyer_text_date set) - freshly hand-typed text has nothing to compare
// against and shouldn't be flagged. Mirrors the same check AnnouncementForm
// shows inline while editing, so the dashboard summary flags exactly what
// that warning would.
export function isFlyerTextStale(a: Announcement, today: string): boolean {
  if (a.recurrence_type === 'one_time') return false;
  const nextOccurrence = getNextOccurrenceDate(a, today);
  return !!(
    nextOccurrence &&
    a.flyer_text_date &&
    a.flyer_text_date !== nextOccurrence &&
    a.flyer_text.trim()
  );
}

export function formatDateNice(d: string | null | undefined): string {
  if (!d) return '';
  return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDateLong(d: string): string {
  return new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

export function weeksUntil(eventDate: string | null | undefined, today: string): number | null {
  if (!eventDate) return null;
  const diff = (new Date(eventDate + 'T12:00:00').getTime() - new Date(today + 'T12:00:00').getTime()) / (1000 * 60 * 60 * 24 * 7);
  return Math.ceil(diff);
}

// Announcement body/flyer text often repeats the title as its own leading
// sentence ("Men's Bible Study - join us...") - strip that duplicate lead-in
// wherever the title is already shown separately (bulletin/flyer layouts).
export function stripLeadingTitle(text: string, title: string): string {
  if (!text || !title) return text;
  return text.replace(new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[:\\-–—]?\\s*`, 'i'), '');
}

// The Sunday that begins the calendar week containing dateStr (weeks run
// Sunday-Saturday). Used by the Happenings email so building the
// Happenings script on any day within a week updates the same saved row
// instead of creating a fresh one keyed to that literal day.
export function getWeekStartDate(dateStr: string): string {
  const d = new Date(dateStr + 'T12:00:00');
  d.setDate(d.getDate() - d.getDay());
  return d.toISOString().split('T')[0];
}

// Some legacy/migrated content already contains HTML entities (e.g. an
// old rich-text field that got its tags stripped but not its "&amp;"
// left behind) - decode those first so escaping stays idempotent instead
// of double-encoding them into a visible "&amp;amp;".
function decodeCommonEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'");
}

export function escapeHtml(s: string): string {
  return decodeCommonEntities(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// The Happenings script used to be stored as plain text with the public
// page rendering it via white-space: pre-wrap. It's now stored as HTML so
// staff can bold/title-format it in ScriptEditor - this converts a legacy
// (or freshly AI-generated, still-plain) block of text into paragraph HTML
// on the same blank-line-separates-paragraphs rule the old renderer used.
export function scriptTextToHtml(text: string): string {
  return (text || '')
    .split(/\n{2,}/)
    .map(block => block.trim())
    .filter(Boolean)
    .map(block => `<p>${escapeHtml(block).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

// "HH:MM" (24h, from the time <select>) -> "7:00 PM". Falls back to the raw
// string if it's already in some other format (e.g. hand-typed "7pm").
export function formatTime12h(time: string): string {
  if (!time) return '';
  const match = time.match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!match) return time;
  let hours = parseInt(match[1], 10);
  const minutes = match[2];
  const period = match[3]?.toLowerCase() as 'am' | 'pm' | undefined;
  let suffix: 'AM' | 'PM';
  if (period) {
    suffix = period.toUpperCase() as 'AM' | 'PM';
    if (period === 'am' && hours === 12) hours = 0;
  } else {
    suffix = hours >= 12 ? 'PM' : 'AM';
    if (hours === 0) hours = 12;
  }
  if (hours > 12) hours -= 12;
  return `${hours}:${minutes} ${suffix}`;
}

export function looksLikeHtml(content: string): boolean {
  return /<(p|div|h[1-6]|br)[\s/>]/i.test(content || '');
}

// For the "Copy Script" button, which staff use to paste the script into an
// email - bold/title formatting doesn't survive plain text, but paragraph
// breaks should.
export function scriptHtmlToText(html: string): string {
  const container = document.createElement('div');
  container.innerHTML = html || '';
  const blocks: string[] = [];
  container.childNodes.forEach(node => {
    const text = (node.textContent || '').trim();
    if (text) blocks.push(text);
  });
  return blocks.join('\n\n');
}
