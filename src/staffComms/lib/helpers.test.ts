import { describe, it, expect } from 'vitest';
import { isArchived, isClassListingActive, getLastRelevantDate, isMonthlyActive, getActiveMonthlyItems, isHappeningsActive, isSlideActive, isStageActive, isFlyerTextStale, buildHappeningsScript } from './helpers';
import { getNextOccurrenceDate } from './calendar-grid';
import type { Announcement } from '../types';

// These exist because a real bug shipped here: a multi-week recurring
// class/event with a recurrence_end_date in the past never archived, since
// isArchived exempted every is_recurring item outright without checking
// whether it actually had an end date. Only a genuinely open-ended
// recurring item (no recurrence_end_date) should stay exempt.

let nextId = 0;
function makeAnnouncement(overrides: Partial<Announcement> = {}): Announcement {
  nextId += 1;
  return {
    id: `a${nextId}`,
    title: `Test ${nextId}`,
    description: '',
    short_version: '',
    category: 'General Info',
    scope: 'ministry',
    happening_type: 'announcement',
    link: '',
    event_date: null,
    event_dates: [],
    event_time: '',
    end_time: '',
    is_recurring: false,
    slides_lead_weeks: 3,
    happenings_start_date: null,
    happenings_end_date: null,
    monthly_include: false,
    show_on_slides: true,
    show_in_happenings: true,
    show_in_weekly: true,
    show_on_stage: true,
    event_location: '',
    contact_name: '',
    contact_info: '',
    slide_override: '',
    month_override: '',
    flyer_text: '',
    slide_made: false,
    needs_signup: false,
    signup_mode: 'none',
    signup_sheet_config: null,
    is_published: true,
    published_at: null,
    status: 'approved',
    assigned_to: '',
    ministry: '',
    recurrence_type: 'one_time',
    recurrence_day: '',
    recurrence_week_of_month: '',
    recurrence_end_date: null,
    recurrence_label: '',
    ...overrides,
  };
}

const TODAY = '2026-09-29';

describe('isClassListingActive', () => {
  it('stays active through the grace window', () => {
    expect(isClassListingActive('2026-09-25', TODAY)).toBe(true); // +4 days
  });
  it('drops off once the grace window passes', () => {
    expect(isClassListingActive('2026-09-01', TODAY)).toBe(false); // +28 days
  });
});

describe('getLastRelevantDate', () => {
  it('includes recurrence_end_date among the candidates', () => {
    const a = makeAnnouncement({ recurrence_end_date: '2026-10-05' });
    expect(getLastRelevantDate(a)).toBe('2026-10-05');
  });
  it('picks the latest of all date fields', () => {
    const a = makeAnnouncement({ event_date: '2026-09-01', happenings_end_date: '2026-09-10', recurrence_end_date: '2026-09-05' });
    expect(getLastRelevantDate(a)).toBe('2026-09-10');
  });
});

describe('isArchived', () => {
  it('never archives a one-time item with no date set', () => {
    expect(isArchived(makeAnnouncement(), TODAY)).toBe(false);
  });

  it('archives a one-time event the day after its date', () => {
    const a = makeAnnouncement({ happening_type: 'event', event_date: '2026-09-28' });
    expect(isArchived(a, TODAY)).toBe(true);
  });
  it('does not archive a one-time event on/before its date', () => {
    const a = makeAnnouncement({ happening_type: 'event', event_date: '2026-09-29' });
    expect(isArchived(a, TODAY)).toBe(false);
  });

  it('keeps a one-time class listed through its grace week', () => {
    const a = makeAnnouncement({ happening_type: 'class', event_date: '2026-09-25' });
    expect(isArchived(a, TODAY)).toBe(false);
  });
  it('archives a one-time class after its grace week', () => {
    const a = makeAnnouncement({ happening_type: 'class', event_date: '2026-09-01' });
    expect(isArchived(a, TODAY)).toBe(true);
  });

  it('never archives an open-ended recurring item (no recurrence_end_date)', () => {
    const a = makeAnnouncement({ is_recurring: true, recurrence_type: 'weekly', event_date: '2020-01-01' });
    expect(isArchived(a, TODAY)).toBe(false);
  });

  it('archives a recurring event once its recurrence_end_date passes', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-01', recurrence_end_date: '2026-09-01',
    });
    expect(isArchived(a, TODAY)).toBe(true);
  });
  it('does not archive a recurring event before its recurrence_end_date', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-01', recurrence_end_date: '2026-10-01',
    });
    expect(isArchived(a, TODAY)).toBe(false);
  });

  // A class's grace window is always anchored to its start date - it
  // archives a week after it first met, whether it's a one-time class,
  // still actively meeting weekly with no end date, or has a recurrence_end_date
  // months away. Real data that shipped this bug: a weekly class starting
  // Aug 16 with no end date, and one starting Sep 16 ending Nov 4 - both
  // stayed on the Manage list because recurrence_end_date (or its absence)
  // was being used instead of event_date.
  it('archives a recurring class a week after it starts, even with no end date', () => {
    const a = makeAnnouncement({
      happening_type: 'class', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-16', recurrence_end_date: null,
    });
    expect(isArchived(a, TODAY)).toBe(true);
  });
  it('archives a recurring class a week after it starts, even with a future end date', () => {
    const a = makeAnnouncement({
      happening_type: 'class', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-09-16', recurrence_end_date: '2026-11-04',
    });
    expect(isArchived(a, TODAY)).toBe(true);
  });
  it('keeps a still-new recurring class listed through its grace week', () => {
    const a = makeAnnouncement({
      happening_type: 'class', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-09-25', recurrence_end_date: null,
    });
    expect(isArchived(a, TODAY)).toBe(false); // +4 days, still in grace
  });
});

// These exist because a real bug shipped here: getAutoHappeningsEndDate's
// is_recurring branch read back a.happenings_end_date, a field nothing
// ever actually populates for a recurring item, so it silently fell through
// to the '2099-12-31' fallback forever - keeping a class or recurring
// series live on the public Happenings page long after isArchived had
// already dropped it from every admin list, with no way for staff to
// notice. isHappeningsActive now also gates on isArchived directly.
describe('isHappeningsActive', () => {
  it('stops a recurring class a week after it starts, even though its own date window never would', () => {
    const a = makeAnnouncement({
      happening_type: 'class', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-16', recurrence_end_date: null, show_in_happenings: true,
    });
    expect(isHappeningsActive(a, TODAY)).toBe(false);
  });

  it('stops a recurring event once its recurrence_end_date passes', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-01', recurrence_end_date: '2026-09-01', show_in_happenings: true,
    });
    expect(isHappeningsActive(a, TODAY)).toBe(false);
  });

  it('keeps a recurring event active before its recurrence_end_date', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-01', recurrence_end_date: '2026-10-01', show_in_happenings: true,
    });
    expect(isHappeningsActive(a, TODAY)).toBe(true);
  });

  it('stops a date-range item once it ends', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'date_range',
      event_date: '2026-08-01', recurrence_end_date: '2026-08-02', show_in_happenings: true,
    });
    expect(isHappeningsActive(a, TODAY)).toBe(false);
  });

  it('keeps a genuinely open-ended recurring item active indefinitely', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'monthly',
      event_date: '2020-01-01', recurrence_end_date: null, show_in_happenings: true,
    });
    expect(isHappeningsActive(a, TODAY)).toBe(true);
  });

  it('still stays off for an item with show_in_happenings false, regardless of archive state', () => {
    const a = makeAnnouncement({ event_date: '2026-10-01', show_in_happenings: false });
    expect(isHappeningsActive(a, TODAY)).toBe(false);
  });

  // EditModal prefills happenings_start_date with the clicked calendar date
  // when a new item is created from a future cell - the only place that
  // field is ever populated. A recurring item created that way shouldn't
  // stay hidden until that one stored date arrives.
  it('ignores a stale future happenings_start_date on a recurring item', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'monthly',
      event_date: '2026-08-01', recurrence_end_date: null, show_in_happenings: true,
      happenings_start_date: '2026-11-08',
    });
    expect(isHappeningsActive(a, TODAY)).toBe(true);
  });

  // happenings_end_date can get the same kind of stale value baked in (a
  // save made while the item briefly had is_recurring false writes its
  // event_date in here, then it's echoed back unchanged forever) - a
  // recurring item stuck this way should still show, not stay capped at
  // whatever date happened to get stored.
  it('ignores a stale past happenings_end_date on a recurring item', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'monthly',
      event_date: '2026-01-01', recurrence_end_date: null, show_in_happenings: true,
      happenings_end_date: '2026-02-01',
    });
    expect(isHappeningsActive(a, TODAY)).toBe(true);
  });
});

// Same bug as isHappeningsActive - the a.is_recurring branch here also reads
// back a.happenings_end_date, which nothing ever actually populates.
describe('isSlideActive', () => {
  it('stops a recurring class a week after it starts, even though its own date window never would', () => {
    const a = makeAnnouncement({
      happening_type: 'class', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-16', recurrence_end_date: null, show_on_slides: true,
    });
    expect(isSlideActive(a, TODAY)).toBe(false);
  });

  it('stops a recurring event once its recurrence_end_date passes', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-01', recurrence_end_date: '2026-09-01', show_on_slides: true,
    });
    expect(isSlideActive(a, TODAY)).toBe(false);
  });

  it('keeps a genuinely open-ended recurring item active indefinitely', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'monthly',
      event_date: '2020-01-01', recurrence_end_date: null, show_on_slides: true,
    });
    expect(isSlideActive(a, TODAY)).toBe(true);
  });

  it('still stays off for an item with show_on_slides false, regardless of archive state', () => {
    const a = makeAnnouncement({ event_date: '2026-10-01', show_on_slides: false });
    expect(isSlideActive(a, TODAY)).toBe(false);
  });

  it('ignores a stale future happenings_start_date on a recurring item', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'monthly',
      event_date: '2026-08-01', recurrence_end_date: null, show_on_slides: true,
      happenings_start_date: '2026-11-08',
    });
    expect(isSlideActive(a, TODAY)).toBe(true);
  });

  it('ignores a stale past happenings_end_date on a recurring item', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'monthly',
      event_date: '2026-01-01', recurrence_end_date: null, show_on_slides: true,
      happenings_end_date: '2026-02-01',
    });
    expect(isSlideActive(a, TODAY)).toBe(true);
  });
});

// Same bug as isHappeningsActive - the a.is_recurring branch here also reads
// back a.happenings_end_date, which nothing ever actually populates.
describe('isStageActive', () => {
  it('stops a recurring class a week after it starts, even though its own date window never would', () => {
    const a = makeAnnouncement({
      happening_type: 'class', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-16', recurrence_end_date: null, show_on_stage: true,
    });
    expect(isStageActive(a, TODAY)).toBe(false);
  });

  it('stops a recurring event once its recurrence_end_date passes', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-01', recurrence_end_date: '2026-09-01', show_on_stage: true,
    });
    expect(isStageActive(a, TODAY)).toBe(false);
  });

  it('keeps a genuinely open-ended recurring item active indefinitely', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'monthly',
      event_date: '2020-01-01', recurrence_end_date: null, show_on_stage: true,
    });
    expect(isStageActive(a, TODAY)).toBe(true);
  });

  it('still stays off for an item with show_on_stage false, regardless of archive state', () => {
    const a = makeAnnouncement({ event_date: '2026-10-01', show_on_stage: false });
    expect(isStageActive(a, TODAY)).toBe(false);
  });

  it('ignores a stale future happenings_start_date on a recurring item', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'monthly',
      event_date: '2026-08-01', recurrence_end_date: null, show_on_stage: true,
      happenings_start_date: '2026-11-08',
    });
    expect(isStageActive(a, TODAY)).toBe(true);
  });

  it('ignores a stale past happenings_end_date on a recurring item', () => {
    const a = makeAnnouncement({
      happening_type: 'event', is_recurring: true, recurrence_type: 'monthly',
      event_date: '2026-01-01', recurrence_end_date: null, show_on_stage: true,
      happenings_end_date: '2026-02-01',
    });
    expect(isStageActive(a, TODAY)).toBe(true);
  });
});

describe('isFlyerTextStale', () => {
  const recurringWithText = (flyerTextDate: string | null) => makeAnnouncement({
    is_recurring: true,
    recurrence_type: 'weekly',
    event_date: '2026-08-04',
    flyer_text: 'Meets every Tuesday at 7pm.',
    flyer_text_date: flyerTextDate,
  });

  it('is never stale for a one-time item', () => {
    const a = makeAnnouncement({ flyer_text: 'Join us Saturday.', flyer_text_date: '2026-09-01' });
    expect(isFlyerTextStale(a, TODAY)).toBe(false);
  });

  it('is not stale when flyer_text_date has never been set (hand-typed text)', () => {
    const a = recurringWithText(null);
    expect(isFlyerTextStale(a, TODAY)).toBe(false);
  });

  it('is not stale when flyer_text_date matches the real next occurrence', () => {
    const a = recurringWithText(null);
    const next = getNextOccurrenceDate(a, TODAY);
    expect(isFlyerTextStale(recurringWithText(next), TODAY)).toBe(false);
  });

  it('is stale once the next occurrence has moved past flyer_text_date', () => {
    const a = recurringWithText('2026-08-04');
    expect(isFlyerTextStale(a, TODAY)).toBe(true);
  });

  it('is not stale when flyer_text is empty, even with a mismatched flyer_text_date', () => {
    const a = recurringWithText('2026-08-04');
    a.flyer_text = '';
    expect(isFlyerTextStale(a, TODAY)).toBe(false);
  });
});

// These exist because a real bug shipped here: a one-time item's monthly-
// flyer window used the same multi-week Happenings promotion lead time as
// the weekly email, so a whole-church event in mid/late next month could
// already be "monthly active" this month too, and show up on both months'
// flyers. Only a few days into next month should carry over.
describe('isMonthlyActive', () => {
  const OCT_TODAY = '2026-10-15';

  it('includes a one-time event happening this month', () => {
    const a = makeAnnouncement({ monthly_include: true, event_date: '2026-10-25' });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(true);
  });

  it('includes a one-time event in the first week of next month', () => {
    const a = makeAnnouncement({ monthly_include: true, event_date: '2026-11-07', scope: 'whole_church' });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(true);
  });

  it('excludes a one-time event past the first week of next month, even with a long lead-time scope', () => {
    const a = makeAnnouncement({ monthly_include: true, event_date: '2026-11-15', scope: 'whole_church' });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(false);
  });

  it('excludes a one-time event from last month', () => {
    const a = makeAnnouncement({ monthly_include: true, event_date: '2026-09-25' });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(false);
  });

  it('uses the earliest of multiple event dates', () => {
    const a = makeAnnouncement({ monthly_include: true, event_date: null, event_dates: ['2026-11-07', '2026-11-20'] });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(true);
  });

  it('does not drop a multi-date item once its earliest date has passed, if a later date is still due this month', () => {
    // event_date only ever holds the earliest of event_dates - using it
    // (or earliestEventDate) directly here made a multi-date item vanish
    // off the flyer entirely once its first date had passed, even with a
    // real occurrence still due this month.
    const a = makeAnnouncement({ monthly_include: true, event_date: '2026-08-10', event_dates: ['2026-08-10', '2026-10-25'] });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(true);
  });

  it('always includes a dateless one-time (ongoing) item', () => {
    const a = makeAnnouncement({ monthly_include: true, event_date: null, event_dates: [] });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(true);
  });

  it('excludes anything with monthly_include off', () => {
    const a = makeAnnouncement({ monthly_include: false, event_date: '2026-10-25' });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(false);
  });

  // Same bug as isHappeningsActive - the a.is_recurring branch below also
  // reads back a.happenings_end_date, which nothing ever actually populates.
  it('stops a recurring class a week after it starts, even though its own date window never would', () => {
    const a = makeAnnouncement({
      monthly_include: true, happening_type: 'class', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-16', recurrence_end_date: null,
    });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(false);
  });

  it('stops a recurring event once its recurrence_end_date passes', () => {
    const a = makeAnnouncement({
      monthly_include: true, happening_type: 'event', is_recurring: true, recurrence_type: 'weekly',
      event_date: '2026-08-01', recurrence_end_date: '2026-09-01',
    });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(false);
  });

  it('ignores happenings_start_date/end_date for a recurring item - neither is ever staff-set', () => {
    const a = makeAnnouncement({
      monthly_include: true, is_recurring: true,
      happenings_start_date: '2026-10-01', happenings_end_date: '2026-12-31',
    });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(true);
    expect(isMonthlyActive(a, '2026-09-29')).toBe(true);
  });

  // happenings_end_date can get a stale value permanently baked in (see
  // getAutoHappeningsEndDate's own comment) - a recurring item stuck this
  // way should still print every month, not just the one its stale end
  // date happens to fall in.
  it('ignores a stale past happenings_end_date on a recurring item', () => {
    const a = makeAnnouncement({
      monthly_include: true, is_recurring: true, happening_type: 'event',
      recurrence_type: 'monthly', event_date: '2026-01-01', recurrence_end_date: null,
      happenings_end_date: '2026-02-01',
    });
    expect(isMonthlyActive(a, OCT_TODAY)).toBe(true);
  });
});

describe('getActiveMonthlyItems', () => {
  // Real bug: sorting off event_date (a recurring item's frozen first-ever
  // session) put URFamily Lunch (next occurrence Nov 8) ahead of First
  // Steps (Nov 1) and Shine Women's Gathering (Nov 7) on the printed
  // flyer, since its stored event_date predated theirs by months.
  it('sorts recurring items by their real next occurrence, not their frozen first session', () => {
    const urfamilyLunch = makeAnnouncement({
      title: 'URFamily Lunch', monthly_include: true, is_recurring: true,
      happening_type: 'event', recurrence_type: 'monthly',
      event_date: '2026-06-14', recurrence_day: 'Sunday',
      recurrence_week_of_month: 'second', recurrence_end_date: null,
    });
    const firstSteps = makeAnnouncement({
      title: 'First Steps', monthly_include: true, is_recurring: true,
      happening_type: 'event', recurrence_type: 'monthly',
      event_date: '2026-10-04', recurrence_day: 'Sunday',
      recurrence_week_of_month: 'first', recurrence_end_date: null,
    });
    const shineGathering = makeAnnouncement({
      title: "Shine Women's Gathering", monthly_include: true,
      recurrence_type: 'one_time', event_date: '2026-11-07',
    });
    const sorted = getActiveMonthlyItems([urfamilyLunch, firstSteps, shineGathering], '2026-11-01');
    expect(sorted.map(a => a.title)).toEqual(['First Steps', "Shine Women's Gathering", 'URFamily Lunch']);
  });
});

// Shared by the admin Happenings tab's live preview and the public
// /announcements page's live render - both must always produce identical
// output for the same items, with no separate build/save step in between.
describe('buildHappeningsScript', () => {
  it('falls back to a friendly message when nothing is active', () => {
    expect(buildHappeningsScript([], TODAY)).toContain('Nothing officially scheduled this week');
  });

  it('includes the title, when/where, and description', () => {
    const a = makeAnnouncement({
      title: 'Men\'s Breakfast',
      event_date: '2026-11-07',
      event_time: '08:00',
      event_location: 'Fellowship Hall',
      flyer_text: 'Join us for food and fellowship.',
    });
    const html = buildHappeningsScript([a], TODAY);
    // Title and when/where now share one <h3> (the when/where is a nested
    // span) rather than the title getting its own closing tag before a
    // separate paragraph - see buildHappeningsScript's own comment.
    expect(html).toContain('<h3>Men\'s Breakfast <span class="happening-when">');
    expect(html).toContain('Fellowship Hall');
    expect(html).toContain('Join us for food and fellowship.');
  });

  it('groups events, classes, and announcements under their own headings in that order, keeping original order within each', () => {
    const html = buildHappeningsScript([
      makeAnnouncement({ title: 'Parking Update', happening_type: 'announcement' }),
      makeAnnouncement({ title: 'Marriage Class', happening_type: 'class' }),
      makeAnnouncement({ title: 'Fall Fest', happening_type: 'event' }),
      makeAnnouncement({ title: 'Men\'s Breakfast', happening_type: 'event' }),
      makeAnnouncement({ title: 'Office Hours', happening_type: 'general' }),
    ], TODAY);
    const order = ['<h2>Events</h2>', 'Fall Fest', 'Men\'s Breakfast', '<h2>Classes</h2>', 'Marriage Class', '<h2>Announcements</h2>', 'Parking Update', 'Office Hours'];
    const positions = order.map(t => html.indexOf(t));
    expect(positions.every(p => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it('orders each section chronologically by next occurrence, with dateless items last', () => {
    const html = buildHappeningsScript([
      makeAnnouncement({ title: 'Later Event', happening_type: 'event', event_date: '2026-12-27' }),
      makeAnnouncement({ title: 'Ongoing Event', happening_type: 'event', event_date: null }),
      makeAnnouncement({ title: 'Sooner Event', happening_type: 'event', event_date: '2026-12-24' }),
    ], TODAY);
    const pos = (t: string) => html.indexOf(t);
    expect(pos('Sooner Event')).toBeLessThan(pos('Later Event'));
    expect(pos('Later Event')).toBeLessThan(pos('Ongoing Event'));
  });

  it('adds a View Class Content link for a class linked to a Class Page, and only then', () => {
    const linked = makeAnnouncement({ title: 'Marriage Class', happening_type: 'class', class_page_id: 'cp1' });
    const unlinked = makeAnnouncement({ title: 'Other Class', happening_type: 'class', class_page_id: null });
    const html = buildHappeningsScript([linked, unlinked], TODAY, { cp1: 'marriage-class' });
    expect(html).toContain('<a href="/#/classes/marriage-class">View Class Content</a>');
    expect(html.match(/View Class Content/g)).toHaveLength(1);

    // A deleted/unknown page id, or no slug map at all, means no link.
    expect(buildHappeningsScript([linked], TODAY, {})).not.toContain('View Class Content');
    expect(buildHappeningsScript([linked], TODAY)).not.toContain('View Class Content');
  });

  it('leaves out the heading for a section with nothing in it', () => {
    const html = buildHappeningsScript([makeAnnouncement({ title: 'Fall Fest', happening_type: 'event' })], TODAY);
    expect(html).toContain('<h2>Events</h2>');
    expect(html).not.toContain('<h2>Classes</h2>');
    expect(html).not.toContain('<h2>Announcements</h2>');
  });

  it('prefers recurrence_label over the raw date for recurring items', () => {
    const a = makeAnnouncement({
      title: 'Wednesday Bible Study',
      is_recurring: true,
      recurrence_type: 'weekly',
      recurrence_label: 'Every Wednesday',
      event_date: '2026-11-04',
    });
    const html = buildHappeningsScript([a], TODAY);
    expect(html).toContain('Every Wednesday');
    expect(html).not.toContain('Nov 4');
  });

  // The actual bug: a recurring item with no recurrence_label yet (an
  // admin can leave it blank) used to fall back to a.event_date, which
  // only ever holds the very first session - URFamily Lunch showed
  // "Sep 13" long after that date had passed, same root cause as the
  // public Events page bug. The fallback now goes through
  // getNextOccurrenceDate instead, same as every other consumer.
  it('falls back to the next occurrence, not the stale first-ever date, when there is no recurrence_label', () => {
    const a = makeAnnouncement({
      title: 'URFamily Lunch',
      is_recurring: true,
      recurrence_type: 'monthly',
      recurrence_day: 'Sunday',
      recurrence_week_of_month: 'second',
      recurrence_label: '',
      event_date: '2026-01-11', // second Sunday of January - long past TODAY
    });
    const html = buildHappeningsScript([a], TODAY);
    expect(html).not.toContain('Jan 11');
    expect(html).toContain('Oct 11'); // second Sunday of October, the real next occurrence from TODAY
  });

  it('links to the registration URL when the item has one', () => {
    const a = makeAnnouncement({ title: 'Fall Retreat', link: 'https://example.com/retreat' });
    const html = buildHappeningsScript([a], TODAY);
    expect(html).toContain('href="https://example.com/retreat"');
    expect(html).toContain('Register Here');
  });

  it('joins multiple items in order', () => {
    const a = makeAnnouncement({ title: 'First Item' });
    const b = makeAnnouncement({ title: 'Second Item' });
    const html = buildHappeningsScript([a, b], TODAY);
    expect(html.indexOf('First Item')).toBeLessThan(html.indexOf('Second Item'));
  });
});
