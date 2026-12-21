import React, { useEffect, useState, useCallback } from 'react';
import { toast } from 'react-toastify';
import { advancedAPI } from '../api/client';
import { getUserRole } from '../utils/authService';

const SOSAlertBanner = () => {
  const isAdmin = getUserRole() === 'Admin';
  const [alerts, setAlerts] = useState([]);
  const [busyId, setBusyId] = useState(null);

  const loadAlerts = useCallback(async () => {
    try {
      const res = await advancedAPI.getSOSAlerts();
      if (res.data?.status === 'success') {
        const active = (res.data.data || []).filter((a) => a.status === 'Active' || a.status === 'Dispatched');
        setAlerts(active);
      }
    } catch {
      // Silent
    }
  }, []);

  useEffect(() => {
    loadAlerts();
    const timer = setInterval(loadAlerts, 12000);
    return () => clearInterval(timer);
  }, [loadAlerts]);

  const handleDispatch = async (alertId, officer) => {
    setBusyId(alertId);
    try {
      const res = await advancedAPI.dispatchSOS(alertId, {
        officer_id: officer.police_id,
        officer_name: officer.name,
      });
      if (res.data?.status === 'success') {
        toast.success(`Dispatched ${officer.name} (${officer.police_id})!`);
        loadAlerts();
      }
    } catch {
      toast.error('Failed to dispatch officer');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (alertId) => {
    setBusyId(alertId);
    try {
      const res = await advancedAPI.resolveSOS(alertId);
      if (res.data?.status === 'success') {
        toast.success('SOS alert marked resolved');
        loadAlerts();
      }
    } catch {
      toast.error('Failed to resolve alert');
    } finally {
      setBusyId(null);
    }
  };

  if (alerts.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 14 }}>
      {alerts.map((a) => (
        <div
          key={a.id}
          className={a.status === 'Active' ? 'sos-flash-banner' : ''}
          style={{
            background: a.status === 'Active' ? '#FEF2F2' : '#EFF6FF',
            border: `2px solid ${a.status === 'Active' ? '#DC2626' : '#1D4ED8'}`,
            borderRadius: 12,
            padding: '12px 16px',
            boxShadow: '0 6px 20px rgba(220, 38, 38, 0.16)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.92rem', color: a.status === 'Active' ? '#B91C1C' : '#1E3A8A' }}>
                <i className={`fas ${a.status === 'Active' ? 'fa-broadcast-tower' : 'fa-shield-alt'} me-2`}></i>
                {a.status === 'Active' ? 'EMERGENCY SOS ALERT' : `DISPATCHED — ${a.dispatched_officer_name}`} · {a.username}
                {a.distance_km != null && <span style={{ marginLeft: 8, fontSize: '0.78rem', fontWeight: 700 }}>({a.distance_km} km)</span>}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#334155', marginTop: 2 }}>
                {a.note} · <strong>Phone:</strong> {a.phone || 'N/A'} · <strong>Station:</strong> {a.nearest_station_name} ·{' '}
                <span>{Number(a.latitude).toFixed(4)}, {Number(a.longitude).toFixed(4)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={busyId === a.id}
              onClick={() => handleResolve(a.id)}
              style={{
                padding: '5px 12px',
                borderRadius: 8,
                border: '1px solid #059669',
                background: '#ECFDF5',
                color: '#047857',
                fontWeight: 700,
                fontSize: '0.76rem',
                cursor: 'pointer',
                width: 'auto',
              }}
            >
              <i className="fas fa-check me-1"></i>Resolve
            </button>
          </div>

          {a.status === 'Active' && Array.isArray(a.nearestOfficers) && a.nearestOfficers.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10, alignItems: 'center' }}>
              {isAdmin ? (
                <>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#7F1D1D' }}>
                    Closest 3 Officers:
                  </span>
                  {a.nearestOfficers.map((o) => (
                    <button
                      key={o.police_id}
                      type="button"
                      disabled={busyId === a.id}
                      onClick={() => handleDispatch(a.id, o)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 8,
                        border: '1px solid #DC2626',
                        background: '#DC2626',
                        color: '#FFFFFF',
                        fontWeight: 700,
                        fontSize: '0.74rem',
                        cursor: 'pointer',
                        width: 'auto',
                      }}
                    >
                      <i className="fas fa-bolt me-1"></i>
                      Dispatch {o.name}{o.distance_km != null ? ` (${o.distance_km} km)` : ''}
                    </button>
                  ))}
                </>
              ) : (
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#991B1B', background: '#FEE2E2', border: '1px solid #FECACA', borderRadius: 6, padding: '3px 8px' }}>
                  <i className="fas fa-clock me-1"></i>Awaiting Admin dispatch · Nearest: {a.nearestOfficers.map((o) => o.name).join(', ')}
                </span>
              )}
            </div>
          )}
        </div>
      ))}

      <style>{`
        .sos-flash-banner {
          animation: sosPulseBorder 1.4s ease-in-out infinite;
        }
        @keyframes sosPulseBorder {
          0%, 100% { box-shadow: 0 0 0 0 rgba(220, 38, 38, 0.35); }
          50% { box-shadow: 0 0 0 6px rgba(220, 38, 38, 0.08); }
        }
      `}</style>
    </div>
  );
};

export default SOSAlertBanner;
