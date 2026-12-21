import React, { useEffect, useState } from 'react';
import { Container, Alert, Spinner } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import { advancedAPI } from '../api/client';
import '../styles/dashboard.css';

const STAGE_COLOR = (stage, status) => {
  const s = (stage || status || '').toLowerCase();
  if (s.includes('closed') || s.includes('approved')) return '#059669';
  if (s.includes('court') || s.includes('charge')) return '#7C3AED';
  if (s.includes('investigation') || s.includes('review')) return '#1D4ED8';
  if (s.includes('rejected')) return '#DC2626';
  return '#D97706';
};

const formatGap = (prevDate, currDate) => {
  if (!prevDate || !currDate || prevDate === 'Unknown' || currDate === 'Unknown') return null;
  const d1 = new Date(prevDate);
  const d2 = new Date(currDate);
  if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return null;
  const diffDays = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return null;
  if (diffDays < 30) return `+${diffDays}d later`;
  const months = Math.round(diffDays / 30);
  if (months < 12) return `+${months} mo${months > 1 ? 's' : ''} later`;
  const years = (diffDays / 365).toFixed(1);
  return `+${years} yrs later`;
};

const SuspectGraph = () => {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [selectedNode, setSelectedNode] = useState(null);

  useEffect(() => {
    const loadSuggestions = async () => {
      try {
        const res = await advancedAPI.getSuspectSuggestions();
        if (res.data?.status === 'success' && Array.isArray(res.data.data)) {
          setSuggestions(res.data.data);
        }
      } catch (e) {
        // Silent fallback
      }
    };
    loadSuggestions();
  }, []);

  const runSearch = async (nameToSearch) => {
    const trimmed = (nameToSearch || '').trim();
    if (!trimmed) {
      setError('Enter a criminal or accused name to inspect their crime graph.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await advancedAPI.getSuspectHistory(trimmed);
      if (res.data?.status === 'success') {
        setResult(res.data.data);
        setSelectedNode(res.data.data.incidents?.[0] || null);
      } else {
        setError(res.data?.message || 'Failed to load suspect history');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error fetching suspect history');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  const incidents = result?.incidents || [];
  const years = Object.entries(result?.byYear || {}).sort((a, b) => a[0].localeCompare(b[0]));
  const crimeTypes = Object.entries(result?.byCrimeType || {}).sort((a, b) => b[1] - a[1]);
  const areasCount = Object.keys(result?.byArea || {}).length;

  // Radial SVG coordinates for up to 12 incident nodes around center
  const graphNodes = incidents.slice(0, 12);
  const cx = 320;
  const cy = 170;
  const radius = 114;

  return (
    <>
      <Sidebar />
      <div className="with-sidebar">
        <Container fluid className="dashboard-container sg-page">
          {/* Header */}
          <div className="dash-header">
            <div>
              <h2>
                <i className="fas fa-project-diagram me-2" style={{ color: '#1D4ED8' }}></i>
                Suspect Crime Graph &amp; Timeline
              </h2>
              <p>Search any criminal or accused name to trace connected FIRs, years, crime types, and locations.</p>
            </div>
            <button type="button" className="mgmt-btn-back" onClick={() => navigate(-1)}>
              <i className="fas fa-arrow-left me-1"></i>Back
            </button>
          </div>

          {/* Search Bar + Quick-Pick Chips */}
          <div className="bento-card sg-search-card">
            <form onSubmit={handleSubmit} className="sg-search-form">
              <div className="sg-input-wrap">
                <i className="fas fa-search sg-search-icon"></i>
                <input
                  type="text"
                  className="sg-search-input"
                  placeholder="Enter criminal or accused name (e.g., Pritam, Ramesh, Vikram...)"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <button type="submit" className="mgmt-btn-primary sg-search-btn" disabled={loading}>
                {loading ? <><Spinner animation="border" size="sm" className="me-1" />Analyzing...</> : <><i className="fas fa-project-diagram me-1"></i>Trace History</>}
              </button>
            </form>

            {suggestions.length > 0 && (
              <div className="sg-chips">
                <span className="sg-chips-label">Quick Lookup:</span>
                {suggestions.slice(0, 8).map((s) => (
                  <button
                    key={s.name}
                    type="button"
                    className={`sg-chip ${query.toLowerCase() === s.name.toLowerCase() ? 'is-active' : ''}`}
                    onClick={() => {
                      setQuery(s.name);
                      runSearch(s.name);
                    }}
                  >
                    {s.name} <span>({s.cnt})</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {error && <Alert variant="danger" dismissible onClose={() => setError('')} className="mb-0">{error}</Alert>}

          {loading ? (
            <div className="bento-card cm-inline-loader" style={{ minHeight: 280 }}>
              <Spinner animation="border" role="status" />
              <span>Building suspect connection graph...</span>
            </div>
          ) : result ? (
            <>
              {result.isRepeatOffender && (
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
                  padding: '6px 12px', borderRadius: 8,
                  background: result.riskLevel === 'Critical' ? '#FEF2F2' : '#FFF7ED',
                  border: `1.5px solid ${result.riskLevel === 'Critical' ? '#FCA5A5' : '#FDBA74'}`,
                  color: result.riskLevel === 'Critical' ? '#B91C1C' : '#C2410C',
                  fontSize: '0.78rem', fontWeight: 700,
                }}>
                  <span>
                    <i className="fas fa-exclamation-triangle me-2"></i>
                    Watchlist Alert: {result.riskLevel} · Repeat Offender ({result.totalIncidents} linked FIRs/records)
                  </span>
                  <span style={{
                    padding: '1px 8px', borderRadius: 999, fontSize: '0.68rem',
                    background: result.riskLevel === 'Critical' ? '#DC2626' : '#EA580C', color: '#FFFFFF',
                  }}>
                    {result.riskLevel.toUpperCase()}
                  </span>
                </div>
              )}
              {/* Compact 4-KPI Strip */}
              <div className="sg-kpi-strip">
                <div className="sg-kpi-item" style={{ borderLeftColor: '#1D4ED8' }}>
                  <span className="sg-kpi-label">Connected Cases</span>
                  <strong className="sg-kpi-val" style={{ color: '#1D4ED8' }}>{result.totalIncidents}</strong>
                </div>
                <div className="sg-kpi-item" style={{ borderLeftColor: '#DC2626' }}>
                  <span className="sg-kpi-label">Crime Types</span>
                  <strong className="sg-kpi-val" style={{ color: '#DC2626' }}>{crimeTypes.length}</strong>
                </div>
                <div className="sg-kpi-item" style={{ borderLeftColor: '#059669' }}>
                  <span className="sg-kpi-label">Areas / Stations</span>
                  <strong className="sg-kpi-val" style={{ color: '#059669' }}>{areasCount}</strong>
                </div>
                <div className="sg-kpi-item" style={{ borderLeftColor: '#D97706' }}>
                  <span className="sg-kpi-label">Active Years</span>
                  <strong className="sg-kpi-val" style={{ color: '#D97706' }}>
                    {years.length > 0 ? (years.length === 1 ? years[0][0] : `${years[0][0]}–${years[years.length - 1][0]}`) : '—'}
                  </strong>
                </div>
              </div>

              {incidents.length === 0 ? (
                <div className="bento-card text-center py-4" style={{ color: '#64748B' }}>
                  <i className="fas fa-user-slash mb-2" style={{ fontSize: '1.8rem', opacity: 0.4 }}></i>
                  <p className="mb-0">No FIRs or criminal records matched <strong>"{result.query}"</strong>.</p>
                </div>
              ) : (
                <div className="sg-main-grid">
                  {/* Left: Interactive Connection Graph */}
                  <div className="bento-card sg-graph-card" style={{ padding: 0, overflow: 'hidden' }}>
                    <div className="sg-card-head">
                      <span><i className="fas fa-share-alt me-2" style={{ color: '#1D4ED8' }}></i>Crime Connection Graph</span>
                      <span className="sg-hint">Click any node to inspect case</span>
                    </div>
                    <div className="sg-svg-wrap">
                      <svg viewBox="0 0 640 340" className="sg-svg" role="img" aria-label="Suspect Crime Connection Graph">
                        <defs>
                          <radialGradient id="sgCenterGrad" cx="50%" cy="50%" r="50%">
                            <stop offset="0%" stopColor="#1E3A8A" />
                            <stop offset="100%" stopColor="#0F172A" />
                          </radialGradient>
                        </defs>

                        {/* Edges */}
                        {graphNodes.map((inc, idx) => {
                          const angle = (2 * Math.PI * idx) / graphNodes.length - Math.PI / 2;
                          const nx = cx + radius * Math.cos(angle);
                          const ny = cy + radius * Math.sin(angle);
                          const yx = cx + 0.56 * (nx - cx);
                          const yy = cy + 0.56 * (ny - cy);
                          const isSelected = selectedNode?.uid === inc.uid;
                          const color = STAGE_COLOR(inc.workflowStage, inc.status);
                          return (
                            <g key={`edge-${inc.uid}`}>
                              <line
                                x1={cx}
                                y1={cy}
                                x2={nx}
                                y2={ny}
                                stroke={isSelected ? color : '#CBD5E1'}
                                strokeWidth={isSelected ? 2.8 : 1.6}
                                strokeDasharray={inc.source === 'FIR' ? undefined : '5,4'}
                              />
                              <rect
                                x={yx - 16}
                                y={yy - 8}
                                width={32}
                                height={15}
                                rx={7}
                                fill="#FFFFFF"
                                stroke="#E2E8F0"
                                strokeWidth="1"
                              />
                              <text
                                x={yx}
                                y={yy + 2.5}
                                textAnchor="middle"
                                fontSize="9"
                                fontWeight="700"
                                fill="#475569"
                              >
                                {inc.year}
                              </text>
                            </g>
                          );
                        })}

                        {/* Center Suspect Node */}
                        <g>
                          <circle cx={cx} cy={cy} r={31} fill="url(#sgCenterGrad)" stroke="#60A5FA" strokeWidth="2.5" />
                          <text x={cx} y={cy - 3} textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="800">
                            {result.query.length > 10 ? `${result.query.slice(0, 9)}…` : result.query}
                          </text>
                          <text x={cx} y={cy + 11} textAnchor="middle" fill="#93C5FD" fontSize="8.5" fontWeight="600">
                            {result.totalIncidents} {result.totalIncidents === 1 ? 'case' : 'cases'}
                          </text>
                        </g>

                        {/* Incident Nodes */}
                        {graphNodes.map((inc, idx) => {
                          const angle = (2 * Math.PI * idx) / graphNodes.length - Math.PI / 2;
                          const cosA = Math.cos(angle);
                          const sinA = Math.sin(angle);
                          const nx = cx + radius * cosA;
                          const ny = cy + radius * sinA;
                          const color = STAGE_COLOR(inc.workflowStage, inc.status);
                          const isSelected = selectedNode?.uid === inc.uid;
                          const label = inc.crimeType.length > 14 ? `${inc.crimeType.slice(0, 13)}…` : inc.crimeType;
                          const isTop = sinA < -0.45;
                          const titleY = isTop ? ny - 32 : ny + 29;
                          const dateY = isTop ? ny - 21 : ny + 40;
                          return (
                            <g
                              key={inc.uid}
                              style={{ cursor: 'pointer' }}
                              onClick={() => setSelectedNode(inc)}
                            >
                              <circle
                                cx={nx}
                                cy={ny}
                                r={isSelected ? 18 : 15}
                                fill="#FFFFFF"
                                stroke={color}
                                strokeWidth={isSelected ? 3 : 2}
                              />
                              <text x={nx} y={ny + 3} textAnchor="middle" fill={color} fontSize="8" fontWeight="800">
                                {inc.source === 'FIR' ? 'FIR' : 'REC'}
                              </text>
                              <text x={nx} y={titleY} textAnchor="middle" fill="#0F172A" fontSize="9.5" fontWeight="700">
                                {label}
                              </text>
                              <text x={nx} y={dateY} textAnchor="middle" fill="#64748B" fontSize="8.5">
                                {inc.date}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>

                  {/* Right: Selected Case Details + Year/Crime Breakdown */}
                  <div className="sg-side-col">
                    {selectedNode && (
                      <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
                        <div className="sg-card-head">
                          <span><i className="fas fa-file-alt me-2" style={{ color: '#1D4ED8' }}></i>{selectedNode.code}</span>
                          <span
                            className="sg-stage-badge"
                            style={{
                              background: `${STAGE_COLOR(selectedNode.workflowStage, selectedNode.status)}18`,
                              color: STAGE_COLOR(selectedNode.workflowStage, selectedNode.status),
                            }}
                          >
                            {selectedNode.workflowStage || selectedNode.status}
                          </span>
                        </div>
                        <div className="sg-detail-body">
                          <div className="sg-detail-grid">
                            <div className="sg-detail-cell"><span>Suspect</span><strong>{selectedNode.suspectName}</strong></div>
                            <div className="sg-detail-cell"><span>Crime Type</span><strong>{selectedNode.crimeType}</strong></div>
                            <div className="sg-detail-cell"><span>Date</span><strong>{selectedNode.date}</strong></div>
                            <div className="sg-detail-cell"><span>Area</span><strong>{selectedNode.area}</strong></div>
                            <div className="sg-detail-cell sg-detail-span2"><span>Station</span><strong>{selectedNode.station}</strong></div>
                          </div>
                          {selectedNode.description && (
                            <p className="sg-detail-desc">{selectedNode.description}</p>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Chronological Offense Timeline */}
                    <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
                      <div className="sg-card-head">
                        <span><i className="fas fa-history me-2" style={{ color: '#D97706' }}></i>Chronological Timeline</span>
                      </div>
                      <div className="sg-timeline-list">
                        {incidents.map((inc, idx) => {
                          const gap = idx > 0 ? formatGap(incidents[idx - 1].date, inc.date) : null;
                          const color = STAGE_COLOR(inc.workflowStage, inc.status);
                          return (
                            <div
                              key={inc.uid}
                              className={`sg-tl-item ${selectedNode?.uid === inc.uid ? 'is-selected' : ''}`}
                              onClick={() => setSelectedNode(inc)}
                            >
                              {gap && <div className="sg-tl-gap">{gap}</div>}
                              <div className="sg-tl-row">
                                <span className="sg-tl-dot" style={{ background: color }} />
                                <div className="sg-tl-info">
                                  <div className="sg-tl-title">{inc.crimeType} · <span>{inc.code}</span></div>
                                  <div className="sg-tl-sub">{inc.date} · {inc.area}</div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="bento-card text-center py-5 px-3" style={{ background: '#FFFFFF' }}>
              <div style={{
                width: 52, height: 52, borderRadius: 14, margin: '0 auto 12px',
                background: '#EFF6FF', color: '#1D4ED8',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.35rem'
              }}>
                <i className="fas fa-project-diagram"></i>
              </div>
              <h5 style={{ fontWeight: 700, color: '#0F172A', marginBottom: 6 }}>Ready to Trace Suspect History</h5>
              <p style={{ color: '#64748B', fontSize: '0.88rem', maxWidth: 480, margin: '0 auto' }}>
                Enter a criminal or accused name above, or select a quick-lookup chip to visualize connected FIRs, crime types, stations, and chronological timelines.
              </p>
            </div>
          )}

          <style>{`
            .sg-page {
              display: flex;
              flex-direction: column;
              gap: 8px !important;
              padding: 10px 16px 56px !important;
            }
            .sg-page .dash-header {
              padding: 8px 14px !important;
              margin-bottom: 0 !important;
            }
            .sg-page .dash-header h2 {
              font-size: 1.18rem !important;
              margin-bottom: 1px !important;
            }
            .sg-page .dash-header p {
              font-size: 0.75rem !important;
              margin-bottom: 0 !important;
            }
            .sg-search-card {
              padding: 6px 10px !important;
            }
            .sg-search-form {
              display: flex;
              gap: 8px;
              align-items: center;
            }
            .sg-input-wrap {
              position: relative;
              flex: 1;
            }
            .sg-search-icon {
              position: absolute;
              left: 11px;
              top: 50%;
              transform: translateY(-50%);
              color: #64748B;
              font-size: 0.82rem;
            }
            .sg-search-input {
              width: 100%;
              padding: 5px 10px 5px 32px;
              border: 1.5px solid #CBD5E1;
              border-radius: 8px;
              background: #F8FAFC;
              color: #0F172A;
              font-size: 0.83rem;
              outline: none;
            }
            .sg-search-input:focus {
              background: #FFFFFF;
              border-color: #1D4ED8;
            }
            .sg-chips {
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              gap: 4px;
              margin-top: 5px;
            }
            .sg-chips-label {
              font-size: 0.68rem;
              font-weight: 700;
              color: #64748B;
              text-transform: uppercase;
              letter-spacing: 0.04em;
              margin-right: 3px;
            }
            .sg-chip {
              padding: 2px 8px;
              border-radius: 999px;
              border: 1px solid #CBD5E1;
              background: #F8FAFC;
              color: #334155;
              font-size: 0.72rem;
              font-weight: 600;
              cursor: pointer;
              width: auto !important;
            }
            .sg-chip span {
              color: #64748B;
              font-weight: 500;
            }
            .sg-chip.is-active,
            .sg-chip:hover {
              background: #EFF6FF;
              border-color: #1D4ED8;
              color: #1D4ED8;
            }
            .sg-kpi-strip {
              display: grid;
              grid-template-columns: repeat(4, 1fr);
              gap: 8px;
            }
            .sg-kpi-item {
              background: #FFFFFF;
              border: 1.5px solid #CBD5E1;
              border-left-width: 4px;
              border-radius: 9px;
              padding: 5px 10px;
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 6px;
            }
            .sg-kpi-label {
              font-size: 0.69rem;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.04em;
              color: #64748B;
            }
            .sg-kpi-val {
              font-size: 0.98rem;
              font-weight: 800;
            }
            .sg-main-grid {
              display: grid;
              grid-template-columns: 1.25fr 1fr;
              gap: 10px;
              align-items: stretch;
            }
            .sg-graph-card {
              display: flex;
              flex-direction: column;
            }
            .sg-side-col {
              display: flex;
              flex-direction: column;
              gap: 8px;
            }
            .sg-card-head {
              padding: 6px 12px;
              background: #F8FAFC;
              border-bottom: 1.5px solid #CBD5E1;
              display: flex;
              justify-content: space-between;
              align-items: center;
              font-weight: 700;
              font-size: 0.8rem;
              color: #0F172A;
            }
            .sg-hint {
              font-size: 0.7rem;
              font-weight: 500;
              color: #64748B;
            }
            .sg-svg-wrap {
              padding: 4px;
              background: #FFFFFF;
              flex: 1;
              display: flex;
              align-items: center;
              justify-content: center;
            }
            .sg-svg {
              width: 100%;
              height: auto;
              max-height: 220px;
              display: block;
            }
            .sg-stage-badge {
              padding: 2px 8px;
              border-radius: 999px;
              font-size: 0.69rem;
              font-weight: 700;
            }
            .sg-detail-body {
              padding: 7px 12px;
              display: flex;
              flex-direction: column;
              gap: 5px;
            }
            .sg-detail-grid {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 4px 10px;
            }
            .sg-detail-cell {
              display: flex;
              flex-direction: column;
              gap: 0;
              padding-bottom: 3px;
              border-bottom: 1px solid #F1F5F9;
            }
            .sg-detail-cell span {
              font-size: 0.65rem;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.04em;
              color: #64748B;
            }
            .sg-detail-cell strong {
              font-size: 0.78rem;
              color: #0F172A;
            }
            .sg-detail-span2 {
              grid-column: span 2;
            }
            .sg-detail-desc {
              margin: 0;
              padding: 5px 8px;
              background: #F8FAFC;
              border-left: 3px solid #1D4ED8;
              border-radius: 5px;
              font-size: 0.75rem;
              color: #334155;
            }
            .sg-timeline-list {
              max-height: 112px;
              overflow-y: auto;
              padding: 6px 10px;
              display: flex;
              flex-direction: column;
              gap: 4px;
            }
            .sg-tl-item {
              padding: 5px 8px;
              border-radius: 7px;
              border: 1px solid #E2E8F0;
              background: #FFFFFF;
              cursor: pointer;
              transition: border-color 0.15s ease, background 0.15s ease;
            }
            .sg-tl-item.is-selected,
            .sg-tl-item:hover {
              border-color: #93C5FD;
              background: #EFF6FF;
            }
            .sg-tl-gap {
              display: inline-block;
              font-size: 0.68rem;
              font-weight: 700;
              color: #D97706;
              background: #FEF3C7;
              padding: 1px 7px;
              border-radius: 999px;
              margin-bottom: 5px;
            }
            .sg-tl-row {
              display: flex;
              align-items: center;
              gap: 10px;
            }
            .sg-tl-dot {
              width: 10px;
              height: 10px;
              border-radius: 50%;
              flex-shrink: 0;
            }
            .sg-tl-title {
              font-size: 0.82rem;
              font-weight: 700;
              color: #0F172A;
            }
            .sg-tl-title span {
              color: #475569;
              font-weight: 600;
            }
            .sg-tl-sub {
              font-size: 0.74rem;
              color: #64748B;
            }
            @media (max-width: 992px) {
              .sg-kpi-strip {
                grid-template-columns: repeat(2, 1fr);
              }
              .sg-main-grid {
                grid-template-columns: 1fr;
              }
            }
            @media (max-width: 600px) {
              .sg-search-form {
                flex-direction: column;
                align-items: stretch;
              }
            }
          `}</style>
        </Container>
      </div>
    </>
  );
};

export default SuspectGraph;
