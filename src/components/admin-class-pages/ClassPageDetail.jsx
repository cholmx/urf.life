import React, { useState, useEffect, useCallback, useRef } from 'react';
import { FiArrowLeft, FiPlus, FiEdit, FiTrash2, FiSave, FiX, FiUpload, FiFile, FiExternalLink, FiMusic, FiVideo, FiFileText } from 'react-icons/fi';
import SafeIcon from '../../common/SafeIcon';
import { SkeletonBox } from '../LoadingSkeletons';
import { useToast } from '../../hooks/useToast';
import { useConfirmDelete } from '../../hooks/useConfirmDelete';
import {
  getWeeks, createWeek, updateWeek, deleteWeek,
  getDownloads, uploadDownload, deleteDownload, getWeekFiles,
  uploadWeekAudio, deleteWeekAudio,
} from '../../services/classPagesService';

const emptyWeekForm = { title: '', content: '', videoUrl: '' };

const ClassPageDetail = ({ classPage, onBack }) => {
  const toast = useToast();
  const [weeks, setWeeks] = useState([]);
  const [downloads, setDownloads] = useState([]);
  const [loading, setLoading] = useState(true);

  const [weekForm, setWeekForm] = useState(emptyWeekForm);
  const [showWeekForm, setShowWeekForm] = useState(false);
  const [editingWeekId, setEditingWeekId] = useState(null);
  const [savingWeek, setSavingWeek] = useState(false);
  // The week's current audio (when editing one that already has it) -
  // kept separate from weekAudioFile/removeAudio below since it's not a
  // plain form field: it's either kept as-is, replaced by a newly picked
  // file, or cleared outright.
  const [existingAudio, setExistingAudio] = useState(null);
  const [weekAudioFile, setWeekAudioFile] = useState(null);
  const [weekAudioUrl, setWeekAudioUrl] = useState('');
  const [removeAudio, setRemoveAudio] = useState(false);

  const [downloadLabel, setDownloadLabel] = useState('');
  const [downloadFile, setDownloadFile] = useState(null);
  const [uploadingDownload, setUploadingDownload] = useState(false);

  // The currently-edited week's own files - only fetched/shown once a
  // week actually exists (editingWeekId set), since a file has to attach
  // to a real week_id. A brand-new, not-yet-saved week has nowhere to
  // attach one yet.
  const [weekFiles, setWeekFiles] = useState([]);
  const [weekFileLabel, setWeekFileLabel] = useState('');
  const [weekFile, setWeekFile] = useState(null);
  const [uploadingWeekFile, setUploadingWeekFile] = useState(false);
  const weekFileInputRef = useRef(null);

  const confirmDeleteWeek = useConfirmDelete(
    async (id) => {
      const week = weeks.find((w) => w.id === id);
      if (week?.audio_storage_path) await deleteWeekAudio(week.audio_storage_path);
      // The DB rows cascade-delete with the week, but the actual files in
      // storage don't clean themselves up - remove those first or they'd
      // sit orphaned in the bucket forever.
      const files = await getWeekFiles(id).catch(() => []);
      await Promise.all(files.map((f) => deleteDownload(f.id, f.storage_path)));
      await deleteWeek(id);
    },
    'Delete this week? Its content will be gone.'
  );
  const confirmDeleteDownload = useConfirmDelete(
    (id) => deleteDownload(id, downloads.find((d) => d.id === id)?.storage_path),
    'Delete this download?'
  );
  const confirmDeleteWeekFile = useConfirmDelete(
    (id) => deleteDownload(id, weekFiles.find((f) => f.id === id)?.storage_path),
    'Delete this file?'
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
      let audioUrl = existingAudio?.url || null;
      let audioStoragePath = existingAudio?.storagePath || null;
      // Tracks only a file uploaded during THIS submit, so if the week
      // save below fails, cleanup only removes what this attempt just
      // added - never a pre-existing file that was already replaced.
      let newlyUploadedPath = null;
      if (weekAudioFile) {
        const uploaded = await uploadWeekAudio(classPage.id, weekAudioFile);
        newlyUploadedPath = uploaded.storagePath;
        if (existingAudio?.storagePath) await deleteWeekAudio(existingAudio.storagePath);
        audioUrl = uploaded.url;
        audioStoragePath = uploaded.storagePath;
      } else if (weekAudioUrl.trim()) {
        // A pasted link (e.g. a pCloud direct link) replaces whatever was
        // there, including an uploaded file - no storage_path for a link
        // since nothing of ours is hosting it.
        if (existingAudio?.storagePath) await deleteWeekAudio(existingAudio.storagePath);
        audioUrl = weekAudioUrl.trim();
        audioStoragePath = null;
      } else if (removeAudio && existingAudio) {
        if (existingAudio.storagePath) await deleteWeekAudio(existingAudio.storagePath);
        audioUrl = null;
        audioStoragePath = null;
      }

      const fields = { title: weekForm.title, content: weekForm.content, videoUrl: weekForm.videoUrl, audioUrl, audioStoragePath };
      try {
        if (editingWeekId) {
          await updateWeek(editingWeekId, { title: fields.title, content: fields.content, video_url: fields.videoUrl || null, audio_url: fields.audioUrl, audio_storage_path: fields.audioStoragePath });
        } else {
          await createWeek(classPage.id, { weekNumber: nextWeekNumber, ...fields });
        }
      } catch (saveErr) {
        // The audio file uploaded fine but the week row didn't save - clean
        // up the orphaned upload rather than leaving it in the bucket with
        // nothing in the DB ever referencing it.
        if (newlyUploadedPath) await deleteWeekAudio(newlyUploadedPath).catch(() => {});
        throw saveErr;
      }
      handleCancelWeek();
      await refetch();
    } catch (err) {
      console.error('Error saving week:', err);
      toast.error('Error saving week. Please try again.');
    } finally {
      setSavingWeek(false);
    }
  };

  const handleEditWeek = async (week) => {
    setWeekForm({ title: week.title, content: week.content || '', videoUrl: week.video_url || '' });
    setExistingAudio(week.audio_url ? { url: week.audio_url, storagePath: week.audio_storage_path } : null);
    setWeekAudioFile(null);
    setWeekAudioUrl('');
    setRemoveAudio(false);
    setEditingWeekId(week.id);
    setShowWeekForm(true);
    setWeekFiles(await getWeekFiles(week.id).catch(() => []));
  };

  const refetchWeekFiles = useCallback(async () => {
    if (!editingWeekId) return;
    setWeekFiles(await getWeekFiles(editingWeekId).catch(() => []));
  }, [editingWeekId]);

  const handleUploadWeekFile = async (e) => {
    e.preventDefault();
    if (!weekFile) {
      toast.error('Choose a file first.');
      return;
    }
    setUploadingWeekFile(true);
    try {
      await uploadDownload(classPage.id, weekFile, weekFileLabel.trim() || weekFile.name, weekFiles.length, editingWeekId);
      setWeekFileLabel('');
      setWeekFile(null);
      if (weekFileInputRef.current) weekFileInputRef.current.value = '';
      await refetchWeekFiles();
    } catch (err) {
      console.error('Error uploading week file:', err);
      toast.error('Error uploading file. Please try again.');
    } finally {
      setUploadingWeekFile(false);
    }
  };

  const handleDeleteWeekFile = (id) => confirmDeleteWeekFile(id, {
    onSuccess: refetchWeekFiles,
    onError: () => toast.error('Error deleting file. Please try again.'),
  });

  const handleCancelWeek = () => {
    setWeekForm(emptyWeekForm);
    setExistingAudio(null);
    setWeekAudioFile(null);
    setWeekAudioUrl('');
    setRemoveAudio(false);
    setEditingWeekId(null);
    setShowWeekForm(false);
    setWeekFiles([]);
    setWeekFileLabel('');
    setWeekFile(null);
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
                  <label className="admin-label">Text <span className="text-text-light font-normal">(optional)</span></label>
                  <textarea
                    value={weekForm.content}
                    onChange={(e) => setWeekForm({ ...weekForm, content: e.target.value })}
                    className="admin-input"
                    rows={6}
                    placeholder="This week's reading, discussion questions, notes..."
                  />
                </div>
                <div>
                  <label className="admin-label">Video <span className="text-text-light font-normal">(optional - a YouTube link, or paste pCloud's own "Embed" code)</span></label>
                  <textarea
                    value={weekForm.videoUrl}
                    onChange={(e) => setWeekForm({ ...weekForm, videoUrl: e.target.value })}
                    className="admin-input"
                    rows={2}
                    placeholder="https://www.youtube.com/watch?v=... or an <iframe> embed code"
                  />
                  <p className="text-xs text-text-light mt-1">
                    For pCloud: share the video from your Public Folder, choose "Embed" (not "Get Link"), and paste the whole code it gives you here.
                  </p>
                </div>
                <div>
                  <label className="admin-label">Audio <span className="text-text-light font-normal">(optional)</span></label>
                  {existingAudio && !removeAudio && !weekAudioFile && !weekAudioUrl.trim() && (
                    <div className="flex items-center gap-3 mb-2">
                      <audio controls src={existingAudio.url} className="h-10" />
                      <button type="button" onClick={() => setRemoveAudio(true)} className="text-sm text-red-500 hover:underline flex-shrink-0">
                        Remove
                      </button>
                    </div>
                  )}
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => { setWeekAudioFile(e.target.files?.[0] || null); setRemoveAudio(false); }}
                    className="admin-input"
                  />
                  <p className="text-xs text-text-light mt-2 mb-1">Or paste a direct link instead of uploading (e.g. a pCloud direct link) - a link skips the upload entirely.</p>
                  <input
                    type="url"
                    value={weekAudioUrl}
                    onChange={(e) => { setWeekAudioUrl(e.target.value); setRemoveAudio(false); }}
                    className="admin-input"
                    placeholder="https://..."
                  />
                </div>

                <div className="border-t border-accent pt-4">
                  <label className="admin-label">Files <span className="text-text-light font-normal">(optional - worksheets, handouts, etc. for this week)</span></label>
                  {editingWeekId ? (
                    <div className="space-y-3">
                      {weekFiles.length > 0 && (
                        <div className="divide-y divide-accent">
                          {weekFiles.map((f) => (
                            <div key={f.id} className="py-2 flex justify-between items-center">
                              <a href={f.file_url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline inline-flex items-center gap-2">
                                <SafeIcon icon={FiFile} className="h-4 w-4" />
                                {f.label}
                              </a>
                              <button type="button" onClick={() => handleDeleteWeekFile(f.id)} className="admin-btn-danger">
                                <SafeIcon icon={FiTrash2} className="h-4 w-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="flex flex-wrap items-end gap-3">
                        <div className="flex-1 min-w-[180px]">
                          <label className="admin-label">Label</label>
                          <input
                            type="text"
                            value={weekFileLabel}
                            onChange={(e) => setWeekFileLabel(e.target.value)}
                            className="admin-input"
                            placeholder="Discussion Guide"
                          />
                        </div>
                        <div className="flex-1 min-w-[180px]">
                          <label className="admin-label">File</label>
                          <input
                            type="file"
                            ref={weekFileInputRef}
                            onChange={(e) => setWeekFile(e.target.files?.[0] || null)}
                            className="admin-input"
                          />
                        </div>
                        <button type="button" onClick={handleUploadWeekFile} disabled={uploadingWeekFile} className="admin-btn-primary flex-shrink-0">
                          <SafeIcon icon={FiUpload} className="h-4 w-4" />
                          <span>{uploadingWeekFile ? 'Uploading...' : 'Upload'}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-text-light">Save this week first, then edit it to attach files.</p>
                  )}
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
                      <div className="flex items-center gap-3 mt-1 text-text-light">
                        {week.content?.trim() && <SafeIcon icon={FiFileText} className="h-3.5 w-3.5" title="Has text" />}
                        {week.video_url && <SafeIcon icon={FiVideo} className="h-3.5 w-3.5" title="Has video" />}
                        {week.audio_url && <SafeIcon icon={FiMusic} className="h-3.5 w-3.5" title="Has audio" />}
                      </div>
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
