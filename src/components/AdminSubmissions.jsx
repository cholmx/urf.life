import React, { useState, useEffect } from 'react';
import { FiMail, FiUserPlus, FiUsers, FiSave } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import supabase from '../lib/supabase';
import { useToast } from '../hooks/useToast';
import { SkeletonBox } from './LoadingSkeletons';
import SubmissionsList from './admin-submissions/SubmissionsList';

const tabs = [
  { id: 'contact', label: 'Contact', icon: FiMail },
  { id: 'realm', label: 'Join Realm', icon: FiUserPlus },
  { id: 'table-groups', label: 'Table Groups', icon: FiUsers },
];

const AdminSubmissions = ({ initialTab }) => {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState(initialTab || 'contact');

  const [settingsId, setSettingsId] = useState(null);
  const [notificationEmail, setNotificationEmail] = useState('');
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { data, error } = await supabase
          .from('form_notification_settings_portal123')
          .select('*')
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        if (data) {
          setSettingsId(data.id);
          setNotificationEmail(data.notification_email);
        }
      } catch (err) {
        console.error('Error fetching form notification settings:', err);
      } finally {
        setLoadingSettings(false);
      }
    };
    fetchSettings();
  }, []);

  // See AdminRentals' saveSettings - same validation and comma-separated
  // storage, shared across Contact/Realm/Table Groups rather than one
  // list per form type, since all three currently notify the same people.
  const saveSettings = async () => {
    if (!settingsId) {
      toast.error('Settings have not loaded yet - please refresh and try again.');
      return;
    }
    const emails = notificationEmail.split(',').map((e) => e.trim()).filter(Boolean);
    if (emails.length === 0 || emails.some((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))) {
      toast.error('Enter one or more valid email addresses, separated by commas.');
      return;
    }
    const normalized = emails.join(', ');
    setSavingSettings(true);
    try {
      const { error } = await supabase
        .from('form_notification_settings_portal123')
        .update({ notification_email: normalized, updated_at: new Date().toISOString() })
        .eq('id', settingsId);
      if (error) throw error;
      setNotificationEmail(normalized);
      toast.success('Notification emails updated.');
    } catch (err) {
      console.error('Error saving form notification settings:', err);
      toast.error('Failed to save: ' + err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-6">
      <h2 className="text-2xl text-text-primary">Form Submissions</h2>

      <div className="flex flex-wrap gap-1 border-b border-accent">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 font-medium transition-colors ${
              activeTab === tab.id ? 'text-primary border-b-2 border-primary' : 'text-text-light hover:text-text-primary'
            }`}
          >
            <div className="flex items-center space-x-2">
              <SafeIcon icon={tab.icon} className="h-4 w-4" />
              <span>{tab.label}</span>
            </div>
          </button>
        ))}
      </div>

      {activeTab === 'contact' && (
        <SubmissionsList
          table="contact_messages_portal123"
          formType="contact"
          emptyLabel="No contact messages yet."
          renderDetail={(item) => (
            <>
              <div className="flex items-center space-x-3 mb-1 flex-wrap">
                <h3 className="font-semibold text-text-primary">{item.name}</h3>
                <a href={`mailto:${item.email}`} className="text-sm text-primary hover:underline">{item.email}</a>
                {item.phone && <span className="text-sm text-text-light">{item.phone}</span>}
              </div>
              {item.subject && <p className="text-sm font-medium text-text-primary mb-1">{item.subject}</p>}
              <p className="text-sm text-text-primary whitespace-pre-wrap">{item.message}</p>
            </>
          )}
        />
      )}

      {activeTab === 'realm' && (
        <SubmissionsList
          table="realm_signups_portal123"
          formType="realm"
          emptyLabel="No Join Realm signups yet."
          renderDetail={(item) => (
            <>
              <div className="flex items-center space-x-3 mb-1 flex-wrap">
                <h3 className="font-semibold text-text-primary">{item.first_name} {item.last_name}</h3>
                <a href={`mailto:${item.email}`} className="text-sm text-primary hover:underline">{item.email}</a>
                {item.phone && <span className="text-sm text-text-light">{item.phone}</span>}
              </div>
              {(item.address_line1 || item.city) && (
                <p className="text-sm text-text-light">
                  {[item.address_line1, item.address_line2, [item.city, item.state, item.zip_code].filter(Boolean).join(', '), item.country]
                    .filter(Boolean).join(', ')}
                </p>
              )}
              <p className="text-sm text-text-light">
                {item.marital_status && <span className="capitalize">{item.marital_status}</span>}
                {item.birthday && <span> · Birthday: {item.birthday}</span>}
                {item.anniversary && <span> · Anniversary: {item.anniversary}</span>}
              </p>
            </>
          )}
        />
      )}

      {activeTab === 'table-groups' && (
        <SubmissionsList
          table="table_group_signups_portal123"
          formType="table_group"
          emptyLabel="No table group signups yet."
          renderDetail={(item) => (
            <>
              <div className="flex items-center space-x-3 mb-1 flex-wrap">
                <h3 className="font-semibold text-text-primary">{item.first_name} {item.last_name}</h3>
                <a href={`mailto:${item.email}`} className="text-sm text-primary hover:underline">{item.email}</a>
              </div>
              <p className="text-sm text-text-light">
                Party size: {item.party_size || 'Not specified'}
                {item.unavailable_days?.length > 0 && ` · Unavailable: ${item.unavailable_days.join(', ')}`}
              </p>
            </>
          )}
        />
      )}

      {/* Shared across all three forms above - they currently all notify
          the same people, so one list is simpler than three to manage.
          Multiple addresses are comma-separated and all receive the same
          notification. */}
      <div className="admin-card">
        <p className="admin-label">Notification Emails</p>
        <p className="text-sm text-text-light mb-3">
          New Contact, Join Realm, and Table Groups submissions notify these addresses. Separate multiple with commas.
        </p>
        {loadingSettings ? (
          <SkeletonBox width="w-64" height="h-10" />
        ) : (
          <div className="flex gap-2 max-w-md">
            <input
              type="text"
              value={notificationEmail}
              onChange={(e) => setNotificationEmail(e.target.value)}
              className="admin-input"
              placeholder="info@urfellowship.com, office@urfellowship.com"
            />
            <button onClick={saveSettings} disabled={savingSettings} className="admin-btn-primary flex-shrink-0">
              <SafeIcon icon={FiSave} className="h-4 w-4" />
              <span>{savingSettings ? 'Saving...' : 'Save'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminSubmissions;
