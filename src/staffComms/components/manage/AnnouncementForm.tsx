import { useState, useEffect } from 'react';
import { C, font } from '../../lib/theme';
import { CATEGORIES, SCOPE_OPTIONS, MINISTRY_OPTIONS, DEFAULT_ANNOUNCEMENT, HAPPENING_TYPE_OPTIONS, SIGNUP_MODE_OPTIONS } from '../../lib/constants';
import { inputBase, labelBase, btnPrimary, btnGhost } from '../ui/inputs';
import {
  formatDateNice,
  getSlideStartDate,
  getAutoHappeningsStartDate,
  getAutoHappeningsEndDate,
  getScopeLeadWeeks,
  isFlyerTextStale,
  isArchived,
} from '../../lib/helpers';
import { getNextOccurrenceDate } from '../../lib/calendar-grid';
import { AIWriteButton } from './AIWriteButton';
import { useAnnouncementAI } from '../../hooks/useAnnouncementAI';
import { getClassPages } from '../../../services/classPagesService';
import type { Announcement, RecurrenceType } from '../../types';

type WeekPosition = 'first' | 'second' | 'third' | 'fourth' | 'last';
const WEEK_POSITIONS: WeekPosition[] = ['first', 'second', 'third', 'fourth', 'last'];

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const TIME_OPTIONS: { value: string; label: string }[] = (() => {
  const opts: { value: string; label: string }[] = [];
  for (let mins = 0; mins < 24 * 60; mins += 5) {
    const h24 = Math.floor(mins / 60);
    const m = mins % 60;
    const value = `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    const period = h24 < 12 ? 'AM' : 'PM';
    opts.push({ value, label: `${h12}:${String(m).padStart(2, '0')} ${period}` });
  }
  return opts;
})();

const RECURRENCE_OPTIONS: { value: RecurrenceType; label: string; desc: string }[] = [
  { value: 'one_time', label: 'One-Time', desc: 'A single event on one date' },
  { value: 'date_range', label: 'Date Range', desc: 'Spans multiple consecutive days (e.g. a retreat)' },
  { value: 'weekly', label: 'Weekly', desc: 'Repeats every week on the same day' },
  { value: 'biweekly', label: 'Every 2 Weeks', desc: 'Repeats every other week on the same day' },
  { value: 'monthly', label: 'Monthly', desc: 'Repeats every month - same date, or a weekday position like "first Sunday"' },
];

function ordinal(n: number): string {
  const rem100 = n % 100;
  if (rem100 >= 11 && rem100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1: return `${n}st`;
    case 2: return `${n}nd`;
    case 3: return `${n}rd`;
    default: return `${n}th`;
  }
}

function weekdayOf(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T12:00:00');
  return WEEKDAYS[d.getDay()] || '';
}

// Which week-of-month position a date falls on for its weekday, used to
// seed a sensible default when switching a monthly item into weekday mode.
function weekPositionOf(dateStr: string): WeekPosition {
  if (!dateStr) return 'first';
  const dom = new Date(dateStr + 'T12:00:00').getDate();
  const idx = Math.ceil(dom / 7);
  return idx >= 5 ? 'last' : (['first', 'second', 'third', 'fourth'] as const)[idx - 1];
}

const WEEK_POSITION_LABELS: Record<WeekPosition, string> = {
  first: '1st', second: '2nd', third: '3rd', fourth: '4th', last: 'Last',
};

function computeRecurrenceLabel(
  type: RecurrenceType,
  eventDate: string | null,
  endDate: string | null,
  day: string,
  weekOfMonth = '',
): string {
  if (type === 'one_time' || !eventDate) return '';
  if (type === 'date_range') {
    if (!endDate) return '';
    const s = new Date(eventDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const e = new Date(endDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `${s} – ${e}`;
  }
  if (type === 'weekly') {
    const wd = day || weekdayOf(eventDate);
    if (!endDate) return `Every ${wd}`;
    const s = new Date(eventDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const e = new Date(endDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `Every ${wd}, ${s} – ${e}`;
  }
  if (type === 'biweekly') {
    const wd = day || weekdayOf(eventDate);
    if (!endDate) return `Every other ${wd}`;
    const s = new Date(eventDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const e = new Date(endDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `Every other ${wd}, ${s} – ${e}`;
  }
  if (type === 'monthly') {
    if (weekOfMonth) {
      const wd = day || weekdayOf(eventDate);
      const positions = weekOfMonth.split(',').filter(Boolean) as WeekPosition[];
      const posLabel = positions.map(p => WEEK_POSITION_LABELS[p]).join(' & ');
      const prefix = `${posLabel} ${wd} of every month`;
      if (!endDate) return prefix;
      const e = new Date(endDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      return `${prefix}, through ${e}`;
    }
    const dom = ordinal(new Date(eventDate + 'T12:00:00').getDate());
    if (!endDate) return `Monthly on the ${dom}`;
    const e = new Date(endDate + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    return `Monthly on the ${dom}, through ${e}`;
  }
  return '';
}

interface AnnouncementFormProps {
  announcement: Announcement | null;
  initialOverrides?: Partial<Omit<Announcement, 'id' | 'created_at' | 'updated_at'>>;
  today: string;
  onSave: (a: Omit<Announcement, 'id' | 'created_at' | 'updated_at'> & { id?: string }) => Promise<void>;
  onCancel: () => void;
  onError: (msg: string) => void;
  onOpenSignupSheet?: (a: { id: string; title: string; event_date: string | null }) => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{
        fontFamily: font.display,
        fontSize: 14,
        fontWeight: 800,
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        color: C.text,
        marginBottom: 12,
        paddingBottom: 10,
        borderBottom: `1px solid ${C.border}`,
      }}>
        {title}
      </div>
      {children}
    </div>
  );
}

export function AnnouncementForm({ announcement, initialOverrides, today, onSave, onCancel, onError, onOpenSignupSheet }: AnnouncementFormProps) {

  const [f, setF] = useState<Omit<Announcement, 'id' | 'created_at' | 'updated_at'> & { id?: string }>(
    announcement
      ? announcement.id === 'new'
        ? (() => { const { id: _omit, ...rest } = announcement; return rest; })()
        : { ...announcement }
      : { ...DEFAULT_ANNOUNCEMENT, ...initialOverrides }
  );
  const [saving, setSaving] = useState(false);
  const [ministryOther, setMinistryOther] = useState(
    () => announcement?.ministry != null && !MINISTRY_OPTIONS.includes(announcement.ministry as typeof MINISTRY_OPTIONS[number])
  );
  const [showAdvanced, setShowAdvanced] = useState(
    () => !!announcement?.assigned_to
  );
  const [timingExpanded, setTimingExpanded] = useState(
    () => !!(announcement?.event_date || (announcement?.recurrence_type && announcement.recurrence_type !== 'one_time'))
  );
  const [classPages, setClassPages] = useState<{ id: string; title: string }[]>([]);
  useEffect(() => {
    getClassPages().then(setClassPages).catch(() => setClassPages([]));
  }, []);

  // The weekday name to feed computeRecurrenceLabel: weekly/biweekly always
  // repeat on a weekday, monthly only does when in weekday-position mode.
  const recurrenceDayParam = (next: typeof f) =>
    (next.recurrence_type === 'weekly' || next.recurrence_type === 'biweekly' || (next.recurrence_type === 'monthly' && next.recurrence_week_of_month))
      ? (next.recurrence_day || weekdayOf(next.event_date || ''))
      : '';

  const relabel = (next: typeof f) => ({
    ...next,
    recurrence_label: computeRecurrenceLabel(
      next.recurrence_type,
      next.event_date,
      next.recurrence_end_date,
      recurrenceDayParam(next),
      next.recurrence_type === 'monthly' ? next.recurrence_week_of_month : '',
    ),
  });

  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) =>
    setF(p => {
      let next = { ...p, [k]: v };
      if (k === 'recurrence_type' || k === 'event_date' || k === 'recurrence_end_date' || k === 'recurrence_day' || k === 'recurrence_week_of_month') {
        if (k === 'recurrence_type' && (v === 'weekly' || v === 'biweekly') && next.event_date && !next.recurrence_day) {
          next.recurrence_day = weekdayOf(next.event_date);
        }
        if (k === 'recurrence_type') {
          next.is_recurring = v !== 'one_time';
          if (v !== 'monthly') next.recurrence_week_of_month = '';
        }
        next = relabel(next);
      }
      if (k === 'happening_type' && (v === 'event' || v === 'class')) {
        next.signup_mode = 'none';
      }
      return next;
    });

  // Recurring/ranged types' primary date field also feeds recurrence_label
  // and (for weekly/biweekly, or monthly in weekday-position mode) the
  // default weekday - centralized here so every "Start Date"/"First
  // Session" picker stays in sync with both.
  const setPrimaryDate = (val: string | null, autoWeekday = false) =>
    setF(p => relabel({
      ...p,
      event_date: val,
      event_dates: val ? [val] : [],
      recurrence_day: autoWeekday && val ? weekdayOf(val) : p.recurrence_day,
    }));

  // Switches a monthly item into weekday-position mode, seeding the
  // weekday/position from the current First Session date if not already set.
  const enableWeekdayMonthly = () =>
    setF(p => relabel({
      ...p,
      recurrence_day: p.recurrence_day || weekdayOf(p.event_date || ''),
      recurrence_week_of_month: p.recurrence_week_of_month || weekPositionOf(p.event_date || ''),
    }));

  const togglePosition = (pos: WeekPosition) =>
    setF(p => {
      const current = p.recurrence_week_of_month ? p.recurrence_week_of_month.split(',') as WeekPosition[] : [];
      const has = current.includes(pos);
      if (has && current.length === 1) return p; // keep at least one selected
      const updated = has ? current.filter(x => x !== pos) : [...current, pos];
      return relabel({ ...p, recurrence_week_of_month: WEEK_POSITIONS.filter(x => updated.includes(x)).join(',') });
    });

  const { aiLoading, hasEnoughForAI, generateSlide, generateFlyer, parsingDraft, parseDraft } =
    useAnnouncementAI(f, set, onError, today);

  // Fires generateFlyer once the fields handleFillAndWrite just set() have
  // actually landed in f - set() calls queue a re-render rather than
  // updating f in place, so calling generateFlyer() directly in the same
  // synchronous block would still read the pre-parse f (missing the notes
  // that just got copied into description, plus whatever else was parsed).
  const [autoFlyerPending, setAutoFlyerPending] = useState(false);
  useEffect(() => {
    if (!autoFlyerPending) return;
    setAutoFlyerPending(false);
    generateFlyer();
  }, [autoFlyerPending, generateFlyer]);

  // AI output is re-validated here, field by field, before it ever touches
  // form state - a wrong guess for event_time (say) should just be
  // skipped, not silently write something the 5-minute <select> can't even
  // represent and shows blank.
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
  const HAPPENING_TYPE_VALUES = HAPPENING_TYPE_OPTIONS.map(o => o.value) as string[];
  const RECURRENCE_TYPE_VALUES = RECURRENCE_OPTIONS.map(o => o.value) as string[];

  // The time <select> only offers 5-minute increments - round whatever
  // Claude returned to the nearest one so it actually matches an <option>
  // instead of rendering blank.
  function roundTo5Min(time: string): string {
    const [h, m] = time.split(':').map(Number);
    let rounded = Math.round(m / 5) * 5;
    let hh = h;
    if (rounded === 60) { rounded = 0; hh = (h + 1) % 24; }
    return `${String(hh).padStart(2, '0')}:${String(rounded).padStart(2, '0')}`;
  }

  // One notes box drives both AI steps: parseDraft extracts the scheduling
  // fields (type, dates, times, location) from the same rough notes that
  // generateFlyer (triggered via autoFlyerPending once those fields have
  // landed in f) then writes the Description from. Scheduling extraction
  // failing isn't a reason to skip writing the description - they're
  // independent AI calls - so field application only happens if parsed
  // came back, but the description still gets written either way.
  const handleFillAndWrite = async () => {
    const notes = f.description.trim();
    if (!notes) return;
    const parsed = await parseDraft(notes);

    if (parsed) {
      if (parsed.title) set('title', parsed.title);
      if (parsed.happening_type && HAPPENING_TYPE_VALUES.includes(parsed.happening_type)) {
        set('happening_type', parsed.happening_type as Announcement['happening_type']);
      }

      const recurrenceType = (parsed.recurrence_type && RECURRENCE_TYPE_VALUES.includes(parsed.recurrence_type))
        ? parsed.recurrence_type as RecurrenceType
        : 'one_time';
      set('recurrence_type', recurrenceType);

      if (parsed.event_date && ISO_DATE_RE.test(parsed.event_date)) {
        setPrimaryDate(parsed.event_date, false);
      }
      if (parsed.recurrence_end_date && ISO_DATE_RE.test(parsed.recurrence_end_date)) {
        set('recurrence_end_date', parsed.recurrence_end_date);
      }
      if (parsed.recurrence_day && WEEKDAYS.includes(parsed.recurrence_day)) {
        set('recurrence_day', parsed.recurrence_day);
      }
      if (parsed.recurrence_week_of_month && WEEK_POSITIONS.includes(parsed.recurrence_week_of_month as WeekPosition)) {
        set('recurrence_week_of_month', parsed.recurrence_week_of_month);
      }
      if (parsed.event_time && TIME_RE.test(parsed.event_time)) {
        set('event_time', roundTo5Min(parsed.event_time));
      }
      if (parsed.end_time && TIME_RE.test(parsed.end_time)) {
        set('end_time', roundTo5Min(parsed.end_time));
      }
      if (parsed.event_location) set('event_location', parsed.event_location);

      setTimingExpanded(true);
    }

    setAutoFlyerPending(true);
  };

  const isScheduledType = f.happening_type === 'event' || f.happening_type === 'class';

  const slideStart = f.event_date ? getSlideStartDate(f as Announcement) : null;
  const slideEnd   = f.event_date ?? null;
  const autoStart  = getAutoHappeningsStartDate(f as Announcement, today);
  const autoEnd    = getAutoHappeningsEndDate(f as Announcement);
  const leadWeeks  = getScopeLeadWeeks(f.scope);
  const startsImmediately = f.event_date && autoStart === today;
  // isHappeningsActive/isSlideActive/isMonthlyActive/isStageActive all gate
  // on isArchived before ever consulting autoStart/autoEnd - this box needs
  // the same gate, or it can show a stale "active ... -> " (blank end) for
  // something that's actually already retired everywhere live.
  const retired = isArchived(f as Announcement, today);

  // Recurring items only ever store their first session in event_date, so
  // flyer_text's wording (e.g. "meets Sunday, October 4") goes stale the
  // moment that occurrence passes - flyer_text_date records which
  // occurrence it was last written for, so this just compares that
  // against the real next one. Only fires for text that was actually
  // AI-generated before (flyer_text_date set) - freshly hand-typed text
  // has nothing to compare against and shouldn't be flagged.
  const nextOccurrence = f.recurrence_type !== 'one_time' ? getNextOccurrenceDate(f as Announcement, today) : null;
  const flyerTextStale = isFlyerTextStale(f as Announcement, today);

  const syncDatesFromArray = (dates: string[]) => {
    const sorted = [...dates].filter(Boolean).sort();
    const primary = sorted[0] ?? null;
    setF(p => ({ ...p, event_dates: dates, event_date: primary }));
  };

  const addDate = () => syncDatesFromArray([...f.event_dates, '']);
  const updateDate = (i: number, val: string) => syncDatesFromArray(f.event_dates.map((d, idx) => idx === i ? val : d));
  const removeDate = (i: number) => syncDatesFromArray(f.event_dates.filter((_, idx) => idx !== i));

  // A recurring item saved without its required date(s) never becomes
  // active anywhere (isHappeningsActive/isSlideActive/isStageActive all
  // key off event_date/recurrence_end_date) - block save instead of
  // silently producing a happening that can never appear.
  const missingRequiredDate =
    (f.recurrence_type === 'date_range' && (!f.event_date || !f.recurrence_end_date)) ||
    ((f.recurrence_type === 'weekly' || f.recurrence_type === 'biweekly' || f.recurrence_type === 'monthly') && !f.event_date);
  const canSave = !!f.title.trim() && !missingRequiredDate;

  const handleSave = async () => {
    if (!canSave) return;
    setSaving(true);
    try { await onSave(f); } finally { setSaving(false); }
  };

  const fg: React.CSSProperties = { marginBottom: 16 };

  // Bigger than the shared inputBase - this form is the one place in the
  // app people said felt cramped, so it gets its own larger scale rather
  // than bumping the shared default (used by Calendar, Monthly, Printables,
  // Stage, and the Manage list's search bar too).
  const fieldInput: React.CSSProperties = { ...inputBase, fontSize: 16, padding: '11px 14px' };

  return (
    <div style={{ background: C.card, borderRadius: 24, overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.08), 0 16px 32px -8px rgba(0,0,0,0.10)' }}>
      <style>{`@keyframes aispin { to { transform: rotate(360deg); } }`}</style>

      {/* Header bar */}
      <div style={{ padding: '18px 24px', borderBottom: `1px solid ${C.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: C.bgSubtle }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 3, height: 20, background: C.accent, borderRadius: 99 }} />
          <span style={{ fontFamily: font.display, fontSize: 16, fontWeight: 800, color: C.text, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {announcement && announcement.id !== 'new' ? 'Edit Announcement' : 'New Announcement'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => set('is_published', !f.is_published)}
            title={f.is_published ? 'Won\'t appear on the public site once you Save' : 'Will appear on the public site once you Save'}
            style={{
              fontFamily: font.display, fontSize: 13, fontWeight: 800, letterSpacing: '0.04em', textTransform: 'uppercase',
              padding: '8px 14px', borderRadius: 8, cursor: 'pointer', transition: 'all 0.15s',
              border: `1px solid ${f.is_published ? '#172B2C' : C.borderMed}`,
              background: f.is_published ? C.cardAlt : C.card,
              color: f.is_published ? '#172B2C' : C.textSec,
            }}
          >
            {f.is_published ? 'Published' : 'Unpublished'}
          </button>
        </div>
      </div>

      <div style={{ padding: '24px 24px 20px' }}>

        <div style={{ background: C.cardAlt, borderRadius: 16, padding: '16px 20px', marginBottom: 24 }}>
          <div style={{ fontFamily: font.display, fontSize: 14, fontWeight: 800, color: '#1C2A2B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Notes
          </div>
          <div style={{ fontFamily: font.mono, fontSize: 13, color: '#172B2C', margin: '3px 0 10px', lineHeight: 1.5 }}>
            Write rough notes - what's happening, who it's for, any dates/times/location. One click fills in the type, dates, times, and recurrence below, and writes the Description for you to review before saving.
          </div>
          <textarea
            style={{ ...fieldInput, minHeight: 70, resize: 'vertical', fontSize: 16, background: '#fff' }}
            value={f.description}
            onChange={e => set('description', e.target.value)}
            placeholder={`e.g. "Marriage class starts Sept 20, every other Wednesday at 7pm through November, room 2"`}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 10 }}>
            <AIWriteButton label="Fill In & Write" loading={parsingDraft || autoFlyerPending || aiLoading.flyer} onClick={handleFillAndWrite} disabled={!f.description.trim()} />
          </div>
        </div>

        <Section title="Basics">
          <div style={fg}>
            <label style={labelBase}>Type</label>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {HAPPENING_TYPE_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  title={opt.desc}
                  onClick={() => set('happening_type', opt.value)}
                  style={{
                    fontFamily: font.body,
                    fontSize: 15,
                    fontWeight: 600,
                    padding: '10px 16px',
                    borderRadius: 8,
                    border: `1px solid ${f.happening_type === opt.value ? C.accent : C.borderMed}`,
                    background: f.happening_type === opt.value ? C.accentBg : C.card,
                    color: f.happening_type === opt.value ? C.accent : C.textSec,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          <div style={fg}>
            <label style={labelBase}>Title</label>
            <input
              style={{ ...fieldInput, fontFamily: font.display, fontWeight: 700, fontSize: 18 }}
              value={f.title}
              onChange={e => set('title', e.target.value)}
              placeholder="Announcement title"
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div>
              <label style={labelBase}>Category</label>
              <select style={fieldInput} value={f.category} onChange={e => set('category', e.target.value)}>
                {CATEGORIES.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label style={labelBase}>Scope</label>
              <select style={fieldInput} value={f.scope} onChange={e => set('scope', e.target.value as Announcement['scope'])}>
                {SCOPE_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label} ({o.desc})</option>
                ))}
              </select>
            </div>
          </div>
          {f.scope === 'ministry' && (
            <div style={{ marginTop: 14 }}>
              <label style={labelBase}>Specific Ministry</label>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  style={{ ...fieldInput, width: 'auto', minWidth: 160 }}
                  value={ministryOther ? '__other' : (f.ministry || '')}
                  onChange={e => {
                    if (e.target.value === '__other') {
                      setMinistryOther(true);
                      set('ministry', '');
                    } else {
                      setMinistryOther(false);
                      set('ministry', e.target.value);
                    }
                  }}
                >
                  <option value="">Select...</option>
                  {MINISTRY_OPTIONS.map(m => <option key={m} value={m}>{m}</option>)}
                  <option value="__other">Other (write in)</option>
                </select>
                {ministryOther && (
                  <input
                    style={{ ...fieldInput, flex: 1, minWidth: 180 }}
                    value={f.ministry}
                    onChange={e => set('ministry', e.target.value)}
                    placeholder="Type ministry name..."
                    autoFocus
                  />
                )}
              </div>
            </div>
          )}
        </Section>

        <Section title="Description">
          {flyerTextStale && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, fontFamily: font.body, fontSize: 15, color: C.warn, fontWeight: 600, padding: '8px 14px', background: C.warnBg, borderRadius: 8, marginBottom: 16 }}>
              <span>This description was written for {formatDateNice(f.flyer_text_date)} - the next occurrence is now {formatDateNice(nextOccurrence)}.</span>
              <AIWriteButton label="Regenerate" loading={aiLoading.flyer} onClick={generateFlyer} disabled={false} />
            </div>
          )}
          <div style={fg}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <div>
                <label style={labelBase}>Description <span style={{ fontWeight: 400, textTransform: 'none' }}>(used everywhere: The Happenings email, Monthly Flyer, printed Invite, the Events/Classes pages & Calendar)</span></label>
                <div style={{ fontFamily: font.mono, fontSize: 13, color: C.textMuted, marginTop: 1 }}>aim for under 60 words - only go longer if the real details need it</div>
              </div>
              <AIWriteButton label="Draft" loading={aiLoading.flyer} onClick={generateFlyer} disabled={!hasEnoughForAI} />
            </div>
            <textarea
              style={{ ...fieldInput, minHeight: 60, resize: 'vertical' }}
              value={f.flyer_text}
              onChange={e => set('flyer_text', e.target.value)}
              placeholder="The description for this announcement - AI can write this for you, or type your own."
            />
          </div>

          <div style={fg}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <div>
                <label style={labelBase}>Short Line <span style={{ fontWeight: 400, textTransform: 'none' }}>(Slides & Email one-liner)</span></label>
                <div style={{ fontFamily: font.mono, fontSize: 13, color: C.textMuted, marginTop: 1 }}>one sentence, pipe-delimited</div>
              </div>
              <AIWriteButton label="Draft" loading={aiLoading.slide} onClick={generateSlide} disabled={!hasEnoughForAI} />
            </div>
            <input
              style={fieldInput}
              value={f.slide_override}
              onChange={e => { set('slide_override', e.target.value); set('short_version', e.target.value); }}
              placeholder="Men's Bible Study | May 6 | 7 PM | Fellowship Hall"
            />
          </div>
        </Section>

        <Section title="Details">
          {isScheduledType ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14 }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelBase}>Location</label>
                <input style={fieldInput} value={f.event_location} onChange={e => set('event_location', e.target.value)} placeholder="e.g. Fellowship Hall, Room 201" />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={labelBase}>Registration Link <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional)</span></label>
                <input type="url" style={fieldInput} value={f.link} onChange={e => set('link', e.target.value)} placeholder="https://example.com/register" />
              </div>
              {f.happening_type === 'class' && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={labelBase}>Class Content Page <span style={{ fontWeight: 400, textTransform: 'none', letterSpacing: 0 }}>(optional)</span></label>
                  <select
                    style={fieldInput}
                    value={f.class_page_id || ''}
                    onChange={e => set('class_page_id', e.target.value || null)}
                  >
                    <option value="">None</option>
                    {classPages.map(cp => (
                      <option key={cp.id} value={cp.id}>{cp.title}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label style={labelBase}>Contact Name</label>
                <input style={fieldInput} value={f.contact_name} onChange={e => set('contact_name', e.target.value)} placeholder="Optional" />
              </div>
              <div>
                <label style={labelBase}>Contact Info</label>
                <input style={fieldInput} value={f.contact_info} onChange={e => set('contact_info', e.target.value)} placeholder="Email or phone" />
              </div>
            </div>
          ) : (
            <div style={{ fontFamily: font.mono, fontSize: 14, color: C.textMuted }}>
              Location, registration link, and contact info apply to Events and Classes.
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowAdvanced(v => !v)}
            style={{ fontFamily: font.display, fontSize: 13, fontWeight: 700, color: C.textMuted, background: 'none', border: 'none', padding: 0, cursor: 'pointer', letterSpacing: '0.05em', textTransform: 'uppercase', marginTop: isScheduledType ? 12 : 8 }}
          >
            {showAdvanced ? '– Hide assignee' : '+ Assignee'}
          </button>

          {showAdvanced && (
            <div style={{ marginTop: 12 }}>
              <label style={labelBase}>Assigned To</label>
              <input style={fieldInput} value={f.assigned_to} onChange={e => set('assigned_to', e.target.value)} placeholder="Who's responsible" />
            </div>
          )}
        </Section>

        <Section title="Timing">
          {!isScheduledType && !timingExpanded && (
            <button
              type="button"
              onClick={() => setTimingExpanded(true)}
              style={{ fontFamily: font.display, fontSize: 13, fontWeight: 700, color: C.accent, background: 'none', border: `1px solid ${C.accent}44`, borderRadius: 6, padding: '7px 14px', cursor: 'pointer', letterSpacing: '0.05em', textTransform: 'uppercase' }}
            >
              + Schedule for a specific date or window (optional)
            </button>
          )}
          {(isScheduledType || timingExpanded) && <>
          {!isScheduledType && (
            <button
              type="button"
              onClick={() => setTimingExpanded(false)}
              style={{ fontFamily: font.display, fontSize: 13, fontWeight: 700, color: C.textMuted, background: 'none', border: 'none', padding: 0, cursor: 'pointer', letterSpacing: '0.05em', textTransform: 'uppercase', marginBottom: 14 }}
            >
              – Hide scheduling
            </button>
          )}
          <div style={fg}>
            <label style={labelBase}>Event Type</label>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {RECURRENCE_OPTIONS.map(opt => (
                <button
                  key={opt.value}
                  type="button"
                  title={opt.desc}
                  onClick={() => set('recurrence_type', opt.value)}
                  style={{
                    fontFamily: font.body,
                    fontSize: 15,
                    fontWeight: 600,
                    padding: '10px 16px',
                    borderRadius: 8,
                    border: `1px solid ${f.recurrence_type === opt.value ? C.accent : C.borderMed}`,
                    background: f.recurrence_type === opt.value ? C.accentBg : C.card,
                    color: f.recurrence_type === opt.value ? C.accent : C.textSec,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {f.recurrence_type === 'one_time' && (
            <div style={fg}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <label style={labelBase}>Event Date{f.event_dates.length > 1 ? 's' : ''}</label>
                <button
                  type="button"
                  onClick={addDate}
                  style={{ fontFamily: font.display, fontSize: 13, fontWeight: 700, color: C.accent, background: 'none', border: `1px solid ${C.accent}44`, borderRadius: 6, padding: '5px 12px', cursor: 'pointer', letterSpacing: '0.05em', textTransform: 'uppercase' }}
                >
                  + Add Date
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {f.event_dates.length === 0 && (
                  <div style={{ fontFamily: font.mono, fontSize: 14, color: C.textMuted, padding: '6px 0' }}>
                    no dates set, runs until removed
                  </div>
                )}
                {f.event_dates.map((d, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <input
                      style={{ ...fieldInput, width: 180, fontFamily: font.mono, fontSize: 15 }}
                      type="date"
                      value={d}
                      onChange={e => updateDate(i, e.target.value)}
                    />
                    <button type="button" onClick={() => removeDate(i)} style={{ fontFamily: font.body, fontSize: 15, color: C.textMuted, background: 'none', border: 'none', cursor: 'pointer', padding: '4px 6px', lineHeight: 1 }}>×</button>
                    {d && d === f.event_date && f.event_dates.length > 1 && (
                      <span style={{ fontFamily: font.mono, fontSize: 11, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>primary</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {f.recurrence_type === 'date_range' && (
            <div style={{ ...fg, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
              <div>
                <label style={labelBase}>Start Date *</label>
                <input
                  type="date"
                  style={{ ...fieldInput, fontFamily: font.mono, fontSize: 15 }}
                  value={f.event_date || ''}
                  onChange={e => setPrimaryDate(e.target.value || null)}
                />
              </div>
              <div>
                <label style={labelBase}>End Date *</label>
                <input
                  type="date"
                  style={{ ...fieldInput, fontFamily: font.mono, fontSize: 15 }}
                  value={f.recurrence_end_date || ''}
                  onChange={e => set('recurrence_end_date', e.target.value || null)}
                />
              </div>
            </div>
          )}

          {(f.recurrence_type === 'weekly' || f.recurrence_type === 'biweekly') && (
            <>
              <div style={{ ...fg, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div>
                  <label style={labelBase}>First Session *</label>
                  <input
                    type="date"
                    style={{ ...fieldInput, fontFamily: font.mono, fontSize: 15 }}
                    value={f.event_date || ''}
                    onChange={e => setPrimaryDate(e.target.value || null, true)}
                  />
                </div>
                <div>
                  <label style={labelBase}>Last Session (optional)</label>
                  <input
                    type="date"
                    style={{ ...fieldInput, fontFamily: font.mono, fontSize: 15 }}
                    value={f.recurrence_end_date || ''}
                    onChange={e => set('recurrence_end_date', e.target.value || null)}
                  />
                </div>
              </div>
              <div style={fg}>
                <label style={labelBase}>Repeats On</label>
                <select
                  style={fieldInput}
                  value={f.recurrence_day || weekdayOf(f.event_date || '') || ''}
                  onChange={e => set('recurrence_day', e.target.value)}
                >
                  <option value="">Select a day...</option>
                  {WEEKDAYS.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </>
          )}

          {f.recurrence_type === 'monthly' && (
            <>
              <div style={fg}>
                <label style={labelBase}>Repeats By</label>
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => set('recurrence_week_of_month', '')}
                    style={{
                      fontFamily: font.body, fontSize: 15, fontWeight: 600, padding: '10px 16px', borderRadius: 8,
                      border: `1px solid ${!f.recurrence_week_of_month ? C.accent : C.borderMed}`,
                      background: !f.recurrence_week_of_month ? C.accentBg : C.card,
                      color: !f.recurrence_week_of_month ? C.accent : C.textSec,
                      cursor: 'pointer', transition: 'all 0.15s ease',
                    }}
                  >
                    Same Date
                  </button>
                  <button
                    type="button"
                    onClick={enableWeekdayMonthly}
                    style={{
                      fontFamily: font.body, fontSize: 15, fontWeight: 600, padding: '10px 16px', borderRadius: 8,
                      border: `1px solid ${f.recurrence_week_of_month ? C.accent : C.borderMed}`,
                      background: f.recurrence_week_of_month ? C.accentBg : C.card,
                      color: f.recurrence_week_of_month ? C.accent : C.textSec,
                      cursor: 'pointer', transition: 'all 0.15s ease',
                    }}
                  >
                    Same Weekday
                  </button>
                </div>
              </div>
              <div style={{ ...fg, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div>
                  <label style={labelBase}>First Session *</label>
                  <input
                    type="date"
                    style={{ ...fieldInput, fontFamily: font.mono, fontSize: 15 }}
                    value={f.event_date || ''}
                    onChange={e => setPrimaryDate(e.target.value || null, !!f.recurrence_week_of_month)}
                  />
                </div>
                <div>
                  <label style={labelBase}>Last Session (optional)</label>
                  <input
                    type="date"
                    style={{ ...fieldInput, fontFamily: font.mono, fontSize: 15 }}
                    value={f.recurrence_end_date || ''}
                    onChange={e => set('recurrence_end_date', e.target.value || null)}
                  />
                </div>
              </div>

              {f.recurrence_week_of_month ? (
                <>
                  <div style={fg}>
                    <label style={labelBase}>Which Week(s)</label>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      {WEEK_POSITIONS.map(pos => {
                        const active = f.recurrence_week_of_month.split(',').includes(pos);
                        return (
                          <button
                            key={pos}
                            type="button"
                            onClick={() => togglePosition(pos)}
                            style={{
                              fontFamily: font.body, fontSize: 15, fontWeight: 600, padding: '8px 14px', borderRadius: 8,
                              border: `1px solid ${active ? C.accent : C.borderMed}`,
                              background: active ? C.accentBg : C.card,
                              color: active ? C.accent : C.textSec,
                              cursor: 'pointer', transition: 'all 0.15s ease',
                            }}
                          >
                            {WEEK_POSITION_LABELS[pos]}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div style={fg}>
                    <label style={labelBase}>Repeats On</label>
                    <select
                      style={fieldInput}
                      value={f.recurrence_day || weekdayOf(f.event_date || '') || ''}
                      onChange={e => set('recurrence_day', e.target.value)}
                    >
                      <option value="">Select a day...</option>
                      {WEEKDAYS.map(d => <option key={d} value={d}>{d}</option>)}
                    </select>
                  </div>
                </>
              ) : (
                f.event_date && (
                  <div style={{ fontFamily: font.mono, fontSize: 14, color: C.textMuted, padding: '0 0 14px' }}>
                    Repeats on the {ordinal(new Date(f.event_date + 'T12:00:00').getDate())} of every month. In shorter months it falls on the last day.
                  </div>
                )
              )}
            </>
          )}

          <div style={{ ...fg, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            <div>
              <label style={labelBase}>Start Time</label>
              <select
                style={{ ...fieldInput, fontFamily: font.mono, fontSize: 15 }}
                value={f.event_time || ''}
                onChange={e => set('event_time', e.target.value)}
              >
                <option value="">No time set</option>
                {TIME_OPTIONS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div>
              <label style={labelBase}>End Time</label>
              <select
                style={{ ...fieldInput, fontFamily: font.mono, fontSize: 15 }}
                value={f.end_time || ''}
                onChange={e => set('end_time', e.target.value)}
              >
                <option value="">No time set</option>
                {TIME_OPTIONS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>

          {f.recurrence_label && (
            <div style={{ fontFamily: font.body, fontSize: 15, color: C.accent, fontWeight: 600, padding: '8px 14px', background: C.accentBg, borderRadius: 8, border: `1px solid ${C.accent}33`, marginBottom: 16 }}>
              {f.recurrence_label}
            </div>
          )}

          {missingRequiredDate && (
            <div style={{ fontFamily: font.body, fontSize: 15, color: C.warn, fontWeight: 600, padding: '8px 14px', background: C.warnBg, borderRadius: 8, marginBottom: 16 }}>
              {f.recurrence_type === 'date_range' ? 'Start and End Date are required.' : 'First Session is required.'}
            </div>
          )}

          {f.event_date && (
            <div style={{ background: C.cardAlt, borderRadius: 12, padding: '12px 18px', fontFamily: font.mono, fontSize: 14, color: C.textTer, lineHeight: 1.8 }}>
              <div style={{ fontFamily: font.display, fontSize: 11, fontWeight: 700, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 6 }}>Auto schedule</div>
              {retired ? (
                <div style={{ color: C.warn, fontWeight: 600 }}>
                  Retired - past its own grace/end date, so it's no longer shown live anywhere (Happenings, Slides, Monthly, Stage), regardless of the Destinations checked above.
                </div>
              ) : (
                <div>
                  <span style={{ color: C.textMuted }}>active </span>
                  <span style={{ color: C.accent }}>
                    {startsImmediately ? `now (within ${leadWeeks}w window)` : formatDateNice(autoStart)}
                  </span>
                  <span style={{ color: C.textMuted }}> → </span>
                  <span style={{ color: C.accent }}>{formatDateNice(autoEnd)}</span>
                </div>
              )}
              {!retired && f.show_on_slides && slideStart && slideEnd && (
                <div>
                  <span style={{ color: C.textMuted }}>slides </span>
                  <span style={{ color: C.accent }}>{formatDateNice(slideStart)}</span>
                  <span style={{ color: C.textMuted }}> → </span>
                  <span style={{ color: C.accent }}>{formatDateNice(slideEnd)}</span>
                </div>
              )}
            </div>
          )}
          </>}
        </Section>

        <Section title="Destinations">
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {[
              { key: 'show_on_slides' as const, label: 'Sunday Slides' },
              { key: 'show_in_happenings' as const, label: 'The Happenings' },
              { key: 'monthly_include' as const, label: 'Monthly Flyer' },
              { key: 'show_on_stage' as const, label: 'Stage Announcement' },
            ].map(d => (
              <label key={d.key} style={{ display: 'flex', alignItems: 'center', gap: 8, fontFamily: font.body, fontSize: 16, color: C.textSec, cursor: 'pointer', padding: '8px 14px', border: `1px solid ${f[d.key] ? C.accent + '44' : C.border}`, borderRadius: 8, background: f[d.key] ? C.accentBg : C.card, transition: 'all 0.15s' }}>
                <input
                  type="checkbox"
                  checked={f[d.key] as boolean}
                  onChange={e => set(d.key, e.target.checked)}
                  style={{ accentColor: C.accent, width: 16, height: 16 }}
                />
                <span style={{ fontFamily: font.display, fontSize: 14, fontWeight: 600, letterSpacing: '0.02em' }}>{d.label}</span>
              </label>
            ))}
          </div>

          {isScheduledType ? (
            <div style={{ marginTop: 16, fontFamily: font.mono, fontSize: 14, color: C.textMuted }}>
              Events and Classes sign up through the Registration Link above (Realm, etc.) - no separate sign-up here.
            </div>
          ) : (
            <>
              <div style={{ marginTop: 16 }}>
                <label style={labelBase}>Sign-Up</label>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  {SIGNUP_MODE_OPTIONS.map(opt => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => set('signup_mode', opt.value)}
                      style={{
                        fontFamily: font.body,
                        fontSize: 15,
                        fontWeight: 600,
                        padding: '10px 16px',
                        borderRadius: 8,
                        border: `1px solid ${f.signup_mode === opt.value ? C.accent : C.borderMed}`,
                        background: f.signup_mode === opt.value ? C.accentBg : C.card,
                        color: f.signup_mode === opt.value ? C.accent : C.textSec,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {f.signup_mode === 'sheet' && (
                <div style={{ marginTop: 16 }}>
                  <button
                    type="button"
                    disabled={!onOpenSignupSheet || !f.id}
                    title={!f.id ? 'Save this happening first' : 'Open the Sign-up Sheet builder for this happening'}
                    onClick={() => f.id && onOpenSignupSheet?.({ id: f.id, title: f.title, event_date: f.event_date })}
                    style={{
                      ...btnGhost,
                      fontSize: 15,
                      fontWeight: 700,
                      opacity: !onOpenSignupSheet || !f.id ? 0.5 : 1,
                      cursor: !onOpenSignupSheet || !f.id ? 'default' : 'pointer',
                    }}
                  >
                    {f.signup_sheet_config ? 'Edit Sign-up Sheet' : 'Create Sign-up Sheet'}
                  </button>
                </div>
              )}
            </>
          )}
        </Section>

        <div style={{ display: 'flex', gap: 10, paddingTop: 4 }}>
          <button
            onClick={handleSave}
            disabled={saving || !canSave}
            style={{ ...btnPrimary, fontSize: 15, padding: '11px 22px', opacity: saving || !canSave ? 0.5 : 1 }}
            onMouseEnter={e => { if (!saving && canSave) (e.currentTarget as HTMLElement).style.background = C.accentHover; }}
            onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = C.accent}
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
          <button onClick={onCancel} style={{ ...btnGhost, fontSize: 15, padding: '11px 22px' }}>Cancel</button>
        </div>
      </div>

      {/* This form runs long (Basics through Destinations) and the whole
          admin page scrolls as one document - without this, Save is only
          reachable by scrolling all the way past everything else. Fixed
          rather than sticky: the card's own overflow:hidden (for its
          rounded corners) would otherwise clip a sticky header/footer. */}
      <button
        onClick={handleSave}
        disabled={saving || !canSave}
        title={canSave ? 'Save' : 'Add a title to save'}
        style={{
          ...btnPrimary,
          fontSize: 15,
          padding: '13px 26px',
          position: 'fixed',
          bottom: 24,
          right: 24,
          zIndex: 30,
          opacity: saving || !canSave ? 0.5 : 1,
          boxShadow: '0 6px 20px rgba(0,0,0,0.18)',
        }}
        onMouseEnter={e => { if (!saving && canSave) (e.currentTarget as HTMLElement).style.background = C.accentHover; }}
        onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = C.accent}
      >
        {saving ? 'Saving...' : 'Save'}
      </button>
    </div>
  );
}
