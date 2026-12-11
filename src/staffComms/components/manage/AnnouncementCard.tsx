import { useState } from 'react';
import { ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react';
import { C, font, recurringChipColor, cardShadow, cardShadowElevated } from '../../lib/theme';
import { colors } from '../../../styles/designTokens.js';
import { ScopePill, HappeningTypePill, Pill } from '../ui/Pill';
import { formatDateNice, weeksUntil, isSlideActive, isFlyerTextStale } from '../../lib/helpers';
import { getNextOccurrenceDate } from '../../lib/calendar-grid';
import { buildInviteHTMLFromAnnouncement } from './invitePrinter';
import { printHtml } from '../../lib/printHtml';
import type { Announcement, DestinationKey } from '../../types';

const DEST_LABELS: { key: DestinationKey; short: string }[] = [
  { key: 'show_on_slides' as const,     short: 'Slides' },
  { key: 'show_in_happenings' as const, short: 'The Happenings' },
  { key: 'monthly_include' as const,    short: 'Flyer' },
];

const STAGE_DEST = { key: 'show_on_stage' as const, short: 'Stage' };

interface AnnouncementCardProps {
  a: Announcement;
  today: string;
  onEdit: (a: Announcement) => void;
  onDelete: (id: string) => void;
  onTogglePublish: (a: Announcement) => Promise<void>;
  onToggleDestination: (a: Announcement, key: DestinationKey) => Promise<void>;
}

const SIGNUP_MODE_LABELS: Record<string, string> = {
  sheet: 'Sign-up Sheet',
};

// Collapsed by default - just badges, title, and date, with Edit/Publish
// still reachable without expanding (the two most common actions while
// scanning a long list). Everything else (the destination toggles,
// description, Invite/Remove) is one click away rather than repeated on
// every card at once, which is what made a long list feel crowded.
export function AnnouncementCard({ a, today, onEdit, onDelete, onTogglePublish, onToggleDestination }: AnnouncementCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [togglingKeys, setTogglingKeys] = useState<Set<DestinationKey>>(new Set());
  const [hovered, setHovered] = useState(false);

  const handleToggleDestination = async (key: DestinationKey) => {
    setTogglingKeys(prev => new Set(prev).add(key));
    try {
      await onToggleDestination(a, key);
    } finally {
      setTogglingKeys(prev => { const next = new Set(prev); next.delete(key); return next; });
    }
  };

  const handleTogglePublish = async () => {
    setPublishing(true);
    try {
      await onTogglePublish(a);
    } finally {
      setPublishing(false);
    }
  };
  // event_date only ever holds a recurring item's very first session (see
  // getNextOccurrenceDate's own comment) - showing it directly here is
  // exactly what left staff looking at a date that was months in the past.
  const displayDate = getNextOccurrenceDate(a, today);
  const wks = weeksUntil(displayDate, today);

  // Surfaced right on the collapsed row instead of only being visible by
  // opening the Dashboard's "Slides Due"/"Stale Descriptions" filters -
  // those stats say something needs attention somewhere in the list; this
  // is what points at exactly which card. A bare icon read as unexplained
  // at a glance (its reason only showed up in a hover tooltip), so the
  // short label is now always visible - the full attentionReasons string
  // (every reason, not just the first) still backs the tooltip for anyone
  // who hovers.
  const slideNeeded = isSlideActive(a, today) && !a.slide_made;
  const descriptionStale = isFlyerTextStale(a, today);
  const attentionList = [
    slideNeeded && 'Slide needed',
    descriptionStale && 'Description stale',
  ].filter(Boolean) as string[];
  const attentionReasons = attentionList.join(' · ');
  const attentionLabel = attentionList.length > 1 ? `${attentionList.length} issues` : attentionList[0];

  const printInvite = () => {
    printHtml(buildInviteHTMLFromAnnouncement(a));
  };

  const btnBase: React.CSSProperties = { fontFamily: font.display, fontSize: 12, fontWeight: 700, borderRadius: 6, padding: '6px 13px', cursor: 'pointer', letterSpacing: '0.04em', textTransform: 'uppercase' };

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered && !expanded ? C.bgSubtle : C.card,
        boxShadow: expanded ? cardShadowElevated : cardShadow,
        borderRadius: 14,
        overflow: 'hidden',
        transition: 'box-shadow 0.15s, background 0.1s',
      }}>
      {/* Header row - click anywhere to expand/collapse */}
      <div
        onClick={() => setExpanded(v => !v)}
        style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer', userSelect: 'none' }}
      >
        <div style={{ flex: 1, minWidth: 0 }}>
          <h4 style={{
            fontFamily: font.display, fontSize: 16, fontWeight: 800, color: C.text, margin: '0 0 5px', letterSpacing: '-0.01em', lineHeight: 1.3,
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>
            {a.title}
          </h4>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <ScopePill scope={a.scope} size="md" />
            <HappeningTypePill type={a.happening_type} size="md" />
            {a.is_recurring && (
              <Pill color={recurringChipColor.text} bg={recurringChipColor.bg} border={recurringChipColor.border} size="md">
                Recurring
              </Pill>
            )}
            {a.is_published && (
              <Pill color={colors.white} bg={colors.primary} border={colors.primary} size="md">Published</Pill>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
          {attentionReasons && (
            <span
              title={attentionReasons}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: 5, flexShrink: 0,
                fontFamily: font.display, fontSize: 11, fontWeight: 700, letterSpacing: '0.03em', textTransform: 'uppercase',
                color: colors.secondary, background: `${colors.gold}26`, border: `1px solid ${colors.gold}66`,
                borderRadius: 999, padding: '4px 10px 4px 8px',
              }}
            >
              <AlertTriangle size={12} color={colors.gold} />
              {attentionLabel}
            </span>
          )}

          {displayDate && (
            <span style={{ fontFamily: font.mono, fontSize: 13, color: C.textMuted, letterSpacing: '0.02em' }}>
              {formatDateNice(displayDate)}
              {wks !== null && wks > 0 && <span style={{ color: C.textMuted, opacity: 0.6 }}> · {wks}w</span>}
            </span>
          )}
          {!displayDate && a.is_recurring && (
            <span style={{ fontFamily: font.mono, fontSize: 13, color: C.textMuted }}>recurring</span>
          )}

          {confirmDelete ? (
            <>
              <span style={{ fontFamily: font.display, fontSize: 12, color: C.textTer }}>Remove?</span>
              <button
                onClick={e => { e.stopPropagation(); onDelete(a.id); }}
                style={{ ...btnBase, color: C.warn, background: C.warnBg, border: `1px solid ${C.warn}33` }}
              >Yes</button>
              <button
                onClick={e => { e.stopPropagation(); setConfirmDelete(false); }}
                style={{ ...btnBase, fontWeight: 600, color: C.textSec, background: C.card, border: `1px solid ${C.border}` }}
              >No</button>
            </>
          ) : (
            <>
              <button
                onClick={e => { e.stopPropagation(); handleTogglePublish(); }}
                disabled={publishing}
                title={a.is_published ? 'Remove from the public site' : 'Publish to the public site'}
                style={a.is_published
                  ? { ...btnBase, color: C.textSec, background: C.card, border: `1px solid ${C.border}`, cursor: publishing ? 'default' : 'pointer', opacity: publishing ? 0.6 : 1 }
                  : { ...btnBase, color: '#fff', background: C.accent, border: `1px solid ${C.accent}`, cursor: publishing ? 'default' : 'pointer', opacity: publishing ? 0.6 : 1 }
                }
              >{publishing ? 'Saving...' : a.is_published ? 'Unpublish' : 'Publish'}</button>
              <button
                onClick={e => { e.stopPropagation(); onEdit(a); }}
                style={{ ...btnBase, color: C.textSec, background: C.card, border: `1px solid ${C.border}` }}
              >Edit</button>
            </>
          )}

          <span style={{ color: C.textMuted, display: 'flex', alignItems: 'center' }}>
            {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </span>
        </div>
      </div>

      {/* Expanded detail */}
      {expanded && (
        <div style={{ borderTop: `1px solid ${C.border}`, padding: '12px 14px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Where this shows up - all four, checked or not, so it reads
              as the full picture of what's possible, not just what
              happens to apply to this one. Click one to flip it right
              here, no need to open Edit. */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {[...DEST_LABELS, STAGE_DEST].map(d => {
              const on = !!a[d.key];
              const toggling = togglingKeys.has(d.key);
              return (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => handleToggleDestination(d.key)}
                  disabled={toggling}
                  title={`Click to ${on ? 'remove from' : 'include in'} ${d.short}`}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 5,
                    fontFamily: font.display, fontSize: 12, fontWeight: 700, letterSpacing: '0.03em', textTransform: 'uppercase',
                    color: on ? C.accent : C.textMuted,
                    opacity: toggling ? 0.5 : 1,
                    background: on ? C.accentBg : C.card,
                    border: `1px solid ${on ? C.accent + '55' : C.border}`,
                    borderRadius: 999, padding: '4px 10px', margin: 0,
                    cursor: toggling ? 'default' : 'pointer',
                    transition: 'all 0.15s',
                  }}
                >
                  <span style={{ fontSize: 13, lineHeight: 1 }}>{toggling ? '···' : (on ? '✓' : '–')}</span>
                  {d.short}
                </button>
              );
            })}
          </div>

          {(a.short_version || a.flyer_text) && (
            <p style={{ fontFamily: font.body, fontSize: 13, color: C.textSec, margin: 0, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
              {a.short_version || a.flyer_text}
            </p>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <span style={{ fontFamily: font.mono, fontSize: 12, color: C.textMuted, letterSpacing: '0.03em' }}>
                {a.category}
              </span>
              {a.assigned_to && (
                <span style={{ fontFamily: font.mono, fontSize: 12, color: C.textMuted, letterSpacing: '0.03em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  · {a.assigned_to}
                </span>
              )}
              {a.signup_mode && a.signup_mode !== 'none' && (
                <span
                  title="Edit this happening to manage sign-ups"
                  style={{ fontFamily: font.display, fontSize: 12, fontWeight: 700, color: C.textSec, letterSpacing: '0.04em', textTransform: 'uppercase', padding: '4px 10px', border: `1px solid ${C.border}`, borderRadius: 5, background: C.card }}
                >
                  {SIGNUP_MODE_LABELS[a.signup_mode] || 'Sign-up'}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                onClick={printInvite}
                style={{ ...btnBase, color: C.accent, background: C.card, border: `1px solid ${C.accent}44` }}
              >Invite</button>
              <button
                onClick={() => setConfirmDelete(true)}
                style={{ ...btnBase, color: C.warn, background: C.card, border: `1px solid ${C.border}` }}
              >Remove</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
