import React, { useState, useEffect, useCallback } from 'react';
import { FiArrowLeft, FiPlus, FiEdit, FiTrash2, FiSave, FiX, FiUpload, FiFile, FiExternalLink } from 'react-icons/fi';
import SafeIcon from '../../common/SafeIcon';
import { SkeletonBox } from '../LoadingSkeletons';
import { useToast } from '../../hooks/useToast';
import { useConfirmDelete } from '../../hooks/useConfirmDelete';
import {
  getWeeks, createWeek, updateWeek, deleteWeek,
  getDownloads, uploadDownload, deleteDownload,
} from '../../services/classPagesService';

const emptyWeekForm = { title: '', content: '' };

const ClassPageDetail = ({ classPage, onBack }) => {
  const toast = useToast();
  const [weeks, setWeeks] = useState([]);
  const [downloads, setDownloads] = useState([]);
  const [loading, setLoading] = useState(true);

  const [weekForm, setWeekForm] = useState(emptyWeekForm);
  const [showWeekForm, setShowWeekForm] = useState(false);
  const [editingWeekId, setEditingWeekId] = useState(null);
  const [savingWeek, setSavingWeek] = useState(false);

  const [downloadLabel, setDownloadLabel] = useState('');
  const [downloadFile, setDownloadFile] = useState(null);
  const [uploadingDownload, setUploadingDownload] = useState(false);

  const confirmDeleteWeek = useConfirmDelete(deleteWeek, 'Delete this week? Its content will be gone.');
  const confirmDeleteDownload = useConfirmDelete(
    (id) => deleteDownload(id, downloads.find((d) => d.id === id)?.storage_path),
    'Delete this download?'
  );

  const refetch = useCallback(async () => {
    setLoading(true);
    try {
      const [w, d] = await Promise.all([getWeeks(classPage.id), getDownloads(classPage.id)]);
      setWeeks(w);
      setDownloads(d);
    } catch (err) {
      console.error('Error loading class page detail:', err);
      toast.error('Error loading weeks/downloads.');
    } finally {
      setLoading(false);
    }
  }, [classPage.id, toast]);

  useEffect(() => { refetch(); }, [refetch]);

  const nextWeekNumber = weeks.length ? Math.max(...weeks.map((w) => w.week_number)) + 1 : 1;

  const handleWeekSubmit = async (e) => {
    e.preventDefault();
    setSavingWeek(true);
    try {
      if (editingWeekId) {
        await updateWeek(editingWeekId, { title: weekForm.title, content: weekForm.content });
      } else {
        await createWeek(classPage.id, { weekNumber: nextWeekNumber, title: weekForm.title, content: weekForm.content });
      }
      setWeekForm(emptyWeekForm);
      setEditingWeekId(null);
      setShowWeekForm(false);
      await refetch();
    } catch (err) {
      console.error('Error saving week:', err);
      toast.error('Error saving week. Please try again.');
    } finally {
      setSavingWeek(false);
    }
  };

  const handleEditWeek = (week) => {
    setWeekForm({ title: week.title, content: week.content || '' });
    setEditingWeekId(week.id);
    setShowWeekForm(true);
  };

  const handleCancelWeek = () => {
    setWeekForm(emptyWeekForm);
    setEditingWeekId(null);
    setShowWeekForm(false);
  };

  const handleDeleteWeek = (id) => confirmDeleteWeek(id, {
    onSuccess: refetch,
    onError: () => toast.error('Error deleting week. Please try again.'),
  });

  const handleUploadDownload = async (e) => {
    e.preventDefault();
    if (!downloadFile) {
      toast.error('Choose a file first.');
      return;
    }
    setUploadingDownload(true);
    try {
      await uploadDownload(classPage.id, downloadFile, downloadLabel.trim() || downloadFile.name, downloads.length);
      setDownloadLabel('');
      setDownloadFile(null);
      e.target.reset();
      await refetch();
    } catch (err) {
      console.error('Error uploading download:', err);
      toast.error('Error uploading file. Please try again.');
    } finally {
      setUploadingDownload(false);
    }
  };

  const handleDeleteDownload = (id) => confirmDeleteDownload(id, {
    onSuccess: refetch,
    onError: () => toast.error('Error deleting download. Please try again.'),
  });

  return (
    <div className="space-y-6">
      <button onClick={onBack} className="admin-btn-secondary">
        <SafeIcon icon={FiArrowLeft} className="h-4 w-4" />
        <span>Back to Class Pages</span>
      </button>

      <div>
        <h2 className="text-2xl text-text-primary">{classPage.title}</h2>
        <a
          href={`#/classes/${classPage.slug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-primary hover:underline inline-flex items-center gap-1"
        >
          /classes/{classPage.slug} <SafeIcon icon={FiExternalLink} className="h-3 w-3" />
        </a>
      </div>

      {loading ? (
        <div className="space-y-4">
          <SkeletonBox width="w-full" height="h-32" rounded="rounded-xl" />
          <SkeletonBox width="w-full" height="h-32" rounded="rounded-xl" />
        </div>
      ) : (
        <>
          <div className="admin-card space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg text-text-primary">Weeks</h3>
              <button onClick={() => setShowWeekForm(true)} className="admin-btn-primary">
                <SafeIcon icon={FiPlus} className="h-4 w-4" />
                <span>Add Week</span>
              </button>
            </div>

            {showWeekForm && (
              <form onSubmit={handleWeekSubmit} className="space-y-4 border-t border-accent pt-4">
                {!editingWeekId && (
                  <p className="text-sm text-text-light">This will be Week {nextWeekNumber}.</p>
                )}
                <div>
                  <label className="admin-label">Title *</label>
                  <input
                    type="text"
                    value={weekForm.title}
                    onChange={(e) => setWeekForm({ ...weekForm, title: e.target.value })}
                    required
                    className="admin-input"
                    placeholder="Walking in the Spirit"
                  />
                </div>
                <div>
                  <label className="admin-label">Content</label>
                  <textarea
                    value={weekForm.content}
                    onChange={(e) => setWeekForm({ ...weekForm, content: e.target.value })}
                    className="admin-input"
                    rows={6}
                    placeholder="This week's reading, discussion questions, notes..."
                  />
                </div>
                <div className="flex space-x-4">
                  <button type="submit" disabled={savingWeek} className="admin-btn-primary">
                    <SafeIcon icon={FiSave} className="h-4 w-4" />
                    <span>{editingWeekId ? 'Update' : 'Add'}</span>
                  </button>
                  <button type="button" onClick={handleCancelWeek} className="admin-btn-secondary">
                    <SafeIcon icon={FiX} className="h-4 w-4" />
                    <span>Cancel</span>
                  </button>
                </div>
              </form>
            )}

            {weeks.length === 0 ? (
              <p className="text-text-light text-sm">No weeks yet.</p>
            ) : (
              <div className="divide-y divide-accent">
                {weeks.map((week) => (
                  <div key={week.id} className="py-3 flex justify-between items-start">
                    <div>
                      <p className="text-sm font-semibold text-text-primary">Week {week.week_number}: {week.title}</p>
                    </div>
                    <div className="flex space-x-2 ml-4 flex-shrink-0">
                      <button onClick={() => handleEditWeek(week)} className="admin-btn-edit">
                        <SafeIcon icon={FiEdit} className="h-4 w-4" />
                      </button>
                      <button onClick={() => handleDeleteWeek(week.id)} className="admin-btn-danger">
                        <SafeIcon icon={FiTrash2} className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admin-card space-y-4">
            <h3 className="text-lg text-text-primary">Downloads</h3>
            <p className="text-sm text-text-light">Curriculum PDFs and other files shown on the class's main page.</p>

            <form onSubmit={handleUploadDownload} className="flex flex-wrap items-end gap-3 border-t border-accent pt-4">
              <div className="flex-1 min-w-[180px]">
                <label className="admin-label">Label</label>
                <input
                  type="text"
                  value={downloadLabel}
                  onChange={(e) => setDownloadLabel(e.target.value)}
                  className="admin-input"
                  placeholder="Week 1 Worksheet"
                />
              </div>
              <div className="flex-1 min-w-[180px]">
                <label className="admin-label">File</label>
                <input
                  type="file"
                  onChange={(e) => setDownloadFile(e.target.files?.[0] || null)}
                  className="admin-input"
                />
              </div>
              <button type="submit" disabled={uploadingDownload} className="admin-btn-primary flex-shrink-0">
                <SafeIcon icon={FiUpload} className="h-4 w-4" />
                <span>{uploadingDownload ? 'Uploading...' : 'Upload'}</span>
              </button>
            </form>

            {downloads.length === 0 ? (
              <p className="text-text-light text-sm">No downloads yet.</p>
            ) : (
              <div className="divide-y divide-accent">
                {downloads.map((d) => (
                  <div key={d.id} className="py-3 flex justify-between items-center">
                    <a href={d.file_url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline inline-flex items-center gap-2">
                      <SafeIcon icon={FiFile} className="h-4 w-4" />
                      {d.label}
                    </a>
                    <button onClick={() => handleDeleteDownload(d.id)} className="admin-btn-danger">
                      <SafeIcon icon={FiTrash2} className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default ClassPageDetail;
