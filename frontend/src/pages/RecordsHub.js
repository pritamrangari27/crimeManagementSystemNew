import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import CriminalsManagement from './CriminalsManagement';
import PoliceManagement from './PoliceManagement';
import StationsManagement from './StationsManagement';
import FIRManagement from './FIRManagement';
import '../styles/dashboard.css';

const TABS = [
  { key: 'criminals', label: 'Criminals', icon: 'fas fa-user-secret' },
  { key: 'police', label: 'Police', icon: 'fas fa-users-cog' },
  { key: 'stations', label: 'Stations', icon: 'fas fa-building' },
  { key: 'firs', label: 'FIRs', icon: 'fas fa-file-alt' },
];

const getInitialTab = (search) => {
  const param = new URLSearchParams(search).get('tab');
  return TABS.some((t) => t.key === param) ? param : 'criminals';
};

const RecordsHub = () => {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(() => getInitialTab(location.search));

  return (
    <>
      <Sidebar />
      <div className="with-sidebar">
        <div
          style={{
            padding: '10px 18px 0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div style={{ display: 'inline-flex', gap: 5, background: '#E2E8F0', padding: 4, borderRadius: 10 }}>
            {TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  style={{
                    border: 'none',
                    borderRadius: 7,
                    padding: '6px 14px',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: isActive ? '#FFFFFF' : 'transparent',
                    color: isActive ? '#1D4ED8' : '#475569',
                    boxShadow: isActive ? '0 1px 4px rgba(15,23,42,0.12)' : 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    transition: 'all 0.15s ease',
                  }}
                >
                  <i className={tab.icon}></i>
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="records-hub-embedded">
          {activeTab === 'criminals' && <CriminalsManagement />}
          {activeTab === 'police' && <PoliceManagement />}
          {activeTab === 'stations' && <StationsManagement />}
          {activeTab === 'firs' && <FIRManagement />}
        </div>

        <style>{`
          .records-hub-embedded .sidebar,
          .records-hub-embedded .hamburger-container,
          .records-hub-embedded .sidebar-overlay {
            display: none !important;
          }
          .records-hub-embedded .with-sidebar {
            margin-left: 0 !important;
            width: 100% !important;
            padding-top: 0 !important;
            min-height: auto !important;
          }
          .records-hub-embedded .mgmt-container {
            padding-top: 8px !important;
          }
        `}</style>
      </div>
    </>
  );
};

export default RecordsHub;
