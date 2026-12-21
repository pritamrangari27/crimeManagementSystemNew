import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Spinner } from 'react-bootstrap';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Sidebar from '../components/Sidebar';
import MailModal from '../components/MailModal';
import ShareLocationModal from '../components/ShareLocationModal';
import SOSAlertBanner from '../components/SOSAlertBanner';
import { firsAPI, advancedAPI } from '../api/client';
import useFIRRealtime from '../utils/useFIRRealtime';
import '../styles/dashboard.css';

const WORKFLOW_STAGES = [
  'FIR Filed',
  'Under Review',
  'Investigation',
  'Charge Sheet Filed',
  'Court Proceedings',
  'Closed',
];

const PoliceDashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [realtimeFIRs, setRealtimeFIRs] = useState([]);
  const [updatingFirId, setUpdatingFirId] = useState(null);
  const [showMailModal, setShowMailModal] = useState(false);
  const [showGpsModal, setShowGpsModal] = useState(false);
  const user = JSON.parse(sessionStorage.getItem('authUser'));
  const stationId = user?.station_id;

  // Callback for real-time FIR inserts
  const handleNewFIR = useCallback((newFir) => {
    // Update stats
    setStats((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        total_firs: prev.total_firs + 1,
        sent_firs: newFir.status === 'Sent' ? prev.sent_firs + 1 : prev.sent_firs,
        approved_firs: newFir.status === 'Approved' ? prev.approved_firs + 1 : prev.approved_firs,
        rejected_firs: newFir.status === 'Rejected' ? prev.rejected_firs + 1 : prev.rejected_firs,
      };
    });

    // Add to live feed (keep latest 10)
    setRealtimeFIRs((prev) => [newFir, ...prev].slice(0, 10));

    // Show toast notification
    toast.info(
      <div>
        <strong>New FIR Received</strong>
        <div style={{ fontSize: '0.82rem', marginTop: 2 }}>
          {newFir.crime_type || 'Unknown'} — filed by {newFir.complainant_name || newFir.name || 'Unknown'}
        </div>
      </div>,
      {
        position: 'top-right',
        autoClose: 6000,
        icon: '🚨',
      }
    );
  }, []);

  // Subscribe to real-time FIR inserts for this station
  useFIRRealtime({ stationId, onNewFIR: handleNewFIR });

  useEffect(() => {
    const fetchStats = async () => {
      try {
        setLoading(true);
        let response;
        
        // Police officers see only their assigned FIRs
        if (user?.role === 'Police') {
          response = await firsAPI.getMyAssigned();
        } else {
          // Admin sees all FIRs for the station
          response = await firsAPI.getByStation(stationId);
        }
        
        const data = response.data;
        if (data.status === 'success' && Array.isArray(data.data)) {
          const firs = data.data;
          setStats({
            total_firs: firs.length,
            sent_firs: firs.filter(f => f.status === 'Sent').length,
            approved_firs: firs.filter(f => f.status === 'Approved').length,
            rejected_firs: firs.filter(f => f.status === 'Rejected').length
          });
          // Seed live feed with recent FIRs
          setRealtimeFIRs(firs.slice(0, 10));
        }
      } catch (error) {
        console.error('Error fetching FIR stats:', error);
        setStats({ total_firs: 0, sent_firs: 0, approved_firs: 0, rejected_firs: 0 });
      } finally {
        setLoading(false);
      }
    };
    if (stationId || user?.role === 'Police') fetchStats();
  }, [stationId]);

  const handleStageChange = async (firId, newStage) => {
    setUpdatingFirId(firId);
    try {
      await advancedAPI.setWorkflowStage(firId, newStage);
      setRealtimeFIRs((prev) =>
        prev.map((f) => (f.id === firId ? { ...f, workflow_stage: newStage } : f))
      );
      toast.success(`Updated FIR-${String(firId).padStart(4, '0')} stage to "${newStage}"`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update workflow stage');
    } finally {
      setUpdatingFirId(null);
    }
  };

  const statCards = [
    { label: 'New FIRs',  value: stats?.sent_firs ?? 0,     icon: 'fas fa-file-alt',     color: '#D97706', bg: 'rgba(217,119,6,0.12)', pulse: true },
    { label: 'Approved',  value: stats?.approved_firs ?? 0,  icon: 'fas fa-check-circle',  color: '#059669', bg: 'rgba(5,150,105,0.12)' },
    { label: 'Rejected',  value: stats?.rejected_firs ?? 0,  icon: 'fas fa-times-circle',  color: '#DC2626', bg: 'rgba(220,38,38,0.12)',  pulse: (stats?.rejected_firs ?? 0) > 0 },
    { label: 'Total FIRs', value: stats?.total_firs ?? 0,    icon: 'fas fa-chart-bar',     color: '#1D4ED8', bg: 'rgba(29,78,216,0.12)' },
  ];

  const infoRows = [
    { label: 'Station ID', value: stationId,            icon: 'fas fa-building',  color: '#06b6d4' },
    { label: 'Officer',    value: user?.username,        icon: 'fas fa-user',      color: '#10b981' },
    { label: 'Email',      value: user?.email || 'N/A',  icon: 'fas fa-envelope',  color: '#8b5cf6' },
    { label: 'Phone',      value: user?.phone || 'N/A',  icon: 'fas fa-phone',     color: '#f59e0b' },
  ];

  return (
    <>
      <Sidebar />
      <div className="with-sidebar">
        <div className="dashboard-container">

          {/* ── Header ── */}
          <div className="dash-header">
            <div>
              <h2><i className="fas fa-shield-alt me-2" style={{ color: '#10b981' }}></i>Police Dashboard</h2>
              <p>Welcome back, {user?.username || 'Officer'}!</p>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'nowrap', alignItems: 'center', justifyContent: 'flex-end' }}>
              <button className="mgmt-btn-back" style={{ fontSize: '0.85rem' }}
                onClick={() => setShowGpsModal(true)} title="Update Location & Live GPS">
                <i className="fas fa-map-marker-alt me-1" style={{ color: '#1D4ED8' }}></i> Location
              </button>
              <button className="mgmt-btn-back" style={{ fontSize: '0.85rem' }}
                onClick={() => setShowMailModal(true)}>
                <i className="fas fa-envelope me-1"></i> Mail
              </button>
              <button className="mgmt-btn-primary" style={{ fontSize: '0.85rem' }}
                onClick={() => navigate('/police/profile')}>
                <i className="fas fa-user me-1"></i> My Profile
              </button>
            </div>
          </div>

          {/* ── Live SOS Emergency Alerts ── */}
          <SOSAlertBanner />

          {/* ── Stat cards (4-col bento) ── */}
          <div className="bento-grid cols-4 stagger-enter" style={{ marginBottom: 'var(--grid-gap)' }}>
            {statCards.map((s, i) => (
              <div key={i} className="bento-card" style={{ padding: 'var(--card-pad-sm)' }}>
                <div className="d-flex justify-content-between align-items-center">
                  <div>
                    <div className="bento-stat-label">
                      {s.pulse && <span className="pulse-dot" style={{ background: s.color, color: s.color }}></span>}
                      {s.label}
                    </div>
                    <div className="bento-stat-value" style={{ color: s.color }}>{s.value || 0}</div>
                  </div>
                  <div className="bento-stat-icon" style={{ background: s.bg, color: s.color }}>
                    <i className={s.icon}></i>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* ── Main 2-Column Layout (Assigned FIRs Workflow | Quick Actions + Station Info) ── */}
          <div className="pd-main-grid">
            {/* Left Column: Assigned FIRs & Workflow Stage Updater */}
            <div className="bento-card pd-firs-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="pd-card-head" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span>
                  <i className="fas fa-tasks me-2" style={{ color: '#1D4ED8' }}></i>Assigned FIRs — Workflow Stage
                  <span className="pulse-dot" style={{ background: '#22c55e', marginLeft: 8, display: 'inline-block', width: 8, height: 8, borderRadius: '50%' }}></span>
                </span>
                <span style={{ fontSize: '0.72rem', color: '#64748B', fontWeight: 500 }}>Syncs with Admin Workflow</span>
              </div>
              <div style={{ padding: '6px 16px', maxHeight: 410, overflowY: 'auto' }}>
                {loading ? (
                  <div className="cm-inline-loader" style={{ padding: '32px 12px' }}>
                    <Spinner animation="border" role="status" aria-label="Loading assigned FIRs" />
                    <span>Loading assigned FIRs...</span>
                  </div>
                ) : realtimeFIRs.length === 0 ? (
                  <div style={{ textAlign: 'center', color: '#64748B', fontSize: '0.84rem', padding: '40px 0' }}>
                    <i className="fas fa-clock me-2"></i>No FIRs assigned yet.
                  </div>
                ) : (
                  realtimeFIRs.map((fir, idx) => (
                    <div key={fir.id || idx}
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10,
                        padding: '10px 0', borderBottom: idx < realtimeFIRs.length - 1 ? '1px solid #E2E8F0' : 'none',
                      }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 180 }}>
                        <div style={{
                          width: 34, height: 34, borderRadius: '8px',
                          background: 'rgba(29,78,216,0.10)', color: '#1D4ED8',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.84rem', flexShrink: 0
                        }}>
                          <i className="fas fa-file-alt"></i>
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {fir.fir_number || `FIR-${String(fir.id).padStart(4, '0')}`} · {fir.crime_type || 'Unknown Crime'}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: '#475569' }}>
                            {fir.complainant_name || fir.name || 'Unknown'} {fir.created_at ? `• ${new Date(fir.created_at).toLocaleDateString()}` : ''}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <span style={{
                          background: fir.status === 'Approved' ? '#DCFCE7' : fir.status === 'Rejected' ? '#FEE2E2' : '#E0F2FE',
                          color: fir.status === 'Approved' ? '#166534' : fir.status === 'Rejected' ? '#991B1B' : '#075985',
                          borderRadius: 20, padding: '3px 10px', fontSize: '0.72rem', fontWeight: 700
                        }}>
                          {fir.status || 'Sent'}
                        </span>
                        <select
                          aria-label={`Workflow stage for ${fir.fir_number || fir.id}`}
                          value={fir.workflow_stage || 'FIR Filed'}
                          disabled={updatingFirId === fir.id}
                          onChange={(e) => handleStageChange(fir.id, e.target.value)}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '8px',
                            border: '1.5px solid #CBD5E1',
                            background: '#F8FAFC',
                            color: '#0F172A',
                            fontSize: '0.78rem',
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                        >
                          {WORKFLOW_STAGES.map((stage) => (
                            <option key={stage} value={stage}>{stage}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Right Column: Compact Quick Actions (2x2) + Station Info */}
            <div className="pd-side-col">
              <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="pd-card-head">
                  <span><i className="fas fa-bolt me-2" style={{ color: '#D97706' }}></i>Quick Actions</span>
                </div>
                <div className="pd-actions-grid">
                  <button type="button" className="pd-tile" onClick={() => navigate('/police/firs/sent')}>
                    <i className="fas fa-file-import" style={{ color: '#D97706' }}></i>
                    <span>New FIRs {stats?.sent_firs > 0 ? `(${stats.sent_firs})` : ''}</span>
                  </button>
                  <button type="button" className="pd-tile" onClick={() => navigate('/police/firs/approved')}>
                    <i className="fas fa-check-square" style={{ color: '#059669' }}></i>
                    <span>Approved FIRs</span>
                  </button>
                  <button type="button" className="pd-tile" onClick={() => navigate('/police/criminals')}>
                    <i className="fas fa-user-secret" style={{ color: '#DC2626' }}></i>
                    <span>Criminal Records</span>
                  </button>
                  <button type="button" className="pd-tile" onClick={() => navigate('/police/workflow')}>
                    <i className="fas fa-project-diagram" style={{ color: '#1D4ED8' }}></i>
                    <span>Case Workflow</span>
                  </button>
                </div>
              </div>

              <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="pd-card-head">
                  <span><i className="fas fa-info-circle me-2" style={{ color: '#0284C7' }}></i>Station Information</span>
                </div>
                <div style={{ padding: '6px 14px' }}>
                  {infoRows.map((r, i) => (
                    <div key={i} className="info-row">
                      <i className={r.icon} style={{ color: r.color, width: 16, textAlign: 'center', fontSize: '0.78rem' }}></i>
                      <span className="info-label">{r.label}</span>
                      <span className="info-value">{r.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          <style>{`
            .pd-main-grid {
              display: grid;
              grid-template-columns: 1.35fr 1fr;
              gap: 14px;
              align-items: stretch;
            }
            .pd-firs-card {
              height: 100%;
            }
            .pd-side-col {
              display: flex;
              flex-direction: column;
              gap: 14px;
            }
            .pd-card-head {
              padding: 11px 16px;
              font-weight: 700;
              font-size: 0.84rem;
              border-bottom: 1.5px solid #CBD5E1;
              color: #0F172A;
              background: #F8FAFC;
              display: flex;
              align-items: center;
              justify-content: space-between;
            }
            .pd-actions-grid {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 8px;
              padding: 12px 14px;
            }
            .pd-tile {
              display: flex;
              align-items: center;
              gap: 8px;
              padding: 10px 12px;
              background: #F8FAFC;
              border: 1.5px solid #E2E8F0;
              border-radius: 9px;
              font-size: 0.8rem;
              font-weight: 600;
              color: #0F172A;
              cursor: pointer;
              width: 100% !important;
              text-align: left;
              transition: all 0.15s ease;
            }
            .pd-tile:hover {
              background: #EFF6FF;
              border-color: #93C5FD;
            }
            @media (max-width: 992px) {
              .pd-main-grid {
                grid-template-columns: 1fr;
              }
            }
          `}</style>

        </div>
        <MailModal show={showMailModal} onHide={() => setShowMailModal(false)} />
        <ShareLocationModal show={showGpsModal} onHide={() => setShowGpsModal(false)} user={user} />
        <ToastContainer />
      </div>
    </>
  );
};

export default PoliceDashboard;
