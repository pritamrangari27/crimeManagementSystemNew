import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { dashboardAPI, firsAPI } from '../api/client';
import Sidebar from '../components/Sidebar';
import MailModal from '../components/MailModal';
import ShareLocationModal from '../components/ShareLocationModal';
import AnalyticsModal from '../components/AnalyticsModal';
import SOSAlertBanner from '../components/SOSAlertBanner';
import '../styles/dashboard.css';

const AdminDashboard = () => {
  const navigate = useNavigate();
  const user = JSON.parse(sessionStorage.getItem('authUser'));
  const [stats, setStats] = useState({
    totalPolice: 0,
    totalCriminals: 0,
    totalStations: 0,
    totalFIRs: 0,
    pendingFIRs: 0,
    approvedFIRs: 0,
    rejectedFIRs: 0
  });
  const [loading, setLoading] = useState(true);
  const [showActivitiesModal, setShowActivitiesModal] = useState(false);
  const [showMailModal, setShowMailModal] = useState(false);
  const [showGpsModal, setShowGpsModal] = useState(false);
  const [showAnalyticsModal, setShowAnalyticsModal] = useState(false);
  const [activities, setActivities] = useState([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [recentFIRs, setRecentFIRs] = useState([]);
  const [activityIndex, setActivityIndex] = useState(0);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, firsRes] = await Promise.all([
          dashboardAPI.getStats(),
          firsAPI.search('')
        ]);
        if (statsRes.data.status === 'success') setStats(statsRes.data.data);
        if (firsRes.data.status === 'success' && Array.isArray(firsRes.data.data)) {
          const sorted = firsRes.data.data.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
          setRecentFIRs(sorted.slice(0, 6));
        }
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      }
      setLoading(false);
    };
    fetchData();
  }, []);

  const handleShowRecentActivities = async () => {
    setShowActivitiesModal(true);
    setActivityIndex(0);
    setActivitiesLoading(true);
    try {
      const response = await dashboardAPI.getActivity(10, '');
      if (response.data.status === 'success') {
        setActivities(response.data.activities || response.data.data || []);
      }
    } catch (error) {
      console.error('Error fetching activities:', error);
      setActivities([]);
    } finally {
      setActivitiesLoading(false);
    }
  };

  const handlePreviousActivity = () => {
    setActivityIndex(prev => Math.max(0, prev - 1));
  };

  const handleNextActivity = () => {
    setActivityIndex(prev => Math.min(activities.length - 1, prev + 1));
  };

  if (loading) {
    return (
      <>
        <Sidebar />
        <div className="with-sidebar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
          <div style={{ textAlign: 'center' }}>
            <div className="page-loader"><div className="spinner"></div></div>
            <p style={{ color: '#64748b', marginTop: '8px', fontSize: '0.85rem' }}>Loading dashboard...</p>
          </div>
        </div>
      </>
    );
  }

  const statCards = [
    { label: 'Police Officers', value: stats.totalPolice, icon: 'fas fa-users-cog', color: '#10b981', bg: 'rgba(16,185,129,0.10)', route: '/admin/police' },
    { label: 'Criminals',       value: stats.totalCriminals, icon: 'fas fa-user-secret', color: '#ef4444', bg: 'rgba(239,68,68,0.10)', route: '/admin/criminals' },
    { label: 'Stations',        value: stats.totalStations,  icon: 'fas fa-building',    color: '#06b6d4', bg: 'rgba(6,182,212,0.10)', route: '/admin/stations' },
    { label: 'Total FIRs',      value: stats.totalFIRs,      icon: 'fas fa-file-alt',    color: '#f59e0b', bg: 'rgba(245,158,11,0.10)', route: '/admin/firs' },
  ];




  const statusColor = (s) => s === 'Approved' ? '#10b981' : s === 'Rejected' ? '#ef4444' : '#06b6d4';
  const statusBg = (s) => s === 'Approved' ? 'rgba(16,185,129,0.12)' : s === 'Rejected' ? 'rgba(239,68,68,0.12)' : 'rgba(6,182,212,0.12)';

  return (
    <>
      <Sidebar />
      <div className="with-sidebar">
        <div className="dashboard-container ad-page">
          <div style={{ width: '100%' }}>

            {/* ── Header ── */}
            <div className="dash-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div>
                <h2>
                  <i className="fas fa-chart-line me-2" style={{ color: '#1D4ED8' }}></i>Admin Dashboard
                </h2>
                <p>
                  Welcome back, <strong>{user?.username || 'Admin'}</strong>! Here's your system overview.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'nowrap', alignItems: 'center', justifyContent: 'flex-end', flexShrink: 0, position: 'relative', zIndex: 5 }}>
                <button type="button" className="mgmt-btn-back" style={{ fontSize: '0.82rem', padding: '7px 12px', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '6px' }} onClick={() => setShowGpsModal(true)} title="Update Location & Live GPS">
                  <i className="fas fa-map-marker-alt" style={{ color: '#1D4ED8' }}></i> Location
                </button>
                <button type="button" className="mgmt-btn-back" style={{ fontSize: '0.82rem', padding: '7px 12px', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '6px' }} onClick={() => setShowMailModal(true)}>
                  <i className="fas fa-envelope" style={{ color: '#1D4ED8' }}></i> Mail
                </button>
                <button type="button" className="mgmt-btn-back" style={{ fontSize: '0.82rem', padding: '7px 12px', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '6px' }} onClick={handleShowRecentActivities}>
                  <i className="fas fa-history"></i> Activity
                </button>
                <button type="button" className="mgmt-btn-back" style={{ fontSize: '0.82rem', padding: '7px 12px', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '6px' }} onClick={() => setShowAnalyticsModal(true)}>
                  <i className="fas fa-chart-pie"></i> Analytics
                </button>
                <button type="button" className="mgmt-btn-primary" style={{ fontSize: '0.82rem', padding: '7px 12px', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '6px' }} onClick={() => navigate('/admin/export')}>
                  <i className="fas fa-download"></i> Export
                </button>
              </div>
            </div>

            {/* ── Live SOS Emergency Alerts ── */}
            <SOSAlertBanner />

            {/* ── Primary stat cards (4-col bento) ── */}
            <div className="bento-grid cols-4 stagger-enter" style={{ marginBottom: '16px' }}>
              {statCards.map((s, i) => (
                <div key={i} className="bento-card" style={{ padding: 'var(--card-pad-sm)', cursor: 'pointer', borderTop: `3px solid ${s.color}` }}
                  onClick={() => navigate(s.route)}>
                  <div className="d-flex justify-content-between align-items-center">
                    <div>
                      <div className="bento-stat-label">{s.label}</div>
                      <div className="bento-stat-value" style={{ color: s.color }}>{s.value || 0}</div>
                    </div>
                    <div className="bento-stat-icon" style={{ background: s.bg, color: s.color }}>
                      <i className={s.icon}></i>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* ── Main 2-Column Content (Recent FIRs + Operations Summary) ── */}
            <div className="ad-main-grid">
              <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="ad-card-head">
                  <span><i className="fas fa-file-alt me-2" style={{ color: '#1D4ED8' }}></i>Recent FIRs</span>
                  <button type="button" onClick={() => navigate('/admin/firs')} className="ad-view-all">
                    View All <i className="fas fa-arrow-right ms-1"></i>
                  </button>
                </div>
                <div style={{ padding: '4px 0' }}>
                  {recentFIRs.length > 0 ? recentFIRs.map((fir, idx) => (
                    <div key={fir.id || idx}
                      onClick={() => navigate('/admin/firs')}
                      style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 16px', borderBottom: idx < recentFIRs.length - 1 ? '1px solid #E2E8F0' : 'none', transition: 'background 0.2s ease', cursor: 'pointer' }}
                      onMouseEnter={e => e.currentTarget.style.background = '#EFF6FF'}
                      onMouseLeave={e => e.currentTarget.style.background = '#FFFFFF'}>
                      <div style={{ width: 34, height: 34, borderRadius: '8px', background: statusBg(fir.status), color: statusColor(fir.status), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.82rem', flexShrink: 0 }}>
                        <i className="fas fa-file-alt"></i>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.86rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: '#0F172A' }}>
                          {fir.fir_number || `FIR-${String(fir.id).padStart(4, '0')}`}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: '#475569' }}>
                          {fir.crime_type} {fir.created_at ? `• ${new Date(fir.created_at).toLocaleDateString()}` : ''}
                        </div>
                      </div>
                      <span style={{ background: statusBg(fir.status), color: statusColor(fir.status), borderRadius: 20, padding: '4px 10px', fontSize: '0.72rem', fontWeight: 700, flexShrink: 0 }}>
                        {fir.status}
                      </span>
                    </div>
                  )) : (
                    <div style={{ textAlign: 'center', color: '#64748B', fontSize: '0.85rem', padding: '32px 0' }}>
                      <i className="fas fa-inbox me-2" style={{ opacity: 0.6 }}></i>No recent FIRs
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: FIR Status Breakdown & Quick Operations */}
              <div className="ad-side-col">
                <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
                  <div className="ad-card-head">
                    <span><i className="fas fa-tasks me-2" style={{ color: '#059669' }}></i>FIR Status Breakdown</span>
                  </div>
                  <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div className="ad-status-row">
                      <span><span className="ad-dot" style={{ background: '#10B981' }} />Approved Cases</span>
                      <strong style={{ color: '#059669' }}>{stats.approvedFIRs || 0}</strong>
                    </div>
                    <div className="ad-status-row">
                      <span><span className="ad-dot" style={{ background: '#0284C7' }} />Pending Review (Sent)</span>
                      <strong style={{ color: '#0284C7' }}>{stats.sentFIRs || 0}</strong>
                    </div>
                    <div className="ad-status-row">
                      <span><span className="ad-dot" style={{ background: '#EF4444' }} />Rejected Cases</span>
                      <strong style={{ color: '#DC2626' }}>{stats.rejectedFIRs || 0}</strong>
                    </div>
                  </div>
                </div>

                <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
                  <div className="ad-card-head">
                    <span><i className="fas fa-compass me-2" style={{ color: '#D97706' }}></i>Quick Navigation</span>
                  </div>
                  <div style={{ padding: '12px 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button type="button" className="ad-quick-tile" onClick={() => navigate('/admin/hotspot-map')}>
                      <i className="fas fa-map-marked-alt" style={{ color: '#1D4ED8' }}></i>
                      <span>Hotspot Map</span>
                    </button>
                    <button type="button" className="ad-quick-tile" onClick={() => navigate('/admin/workflow')}>
                      <i className="fas fa-project-diagram" style={{ color: '#7C3AED' }}></i>
                      <span>Case Workflow</span>
                    </button>
                    <button type="button" className="ad-quick-tile" onClick={() => navigate('/admin/criminals')}>
                      <i className="fas fa-user-secret" style={{ color: '#DC2626' }}></i>
                      <span>Criminals</span>
                    </button>
                    <button type="button" className="ad-quick-tile" onClick={() => navigate('/admin/stations')}>
                      <i className="fas fa-building" style={{ color: '#059669' }}></i>
                      <span>Stations</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <style>{`
              .ad-header-actions {
                display: flex;
                gap: 8px;
                flex-wrap: wrap;
                align-items: center;
              }
              .ad-page .ad-btn {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                width: auto !important;
                padding: 8px 14px;
                border-radius: 8px;
                font-size: 0.84rem;
                font-weight: 600;
                text-transform: none !important;
                cursor: pointer;
                border: 1.5px solid transparent;
                transition: all 0.2s ease;
              }
              .ad-page .ad-btn-ghost {
                background: #F8FAFC;
                color: #1E293B;
                border-color: #CBD5E1;
              }
              .ad-page .ad-btn-ghost:hover {
                background: #EFF6FF;
                border-color: #93C5FD;
                color: #1D4ED8;
              }
              .ad-page .ad-btn-primary {
                background: #1D4ED8;
                color: #FFFFFF;
              }
              .ad-page .ad-btn-primary:hover {
                background: #1E40AF;
              }
              .ad-main-grid {
                display: grid;
                grid-template-columns: 1.6fr 1fr;
                gap: 16px;
                align-items: start;
              }
              .ad-side-col {
                display: flex;
                flex-direction: column;
                gap: 16px;
              }
              .ad-card-head {
                padding: 12px 16px;
                font-weight: 700;
                font-size: 0.86rem;
                border-bottom: 1.5px solid #CBD5E1;
                color: #0F172A;
                background: #F8FAFC;
                display: flex;
                align-items: center;
                justify-content: space-between;
              }
              .ad-view-all {
                background: none;
                border: none;
                color: #1D4ED8;
                font-weight: 700;
                font-size: 0.78rem;
                cursor: pointer;
                padding: 0;
                width: auto !important;
              }
              .ad-status-row {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 9px 12px;
                background: #F8FAFC;
                border: 1px solid #E2E8F0;
                border-radius: 8px;
                font-size: 0.84rem;
                color: #334155;
                font-weight: 600;
              }
              .ad-dot {
                display: inline-block;
                width: 8px;
                height: 8px;
                border-radius: 50%;
                margin-right: 8px;
              }
              .ad-quick-tile {
                display: flex;
                flex-direction: column;
                align-items: flex-start;
                gap: 6px;
                padding: 12px;
                background: #F8FAFC;
                border: 1.5px solid #E2E8F0;
                border-radius: 10px;
                font-size: 0.82rem;
                font-weight: 600;
                color: #0F172A;
                cursor: pointer;
                width: 100%;
                text-align: left;
                transition: all 0.2s ease;
              }
              .ad-quick-tile:hover {
                background: #EFF6FF;
                border-color: #93C5FD;
              }
              @media (max-width: 992px) {
                .ad-main-grid {
                  grid-template-columns: 1fr;
                }
              }
            `}</style>

          </div>

          {/* ── Recent Activities Modal ── */}
          {showActivitiesModal && (
            <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1050, animation: 'fadeIn 0.25s ease-out' }}>
              <div style={{ background: '#ffffff', borderRadius: '16px', width: '92%', maxWidth: '500px', maxHeight: '70vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)', animation: 'scaleIn 0.35s cubic-bezier(0.34, 1.56, 0.64, 1)', transform: 'translateZ(0)' }}>
                {/* Header */}
                <div style={{ background: 'linear-gradient(135deg, #0ea5e9 0%, #06b6d4 50%, #0891b2 100%)', padding: '12px 18px', borderBottom: 'none', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flex: 'none', animation: 'slideInDown 0.35s ease-out', position: 'relative', overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.1), transparent)', animation: 'shimmer 2s infinite' }}></div>
                  <h5 style={{ color: 'white', fontSize: '1rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '8px', position: 'relative', zIndex: 1 }}>
                    <i className="fas fa-history" style={{ fontSize: '1.1rem' }}></i>Recent Activities
                  </h5>
                  <button onClick={() => setShowActivitiesModal(false)} style={{ background: 'rgba(255,255,255,0.2)', border: 'none', color: 'white', fontSize: '1.3rem', cursor: 'pointer', padding: '2px 6px', borderRadius: '6px', transition: 'all 0.2s ease', position: 'relative', zIndex: 1 }} onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.3)'} onMouseLeave={e => e.currentTarget.style.background = 'rgba(255,255,255,0.2)'}>
                    ✕
                  </button>
                </div>
                
                {/* Body */}
                <div style={{ padding: '14px', background: '#ffffff', maxHeight: 'calc(70vh - 70px)', overflowY: 'hidden', flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                  {activitiesLoading ? (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '30px 20px', gap: '12px' }}>
                      <div style={{ width: '24px', height: '24px', border: '3px solid #06b6d4', borderTop: '3px solid transparent', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }}></div>
                      <span style={{ color: '#64748b', fontWeight: 500, fontSize: '0.9rem' }}>Loading...</span>
                    </div>
                  ) : activities && activities.length > 0 ? (
                    <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                      {/* Left Arrow */}
                      <button
                        onClick={handlePreviousActivity}
                        disabled={activityIndex === 0}
                        style={{
                          background: activityIndex === 0 ? '#f1f5f9' : 'linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)',
                          border: 'none',
                          borderRadius: '50%',
                          width: '36px',
                          height: '36px',
                          cursor: activityIndex === 0 ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: activityIndex === 0 ? '#cbd5e1' : 'white',
                          fontSize: '1rem',
                          transition: 'all 0.3s ease',
                          boxShadow: activityIndex === 0 ? 'none' : '0 6px 16px rgba(6,182,212,0.4)',
                          flexShrink: 0,
                          animation: 'slideInLeft 0.4s ease-out',
                          fontWeight: 600
                        }}
                        title="Previous Activity"
                      >
                        <i className="fas fa-chevron-left"></i>
                      </button>

                      {/* Activity Card */}
                      <div style={{ flex: 1, minHeight: '160px' }}>
                        {activities[activityIndex] && (
                          <div style={{
                            background: '#ffffff',
                            border: '1.5px solid #e0e7ff',
                            borderRadius: '12px',
                            padding: '14px',
                            boxShadow: '0 4px 16px rgba(6,182,212,0.08)',
                            transition: 'all 0.3s ease',
                            animation: 'slideInUp 0.4s ease-out',
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            background: 'linear-gradient(135deg, #ffffff 0%, #f0f9ff 100%)'
                          }}>
                            {/* Header */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px', paddingBottom: '10px', borderBottom: '1.5px solid #e0e7ff' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0 }}>
                                {activities[activityIndex].icon ? (
                                  <i className={`${activities[activityIndex].icon}`} style={{ fontSize: '1.1rem', color: '#0ea5e9', flexShrink: 0 }}></i>
                                ) : (
                                  <i className="fas fa-circle-check" style={{ fontSize: '1.1rem', color: '#10b981', flexShrink: 0 }}></i>
                                )}
                                <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                  {activities[activityIndex].action}
                                </span>
                              </div>
                              <span style={{ fontSize: '0.7rem', background: 'linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)', color: 'white', padding: '3px 8px', borderRadius: '12px', fontWeight: 600, flexShrink: 0, animation: 'pulse 2s ease-in-out infinite' }}>
                                {activityIndex + 1}/{activities.length}
                              </span>
                            </div>

                            {/* User */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
                              <i className="fas fa-user-circle" style={{ color: '#0891b2', fontSize: '0.95rem' }}></i>
                              <span style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 600 }}>
                                {activities[activityIndex].user ? activities[activityIndex].user : 'System'}
                              </span>
                            </div>

                            {/* Description */}
                            <div style={{
                              fontSize: '0.8rem',
                              color: '#64748b',
                              marginBottom: '10px',
                              flex: 1,
                              lineHeight: '1.5',
                              background: 'rgba(6,182,212,0.05)',
                              padding: '10px',
                              borderRadius: '8px',
                              overflow: 'hidden'
                            }}>
                              {activities[activityIndex].description || 'No description'}
                            </div>

                            {/* Date & Time */}
                            <div style={{
                              fontSize: '0.75rem',
                              color: '#64748b',
                              fontWeight: 500,
                              padding: '8px 10px',
                              background: 'linear-gradient(135deg, #f0f9ff 0%, rgba(6,182,212,0.05) 100%)',
                              borderRadius: '8px',
                              marginTop: 'auto',
                              display: 'grid',
                              gridTemplateColumns: '1fr 1fr',
                              gap: '10px'
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <i className="fas fa-calendar-alt" style={{ color: '#0ea5e9', fontSize: '0.8rem' }}></i>
                                <span>{
                                  activities[activityIndex].timestamp 
                                    ? new Date(activities[activityIndex].timestamp).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
                                    : activities[activityIndex].created_at 
                                    ? new Date(activities[activityIndex].created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
                                    : new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
                                }</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <i className="fas fa-clock" style={{ color: '#06b6d4', fontSize: '0.8rem' }}></i>
                                <span>{
                                  activities[activityIndex].timestamp 
                                    ? new Date(activities[activityIndex].timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                                    : activities[activityIndex].created_at 
                                    ? new Date(activities[activityIndex].created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                                    : new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
                                }</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Right Arrow */}
                      <button
                        onClick={handleNextActivity}
                        disabled={activityIndex === activities.length - 1}
                        style={{
                          background: activityIndex === activities.length - 1 ? '#f1f5f9' : 'linear-gradient(135deg, #0ea5e9 0%, #06b6d4 100%)',
                          border: 'none',
                          borderRadius: '50%',
                          width: '36px',
                          height: '36px',
                          cursor: activityIndex === activities.length - 1 ? 'not-allowed' : 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: activityIndex === activities.length - 1 ? '#cbd5e1' : 'white',
                          fontSize: '1rem',
                          transition: 'all 0.3s ease',
                          boxShadow: activityIndex === activities.length - 1 ? 'none' : '0 6px 16px rgba(6,182,212,0.4)',
                          flexShrink: 0,
                          animation: 'slideInRight 0.4s ease-out',
                          fontWeight: 600
                        }}
                        title="Next Activity"
                      >
                        <i className="fas fa-chevron-right"></i>
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '40px 20px', color: '#94a3b8', fontSize: '0.9rem', width: '100%' }}>
                      <i className="fas fa-inbox" style={{ fontSize: '2.5rem', opacity: 0.2, marginBottom: '8px' }}></i>
                      No activities yet
                    </div>
                  )}
                </div>
                
                {/* Footer */}
                <div style={{ background: 'linear-gradient(135deg, #f0f9ff 0%, #f8fafc 100%)', borderTop: '1px solid #e0e7ff', padding: '10px 18px', display: 'flex', justifyContent: 'flex-end', gap: '8px', animation: 'slideInUp 0.3s ease-out 0.05s backwards' }}>
                  <button className="mgmt-btn-back" onClick={() => setShowActivitiesModal(false)} style={{ borderRadius: '8px', fontWeight: 600, padding: '6px 16px', fontSize: '0.85rem' }}>
                    <i className="fas fa-times me-1"></i>Close
                  </button>
                </div>
              </div>
            </div>
          )}

          <MailModal show={showMailModal} onHide={() => setShowMailModal(false)} />

          <ShareLocationModal show={showGpsModal} onHide={() => setShowGpsModal(false)} user={user} />

          <AnalyticsModal show={showAnalyticsModal} onHide={() => setShowAnalyticsModal(false)} />
        </div>
      </div>
    </>
  );
};

export default AdminDashboard;
