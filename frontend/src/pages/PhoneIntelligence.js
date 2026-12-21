import React, { useEffect, useState } from 'react';
import { Container, Alert, Spinner } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import Sidebar from '../components/Sidebar';
import { advancedAPI } from '../api/client';
import '../styles/dashboard.css';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

const FitMapBounds = ({ points }) => {
  const map = useMap();
  useEffect(() => {
    if (points.length > 0) {
      const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
    }
  }, [points, map]);
  return null;
};

const PhoneIntelligence = () => {
  const navigate = useNavigate();
  const [phone, setPhone] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState(null);

  useEffect(() => {
    const loadSuggestions = async () => {
      try {
        const res = await advancedAPI.getPhoneSuggestions();
        if (res.data?.status === 'success' && Array.isArray(res.data.data)) {
          setSuggestions(res.data.data);
        }
      } catch (e) {
        // Silent
      }
    };
    loadSuggestions();
  }, []);

  const runLookup = async (value) => {
    const trimmed = (value || '').trim();
    if (!trimmed) {
      setError('Enter a phone number to look up.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await advancedAPI.lookupPhone(trimmed);
      if (res.data?.status === 'success') {
        setData(res.data.data);
      } else {
        setData(null);
        setError(res.data?.message || 'Lookup failed');
      }
    } catch (err) {
      setData(null);
      setError(err.response?.data?.message || 'Error looking up phone number');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runLookup(phone);
  };

  const firs = data?.firs || [];
  const criminals = data?.criminals || [];
  const users = data?.users || [];
  const checkins = data?.checkins || [];
  const geoPoints = data?.geoPoints || [];

  return (
    <>
      <Sidebar />
      <div className="with-sidebar">
        <Container fluid className="dashboard-container pi-page">
          <div className="dash-header">
            <div>
              <h2>
                <i className="fas fa-phone-alt me-2" style={{ color: '#1D4ED8' }}></i>
                Phone Number Intelligence
              </h2>
              <p>Cross-reference any mobile number across FIRs, criminal records, accounts, and geo-tagged locations.</p>
            </div>
            <button type="button" className="mgmt-btn-back" onClick={() => navigate(-1)}>
              <i className="fas fa-arrow-left me-1"></i>Back
            </button>
          </div>

          <div className="bento-card" style={{ padding: '14px 16px' }}>
            <form onSubmit={handleSubmit} className="pi-form">
              <div className="pi-input-wrap">
                <i className="fas fa-phone pi-input-icon"></i>
                <input
                  type="text"
                  className="pi-input"
                  placeholder="Enter mobile number (e.g. 9876501001 or last 4+ digits)..."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <button type="submit" className="mgmt-btn-primary" disabled={loading}>
                {loading ? <><Spinner animation="border" size="sm" className="me-1" />Searching...</> : <><i className="fas fa-search me-1"></i>Trace Number</>}
              </button>
            </form>

            {suggestions.length > 0 && (
              <div className="pi-chips">
                <span className="pi-chips-label">Recent Numbers:</span>
                {suggestions.slice(0, 7).map((s) => (
                  <button
                    key={s.phone}
                    type="button"
                    className={`pi-chip ${phone === s.phone ? 'is-active' : ''}`}
                    onClick={() => {
                      setPhone(s.phone);
                      runLookup(s.phone);
                    }}
                  >
                    {s.phone} <span>({s.cnt})</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && <Alert variant="danger" dismissible onClose={() => setError('')} className="mb-0">{error}</Alert>}

          {loading ? (
            <div className="bento-card cm-inline-loader" style={{ minHeight: 280 }}>
              <Spinner animation="border" role="status" />
              <span>Scanning FIRs, criminal records, and accounts...</span>
            </div>
          ) : data ? (
            <>
              {data.isRepeatOffender && (
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                  padding: '8px 14px', borderRadius: 8,
                  background: data.riskLevel === 'Critical' ? '#FEF2F2' : '#FFF7ED',
                  border: `1.5px solid ${data.riskLevel === 'Critical' ? '#FCA5A5' : '#FDBA74'}`,
                  color: data.riskLevel === 'Critical' ? '#B91C1C' : '#C2410C',
                  fontSize: '0.82rem', fontWeight: 700,
                }}>
                  <span>
                    <i className="fas fa-exclamation-triangle me-2"></i>
                    Watchlist Alert: {data.riskLevel} · Repeat Offender Number ({firs.length + criminals.length} linked cases)
                  </span>
                  <span style={{
                    padding: '2px 9px', borderRadius: 999, fontSize: '0.7rem',
                    background: data.riskLevel === 'Critical' ? '#DC2626' : '#EA580C', color: '#FFFFFF',
                  }}>
                    {data.riskLevel.toUpperCase()}
                  </span>
                </div>
              )}
              <div className="bento-grid cols-4">
                <div className="bento-card" style={{ padding: 'var(--card-pad-sm)', borderTop: '3px solid #059669' }}>
                  <div className="bento-stat-label">User Account</div>
                  <div className="bento-stat-value" style={{ color: '#059669', fontSize: users[0] ? '1.15rem' : undefined }}>
                    {users[0] ? users[0].username : 'None'}
                  </div>
                </div>
                <div className="bento-card" style={{ padding: 'var(--card-pad-sm)', borderTop: '3px solid #1D4ED8' }}>
                  <div className="bento-stat-label">Linked FIRs</div>
                  <div className="bento-stat-value" style={{ color: '#1D4ED8' }}>{firs.length}</div>
                </div>
                <div className="bento-card" style={{ padding: 'var(--card-pad-sm)', borderTop: '3px solid #0284C7' }}>
                  <div className="bento-stat-label">Live GPS Pins</div>
                  <div className="bento-stat-value" style={{ color: '#0284C7' }}>{checkins.length}</div>
                </div>
                <div className="bento-card" style={{ padding: 'var(--card-pad-sm)', borderTop: '3px solid #D97706' }}>
                  <div className="bento-stat-label">Number Location</div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: checkins[0] ? '#059669' : '#0F172A', marginTop: 4, lineHeight: 1.3 }}>
                    <i className={`fas ${checkins[0] ? 'fa-satellite-dish' : 'fa-map-marker-alt'} me-1`} style={{ color: checkins[0] ? '#059669' : '#D97706' }}></i>
                    {checkins[0]
                      ? (checkins[0].note || `${Number(checkins[0].latitude).toFixed(4)}, ${Number(checkins[0].longitude).toFixed(4)}`)
                      : (users[0]?.address || firs[0]?.location || 'No location recorded')}
                  </div>
                </div>
              </div>

              <div className="pi-main-grid">
                {/* Left: User Details + Linked FIRs */}
                <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
                  <div className="pi-card-head">
                    <span><i className="fas fa-user-check me-2" style={{ color: '#1D4ED8' }}></i>User Details &amp; Linked FIRs</span>
                    <span className="pi-pill">{users.length + firs.length + checkins.length} total</span>
                  </div>
                  <div className="pi-list">
                    {firs.length === 0 && users.length === 0 && checkins.length === 0 ? (
                      <div className="text-center py-4" style={{ color: '#64748B', fontSize: '0.85rem' }}>
                        No user or FIRs matched "{data.query}".
                      </div>
                    ) : (
                      <>
                        {users.map((u) => (
                          <div key={`user-${u.id}`} className="pi-row" style={{ borderLeft: '3px solid #1D4ED8', background: '#EFF6FF' }}>
                            <span className="pi-tag pi-tag-user">{u.role}</span>
                            <div className="pi-row-info">
                              <strong>{u.username} ({u.email})</strong>
                              <span>Phone: {u.phone}{u.address ? ` · Area: ${u.address}` : ''}{u.badge_number ? ` · Badge: ${u.badge_number}` : ''}</span>
                            </div>
                          </div>
                        ))}
                        {checkins.map((lc) => (
                          <div key={`gps-${lc.id}`} className="pi-row" style={{ borderLeft: '3px solid #059669', background: '#F0FDF4' }}>
                            <span className="pi-tag" style={{ background: '#DCFCE7', color: '#059669' }}>GPS</span>
                            <div className="pi-row-info">
                              <strong>{lc.username} ({lc.role}) · Live Location</strong>
                              <span>{lc.note || `${Number(lc.latitude).toFixed(4)}, ${Number(lc.longitude).toFixed(4)}`} · {new Date(lc.created_at).toLocaleString()}</span>
                            </div>
                          </div>
                        ))}
                        {firs.map((f) => (
                          <div key={`fir-${f.id}`} className="pi-row">
                            <span className="pi-tag pi-tag-fir">FIR</span>
                            <div className="pi-row-info">
                              <strong>{f.fir_number || `FIR-${String(f.id).padStart(4, '0')}`} · {f.crime_type}</strong>
                              <span>Accused: {f.accused || '—'} · {f.location || f.station_name || 'N/A'}</span>
                            </div>
                            <span className="pi-status">{f.workflow_stage || f.status}</span>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>

                {/* Right: Geo-Tagged Locations Map */}
                <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
                  <div className="pi-card-head">
                    <span><i className="fas fa-map-marker-alt me-2" style={{ color: '#DC2626' }}></i>Linked Incident Locations</span>
                    <span className="pi-pill">{geoPoints.length} pins</span>
                  </div>
                  {geoPoints.length === 0 ? (
                    <div className="text-center py-5 px-3" style={{ color: '#64748B', fontSize: '0.84rem' }}>
                      No geo-coordinates recorded on the matched cases.
                    </div>
                  ) : (
                    <div style={{ height: 320, width: '100%' }}>
                      <MapContainer center={[geoPoints[0].lat, geoPoints[0].lng]} zoom={11} style={{ height: '100%', width: '100%' }}>
                        <TileLayer
                          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                        />
                        <FitMapBounds points={geoPoints} />
                        {geoPoints.map((pt) => (
                          <Marker key={pt.uid} position={[pt.lat, pt.lng]}>
                            <Popup>
                              <strong>{pt.title}</strong>
                              <div style={{ fontSize: '0.8rem' }}>{pt.subtitle}</div>
                            </Popup>
                          </Marker>
                        ))}
                      </MapContainer>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="bento-card text-center py-5 px-3" style={{ background: '#FFFFFF' }}>
              <div style={{
                width: 52, height: 52, borderRadius: 14, margin: '0 auto 12px',
                background: '#EFF6FF', color: '#1D4ED8',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.35rem'
              }}>
                <i className="fas fa-phone-alt"></i>
              </div>
              <h5 style={{ fontWeight: 700, color: '#0F172A', marginBottom: 6 }}>Ready to Trace a Mobile Number</h5>
              <p style={{ color: '#64748B', fontSize: '0.88rem', maxWidth: 480, margin: '0 auto' }}>
                Enter a 10-digit mobile number or last 4+ digits above, or click any recent number chip to cross-reference linked FIRs, criminal records, accounts, and geo-tagged locations.
              </p>
            </div>
          )}

          <style>{`
            .pi-form { display: flex; gap: 10px; align-items: center; }
            .pi-input-wrap { position: relative; flex: 1; }
            .pi-input-icon { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: #64748B; }
            .pi-input { width: 100%; padding: 9px 12px 9px 36px; border: 1.5px solid #CBD5E1; border-radius: 8px; background: #F8FAFC; font-size: 0.88rem; outline: none; }
            .pi-input:focus { background: #FFFFFF; border-color: #1D4ED8; }
            .pi-chips { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 10px; }
            .pi-chips-label { font-size: 0.74rem; font-weight: 700; color: #64748B; text-transform: uppercase; margin-right: 4px; }
            .pi-chip { padding: 4px 10px; border-radius: 999px; border: 1px solid #CBD5E1; background: #F8FAFC; color: #334155; font-size: 0.76rem; font-weight: 600; cursor: pointer; width: auto !important; }
            .pi-chip.is-active, .pi-chip:hover { background: #EFF6FF; border-color: #1D4ED8; color: #1D4ED8; }
            .pi-main-grid { display: grid; grid-template-columns: 1.25fr 1fr; gap: 14px; align-items: start; }
            .pi-card-head { padding: 11px 16px; background: #F8FAFC; border-bottom: 1.5px solid #CBD5E1; display: flex; justify-content: space-between; align-items: center; font-weight: 700; font-size: 0.85rem; color: #0F172A; }
            .pi-pill { padding: 2px 10px; border-radius: 999px; background: #EFF6FF; color: #1D4ED8; font-size: 0.74rem; font-weight: 700; }
            .pi-list { max-height: 320px; overflow-y: auto; padding: 8px 14px; display: flex; flex-direction: column; gap: 8px; }
            .pi-row { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border: 1px solid #E2E8F0; border-radius: 8px; background: #FFFFFF; }
            .pi-tag { padding: 3px 8px; border-radius: 6px; font-size: 0.68rem; font-weight: 800; text-transform: uppercase; flex-shrink: 0; }
            .pi-tag-fir { background: #EFF6FF; color: #1D4ED8; }
            .pi-tag-crim { background: #FEF2F2; color: #DC2626; }
            .pi-tag-user { background: #ECFDF5; color: #059669; }
            .pi-row-info { flex: 1; min-width: 0; display: flex; flex-direction: column; }
            .pi-row-info strong { font-size: 0.82rem; color: #0F172A; }
            .pi-row-info span { font-size: 0.74rem; color: #64748B; }
            .pi-status { font-size: 0.72rem; font-weight: 700; color: #475569; background: #F1F5F9; padding: 3px 8px; border-radius: 999px; flex-shrink: 0; }
            @media (max-width: 992px) { .pi-main-grid { grid-template-columns: 1fr; } }
            @media (max-width: 600px) { .pi-form { flex-direction: column; align-items: stretch; } }
          `}</style>
        </Container>
      </div>
    </>
  );
};

export default PhoneIntelligence;
