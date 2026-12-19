import React,{useState} from 'react';
import {motion} from 'framer-motion';
import { FiPlus, FiEdit, FiTrash2, FiSave, FiX, FiToggleLeft, FiToggleRight } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import {SkeletonTable,SkeletonForm,LoadingTransition} from './LoadingSkeletons';
import { toTitleCase } from '../utils/textFormat';
import { useSupabaseCrud } from '../hooks/useSupabaseCrud';
import { useToast } from '../hooks/useToast';
import { useConfirmDelete } from '../hooks/useConfirmDelete';
import { isSafeUrl } from '../utils/isSafeUrl';

const AdminFeaturedButtons=()=> {
  const toast=useToast();
  const {items: buttons,loading,insertItem,updateItem,deleteItem}=useSupabaseCrud(
    'featured_buttons_portal123',
    {orderBy: 'display_order',ascending: true}
  );
  const confirmDelete=useConfirmDelete(deleteItem,'Are you sure you want to delete this featured button?');
  const [saving,setSaving]=useState(false);
  const [editingId,setEditingId]=useState(null);
  const [showForm,setShowForm]=useState(false);
  const [formData,setFormData]=useState({
    title: '',
    description: '',
    path: '',
    is_active: false
  });

  const handleSubmit=async (e)=> {
    e.preventDefault();
    if (!isSafeUrl(formData.path)) {
      toast.error('Address must be an internal path (e.g. /resources) or a valid http(s) link.');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        const buttonData={
          title: toTitleCase(formData.title),
          description: formData.description,
          path: formData.path,
          icon_name: 'FiCheck',
          is_active: formData.is_active
        };
        await updateItem(editingId,buttonData);
      } else {
        const autoType=formData.title.toLowerCase().replace(/\s+/g,'_').replace(/[^a-z0-9_]/g,'');
        // 'growth_campaign' is a reserved button_type (see growthCampaignButton
        // below and Home.jsx) - a button titled e.g. "Growth Campaign" would
        // otherwise normalize to the exact same slug and get silently treated
        // as that special row instead of a real new button. button_type also
        // has a real UNIQUE constraint in the DB (the actual enforcement,
        // catching a concurrent duplicate this in-memory check would miss -
        // see the 23505 handling below), so this check is just for a fast,
        // friendly error on the common case.
        if (autoType==='growth_campaign') {
          toast.error('That title is reserved for the Growth Campaign button above - please choose a different title.');
          setSaving(false);
          return;
        }
        if (!autoType) {
          toast.error('Title must include at least one letter or number.');
          setSaving(false);
          return;
        }
        if (buttons.some(b=> b.button_type===autoType)) {
          toast.error('A button with that title already exists - please choose a different title.');
          setSaving(false);
          return;
        }
        // max+1 rather than length+1 - length collides with an existing
        // display_order once anything has been deleted.
        const nextOrder=buttons.length
          ? Math.max(...buttons.map(b => b.display_order ?? 0)) + 1
          : 1;
        const buttonData={
          button_type: autoType,
          title: toTitleCase(formData.title),
          description: formData.description,
          path: formData.path,
          icon_name: 'FiCheck',
          display_order: nextOrder,
          is_active: formData.is_active
        };
        await insertItem(buttonData);
      }
      handleCancel();
    } catch (error) {
      console.error('Error saving button:',error);
      if (error.code==='23505') {
        // The in-memory duplicate check above can miss a concurrent
        // submission (two tabs/admins saving the same title at once) -
        // the DB's own UNIQUE constraint on button_type is what actually
        // stops the second row, surfaced here as a friendly message.
        toast.error('A button with that title already exists - please choose a different title.');
      } else {
        toast.error('Error saving button. Please try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleEdit=(button)=> {
    setFormData({
      title: button.title,
      description: button.description || '',
      path: button.path,
      is_active: button.is_active
    });
    setEditingId(button.id);
    setShowForm(true);
  };

  const handleDelete=(id)=> confirmDelete(id,{
    onError: ()=> toast.error('Error deleting button. Please try again.'),
  });

  const handleToggleActive=async (button)=> {
    try {
      await updateItem(button.id,{is_active: !button.is_active});
    } catch (error) {
      console.error('Error toggling button:',error);
      toast.error('Error updating button status. Please try again.');
    }
  };

  // The growth campaign button's title/description/path are fixed in
  // Home.jsx (its gradient styling and copy are special-cased, not
  // driven by this row's columns) - this row only exists so its
  // visibility can be toggled here like any other featured button.
  // Keep it out of the generic create/edit/delete list below (editing
  // those fields wouldn't change what actually renders) and surface it
  // as its own simple toggle instead.
  const growthCampaignButton=buttons.find(b=> b.button_type==='growth_campaign');
  const otherButtons=buttons.filter(b=> b.button_type!=='growth_campaign');

  const handleCancel=()=> {
    setFormData({
      title: '',
      description: '',
      path: '',
      is_active: false
    });
    setEditingId(null);
    setShowForm(false);
  };

  return (
    <div className="space-y-6">
      {!loading && (
        <div className="admin-card">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-lg text-text-primary">Growth Campaign Button</h3>
              <p className="text-sm text-text-light">
                {growthCampaignButton
                  ? 'Shows the "Transforming Together Growth Campaign" button at the top of the homepage.'
                  : 'Not set up yet - defaults to shown. Ask your developer to run the pending migration.'}
              </p>
            </div>
            <button
              onClick={()=> growthCampaignButton && handleToggleActive(growthCampaignButton)}
              disabled={!growthCampaignButton}
              className={`p-2 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${growthCampaignButton?.is_active ? 'text-green-600 hover:bg-green-100' : 'text-gray-400 hover:bg-gray-100'}`}
              title={growthCampaignButton?.is_active ? 'Deactivate' : 'Activate'}
            >
              <SafeIcon icon={growthCampaignButton?.is_active ? FiToggleRight : FiToggleLeft} className="h-6 w-6" />
            </button>
          </div>
        </div>
      )}

      <div className="flex justify-between items-center">
        <h2 className="text-2xl text-text-primary">Manage Featured Buttons</h2>
        <button
          onClick={()=> setShowForm(true)}
          className="admin-btn-primary"
        >
          <SafeIcon icon={FiPlus} className="h-4 w-4" />
          <span>New Button</span>
        </button>
      </div>

      {showForm && (
        <LoadingTransition isLoading={saving && !!editingId} skeleton={<SkeletonForm />}>
          <motion.div
            initial={{opacity: 0,y: 20}}
            animate={{opacity: 1,y: 0}}
            className="admin-card"
          >
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="admin-label">Title *</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e)=> setFormData({...formData,title: e.target.value})}
                  required
                  className="admin-input"
                  placeholder="Volunteer Sign-up"
                />
              </div>
              <div>
                <label className="admin-label">Description <span className="text-text-light font-normal">(optional)</span></label>
                <input
                  type="text"
                  value={formData.description}
                  onChange={(e)=> setFormData({...formData,description: e.target.value})}
                  className="admin-input"
                  placeholder="Monthly service commitment"
                />
              </div>
              <div>
                <label className="admin-label">Link *</label>
                <input
                  type="text"
                  value={formData.path}
                  onChange={(e)=> setFormData({...formData,path: e.target.value})}
                  required
                  className="admin-input"
                  placeholder="/table-group-signup or https://example.com"
                />
                <p className="text-xs text-text-light mt-1">Use a path like /page-name for internal pages, or a full URL for external links</p>
              </div>
              <div>
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.is_active}
                    onChange={(e)=> setFormData({...formData,is_active: e.target.checked})}
                    className="w-4 h-4 text-primary focus:ring-primary border-accent-dark rounded"
                  />
                  <span className="text-sm font-medium text-text-primary">Active (show on homepage)</span>
                </label>
              </div>
              <div className="flex space-x-4">
                <button
                  type="submit"
                  disabled={saving}
                  className="admin-btn-primary"
                >
                  <SafeIcon icon={FiSave} className="h-4 w-4" />
                  <span>{editingId ? 'Update' : 'Create'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="admin-btn-secondary"
                >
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
          {otherButtons.length===0 ? (
            <div className="p-8 text-center">
              <p className="text-text-primary">No featured buttons yet.</p>
            </div>
          ) : (
            <div className="divide-y divide-accent">
              {otherButtons.map((button)=> (
                <div key={button.id} className="p-6">
                  <div className="flex justify-between items-start">
                    <div className="flex-1">
                      <div className="flex items-center space-x-3 mb-2">
                        <h3 className="text-lg text-text-primary">{button.title}</h3>
                        <span className={`px-2 py-1 text-xs rounded-full ${button.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'}`}>
                          {button.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      {button.description && <p className="text-sm text-text-light mb-2">{button.description}</p>}
                      <div className="text-xs text-text-light">
                        <div><strong>Link:</strong> {button.path}</div>
                      </div>
                    </div>
                    <div className="flex space-x-2 ml-4">
                      <button
                        onClick={()=> handleToggleActive(button)}
                        className={`p-2 rounded-lg transition-colors ${button.is_active ? 'text-green-600 hover:bg-green-100' : 'text-gray-400 hover:bg-gray-100'}`}
                        title={button.is_active ? 'Deactivate' : 'Activate'}
                      >
                        <SafeIcon icon={button.is_active ? FiToggleRight : FiToggleLeft} className="h-5 w-5" />
                      </button>
                      <button
                        onClick={()=> handleEdit(button)}
                        className="admin-btn-edit"
                      >
                        <SafeIcon icon={FiEdit} className="h-4 w-4" />
                      </button>
                      <button
                        onClick={()=> handleDelete(button.id)}
                        className="admin-btn-danger"
                      >
                        <SafeIcon icon={FiTrash2} className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </LoadingTransition>
    </div>
  );
};

export default AdminFeaturedButtons;
