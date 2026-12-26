import React, { useState, useEffect, useRef } from 'react';
import { FiSave } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import supabase from '../lib/supabase';
import { useToast } from '../hooks/useToast';
import { isSafeUrl } from '../utils/isSafeUrl';
import { SkeletonBox } from './LoadingSkeletons';
import { BANNER_MESSAGE_MAX, renderBannerDetails } from '../utils/siteBanner';

// Same single-row settings pattern as AdminSubmissions' notification
// email form - site_banner_portal123 always has exactly one row (seeded
// by its migration), so this only ever updates it, never inserts.
const AdminSiteBanner = () => {
  const toast = useToast();
  const [rowId, setRowId] = useState(null);
  const [message, setMessage] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [linkLabel, setLinkLabel] = useState('');
  const [isActive, setIsActive] = useState(false);
  const [details, setDetails] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [previewing, setPreviewing] = useState(false);
  const detailsRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const fetchBanner = async () => {
      try {
        const { data, error } = await supabase
          .from('site_banner_portal123')
          .select('*')
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        if (data) {
          setRowId(data.id);
          setMessage(data.message || '');
          setLinkUrl(data.link_url || '');
          setLinkLabel(data.link_label || '');
          setIsActive(data.is_active);
          setDetails(data.details || '');
          setStartDate(data.start_date || '');
          setEndDate(data.end_date || '');
        }
      } catch (err) {
        console.error('Error fetching site banner:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchBanner();
  }, []);

  const handleSave = async () => {
    if (!rowId) {
      toast.error('Settings have not loaded yet - please refresh and try again.');
      return;
    }
    if (isActive && !message.trim()) {
      toast.error('Enter a message before turning the banner on.');
      return;
    }
    if (linkUrl.trim() && !isSafeUrl(linkUrl.trim())) {
      toast.error('Link must be an internal path (e.g. /resources) or a valid http(s) link.');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      toast.error('The stop date must be on or after the start date.');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase
        .from('site_banner_portal123')
        .update({
          message: message.trim(),
          link_url: linkUrl.trim() || null,
          link_label: linkLabel.trim() || null,
          is_active: isActive,
          details: details.trim() || null,
          start_date: startDate || null,
          end_date: endDate || null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', rowId);
      if (error) throw error;
      toast.success('Site banner updated.');
    } catch (err) {
      console.error('Error saving site banner:', err);
      toast.error('Failed to save: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  // Toolbar actions edit the "more text" in place, wrapping the current
  // selection (or inserting a placeholder when nothing is selected) and
  // putting the cursor back so typing can continue.
  const edit = (fn) => {
    const el = detailsRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const { text, selStart, selEnd } = fn(details, start, end);
    setDetails(text);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(selStart, selEnd);
    });
  };
  const wrap = (before, after, placeholder) => edit((v, a, b) => {
    const picked = v.slice(a, b) || placeholder;
    return { text: v.slice(0, a) + before + picked + after + v.slice(b), selStart: a + before.length, selEnd: a + before.length + picked.length };
  });
  const prefixLines = (prefix, placeholder) => edit((v, a, b) => {
    const lineStart = v.lastIndexOf('\n', a - 1) + 1;
    const block = v.slice(lineStart, b) || placeholder;
    const prefixed = block.split('\n').map((l) => prefix + l).join('\n');
    return { text: v.slice(0, lineStart) + prefixed + v.slice(b), selStart: lineStart, selEnd: lineStart + prefixed.length };
  });

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonBox width="w-48" height="h-6" />
        <SkeletonBox width="w-full" height="h-32" rounded="rounded-xl" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h2 className="text-2xl text-text-primary">Site Banner</h2>
      <p className="text-sm text-text-light">
        A red notice bar shown at the top of every public page. Turn it off (or set start and stop dates) to take it down without losing the text you've drafted.
      </p>

      <div className="admin-card space-y-4 max-w-3xl">
        <div>
          <label className="admin-label">Message <span className="text-text-light font-normal">(shown in a red bar at the top of every page, {BANNER_MESSAGE_MAX} characters at most)</span></label>
          <input
            type="text"
            value={message}
            maxLength={BANNER_MESSAGE_MAX}
            onChange={(e) => setMessage(e.target.value)}
            className="admin-input"
            placeholder="Office closed this Friday for the holiday."
          />
          <p className="text-xs text-text-light mt-1">{message.length}/{BANNER_MESSAGE_MAX}</p>
        </div>
        <div>
          <label className="admin-label">More text <span className="text-text-light font-normal">(optional - an arrow on the bar opens this underneath. You can use links, bold and lists)</span></label>
          <div className="flex items-center gap-2 mb-2">
            {!previewing && (
              <>
                <button type="button" onClick={() => wrap('**', '**', 'bold text')} className="admin-btn-secondary font-bold" title="Bold">B</button>
                <button type="button" onClick={() => wrap('*', '*', 'italic text')} className="admin-btn-secondary italic" title="Italic">I</button>
                <button type="button" onClick={() => prefixLines('## ', 'Heading')} className="admin-btn-secondary" title="Heading">H</button>
                <button type="button" onClick={() => prefixLines('- ', 'List item')} className="admin-btn-secondary" title="Bulleted list">&bull;</button>
                <button type="button" onClick={() => wrap('[', '](https://)', 'link text')} className="admin-btn-secondary" title="Link">Link</button>
              </>
            )}
            <button type="button" onClick={() => setPreviewing((p) => !p)} className="admin-btn-secondary ml-auto">
              {previewing ? 'Edit' : 'Preview'}
            </button>
          </div>
          {previewing ? (
            <div
              className="admin-input min-h-[10rem] bg-brand-red text-white [&_*]:!text-white [&_p]:mt-2 [&_h4]:font-bold [&_h4]:mt-3 [&_h4]:!text-white [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:mt-2 [&_a]:font-bold [&_a]:underline [&_a]:!text-white"
              dangerouslySetInnerHTML={{ __html: renderBannerDetails(details) || '<p>Nothing to preview yet.</p>' }}
            />
          ) : (
            <textarea
              ref={detailsRef}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="admin-input"
              rows={8}
            />
          )}
          <p className="text-xs text-text-light mt-1">
            Supports **bold**, *italic*, ## headings, - lists and [links](https://example.com). Leave a blank line between paragraphs.
          </p>
        </div>
        <div>
          <label className="flex items-center space-x-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 text-primary focus:ring-primary border-accent-dark rounded"
            />
            <span className="text-sm font-medium text-text-primary">Show this bar on the site</span>
          </label>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="admin-label">Start showing on <span className="text-text-light font-normal">(optional)</span></label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="admin-input" />
          </div>
          <div>
            <label className="admin-label">Stop showing after <span className="text-text-light font-normal">(optional)</span></label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="admin-input" />
          </div>
        </div>
        <div>
          <label className="admin-label">Link text <span className="text-text-light font-normal">(optional, for example Learn more)</span></label>
          <input
            type="text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            className="admin-input"
            placeholder="Learn more"
          />
        </div>
        <div>
          <label className="admin-label">Link <span className="text-text-light font-normal">(a full web address, or a page such as /events)</span></label>
          <input
            type="text"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            className="admin-input"
            placeholder="https://example.com"
          />
        </div>
        <button onClick={handleSave} disabled={saving} className="admin-btn-primary">
          <SafeIcon icon={FiSave} className="h-4 w-4" />
          <span>{saving ? 'Saving...' : 'Save'}</span>
        </button>
      </div>
    </div>
  );
};

export default AdminSiteBanner;
