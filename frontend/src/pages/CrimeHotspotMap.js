import React, { useEffect, useState, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Container, Button, Spinner, Alert, Card, Badge, Form, Row, Col } from 'react-bootstrap';
import { MapContainer, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import 'leaflet.markercluster/dist/MarkerCluster.Default.css';
import 'leaflet.markercluster';
import 'leaflet.heat';
import Sidebar from '../components/Sidebar';
import { dashboardAPI } from '../api/client';
import '../styles/dashboard.css';

// Fix default marker icon issue with webpack/CRA
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// Color-coded icons per crime type
const crimeIcons = {};
const getIcon = (crimeType) => {
  if (crimeIcons[crimeType]) return crimeIcons[crimeType];

  const colors = {
    'Theft': '#e74c3c', 'Robbery': '#c0392b', 'Assault': '#e67e22',
    'Murder': '#8e44ad', 'Fraud': '#2980b9', 'Cybercrime': '#16a085',
    'Drug Offense': '#d35400', 'Kidnapping': '#c0392b', 'Burglary': '#7f8c8d',
  };
  const color = colors[crimeType] || '#667eea';

  crimeIcons[crimeType] = L.divIcon({
    className: 'custom-marker',
    html: `<div style="
      background:${color}; width:28px; height:28px; border-radius:50%;
      border:3px solid #fff; box-shadow:0 2px 6px rgba(0,0,0,0.35);
      display:flex; align-items:center; justify-content:center;
    "><i class="fas fa-exclamation" style="color:#fff;font-size:12px"></i></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -16],
  });
  return crimeIcons[crimeType];
};

const formatMonthLabel = (ym) => {
  if (!ym || ym === 'ALL') return 'All Time';
  const [y, m] = ym.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${names[Number(m) - 1] || m} ${y}`;
};

const getPointMonth = (p) => {
  const raw = p.crime_date || p.created_at;
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// Heatmap layer component
const HeatmapLayer = ({ points, visible }) => {
  const map = useMap();
  const heatRef = useRef(null);

  useEffect(() => {
    if (!visible) {
      if (heatRef.current) {
        map.removeLayer(heatRef.current);
        heatRef.current = null;
      }
      return;
    }

    if (points.length === 0) return;

    const heatData = points
      .map(p => [Number(p.latitude), Number(p.longitude), 0.9])
      .filter(([lat, lng]) => Number.isFinite(lat) && Number.isFinite(lng));
    if (heatData.length === 0) return;

    if (heatRef.current) map.removeLayer(heatRef.current);
    heatRef.current = L.heatLayer(heatData, {
      radius: 34,
      blur: 18,
      minOpacity: 0.45,
      maxZoom: 12,
      max: 0.8,
      gradient: {
        0.15: '#3b82f6',
        0.35: '#22c55e',
        0.55: '#eab308',
        0.75: '#f97316',
        0.95: '#ef4444'
      }
    }).addTo(map);

    return () => {
      if (heatRef.current) map.removeLayer(heatRef.current);
    };
  }, [map, points, visible]);

  return null;
};

// Marker cluster component
const MarkerClusterGroup = ({ points, visible }) => {
  const map = useMap();
  const clusterRef = useRef(null);

  useEffect(() => {
    if (!visible) {
      if (clusterRef.current) {
        map.removeLayer(clusterRef.current);
        clusterRef.current = null;
      }
      return;
    }

    if (points.length === 0) return;

    if (clusterRef.current) map.removeLayer(clusterRef.current);

    const cluster = L.markerClusterGroup({
      chunkedLoading: true,
      maxClusterRadius: 50,
      spiderfyOnMaxZoom: true,
      showCoverageOnHover: false,
      iconCreateFunction: (c) => {
        const count = c.getChildCount();
        let size = 'small', radius = 30;
        if (count > 50) { size = 'large'; radius = 50; }
        else if (count > 10) { size = 'medium'; radius = 40; }
        return L.divIcon({
          html: `<div style="
            background:${size === 'large' ? '#e74c3c' : size === 'medium' ? '#e67e22' : '#667eea'};
            width:${radius}px; height:${radius}px; border-radius:50%;
            display:flex; align-items:center; justify-content:center;
            color:#fff; font-weight:700; font-size:${radius > 40 ? 14 : 12}px;
            border:3px solid #fff; box-shadow:0 2px 8px rgba(0,0,0,0.3);
          ">${count}</div>`,
          className: 'marker-cluster-custom',
          iconSize: L.point(radius, radius),
        });
      }
    });

    points.forEach(p => {
      const marker = L.marker([p.latitude, p.longitude], { icon: getIcon(p.crime_type) });
      const statusColor = p.status === 'Approved' ? '#10b981' : p.status === 'Rejected' ? '#ef4444' : '#f59e0b';
      marker.bindPopup(`
        <div style="min-width:200px;font-family:system-ui,-apple-system,sans-serif">
          <h6 style="margin:0 0 6px;font-size:14px;color:#1a202c;font-weight:700">
            ${p.crime_type || 'Unknown'}
          </h6>
          <p style="margin:0 0 4px;font-size:12px;color:#555">
            <strong>Name:</strong> ${p.name || 'N/A'}
          </p>
          <p style="margin:0 0 4px;font-size:12px;color:#555">
            <strong>Location:</strong> ${p.location || 'N/A'}
          </p>
          <p style="margin:0 0 4px;font-size:12px;color:#555">
            <strong>Source:</strong> ${p.source === 'fir' ? 'FIR' : 'Criminal Record'}
          </p>
          <p style="margin:0 0 4px;font-size:12px">
            <strong>Status:</strong>
            <span style="background:${statusColor};color:#fff;padding:1px 8px;border-radius:10px;font-size:11px;margin-left:4px">
              ${p.status || 'N/A'}
            </span>
          </p>
          <p style="margin:0;font-size:11px;color:#999">
            ${p.created_at ? new Date(p.created_at).toLocaleDateString() : ''}
          </p>
        </div>
      `);
      cluster.addLayer(marker);
    });

    map.addLayer(cluster);
    clusterRef.current = cluster;

    return () => {
      if (clusterRef.current) map.removeLayer(clusterRef.current);
    };
  }, [map, points, visible]);

  return null;
};

// Auto-fit bounds when data loads
const FitBounds = ({ points }) => {
  const map = useMap();
  useEffect(() => {
    if (points.length === 0) return;
    const bounds = L.latLngBounds(points.map(p => [p.latitude, p.longitude]));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
  }, [map, points]);
  return null;
};

const CrimeHotspotMap = () => {
  const navigate = useNavigate();
  const role = sessionStorage.getItem('userRole');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [crimeLocations, setCrimeLocations] = useState([]);
  const [viewMode, setViewMode] = useState('cluster'); // 'cluster' | 'heatmap' | 'both'
  const [filterType, setFilterType] = useState('');

  // Timeline replay state
  const [isPlaying, setIsPlaying] = useState(false);
  const [timelineIdx, setTimelineIdx] = useState(-1); // -1 = All Time (not filtering by month)
  const [replayMode, setReplayMode] = useState('cumulative'); // 'cumulative' | 'monthly'
  const [replaySpeed, setReplaySpeed] = useState(1); // 0.5 | 1 | 2

  useEffect(() => {
    if (role !== 'Admin') {
      navigate('/login');
      return;
    }

    const fetchLocations = async () => {
      try {
        setLoading(true);
        const res = await dashboardAPI.getCrimeLocations();
        if (res.data.status === 'success') {
          setCrimeLocations(res.data.data || []);
        }
        setError('');
      } catch (err) {
        console.error('Fetch crime locations error:', err);
        setError('Failed to load crime location data.');
      } finally {
        setLoading(false);
      }
    };

    fetchLocations();
  }, [role, navigate]);

  if (role !== 'Admin') return null;

  const crimeTypes = useMemo(
    () => [...new Set(crimeLocations.map(c => c.crime_type).filter(Boolean))].sort(),
    [crimeLocations]
  );

  const monthBuckets = useMemo(() => {
    const set = new Set();
    crimeLocations.forEach(c => {
      const m = getPointMonth(c);
      if (m) set.add(m);
    });
    return [...set].sort();
  }, [crimeLocations]);

  // Auto-advance timeline while playing
  useEffect(() => {
    if (!isPlaying || monthBuckets.length === 0) return;
    const delayMs = replaySpeed === 2 ? 450 : replaySpeed === 0.5 ? 1400 : 850;
    const timer = setInterval(() => {
      setTimelineIdx(prev => {
        if (prev < 0) return 0;
        if (prev >= monthBuckets.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, delayMs);
    return () => clearInterval(timer);
  }, [isPlaying, monthBuckets.length, replaySpeed]);

  const activeMonth = timelineIdx >= 0 && timelineIdx < monthBuckets.length ? monthBuckets[timelineIdx] : null;

  const filteredLocations = useMemo(() => {
    return crimeLocations.filter(c => {
      if (filterType && c.crime_type !== filterType) return false;
      if (activeMonth) {
        const pm = getPointMonth(c);
        if (!pm) return false;
        if (replayMode === 'monthly') return pm === activeMonth;
        return pm <= activeMonth;
      }
      return true;
    });
  }, [crimeLocations, filterType, activeMonth, replayMode]);

  const handleTogglePlay = () => {
    if (monthBuckets.length === 0) return;
    if (!isPlaying) {
      if (timelineIdx < 0 || timelineIdx >= monthBuckets.length - 1) {
        setTimelineIdx(0);
      }
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  };

  const handleResetReplay = () => {
    setIsPlaying(false);
    setTimelineIdx(-1);
  };

  const totalCrimes = filteredLocations.length;
  const firCount = filteredLocations.filter(c => c.source === 'fir').length;
  const criminalCount = filteredLocations.filter(c => c.source === 'criminal').length;

  // Default center: India
  const defaultCenter = [20.5937, 78.9629];
  const defaultZoom = 5;

  const statCards = [
    { label: 'Mapped Crimes', value: totalCrimes, color: '#DC2626', icon: 'fas fa-map-pin', bg: 'rgba(220,38,38,0.10)' },
    { label: 'From FIRs', value: firCount, color: '#1D4ED8', icon: 'fas fa-file-alt', bg: 'rgba(29,78,216,0.10)' },
    { label: 'Crime Records', value: criminalCount, color: '#059669', icon: 'fas fa-user-secret', bg: 'rgba(5,150,105,0.10)' },
    { label: 'Crime Types', value: crimeTypes.length, color: '#D97706', icon: 'fas fa-layer-group', bg: 'rgba(217,119,6,0.10)' },
  ];

  return (
    <>
      <Sidebar />
      <div className="with-sidebar">
        <Container fluid className="dashboard-container">
          {/* Header */}
          <div className="dash-header">
            <div>
              <h2>
                <i className="fas fa-map-marked-alt me-2" style={{ color: '#1D4ED8' }}></i>
                Crime Hotspot Map
              </h2>
              <p>Interactive geospatial distribution of FIRs and criminal records.</p>
            </div>
            <button type="button" className="mgmt-btn-back" onClick={() => navigate(-1)}>
              <i className="fas fa-arrow-left me-1"></i>Back
            </button>
          </div>

          {error && <Alert variant="danger" className="mb-3" style={{ borderRadius: '10px' }}>{error}</Alert>}

          {/* Compact 4-Column KPI Strip */}
          <div className="bento-grid cols-4" style={{ marginBottom: '16px' }}>
            {statCards.map((s, i) => (
              <div key={i} className="bento-card" style={{ padding: 'var(--card-pad-sm)', borderTop: `3px solid ${s.color}` }}>
                <div className="d-flex justify-content-between align-items-center">
                  <div>
                    <div className="bento-stat-label">{s.label}</div>
                    <div className="bento-stat-value" style={{ color: s.color }}>{s.value}</div>
                  </div>
                  <div className="bento-stat-icon" style={{ background: s.bg, color: s.color }}>
                    <i className={s.icon}></i>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Full-Width Map Card with Integrated Toolbar */}
          <div className="bento-card chm-map-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="chm-toolbar">
              <div className="chm-toolbar-title">
                <i className="fas fa-globe-asia me-2" style={{ color: '#1D4ED8' }}></i>
                Live Incident Map
                <span className="chm-marker-pill">
                  <i className="fas fa-map-marker-alt me-1"></i>{filteredLocations.length} markers
                </span>
              </div>

              <div className="chm-controls">
                <div className="chm-control-item">
                  <label htmlFor="chm-view">Map View</label>
                  <Form.Select
                    id="chm-view"
                    size="sm"
                    value={viewMode}
                    onChange={(e) => setViewMode(e.target.value)}
                  >
                    <option value="cluster">Cluster</option>
                    <option value="heatmap">Heatmap</option>
                    <option value="both">Both</option>
                  </Form.Select>
                </div>

                <div className="chm-control-item">
                  <label htmlFor="chm-filter">Filter Crime</label>
                  <Form.Select
                    id="chm-filter"
                    size="sm"
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value)}
                  >
                    <option value="">All ({crimeLocations.length})</option>
                    {crimeTypes.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </Form.Select>
                </div>
              </div>
            </div>

            {/* Animated Crime Timeline Replay Bar */}
            {!loading && monthBuckets.length > 0 && (
              <div className="chm-replay-bar">
                <div className="chm-replay-actions">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className={`chm-replay-btn ${isPlaying ? 'is-playing' : ''}`}
                    title={isPlaying ? 'Pause Replay' : 'Play Month-by-Month Replay'}
                  >
                    <i className={`fas ${isPlaying ? 'fa-pause' : 'fa-play'}`}></i>
                    <span>{isPlaying ? 'Pause' : 'Play Replay'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetReplay}
                    className="chm-replay-reset"
                    title="Reset to All Time"
                    disabled={timelineIdx < 0 && !isPlaying}
                  >
                    <i className="fas fa-redo-alt"></i>
                  </button>
                </div>

                <div className="chm-replay-slider-wrap">
                  <span className="chm-replay-edge">{formatMonthLabel(monthBuckets[0])}</span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, monthBuckets.length - 1)}
                    value={timelineIdx < 0 ? monthBuckets.length - 1 : timelineIdx}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setTimelineIdx(Number(e.target.value));
                    }}
                    className="chm-replay-slider"
                    aria-label="Crime timeline month slider"
                  />
                  <span className="chm-replay-edge">{formatMonthLabel(monthBuckets[monthBuckets.length - 1])}</span>
                </div>

                <div className="chm-replay-meta">
                  <span className={`chm-replay-date-pill ${isPlaying ? 'is-live' : ''}`}>
                    {isPlaying && <span className="chm-live-dot"></span>}
                    {activeMonth ? formatMonthLabel(activeMonth) : 'All Time'}
                  </span>
                  <Form.Select
                    size="sm"
                    value={replayMode}
                    onChange={(e) => setReplayMode(e.target.value)}
                    className="chm-replay-select"
                    title="Replay Mode"
                  >
                    <option value="cumulative">Cumulative</option>
                    <option value="monthly">Single Month</option>
                  </Form.Select>
                  <Form.Select
                    size="sm"
                    value={replaySpeed}
                    onChange={(e) => setReplaySpeed(Number(e.target.value))}
                    className="chm-replay-select"
                    title="Playback Speed"
                  >
                    <option value={0.5}>0.5x</option>
                    <option value={1}>1x</option>
                    <option value={2}>2x</option>
                  </Form.Select>
                </div>
              </div>
            )}

            {loading ? (
              <div className="cm-inline-loader" style={{ minHeight: 380 }}>
                <Spinner animation="border" role="status" aria-label="Loading map" />
                <span>Loading crime hotspot data...</span>
              </div>
            ) : filteredLocations.length === 0 ? (
              <div className="text-center py-5 px-3">
                <i className="fas fa-map-marked-alt" style={{ fontSize: '3rem', opacity: 0.15 }}></i>
                <p className="text-muted mt-3 mb-0">
                  No geo-tagged crime data found. Add latitude and longitude when filing FIRs or adding criminal records to see them on the map.
                </p>
              </div>
            ) : (
              <div className="chm-map-wrap">
                <MapContainer
                  center={defaultCenter}
                  zoom={defaultZoom}
                  style={{ height: '100%', width: '100%' }}
                  scrollWheelZoom={true}
                  dragging={true}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                    url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                  />
                  {timelineIdx < 0 && <FitBounds points={filteredLocations} />}
                  <MarkerClusterGroup
                    points={filteredLocations}
                    visible={viewMode === 'cluster' || viewMode === 'both'}
                  />
                  <HeatmapLayer
                    points={filteredLocations}
                    visible={viewMode === 'heatmap' || viewMode === 'both'}
                  />
                </MapContainer>
              </div>
            )}
          </div>

          <style>{`
            .chm-toolbar {
              display: flex;
              align-items: center;
              justify-content: space-between;
              flex-wrap: wrap;
              gap: 12px;
              padding: 12px 16px;
              background: #F8FAFC;
              border-bottom: 1.5px solid #CBD5E1;
            }
            .chm-toolbar-title {
              display: flex;
              align-items: center;
              gap: 8px;
              font-weight: 700;
              font-size: 0.9rem;
              color: #0F172A;
            }
            .chm-marker-pill {
              display: inline-flex;
              align-items: center;
              padding: 3px 10px;
              border-radius: 999px;
              background: #EFF6FF;
              border: 1px solid #BFDBFE;
              color: #1D4ED8;
              font-size: 0.74rem;
              font-weight: 700;
            }
            .chm-controls {
              display: flex;
              align-items: center;
              gap: 12px;
              flex-wrap: wrap;
            }
            .chm-control-item {
              display: flex;
              align-items: center;
              gap: 8px;
            }
            .chm-control-item label {
              font-size: 0.76rem;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.04em;
              color: #475569;
              margin: 0;
              white-space: nowrap;
            }
            .chm-control-item .form-select {
              min-width: 145px;
              border-radius: 8px;
              border: 1.5px solid #CBD5E1;
              font-size: 0.82rem;
              font-weight: 600;
              color: #0F172A;
              background-color: #FFFFFF;
            }
            .chm-replay-bar {
              display: flex;
              align-items: center;
              gap: 12px;
              flex-wrap: wrap;
              padding: 8px 16px;
              background: #0F172A;
              color: #F8FAFC;
              border-bottom: 1.5px solid #1E293B;
            }
            .chm-replay-actions {
              display: inline-flex;
              align-items: center;
              gap: 6px;
            }
            .chm-replay-btn {
              display: inline-flex;
              align-items: center;
              gap: 6px;
              padding: 5px 12px;
              border-radius: 7px;
              border: none;
              background: #1D4ED8;
              color: #FFFFFF;
              font-size: 0.78rem;
              font-weight: 700;
              cursor: pointer;
              white-space: nowrap;
            }
            .chm-replay-btn.is-playing {
              background: #DC2626;
            }
            .chm-replay-reset {
              width: 30px;
              height: 30px;
              border-radius: 7px;
              border: 1px solid #334155;
              background: #1E293B;
              color: #CBD5E1;
              display: inline-flex;
              align-items: center;
              justify-content: center;
              cursor: pointer;
              font-size: 0.75rem;
            }
            .chm-replay-reset:disabled {
              opacity: 0.4;
              cursor: not-allowed;
            }
            .chm-replay-slider-wrap {
              flex: 1;
              min-width: 180px;
              display: flex;
              align-items: center;
              gap: 8px;
            }
            .chm-replay-edge {
              font-size: 0.7rem;
              font-weight: 600;
              color: #94A3B8;
              white-space: nowrap;
            }
            .chm-replay-slider {
              flex: 1;
              accent-color: #3B82F6;
              cursor: pointer;
              height: 5px;
            }
            .chm-replay-meta {
              display: inline-flex;
              align-items: center;
              gap: 8px;
              flex-wrap: wrap;
            }
            .chm-replay-date-pill {
              display: inline-flex;
              align-items: center;
              gap: 6px;
              padding: 3px 10px;
              border-radius: 999px;
              background: #1E293B;
              border: 1px solid #334155;
              color: #93C5FD;
              font-size: 0.74rem;
              font-weight: 700;
              white-space: nowrap;
            }
            .chm-replay-date-pill.is-live {
              border-color: #EF4444;
              color: #FCA5A5;
            }
            .chm-live-dot {
              width: 7px;
              height: 7px;
              border-radius: 50%;
              background: #EF4444;
              animation: chmPulseDot 1s ease-in-out infinite;
            }
            @keyframes chmPulseDot {
              0%, 100% { opacity: 1; transform: scale(1); }
              50% { opacity: 0.35; transform: scale(0.8); }
            }
            .chm-replay-select {
              width: auto !important;
              min-width: 96px;
              background-color: #1E293B !important;
              color: #F8FAFC !important;
              border: 1px solid #334155 !important;
              border-radius: 7px !important;
              font-size: 0.74rem !important;
              font-weight: 600 !important;
              padding: 3px 24px 3px 8px !important;
            }
            .chm-map-wrap {
              height: clamp(280px, calc(100vh - 355px), 520px);
              width: 100%;
            }
            @media (max-width: 640px) {
              .chm-controls {
                width: 100%;
              }
              .chm-control-item {
                flex: 1;
                flex-direction: column;
                align-items: stretch;
                gap: 4px;
              }
              .chm-map-wrap {
                height: 360px;
              }
            }
          `}</style>
        </Container>
      </div>
    </>
  );
};

export default CrimeHotspotMap;
