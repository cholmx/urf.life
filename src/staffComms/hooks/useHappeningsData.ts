import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useErrorToast } from '../components/ui/ErrorToast';
import { getAutoHappeningsStartDate, getAutoHappeningsEndDate, isArchived } from '../lib/helpers';
import type { Announcement, DestinationKey } from '../types';

// Shared happenings state, lifted out of the old single StaffCommsApp so the
// Manage/Calendar/Outputs/Archive views can live as separate top-level admin
// pages while still sharing one fetch, one preview date, and one toast queue.
export function useHappeningsData(enabled: boolean, onNavigateToManage?: () => void) {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Announcement | 'new' | null>(null);
  const [copySource, setCopySource] = useState<Omit<Announcement, 'id' | 'created_at' | 'updated_at'> | null>(null);
  const [today, setToday] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  const { toasts, showError, showSuccess, dismissToast } = useErrorToast();

  const fetchAnnouncements = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('staff_announcements_portal123')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) showError('Failed to load announcements.');
    else if (data) setAnnouncements(data as Announcement[]);
    setLoading(false);
  }, [showError]);

  useEffect(() => {
    if (enabled) fetchAnnouncements();
  }, [enabled, fetchAnnouncements]);

  const handleSave = async (f: Omit<Announcement, 'id' | 'created_at' | 'updated_at'> & { id?: string }): Promise<Announcement | null> => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      showError('Session expired. Please sign back in.');
      return null;
    }
    const announcementLike = { ...f, id: f.id ?? '' } as Announcement;
    const payload = {
      title: f.title,
      description: f.description,
      short_version: f.short_version,
      category: f.category,
      scope: f.scope,
      happening_type: f.happening_type || 'announcement',
      link: f.link || '',
      class_page_id: f.class_page_id || null,
      event_date: f.event_date || null,
      event_time: f.event_time || null,
      end_time: f.end_time || '',
      is_recurring: f.is_recurring,
      slides_lead_weeks: f.slides_lead_weeks,
      happenings_start_date: getAutoHappeningsStartDate(announcementLike, today),
      happenings_end_date: getAutoHappeningsEndDate(announcementLike),
      monthly_include: f.monthly_include,
      show_on_slides: f.show_on_slides,
      show_in_happenings: f.show_in_happenings,
      // Kept for schema compatibility only - nothing reads this anymore
      // since the old Monthly Bulletin switched to monthly_include before
      // being removed outright. Not worth a migration to drop the column for.
      show_in_weekly: f.show_in_weekly,
      show_on_stage: f.show_on_stage,
      contact_name: f.contact_name,
      contact_info: f.contact_info,
      slide_override: f.slide_override,
      month_override: f.month_override,
      flyer_text: f.flyer_text,
      flyer_text_date: f.flyer_text_date || null,
      needs_signup: f.needs_signup,
      // Events and Classes sign up externally (Realm, etc.) via the Link
      // field, not this app's built-in sign-up - enforced here too in case
      // a row saved before this rule still has a stale mode set.
      signup_mode: (f.happening_type === 'event' || f.happening_type === 'class') ? 'none' : (f.signup_mode || 'none'),
      signup_sheet_config: f.signup_sheet_config ?? null,
      is_published: f.is_published,
      published_at: f.is_published ? (f.published_at || new Date().toISOString()) : f.published_at,
      event_location: f.event_location,
      event_dates: f.event_dates,
      slide_made: f.slide_made,
      status: 'approved',
      assigned_to: f.assigned_to,
      ministry: f.scope === 'ministry' ? (f.ministry || '') : '',
      recurrence_type: f.recurrence_type || 'one_time',
      recurrence_day: f.recurrence_day || '',
      recurrence_week_of_month: f.recurrence_week_of_month || '',
      recurrence_end_date: f.recurrence_end_date || null,
      recurrence_label: f.recurrence_label || '',
    };

    if (f.id && f.id !== 'new') {
      const { error } = await supabase
        .from('staff_announcements_portal123')
        .update(payload)
        .eq('id', f.id);
      if (error) {
        showError(`Failed to save announcement: ${error.message}`);
        return null;
      }
      const merged = { ...announcementLike, ...payload, id: f.id } as Announcement;
      setAnnouncements(prev => prev.map(a => a.id === f.id ? merged : a));
      return merged;
    } else {
      const { data, error } = await supabase
        .from('staff_announcements_portal123')
        .insert(payload)
        .select()
        .single();
      if (error) {
        showError(`Failed to create announcement: ${error.message}`);
        return null;
      }
      if (data) setAnnouncements(prev => [data as Announcement, ...prev]);
      return data as Announcement;
    }
  };

  const handleCopyFromArchive = (a: Announcement) => {
    const { id: _id, created_at: _c, updated_at: _u, ...rest } = a;
    setCopySource({
      ...rest,
      event_date: null,
      event_dates: [],
      happenings_start_date: null,
      happenings_end_date: null,
      slide_made: false,
      // The archived item may have been published - a copy is a new,
      // unpublished happening until staff explicitly publish it again.
      is_published: false,
      published_at: null,
    });
    setEditing('new');
    onNavigateToManage?.();
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from('staff_announcements_portal123').delete().eq('id', id);
    if (error) showError('Failed to delete announcement.');
    else setAnnouncements(prev => prev.filter(a => a.id !== id));
  };

  const handleToggleSlideMade = async (id: string, value: boolean) => {
    setAnnouncements(prev => prev.map(a => a.id === id ? { ...a, slide_made: value } : a));
    const { error } = await supabase.from('staff_announcements_portal123').update({ slide_made: value }).eq('id', id);
    if (error) {
      showError('Failed to update slide status.');
      setAnnouncements(prev => prev.map(a => a.id === id ? { ...a, slide_made: !value } : a));
    }
  };

  // Toggles a happening's visibility on the public site in place - no more
  // copying into a separate table. published_at is stamped the first time
  // a happening is published and preserved across later unpublish/
  // republish cycles, so republishing doesn't make it look brand new.
  const handleTogglePublish = async (a: Announcement) => {
    const nextPublished = !a.is_published;
    const nextPublishedAt = nextPublished ? (a.published_at || new Date().toISOString()) : a.published_at;
    setAnnouncements(prev => prev.map(x => x.id === a.id ? { ...x, is_published: nextPublished, published_at: nextPublishedAt } : x));
    const { error } = await supabase
      .from('staff_announcements_portal123')
      .update({ is_published: nextPublished, published_at: nextPublishedAt })
      .eq('id', a.id);
    if (error) {
      showError('Failed to update publish status.');
      setAnnouncements(prev => prev.map(x => x.id === a.id ? { ...x, is_published: a.is_published, published_at: a.published_at } : x));
    } else {
      showSuccess(nextPublished ? 'Published to the public site.' : 'Unpublished from the public site.');
    }
  };

  // Flips one of the four Destinations booleans straight from an
  // announcement's card, without opening the full form. Same optimistic-
  // update/revert-on-error shape as handleTogglePublish, and writes only
  // the one field that changed rather than the form's whole payload, so it
  // can't clobber a concurrent edit to anything else on the row.
  const handleToggleDestination = async (a: Announcement, key: DestinationKey) => {
    const nextValue = !a[key];
    setAnnouncements(prev => prev.map(x => x.id === a.id ? { ...x, [key]: nextValue } : x));
    const { error } = await supabase
      .from('staff_announcements_portal123')
      .update({ [key]: nextValue })
      .eq('id', a.id);
    if (error) {
      showError('Failed to update.');
      setAnnouncements(prev => prev.map(x => x.id === a.id ? { ...x, [key]: a[key] } : x));
    }
  };

  const activeAnnouncements = announcements.filter(a => !isArchived(a, today));
  const archivedAnnouncements = announcements.filter(a => isArchived(a, today));

  return {
    announcements, activeAnnouncements, archivedAnnouncements, loading,
    today, setToday,
    editing, setEditing, copySource, setCopySource,
    handleSave, handleDelete, handleTogglePublish, handleToggleDestination, handleToggleSlideMade, handleCopyFromArchive,
    toasts, showError, showSuccess, dismissToast,
  };
}
