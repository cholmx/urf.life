import React, { useState, useRef, useEffect } from 'react';
import { motion } from 'framer-motion';
import { FiPlus, FiEdit, FiTrash2, FiSave, FiX, FiLayers, FiAlertTriangle, FiCheckCircle, FiTag, FiYoutube } from 'react-icons/fi';
import SafeIcon from '../../common/SafeIcon';
import RichTextEditor from '../RichTextEditor';
import { LoadingSpinner } from '../LoadingSpinner';
import { toTitleCase } from '../../utils/textFormat';
import { formatDate } from '../../utils/dateFormat';
import { useSupabaseCrud } from '../../hooks/useSupabaseCrud';
import { useConfirmDelete } from '../../hooks/useConfirmDelete';
import supabase from '../../lib/supabase';

const emptyForm = {
  title: '',
  speaker: '',
  sermon_date: '',
  youtube_url: '',
  summary: '',
  discussion_questions: '',
  tags: '',
  sermon_series_id: ''
};

// sermonSeries comes from AdminSermons, which owns the single
// useSermonSeries() instance shared with SermonSeriesManager - see the
// comment there for why this can't just call the hook itself.
const SermonsManager = ({ sermonSeries }) => {
  const { items: sermons, loading, insertItem, updateItem, deleteItem, fetchItems } = useSupabaseCrud(
    'sermons_portal123',
    { orderBy: 'sermon_date', ascending: false }
  );

  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState('');
  const [formData, setFormData] = useState(emptyForm);
  const [tagging, setTagging] = useState(false);
  const [checkingYoutube, setCheckingYoutube] = useState(false);
  const formRef = useRef(null);
  const confirmDelete = useConfirmDelete(deleteItem, 'Are you sure you want to delete this sermon?');

  // Edit opens this same form at the top of the list - for a sermon far
  // down a long, newest-first list, that landed off-screen above the
  // admin's current scroll position with nothing to show it had worked.
  useEffect(() => {
    if (showForm) formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [showForm]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess('');

    try {
      const sermonData = {
        title: toTitleCase(formData.title),
        speaker: toTitleCase(formData.speaker),
        sermon_date: formData.sermon_date,
        youtube_url: formData.youtube_url,
        summary: formData.summary,
        discussion_questions: formData.discussion_questions,
        tags: formData.tags.split(',').map((t) => t.trim()).filter(Boolean),
        sermon_series_id: formData.sermon_series_id || null
      };

      if (editingId) {
        await updateItem(editingId, sermonData);
        setSuccess('Sermon updated successfully!');
      } else {
        await insertItem(sermonData);
        setSuccess('Sermon created successfully!');
      }

      handleCancel();
    } catch (err) {
      console.error('Error saving sermon:', err);
      setError('Error saving sermon: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (sermon) => {
    setFormData({
      title: sermon.title,
      speaker: sermon.speaker || '',
      sermon_date: sermon.sermon_date,
      youtube_url: sermon.youtube_url || '',
      summary: sermon.summary,
      discussion_questions: sermon.discussion_questions,
      tags: (sermon.tags || []).join(', '),
      sermon_series_id: sermon.sermon_series_id || ''
    });
    setEditingId(sermon.id);
    setShowForm(true);
    setError(null);
    setSuccess('');
  };

  const handleDelete = (id) => confirmDelete(id, {
    onSuccess: () => setSuccess('Sermon deleted successfully!'),
    onError: (err) => setError('Error deleting sermon: ' + err.message),
  });

  const handleCancel = () => {
    setFormData(emptyForm);
    setEditingId(null);
    setShowForm(false);
    setError(null);
    setSuccess('');
  };

  // Runs the same AI tagging the hourly cron job runs, on demand - for
  // sermons that already have a summary/description but no tags yet
  // (e.g. backfilled or manually entered before this existed).
  //
  // ai_tag_untagged_sermons() waits on a real Anthropic API call for every
  // sermon in its batch before returning, synchronously, inside one SQL
  // statement - a single batch_size: 50 call easily ran past Postgres'
  // statement_timeout and got killed with nothing tagged ("canceling
  // statement due to statement timeout"). Calling it repeatedly with a
  // small batch keeps each individual call fast, and looping here still
  // tags everything in one click - stopping once a call tags fewer than
  // a full batch (nothing left to do) or after TAG_MAX_BATCHES, so a
  // runaway number of untagged sermons can't hang the button forever.
  const TAG_BATCH_SIZE = 5;
  const TAG_MAX_BATCHES = 20;

  const handleTagUntagged = async () => {
    setTagging(true);
    setError(null);
    setSuccess('');
    try {
      let total = 0;
      for (let i = 0; i < TAG_MAX_BATCHES; i++) {
        const { data, error: rpcError } = await supabase.rpc('ai_tag_untagged_sermons', { batch_size: TAG_BATCH_SIZE });
        if (rpcError) throw rpcError;
        total += data || 0;
        if (!data || data < TAG_BATCH_SIZE) break;
      }
      setSuccess(total > 0 ? `Tagged ${total} sermon${total === 1 ? '' : 's'} with AI.` : 'No untagged sermons found.');
    } catch (err) {
      console.error('Error tagging sermons:', err);
      setError('Error tagging sermons: ' + err.message);
    } finally {
      setTagging(false);
    }
  };

  // Forces the same fetch-then-import the hourly cron does (feed fetch
  // at :10, import at :17), instead of waiting for it - queues a fresh
  // feed request and waits (server-side, bounded to ~8s) for the
  // response before importing, since the fetch itself is asynchronous.
  // A timeout/error status comes back as its own message rather than a
  // thrown error, so a slow YouTube response reads as "try again" and
  // not as a real failure.
  const handleCheckYoutube = async () => {
    setCheckingYoutube(true);
    setError(null);
    setSuccess('');
    try {
      const { data, error: rpcError } = await supabase.rpc('request_youtube_feed_check');
      if (rpcError) throw rpcError;
      if (data?.status === 'timeout' || data?.status === 'error') {
        setError(data.message || 'Could not check YouTube right now.');
        return;
      }
      const parts = [];
      if (data?.imported) parts.push(`${data.imported} new sermon${data.imported === 1 ? '' : 's'} imported`);
      if (data?.backfilled) parts.push(`${data.backfilled} existing sermon${data.backfilled === 1 ? '' : 's'} linked`);
      if (data?.unmatched) parts.push(`${data.unmatched} skipped (title didn't match the expected format)`);
      setSuccess(parts.length > 0 ? `Checked YouTube: ${parts.join(', ')}.` : 'Checked YouTube - nothing new.');
      await fetchItems();
    } catch (err) {
      console.error('Error checking YouTube:', err);
      setError('Error checking YouTube: ' + err.message);
    } finally {
      setCheckingYoutube(false);
    }
  };

  const getSeriesName = (seriesId) => {
    const series = sermonSeries.find(s => s.id === seriesId);
    return series ? series.name : 'Standalone Sermon';
  };

  return (
    <>
      {success && (
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="bg-green-50 border border-green-200 rounded-lg p-4 mb-6">
          <div className="flex items-center space-x-2">
            <SafeIcon icon={FiCheckCircle} className="h-5 w-5 text-green-600" />
            <p className="text-green-700 font-inter">{success}</p>
          </div>
        </motion.div>
      )}
      {error && (
        <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <div className="flex items-center space-x-2">
            <SafeIcon icon={FiAlertTriangle} className="h-5 w-5 text-red-600" />
            <p className="text-red-700 font-inter">{error}</p>
          </div>
        </motion.div>
      )}

      <div className="flex justify-end space-x-3 mb-6">
        <button onClick={handleCheckYoutube} disabled={checkingYoutube} className="admin-btn-secondary">
          <SafeIcon icon={FiYoutube} className="h-4 w-4" />
          <span>{checkingYoutube ? 'Checking...' : 'Check YouTube Now'}</span>
        </button>
        <button onClick={handleTagUntagged} disabled={tagging} className="admin-btn-secondary">
          <SafeIcon icon={FiTag} className="h-4 w-4" />
          <span>{tagging ? 'Tagging...' : 'Tag Untagged Sermons'}</span>
        </button>
        <button onClick={() => setShowForm(true)} className="admin-btn-primary">
          <SafeIcon icon={FiPlus} className="h-4 w-4" />
          <span>New Sermon</span>
        </button>
      </div>

      {showForm && (
        <motion.div ref={formRef} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="admin-card mb-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="admin-label">Title *</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  required
                  className="admin-input"
                  placeholder="Sermon title"
                />
              </div>
              <div>
                <label className="admin-label">Speaker</label>
                <input
                  type="text"
                  value={formData.speaker}
                  onChange={(e) => setFormData({ ...formData, speaker: e.target.value })}
                  className="admin-input"
                  placeholder="Speaker name"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="admin-label">Sermon Date *</label>
                <input
                  type="date"
                  value={formData.sermon_date}
                  onChange={(e) => setFormData({ ...formData, sermon_date: e.target.value })}
                  required
                  className="admin-input"
                />
              </div>
              <div>
                <label className="admin-label">Sermon Series</label>
                <select
                  value={formData.sermon_series_id}
                  onChange={(e) => setFormData({ ...formData, sermon_series_id: e.target.value })}
                  className="admin-input"
                >
                  <option value="">Standalone Sermon</option>
                  {sermonSeries.map((series) => (
                    <option key={series.id} value={series.id}>
                      {series.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="admin-label">YouTube URL</label>
              <input
                type="url"
                value={formData.youtube_url}
                onChange={(e) => setFormData({ ...formData, youtube_url: e.target.value })}
                className="admin-input"
                placeholder="https://youtube.com/watch?v=..."
              />
            </div>

            <div>
              <label className="admin-label">Sermon Summary</label>
              <RichTextEditor
                value={formData.summary}
                onChange={(e) => setFormData({ ...formData, summary: e.target.value })}
                placeholder="Paste your sermon summary here... Formatting will be preserved!"
                rows={6}
              />
            </div>

            <div>
              <label className="admin-label">Discussion Questions</label>
              <RichTextEditor
                value={formData.discussion_questions}
                onChange={(e) => setFormData({ ...formData, discussion_questions: e.target.value })}
                placeholder="Paste your discussion questions here... Lists and formatting will be preserved!"
                rows={6}
              />
            </div>

            <div>
              <label className="admin-label">Tags</label>
              <input
                type="text"
                value={formData.tags}
                onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                className="admin-input"
                placeholder="Comma-separated, e.g. Forgiveness, The Holy Spirit"
              />
            </div>

            <div className="flex space-x-4">
              <button type="submit" disabled={saving} className="admin-btn-primary">
                <SafeIcon icon={FiSave} className="h-4 w-4" />
                <span>{editingId ? 'Update' : 'Create'}</span>
              </button>
              <button type="button" onClick={handleCancel} className="admin-btn-secondary">
                <SafeIcon icon={FiX} className="h-4 w-4" />
                <span>Cancel</span>
              </button>
            </div>
          </form>
        </motion.div>
      )}

      <div className="bg-white rounded-2xl shadow-modern overflow-hidden">
        {loading ? (
          <div className="p-8 text-center">
            <LoadingSpinner size="md" className="justify-center mb-4" />
            <p className="text-text-primary font-inter">Loading...</p>
          </div>
        ) : sermons.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-text-primary font-inter">No sermons yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-accent">
            {sermons.map((sermon) => (
              <div key={sermon.id} className="p-6">
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-text-primary mb-2">
                      {sermon.title}
                    </h3>
                    {sermon.sermon_series_id && (
                      <div className="mb-2">
                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-primary text-white font-inter">
                          <SafeIcon icon={FiLayers} className="h-3 w-3 mr-1" />
                          {getSeriesName(sermon.sermon_series_id)}
                        </span>
                      </div>
                    )}
                    <div className="text-sm text-text-light font-inter mb-2">
                      {sermon.speaker && `${sermon.speaker} • `}
                      {formatDate(sermon.sermon_date)}
                    </div>
                    {sermon.youtube_url && (
                      <div className="text-sm text-primary font-inter mb-2">
                        YouTube: {sermon.youtube_url}
                      </div>
                    )}
                    {sermon.summary && (
                      <div className="text-sm text-text-primary font-inter mb-2">
                        Summary: {sermon.summary.replace(/<[^>]*>/g, '').substring(0, 100)}...
                      </div>
                    )}
                    {sermon.tags?.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {sermon.tags.map((tag) => (
                          <span key={tag} className="inline-block px-2 py-0.5 rounded-full text-xs font-medium bg-accent text-text-primary font-inter">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex space-x-1 ml-4">
                    <button onClick={() => handleEdit(sermon)} className="admin-btn-edit">
                      <SafeIcon icon={FiEdit} className="h-4 w-4" />
                    </button>
                    <button onClick={() => handleDelete(sermon.id)} className="admin-btn-danger">
                      <SafeIcon icon={FiTrash2} className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
};

export default SermonsManager;
