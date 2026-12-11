import React, { useState } from 'react';
import { FiFileText, FiEye, FiHelpCircle } from 'react-icons/fi';
import SafeIcon from '../common/SafeIcon';
import CampaignUpdatesManager from './admin-capital-campaign/CampaignUpdatesManager';
import CampaignVisionManager from './admin-capital-campaign/CampaignVisionManager';
import CampaignFaqsManager from './admin-capital-campaign/CampaignFaqsManager';

// Each tab owns its own table via useSupabaseCrud (see the three
// sub-components); this component is just the tab switcher.
const AdminCapitalCampaign = () => {
  const [activeSection, setActiveSection] = useState('updates');

  return (
    <div className="space-y-6">
      <h2 className="text-2xl text-text-primary">Manage Growth Campaign</h2>

      <div className="flex flex-wrap gap-1 border-b border-accent">
        <button
          onClick={() => setActiveSection('updates')}
          className={`px-4 py-2 font-medium transition-colors ${
            activeSection === 'updates' ? 'text-primary border-b-2 border-primary' : 'text-text-light hover:text-text-primary'
          }`}
        >
          <div className="flex items-center space-x-2">
            <SafeIcon icon={FiFileText} className="h-4 w-4" />
            <span>Updates</span>
          </div>
        </button>
        <button
          onClick={() => setActiveSection('vision')}
          className={`px-4 py-2 font-medium transition-colors ${
            activeSection === 'vision' ? 'text-primary border-b-2 border-primary' : 'text-text-light hover:text-text-primary'
          }`}
        >
          <div className="flex items-center space-x-2">
            <SafeIcon icon={FiEye} className="h-4 w-4" />
            <span>Vision</span>
          </div>
        </button>
        <button
          onClick={() => setActiveSection('faqs')}
          className={`px-4 py-2 font-medium transition-colors ${
            activeSection === 'faqs' ? 'text-primary border-b-2 border-primary' : 'text-text-light hover:text-text-primary'
          }`}
        >
          <div className="flex items-center space-x-2">
            <SafeIcon icon={FiHelpCircle} className="h-4 w-4" />
            <span>FAQs</span>
          </div>
        </button>
      </div>

      {activeSection === 'updates' && <CampaignUpdatesManager />}
      {activeSection === 'vision' && <CampaignVisionManager />}
      {activeSection === 'faqs' && <CampaignFaqsManager />}
    </div>
  );
};

export default AdminCapitalCampaign;
