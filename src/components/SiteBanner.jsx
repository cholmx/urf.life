import React, { useEffect, useState } from 'react';
import supabase from '../lib/supabase';

// A single site-wide notice bar, set in the admin dashboard (Content >
// Site Banner) and read here with no login - same singleton-row pattern
// as form_notification_settings_portal123, just public instead of
// authenticated-only. Hidden whenever is_active is false or there's no
// message, so staff can leave a banner drafted without it going live.
const SiteBanner = () => {
  const [banner, setBanner] = useState(null);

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

  if (!banner || !banner.is_active || !banner.message?.trim()) return null;

  return (
    <div className="bg-primary text-white text-sm text-center px-4 py-2.5 relative z-10">
      <span>{banner.message}</span>
      {banner.link_url && (
        <a
          href={banner.link_url}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-2 font-semibold text-brand-yellow hover:underline"
        >
          {banner.link_label?.trim() || 'Learn more'}
        </a>
      )}
    </div>
  );
};

export default SiteBanner;
