export type RecurrenceType = 'one_time' | 'date_range' | 'weekly' | 'biweekly' | 'monthly';
export type HappeningType = 'event' | 'class' | 'announcement' | 'general';
export type SignupMode = 'none' | 'sheet';

export interface SignupSheetConfig {
  title: string;
  showDateTime: boolean;
  dateTimeLabel: string;
  instructions: string;
  columns: { name: string; width: number }[];
  rows: number;
  accentColor: string;
}

export interface Announcement {
  id: string;
  title: string;
  description: string;
  short_version: string;
  category: string;
  scope: 'whole_church' | 'ministry' | 'informational';
  happening_type: HappeningType;
  link: string;
  // A Class-type announcement's optional link to one of the multi-week
  // Class Pages (class_pages_portal123) - shown as a "View Class
  // Content" link alongside the Register Here/Add to Calendar buttons
  // on the public Classes page. Null for every other happening_type.
  class_page_id: string | null;
  event_date: string | null;
  event_dates: string[];
  event_time: string;
  end_time: string;
  is_recurring: boolean;
  slides_lead_weeks: number;
  happenings_start_date: string | null;
  happenings_end_date: string | null;
  monthly_include: boolean;
  show_on_slides: boolean;
  show_in_happenings: boolean;
  show_in_weekly: boolean;
  show_on_stage: boolean;
  event_location: string;
  contact_name: string;
  contact_info: string;
  slide_override: string;
  month_override: string;
  flyer_text: string;
  // The occurrence date flyer_text was last AI-generated for (null if
  // never AI-generated, or for a one-time item). Used to detect when a
  // recurring item's description has gone stale relative to its actual
  // next occurrence - see AnnouncementForm's regenerate-when-stale banner.
  flyer_text_date: string | null;
  slide_made: boolean;
  needs_signup: boolean;
  signup_mode: SignupMode;
  signup_sheet_config: SignupSheetConfig | null;
  is_published: boolean;
  published_at: string | null;
  status: 'draft' | 'approved';
  assigned_to: string;
  ministry: string;
  recurrence_type: RecurrenceType;
  recurrence_day: string;
  // Comma-separated week positions for "monthly on a weekday position"
  // recurrence, e.g. "first,third" for the 1st and 3rd Wednesday.
  // Empty means date-based monthly (same day-of-month every month).
  recurrence_week_of_month: string;
  recurrence_end_date: string | null;
  recurrence_label: string;
  created_at?: string;
  updated_at?: string;
}

// The "Destinations" booleans on Announcement, toggled from both the full
// form and (single-field, without opening it) an announcement's card.
// show_in_weekly isn't one of these anymore - it was the Monthly
// Bulletin's own opt-in before that printable was removed in favor of just
// the Monthly Flyer - but the field/column stays on Announcement itself
// since it's still real, saved data.
export type DestinationKey = 'show_on_slides' | 'show_in_happenings' | 'monthly_include' | 'show_on_stage';
