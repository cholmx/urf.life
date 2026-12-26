import React, { useEffect, useState } from 'react';
import { FiChevronDown } from 'react-icons/fi';
import supabase from '../lib/supabase';
import SafeIcon from '../common/SafeIcon';
import { getTodayDateString } from '../utils/dateFormat';
import { isBannerLive, bannerHref, renderBannerDetails } from '../utils/siteBanner';

// A single site-wide notice bar, set in the admin dashboard (Content >
// Site Banner) and read here with no login - same singleton-row pattern
// as form_notification_settings_portal123, just public instead of
// authenticated-only. Hidden whenever it's switched off, has no message,
// or today is outside its optional start/end dates, so staff can leave a
// banner drafted or scheduled without it going live. Optional "more text"
// opens underneath from an arrow on the bar.
const SiteBanner = () => {
  const [banner, setBanner] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('site_banner_portal123')
      .select('*')
      .limit(1)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled || error) return;
        setBanner(data);
      });
    return () => { cancelled = true; };
  }, []);

  if (!isBannerLive(banner, getTodayDateString())) return null;

  const link = banner.link_url?.trim();
  const external = link && !link.startsWith('/');
  const detailsHtml = renderBannerDetails(banner.details);

  return (
    <div className="bg-brand-red text-white [&_*]:!text-white text-sm relative z-10">
      <div className="text-center px-4 py-2.5 flex items-center justify-center gap-2 flex-wrap">
        <span className="font-medium">{banner.message}</span>
        {link && (
          <a
            href={bannerHref(link)}
            {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
            className="font-bold underline underline-offset-2 hover:no-underline !text-white"
          >
            {banner.link_label?.trim() || 'Learn more'}
          </a>
        )}
        {detailsHtml && (
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-expanded={open}
            aria-label={open ? 'Hide details' : 'Show details'}
            className="p-1 rounded-full hover:bg-white/15 transition-colors"
          >
            <SafeIcon icon={FiChevronDown} className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>
      {detailsHtml && open && (
        <div
          className="max-w-3xl mx-auto px-6 pb-4 pt-1 text-left border-t border-white/25 [&_p]:mt-2 [&_h4]:font-bold [&_h4]:mt-3 [&_h4]:!text-white [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mt-2 [&_a]:font-bold [&_a]:underline [&_a]:!text-white"
          dangerouslySetInnerHTML={{ __html: detailsHtml }}
        />
      )}
    </div>
  );
};

export default SiteBanner;
