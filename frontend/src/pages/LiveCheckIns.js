import React, { useEffect, useState } from 'react';
import { Container, Alert, Spinner } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Sidebar from '../components/Sidebar';
import { advancedAPI } from '../api/client';
import { getUserRole } from '../utils/authService';
import '../styles/dashboard.css';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const FitCheckInBounds = ({ items }) => {
  const map = useMap();
  useEffect(() => {
    if (items.length > 0) {
      const bounds = L.latLngBounds(items.map((c) => [Number(c.latitude), Number(c.longitude)]));
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    }
  }, [items, map]);
  return null;
};

const LiveCheckIns = () => {
  const navigate = useNavigate();
  const role = getUserRole();
  const canViewAll = role === 'Admin' || role === 'Police';

  const [checkIns, setCheckIns] = useState([]);
  const [loading, setLoading] = useState(canViewAll);
  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState('');
  const [myLastCheckIn, setMyLastCheckIn] = useState(null);
  const [error, setError] = useState('');

  const fetchCheckIns = async () => {
    if (!canViewAll) return;
    setLoading(true);
    try {
      const res = await advancedAPI.getCheckIns();
      if (res.data?.status === 'success') {
        setCheckIns(res.data.data || []);
      }
    } catch (err) {
      setError('Failed to load live check-ins');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCheckIns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleShareLocation = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setSharing(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const payload = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
            note: note.trim() || (role === 'Police' ? 'Patrol Duty Check-In' : 'Verified Location Check-In'),
          };
          const res = await advancedAPI.submitCheckIn(payload);
          if (res.data?.status === 'success') {
            setMyLastCheckIn(res.data.data);
            setNote('');
            toast.success('Live GPS check-in recorded!');
            if (canViewAll) fetchCheckIns();
          }
        } catch (err) {
          setError(err.response?.data?.message || 'Failed to save GPS check-in');
        } finally {
          setSharing(false);
        }
      },
      (geoErr) => {
        setSharing(false);
        setError(geoErr.message || 'Location permission denied. Enable GPS access to check in.');
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const mapItems = checkIns.length > 0 ? checkIns : myLastCheckIn ? [myLastCheckIn] : [];

  return (
    <>
      <Sidebar />
      <div className="with-sidebar">
        <Container fluid className="dashboard-container lc-page">
          <div className="dash-header">
            <div>
              <h2>
                <i className="fas fa-satellite-dish me-2" style={{ color: '#1D4ED8' }}></i>
                Live GPS Location Check-In
              </h2>
              <p>Consent-based real-time GPS check-ins for patrol officers and verified case check-ins.</p>
            </div>
            <button type="button" className="mgmt-btn-back" onClick={() => navigate(-1)}>
              <i className="fas fa-arrow-left me-1"></i>Back
            </button>
          </div>

          {/* Consent Check-In Bar */}
          <div className="bento-card" style={{ padding: '14px 16px' }}>
            <div className="lc-checkin-bar">
              <input
                type="text"
                className="lc-note-input"
                placeholder="Optional status note (e.g., On Patrol - Andheri West, Bail Check-In)..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <button
                type="button"
                className="mgmt-btn-primary"
                onClick={handleShareLocation}
                disabled={sharing}
              >
                {sharing ? (
                  <><Spinner animation="border" size="sm" className="me-1" />Acquiring GPS...</>
                ) : (
                  <><i className="fas fa-crosshairs me-1"></i>Share My Live GPS</>
                )}
              </button>
            </div>
            {myLastCheckIn && (
              <div className="lc-confirmed">
                <i className="fas fa-check-circle me-1"></i>
                Last check-in sent: <strong>{Number(myLastCheckIn.latitude).toFixed(5)}, {Number(myLastCheckIn.longitude).toFixed(5)}</strong>
                {myLastCheckIn.accuracy ? ` (±${myLastCheckIn.accuracy}m)` : ''}
              </div>
            )}
          </div>

          {error && <Alert variant="danger" dismissible onClose={() => setError('')} className="mb-0">{error}</Alert>}

          <div className="lc-main-grid">
            {/* Map */}
            <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="lc-card-head">
                <span><i className="fas fa-map-marked-alt me-2" style={{ color: '#1D4ED8' }}></i>Live Check-In Map</span>
                <span className="lc-pill">{mapItems.length} pins</span>
              </div>
              {loading ? (
                <div className="cm-inline-loader" style={{ minHeight: 320 }}>
                  <Spinner animation="border" role="status" />
                  <span>Loading GPS check-ins...</span>
                </div>
              ) : mapItems.length === 0 ? (
                <div className="text-center py-5 px-3" style={{ color: '#64748B', fontSize: '0.85rem' }}>
                  No live GPS check-ins yet. Click <strong>Share My Live GPS</strong> above to test!
                </div>
              ) : (
                <div style={{ height: 340, width: '100%' }}>
                  <MapContainer center={[Number(mapItems[0].latitude), Number(mapItems[0].longitude)]} zoom={12} style={{ height: '100%', width: '100%' }}>
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />
                    <FitCheckInBounds items={mapItems} />
                    {mapItems.map((c, idx) => (
                      <Marker key={c.id || idx} position={[Number(c.latitude), Number(c.longitude)]}>
                        <Popup>
                          <strong>{c.username} ({c.role})</strong>
                          <div style={{ fontSize: '0.8rem' }}>{c.note || 'Live Check-In'}</div>
                          <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
                            {c.created_at ? new Date(c.created_at).toLocaleString() : ''}
                          </div>
                        </Popup>
                      </Marker>
                    ))}
                  </MapContainer>
                </div>
              )}
            </div>

            {/* Feed */}
            {canViewAll && (
              <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
                <div className="lc-card-head">
                  <span><i className="fas fa-list me-2" style={{ color: '#059669' }}></i>Recent GPS Check-Ins</span>
                  <button type="button" className="lc-refresh" onClick={fetchCheckIns}>Refresh</button>
                </div>
                <div className="lc-feed">
                  {checkIns.length === 0 ? (
                    <div className="text-center py-4" style={{ color: '#64748B', fontSize: '0.84rem' }}>No check-ins recorded yet.</div>
                  ) : (
                    checkIns.map((c) => (
                      <div key={c.id} className="lc-feed-item">
                        <div className="lc-feed-top">
                          <strong>{c.username}</strong>
                          <span className="lc-role-badge">{c.role}</span>
                        </div>
                        <div className="lc-feed-note">{c.note || 'Live GPS Check-In'}</div>
                        <div className="lc-feed-meta">
                          {Number(c.latitude).toFixed(4)}, {Number(c.longitude).toFixed(4)}
                          {c.accuracy ? ` · ±${c.accuracy}m` : ''} · {new Date(c.created_at).toLocaleTimeString()}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <style>{`
            .lc-checkin-bar { display: flex; gap: 10px; align-items: center; }
            .lc-note-input { flex: 1; padding: 9px 12px; border: 1.5px solid #CBD5E1; border-radius: 8px; background: #F8FAFC; font-size: 0.88rem; outline: none; }
            .lc-note-input:focus { background: #FFFFFF; border-color: #1D4ED8; }
            .lc-confirmed { margin-top: 8px; font-size: 0.8rem; color: #059669; font-weight: 600; }
            .lc-main-grid { display: grid; grid-template-columns: 1.4fr 1fr; gap: 14px; align-items: start; }
            .lc-card-head { padding: 11px 16px; background: #F8FAFC; border-bottom: 1.5px solid #CBD5E1; display: flex; justify-content: space-between; align-items: center; font-weight: 700; font-size: 0.85rem; color: #0F172A; }
            .lc-pill { padding: 2px 10px; border-radius: 999px; background: #EFF6FF; color: #1D4ED8; font-size: 0.74rem; font-weight: 700; }
            .lc-refresh { background: none; border: none; color: #1D4ED8; font-size: 0.78rem; font-weight: 700; cursor: pointer; width: auto !important; padding: 0; }
            .lc-feed { max-height: 340px; overflow-y: auto; padding: 10px 14px; display: flex; flex-direction: column; gap: 8px; }
            .lc-feed-item { padding: 9px 11px; border: 1px solid #E2E8F0; border-radius: 8px; background: #FFFFFF; }
            .lc-feed-top { display: flex; justify-content: space-between; align-items: center; font-size: 0.84rem; color: #0F172A; }
            .lc-role-badge { font-size: 0.68rem; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #EFF6FF; color: #1D4ED8; }
            .lc-feed-note { font-size: 0.78rem; color: #334155; margin-top: 2px; }
            .lc-feed-meta { font-size: 0.72rem; color: #64748B; margin-top: 3px; }
            @media (max-width: 992px) { .lc-main-grid { grid-template-columns: 1fr; } }
            @media (max-width: 600px) { .lc-checkin-bar { flex-direction: column; align-items: stretch; } }
          `}</style>
          <ToastContainer position="top-right" autoClose={3000} />
        </Container>
      </div>
    </>
  );
};

export default LiveCheckIns;
