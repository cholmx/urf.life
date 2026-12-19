import React, { useState, useEffect } from 'react';
import { FiSave } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import supabase from '../lib/supabase';
import { useToast } from '../hooks/useToast';
import { isSafeUrl } from '../utils/isSafeUrl';
import { SkeletonBox } from './LoadingSkeletons';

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
    setSaving(true);
    try {
      const { error } = await supabase
        .from('site_banner_portal123')
        .update({
          message: message.trim(),
          link_url: linkUrl.trim() || null,
          link_label: linkLabel.trim() || null,
          is_active: isActive,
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
        A notice bar shown at the top of every public page. Turn it off to take it down without losing the text you've drafted.
      </p>

      <div className="admin-card space-y-4 max-w-xl">
        <div>
          <label className="admin-label">Message</label>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="admin-input"
            rows={2}
            placeholder="Office closed this Friday for the holiday."
          />
        </div>
        <div>
          <label className="admin-label">Link (optional)</label>
          <input
            type="text"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            className="admin-input"
            placeholder="https://example.com"
          />
        </div>
        <div>
          <label className="admin-label">Link Text</label>
          <input
            type="text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            className="admin-input"
            placeholder="Learn more"
          />
        </div>
        <div>
          <label className="flex items-center space-x-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 text-primary focus:ring-primary border-accent-dark rounded"
            />
            <span className="text-sm font-medium text-text-primary">Active (show on the site)</span>
          </label>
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
