import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { FiPlus, FiEdit, FiTrash2, FiSave, FiX, FiArrowLeft, FiExternalLink } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import { SkeletonTable, SkeletonForm, LoadingTransition } from './LoadingSkeletons';
import { useSupabaseCrud } from '../hooks/useSupabaseCrud';
import { useToast } from '../hooks/useToast';
import { useConfirmDelete } from '../hooks/useConfirmDelete';
import {
  slugify, isValidSlug,
  getWeeks, getDownloads, getWeekFiles,
  deleteWeekAudio, deleteDownload,
} from '../services/classPagesService';
import ClassPageDetail from './admin-class-pages/ClassPageDetail';

const emptyForm = { title: '', slug: '', description: '' };

const AdminClassPages = () => {
  const toast = useToast();
  const { items: classPages, loading, insertItem, updateItem, deleteItem } = useSupabaseCrud(
    'class_pages_portal123',
    { orderBy: 'created_at', ascending: false }
  );
  const confirmDelete = useConfirmDelete(
    async (id) => {
      // The DB cascade removes every week/download ROW when the class page
      // goes, but it doesn't touch the actual files those rows point to in
      // storage - clean those up first or they sit orphaned in the bucket
      // forever (same pattern as ClassPageDetail's own single-week delete).
      const weeks = await getWeeks(id).catch(() => []);
      for (const week of weeks) {
        if (week.audio_storage_path) await deleteWeekAudio(week.audio_storage_path);
        const weekFiles = await getWeekFiles(week.id).catch(() => []);
        await Promise.all(weekFiles.map((f) => deleteDownload(f.id, f.storage_path)));
      }
      const classDownloads = await getDownloads(id).catch(() => []);
      await Promise.all(classDownloads.map((d) => deleteDownload(d.id, d.storage_path)));
      await deleteItem(id);
    },
    'Delete this class page? Its weeks and downloads will be deleted too.'
  );
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState(emptyForm);
  const [slugEdited, setSlugEdited] = useState(false);
  const [selectedPage, setSelectedPage] = useState(null);

  const handleTitleChange = (title) => {
    setFormData((f) => ({ ...f, title, slug: slugEdited ? f.slug : slugify(title) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const slug = slugify(formData.slug);
    if (!isValidSlug(slug)) {
      toast.error('Address must be lowercase letters, numbers, and hyphens only.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: formData.title,
        slug,
        description: formData.description,
      };
      if (editingId) {
        await updateItem(editingId, payload);
      } else {
        await insertItem(payload);
      }
      handleCancel();
    } catch (error) {
      console.error('Error saving class page:', error);
      if (error.code === '23505') {
        toast.error(`The address "${slug}" is already in use - please choose a different one.`);
      } else {
        toast.error('Error saving class page. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (page) => {
    setFormData({ title: page.title, slug: page.slug, description: page.description || '' });
    setSlugEdited(true);
    setEditingId(page.id);
    setShowForm(true);
  };

  const handleCancel = () => {
    setFormData(emptyForm);
    setSlugEdited(false);
    setEditingId(null);
    setShowForm(false);
  };

  const handleDelete = (id) => confirmDelete(id, {
    onError: () => toast.error('Error deleting class page. Please try again.'),
  });

  if (selectedPage) {
    return (
      <ClassPageDetail
        classPage={selectedPage}
        onBack={() => setSelectedPage(null)}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl text-text-primary">Class Pages</h2>
          <p className="text-sm text-text-light mt-1">
            A multi-week class with its own address, a page per week, and downloadable files.
          </p>
        </div>
        <button onClick={() => setShowForm(true)} className="admin-btn-primary">
          <SafeIcon icon={FiPlus} className="h-4 w-4" />
          <span>New Class Page</span>
        </button>
      </div>

      {showForm && (
        <LoadingTransition isLoading={saving && !!editingId} skeleton={<SkeletonForm />}>
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="admin-card">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="admin-label">Title *</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  required
                  className="admin-input"
                  placeholder="Foundation 2: Walking with God"
                />
              </div>
              <div>
                <label className="admin-label">Address *</label>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-text-light whitespace-nowrap">/classes/</span>
                  <input
                    type="text"
                    value={formData.slug}
                    onChange={(e) => { setSlugEdited(true); setFormData({ ...formData, slug: e.target.value }); }}
                    required
                    className="admin-input"
                    placeholder="foundation-2"
                  />
                </div>
                <p className="text-xs text-text-light mt-1">Lowercase letters, numbers, and hyphens only.</p>
              </div>
              <div>
                <label className="admin-label">Description <span className="text-text-light font-normal">(optional)</span></label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="admin-input"
                  rows={2}
                  placeholder="Shown at the top of the class's main page."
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
        </LoadingTransition>
      )}

      <LoadingTransition isLoading={loading && !showForm} skeleton={<SkeletonTable rows={3} columns={3} />}>
        <div className="bg-white rounded-2xl shadow-modern overflow-hidden">
          {classPages.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-text-primary">No class pages yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-accent">
              {classPages.map((page) => (
                <div key={page.id} className="p-6">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <h3 className="text-lg text-text-primary mb-2">{page.title}</h3>
                      {page.description && <p className="text-sm text-text-light mb-2">{page.description}</p>}
                      <a
                        href={`#/classes/${page.slug}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs text-primary hover:underline inline-flex items-center gap-1"
                      >
                        /classes/{page.slug} <SafeIcon icon={FiExternalLink} className="h-3 w-3" />
                      </a>
                    </div>
                    <div className="flex space-x-2 ml-4">
                      <button onClick={() => handleEdit(page)} className="admin-btn-edit">
                        <SafeIcon icon={FiEdit} className="h-4 w-4" />
                      </button>
                      <button onClick={() => handleDelete(page.id)} className="admin-btn-danger">
                        <SafeIcon icon={FiTrash2} className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <button
                    onClick={() => setSelectedPage(page)}
                    className="admin-btn-secondary mt-4"
                  >
                    <SafeIcon icon={FiArrowLeft} className="h-4 w-4 rotate-180" />
                    <span>Manage Weeks &amp; Downloads</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </LoadingTransition>
    </div>
  );
};

export default AdminClassPages;
