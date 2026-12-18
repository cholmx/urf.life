import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { FiPlus, FiEdit, FiTrash2, FiSave, FiX, FiToggleLeft, FiToggleRight, FiArrowLeft, FiExternalLink } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import { SkeletonTable, SkeletonForm, LoadingTransition } from './LoadingSkeletons';
import { useSupabaseCrud } from '../hooks/useSupabaseCrud';
import { useToast } from '../hooks/useToast';
import { useConfirmDelete } from '../hooks/useConfirmDelete';
import { slugify, isValidSlug } from '../services/classPagesService';
import ClassPageDetail from './admin-class-pages/ClassPageDetail';

const emptyForm = { title: '', slug: '', description: '', is_visible: false };

const AdminClassPages = () => {
  const toast = useToast();
  const { items: classPages, loading, insertItem, updateItem, deleteItem } = useSupabaseCrud(
    'class_pages_portal123',
    { orderBy: 'created_at', ascending: false }
  );
  const confirmDelete = useConfirmDelete(deleteItem, 'Delete this class page? Its weeks and downloads will be deleted too.');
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
        is_visible: formData.is_visible,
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
    setFormData({ title: page.title, slug: page.slug, description: page.description || '', is_visible: page.is_visible });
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

  const handleToggleVisible = async (page) => {
    try {
      await updateItem(page.id, { is_visible: !page.is_visible });
    } catch (error) {
      console.error('Error toggling class page visibility:', error);
      toast.error('Error updating visibility. Please try again.');
    }
  };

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
            Hiding a class only keeps it off any site listing - its direct link always works.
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
              <div>
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.is_visible}
                    onChange={(e) => setFormData({ ...formData, is_visible: e.target.checked })}
                    className="w-4 h-4 text-primary focus:ring-primary border-accent-dark rounded"
                  />
                  <span className="text-sm font-medium text-text-primary">Visible (listed on the site, not just reachable by direct link)</span>
                </label>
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
                      <div className="flex items-center space-x-3 mb-2">
                        <h3 className="text-lg text-text-primary">{page.title}</h3>
                        <span className={`px-2 py-1 text-xs rounded-full ${page.is_visible ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                          {page.is_visible ? 'Visible' : 'Hidden'}
                        </span>
                      </div>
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
                      <button
                        onClick={() => handleToggleVisible(page)}
                        className={`p-2 rounded-lg transition-colors ${page.is_visible ? 'text-green-600 hover:bg-green-100' : 'text-gray-400 hover:bg-gray-100'}`}
                        title={page.is_visible ? 'Hide' : 'Make visible'}
                      >
                        <SafeIcon icon={page.is_visible ? FiToggleRight : FiToggleLeft} className="h-5 w-5" />
                      </button>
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
