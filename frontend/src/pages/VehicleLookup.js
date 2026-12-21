import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Spinner } from 'react-bootstrap';
import { ToastContainer, toast } from 'react-toastify';
import Sidebar from '../components/Sidebar';
import { vehicleAPI } from '../api/client';
import { getUserRole } from '../utils/authService';
import '../styles/dashboard.css';

const PLATE_REGEX = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/;
const DL_REGEX = /^[A-Z]{2}\d{2}[A-Z0-9]{4,13}$/;

const normalizeCode = (raw) =>
  String(raw || '')
    .toUpperCase()
    .replace(/[\s-]+/g, '');

const StatusBadge = ({ status }) => {
  const lower = String(status || '').toLowerCase();
  const isActive = lower === 'active' || lower === 'paid';
  const isBad = lower === 'expired' || lower === 'pending' || lower === 'suspended';
  return (
    <span
      className="mgmt-badge"
      style={{
        background: isActive ? '#ECFDF5' : isBad ? '#FEE2E2' : '#F1F5F9',
        color: isActive ? '#047857' : isBad ? '#B91C1C' : '#475569',
        border: `1px solid ${isActive ? '#6EE7B7' : isBad ? '#FCA5A5' : '#CBD5E1'}`,
        whiteSpace: 'nowrap',
        display: 'inline-block',
      }}
    >
      {status}
    </span>
  );
};

const VehicleLookup = () => {
  const navigate = useNavigate();
  const userRole = getUserRole();
  const [activeTab, setActiveTab] = useState('rc');

  // RC state
  const [plateInput, setPlateInput] = useState('');
  const [rcLoading, setRcLoading] = useState(false);
  const [rcError, setRcError] = useState('');
  const [rcResult, setRcResult] = useState(null);

  // DL state
  const [dlInput, setDlInput] = useState('');
  const [dlDob, setDlDob] = useState('');
  const [dlLoading, setDlLoading] = useState(false);
  const [dlError, setDlError] = useState('');
  const [dlResult, setDlResult] = useState(null);

  // IMEI state
  const [imeiInput, setImeiInput] = useState('');
  const [imeiLoading, setImeiLoading] = useState(false);
  const [imeiError, setImeiError] = useState('');
  const [imeiResult, setImeiResult] = useState(null);

  const handleRCSearch = async (e) => {
    e.preventDefault();
    const cleaned = normalizeCode(plateInput);
    setPlateInput(cleaned);
    setRcError('');

    if (!cleaned) {
      setRcError('Enter a vehicle registration number to search.');
      return;
    }
    if (!PLATE_REGEX.test(cleaned)) {
      setRcError('Invalid format. Use standard Indian plate format (e.g., MH14AB1234).');
      return;
    }

    setRcLoading(true);
    try {
      const res = await vehicleAPI.lookup(cleaned);
      if (res.data?.status === 'success') {
        setRcResult(res.data);
      } else {
        setRcError(res.data?.message || 'Unable to fetch vehicle details.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to fetch vehicle details.';
      setRcError(msg);
      toast.error(msg);
    } finally {
      setRcLoading(false);
    }
  };

  const handleDLSearch = async (e) => {
    e.preventDefault();
    const cleaned = normalizeCode(dlInput);
    setDlInput(cleaned);
    setDlError('');

    if (!cleaned) {
      setDlError('Enter a driving licence number to verify.');
      return;
    }
    if (!DL_REGEX.test(cleaned)) {
      setDlError('Invalid DL format. Example: MH1420180012345 (spaces/hyphens auto-removed).');
      return;
    }

    setDlLoading(true);
    try {
      const res = await vehicleAPI.lookupDL(cleaned, dlDob);
      if (res.data?.status === 'success') {
        setDlResult(res.data);
      } else {
        setDlError(res.data?.message || 'Unable to verify driving licence.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to verify driving licence.';
      setDlError(msg);
      toast.error(msg);
    } finally {
      setDlLoading(false);
    }
  };

  const handleIMEISearch = async (e) => {
    e.preventDefault();
    const cleaned = String(imeiInput || '').replace(/\D/g, '');
    setImeiInput(cleaned);
    setImeiError('');

    if (!cleaned) {
      setImeiError('Enter a 15-digit IMEI number to check.');
      return;
    }
    if (!/^\d{15}$/.test(cleaned)) {
      setImeiError('IMEI must be exactly 15 digits (spaces/hyphens auto-removed).');
      return;
    }

    setImeiLoading(true);
    try {
      const res = await vehicleAPI.lookupIMEI(cleaned);
      if (res.data?.status === 'success') {
        setImeiResult(res.data);
      } else {
        setImeiError(res.data?.message || 'Unable to verify IMEI.');
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to verify IMEI.';
      setImeiError(msg);
      toast.error(msg);
    } finally {
      setImeiLoading(false);
    }
  };

  const rc = rcResult?.data?.rc;
  const challans = rcResult?.data?.challans || [];
  const pendingTotal = challans
    .filter((c) => c.status === 'Pending')
    .reduce((sum, c) => sum + Number(c.amount || 0), 0);

  const dl = dlResult?.data;
  const imei = imeiResult?.data;

  return (
    <>
      <Sidebar />
      <ToastContainer position="top-right" autoClose={3000} />
      <div className="with-sidebar">
        <div className="mgmt-container page-stagger">
        {/* Header */}
        <div className="mgmt-header">
          <div>
            <h2>
              <i
                className={`fas ${
                  activeTab === 'rc' ? 'fa-car' : activeTab === 'dl' ? 'fa-id-badge' : 'fa-mobile-alt'
                } me-2`}
                style={{ color: '#1D4ED8' }}
              ></i>
              {activeTab === 'rc'
                ? 'Vehicle RC & e-Challan Lookup'
                : activeTab === 'dl'
                ? 'Driving Licence Verification'
                : 'IMEI Mobile Verification'}
            </h2>
            <p className="mb-0" style={{ fontSize: '0.84rem', color: '#64748B' }}>
              Verify Indian vehicle registration, live e-challans, driving licence validity, and IMEI stolen-device alerts.
            </p>
          </div>
          <button
            type="button"
            className="mgmt-btn-back"
            onClick={() => navigate(userRole === 'Admin' ? '/admin/dashboard' : '/police/dashboard')}
          >
            <i className="fas fa-arrow-left me-1"></i>Back
          </button>
        </div>

        {/* Tab Switcher */}
        <div style={{ display: 'inline-flex', gap: 6, background: '#E2E8F0', padding: 4, borderRadius: 10, marginBottom: 14 }}>
          <button
            type="button"
            onClick={() => setActiveTab('rc')}
            style={{
              border: 'none',
              borderRadius: 7,
              padding: '7px 14px',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: activeTab === 'rc' ? '#FFFFFF' : 'transparent',
              color: activeTab === 'rc' ? '#1D4ED8' : '#475569',
              boxShadow: activeTab === 'rc' ? '0 1px 4px rgba(15,23,42,0.12)' : 'none',
            }}
          >
            <i className="fas fa-car me-1"></i>Vehicle RC &amp; e-Challan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('dl')}
            style={{
              border: 'none',
              borderRadius: 7,
              padding: '7px 14px',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: activeTab === 'dl' ? '#FFFFFF' : 'transparent',
              color: activeTab === 'dl' ? '#1D4ED8' : '#475569',
              boxShadow: activeTab === 'dl' ? '0 1px 4px rgba(15,23,42,0.12)' : 'none',
            }}
          >
            <i className="fas fa-id-badge me-1"></i>Driving Licence
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('imei')}
            style={{
              border: 'none',
              borderRadius: 7,
              padding: '7px 14px',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: activeTab === 'imei' ? '#FFFFFF' : 'transparent',
              color: activeTab === 'imei' ? '#1D4ED8' : '#475569',
              boxShadow: activeTab === 'imei' ? '0 1px 4px rgba(15,23,42,0.12)' : 'none',
            }}
          >
            <i className="fas fa-mobile-alt me-1"></i>IMEI Lookup
          </button>
        </div>

        {/* ==================== VEHICLE RC & E-CHALLAN TAB ==================== */}
        {activeTab === 'rc' && (
          <>
            <form
              onSubmit={handleRCSearch}
              style={{
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: 12,
                padding: '14px 16px',
                marginBottom: 14,
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap',
                alignItems: 'center',
              }}
            >
              <div style={{ flex: 1, minWidth: 240, position: 'relative' }}>
                <i
                  className="fas fa-id-card"
                  style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}
                ></i>
                <input
                  type="text"
                  value={plateInput}
                  onChange={(e) => {
                    setPlateInput(normalizeCode(e.target.value));
                    if (rcError) setRcError('');
                  }}
                  placeholder="Enter registration number (spaces/hyphens auto-removed)"
                  maxLength={14}
                  style={{
                    width: '100%',
                    padding: '10px 12px 10px 36px',
                    borderRadius: 8,
                    border: '1px solid #CBD5E1',
                    fontSize: '0.94rem',
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    color: '#0F172A',
                    background: '#F8FAFC',
                  }}
                />
              </div>
              <button type="submit" className="mgmt-btn-primary" disabled={rcLoading} style={{ minWidth: 160 }}>
                {rcLoading ? (
                  <><Spinner animation="border" size="sm" className="me-2" />Checking...</>
                ) : (
                  <><i className="fas fa-search me-1"></i>Search Vehicle</>
                )}
              </button>
            </form>

            {rcError && (
              <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: '0.84rem', fontWeight: 600 }}>
                <i className="fas fa-exclamation-circle me-2"></i>{rcError}
              </div>
            )}

            {!rcResult && !rcLoading && (
              <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 12, padding: '44px 20px', textAlign: 'center', color: '#64748B' }}>
                <i className="fas fa-car fa-2x mb-2" style={{ color: '#1D4ED8', opacity: 0.45 }}></i>
                <div style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.98rem' }}>Ready to Verify a Vehicle</div>
                <div style={{ fontSize: '0.84rem', marginTop: 4 }}>
                  Enter any Indian vehicle registration number (example format: <code>MH14AB1234</code>) to fetch RC details and e-challans.
                </div>
              </div>
            )}

            {rc && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ background: '#0F172A', color: '#FFFFFF', padding: '4px 12px', borderRadius: 6, fontWeight: 800, letterSpacing: '0.08em', fontSize: '0.88rem' }}>
                      {rc.plateNumber}
                    </span>
                    <span style={{ background: rcResult.cached ? '#ECFDF5' : rcResult.source === 'rapidapi' ? '#DBEAFE' : '#FEF3C7', color: rcResult.cached ? '#047857' : rcResult.source === 'rapidapi' ? '#1D4ED8' : '#B45309', padding: '3px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700 }}>
                      {rcResult.cached ? 'Cached (24h DB Cache)' : rcResult.source === 'rapidapi' ? 'Live RapidAPI' : 'Sample Fallback Data'}
                    </span>
                  </div>
                  {pendingTotal > 0 && (
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#B91C1C' }}>
                      Total Pending Challans: ₹{pendingTotal.toLocaleString('en-IN')}
                    </div>
                  )}
                </div>

                {rcResult.fallbackReason && (
                  <div style={{ fontSize: '0.76rem', color: '#92400E', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '7px 12px', marginBottom: 12 }}>
                    <i className="fas fa-info-circle me-1"></i>{rcResult.fallbackReason}
                  </div>
                )}

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderTop: '4px solid #1D4ED8', borderRadius: 12, padding: '16px 20px', marginBottom: 14 }}>
                  <h5 style={{ fontSize: '0.96rem', fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>
                    <i className="fas fa-file-contract me-2" style={{ color: '#1D4ED8' }}></i>
                    Vehicle RC Information
                  </h5>
                  <div className="row g-3">
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Owner Name</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{rc.ownerName}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Maker / Model</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{rc.makerModel}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Fuel Type</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{rc.fuelType}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Registration Date</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{rc.registrationDate}</div>
                    </div>
                    <div className="col-12 col-md-6">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>RTO Name</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{rc.rtoName}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: 3 }}>Insurance Expiry</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0F172A' }}>{rc.insuranceExpiry}</span>
                        <StatusBadge status={rc.insuranceStatus} />
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: 3 }}>PUC Validity</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0F172A' }}>{rc.pucExpiry}</span>
                        <StatusBadge status={rc.pucStatus} />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mgmt-table-wrap" style={{ background: '#FFFFFF', border: '1.5px solid #CBD5E1', borderRadius: 12, boxShadow: '0 4px 14px rgba(15, 23, 42, 0.05)', overflow: 'hidden' }}>
                  <div style={{ padding: '12px 16px', borderBottom: '1px solid #E2E8F0' }}>
                    <h5 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: '#0F172A' }}>
                      <i className="fas fa-receipt me-2" style={{ color: '#D97706' }}></i>
                      Live e-Challans ({challans.length})
                    </h5>
                  </div>
                  {challans.length === 0 ? (
                    <div style={{ padding: 32, textAlign: 'center', color: '#047857', fontWeight: 600 }}>
                      <i className="fas fa-check-circle me-2"></i>No challans found for this vehicle.
                    </div>
                  ) : (
                    <div className="table-responsive">
                      <table className="mgmt-table">
                        <thead>
                          <tr>
                            <th>Challan ID</th>
                            <th>Offense</th>
                            <th>Date &amp; Location</th>
                            <th>Fine Amount (₹)</th>
                            <th>Status</th>
                            <th style={{ textAlign: 'center' }}>Payment</th>
                          </tr>
                        </thead>
                        <tbody>
                          {challans.map((c) => (
                            <tr key={c.challanId}>
                              <td style={{ fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap' }}>{c.challanId}</td>
                              <td style={{ color: '#334155' }}>{c.offense}</td>
                              <td>
                                <div style={{ fontWeight: 600, color: '#0F172A', fontSize: '0.82rem' }}>{c.date}</div>
                                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>{c.location}</div>
                              </td>
                              <td style={{ fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap' }}>
                                ₹{Number(c.amount || 0).toLocaleString('en-IN')}
                              </td>
                              <td><StatusBadge status={c.status} /></td>
                              <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                                {c.status === 'Pending' ? (
                                  <a
                                    href="https://parivahan.gov.in"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 10px', borderRadius: 6, background: '#1D4ED8', color: '#FFFFFF', fontWeight: 700, fontSize: '0.74rem', textDecoration: 'none' }}
                                  >
                                    <i className="fas fa-external-link-alt"></i>Pay on Parivahan
                                  </a>
                                ) : (
                                  <span style={{ fontSize: '0.75rem', color: '#047857', fontWeight: 600 }}>Settled</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* ==================== DRIVING LICENCE VERIFICATION TAB ==================== */}
        {activeTab === 'dl' && (
          <>
            <form
              onSubmit={handleDLSearch}
              style={{
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: 12,
                padding: '14px 16px',
                marginBottom: 14,
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap',
                alignItems: 'center',
              }}
            >
              <div style={{ flex: 2, minWidth: 240, position: 'relative' }}>
                <i
                  className="fas fa-id-badge"
                  style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}
                ></i>
                <input
                  type="text"
                  value={dlInput}
                  onChange={(e) => {
                    setDlInput(normalizeCode(e.target.value));
                    if (dlError) setDlError('');
                  }}
                  placeholder="Enter DL number (spaces/hyphens auto-removed)"
                  maxLength={20}
                  style={{
                    width: '100%',
                    padding: '10px 12px 10px 36px',
                    borderRadius: 8,
                    border: '1px solid #CBD5E1',
                    fontSize: '0.94rem',
                    fontWeight: 700,
                    letterSpacing: '0.05em',
                    color: '#0F172A',
                    background: '#F8FAFC',
                  }}
                />
              </div>
              <input
                type="date"
                value={dlDob}
                onChange={(e) => setDlDob(e.target.value)}
                title="Date of Birth (Optional)"
                style={{
                  padding: '9px 12px',
                  borderRadius: 8,
                  border: '1px solid #CBD5E1',
                  fontSize: '0.86rem',
                  color: '#334155',
                  background: '#F8FAFC',
                }}
              />
              <button type="submit" className="mgmt-btn-primary" disabled={dlLoading} style={{ minWidth: 150 }}>
                {dlLoading ? (
                  <><Spinner animation="border" size="sm" className="me-2" />Verifying...</>
                ) : (
                  <><i className="fas fa-check-shield me-1"></i>Verify DL</>
                )}
              </button>
            </form>

            {dlError && (
              <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: '0.84rem', fontWeight: 600 }}>
                <i className="fas fa-exclamation-circle me-2"></i>{dlError}
              </div>
            )}

            {!dlResult && !dlLoading && (
              <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 12, padding: '44px 20px', textAlign: 'center', color: '#64748B' }}>
                <i className="fas fa-id-badge fa-2x mb-2" style={{ color: '#1D4ED8', opacity: 0.45 }}></i>
                <div style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.98rem' }}>Ready to Verify a Driving Licence</div>
                <div style={{ fontSize: '0.84rem', marginTop: 4 }}>
                  Enter any Indian Driving Licence number (example format: <code>MH1420180012345</code>) to verify holder details and validity.
                </div>
              </div>
            )}

            {dl && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <span style={{ background: '#0F172A', color: '#FFFFFF', padding: '4px 12px', borderRadius: 6, fontWeight: 800, letterSpacing: '0.07em', fontSize: '0.88rem' }}>
                    {dl.dlNumber}
                  </span>
                  <StatusBadge status={dl.status} />
                  <span style={{ background: dlResult.cached ? '#ECFDF5' : dlResult.source === 'rapidapi' ? '#DBEAFE' : '#FEF3C7', color: dlResult.cached ? '#047857' : dlResult.source === 'rapidapi' ? '#1D4ED8' : '#B45309', padding: '3px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700 }}>
                    {dlResult.cached ? 'Cached (24h DB Cache)' : dlResult.source === 'rapidapi' ? 'Live RapidAPI' : 'Sample Fallback Data'}
                  </span>
                </div>

                {dlResult.fallbackReason && (
                  <div style={{ fontSize: '0.76rem', color: '#92400E', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '7px 12px', marginBottom: 12 }}>
                    <i className="fas fa-info-circle me-1"></i>{dlResult.fallbackReason}
                  </div>
                )}

                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderTop: '4px solid #1D4ED8', borderRadius: 12, padding: '18px 20px' }}>
                  <h5 style={{ fontSize: '0.96rem', fontWeight: 800, color: '#0F172A', marginBottom: 14 }}>
                    <i className="fas fa-user-check me-2" style={{ color: '#1D4ED8' }}></i>
                    Driving Licence Details
                  </h5>
                  <div className="row g-3">
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Holder Name</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{dl.holderName}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Father / Spouse Name</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{dl.fatherOrSpouseName}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Date of Birth</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{dl.dob}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Blood Group</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#B91C1C' }}>{dl.bloodGroup}</div>
                    </div>
                    <div className="col-12 col-md-6">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Issuing RTO Authority</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{dl.rtoName}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Issue Date</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{dl.issueDate}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: 4 }}>Vehicle Classes</div>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        {(dl.vehicleClasses || []).map((cls) => (
                          <span key={cls} style={{ background: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE', padding: '1px 8px', borderRadius: 6, fontSize: '0.74rem', fontWeight: 700 }}>
                            {cls}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: 3 }}>Non-Transport Valid Upto</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0F172A' }}>{dl.nonTransportValidUpto}</span>
                        <StatusBadge status={dl.nonTransportStatus} />
                      </div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', marginBottom: 3 }}>Transport Valid Upto</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.86rem', fontWeight: 700, color: '#0F172A' }}>{dl.transportValidUpto}</span>
                        <StatusBadge status={dl.transportStatus} />
                      </div>
                    </div>
                    <div className="col-12 col-md-6">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Registered Address</div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#334155' }}>{dl.address}</div>
                    </div>
                    <div className="col-12">
                      <div style={{ fontSize: '0.78rem', color: '#334155', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '8px 12px' }}>
                        <strong style={{ color: '#0F172A' }}>Endorsements / Status Note:</strong> {dl.endorsements}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </>
        )}

        {/* ==================== IMEI MOBILE VERIFICATION TAB ==================== */}
        {activeTab === 'imei' && (
          <>
            <form
              onSubmit={handleIMEISearch}
              style={{
                background: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: 12,
                padding: '14px 16px',
                marginBottom: 14,
                display: 'flex',
                gap: 10,
                flexWrap: 'wrap',
                alignItems: 'center',
              }}
            >
              <div style={{ flex: 1, minWidth: 240, position: 'relative' }}>
                <i
                  className="fas fa-mobile-alt"
                  style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#64748B' }}
                ></i>
                <input
                  type="text"
                  value={imeiInput}
                  onChange={(e) => {
                    setImeiInput(e.target.value.replace(/\D/g, '').slice(0, 15));
                    if (imeiError) setImeiError('');
                  }}
                  placeholder="Enter 15-digit IMEI number (dial *#06# to check)"
                  maxLength={15}
                  style={{
                    width: '100%',
                    padding: '10px 12px 10px 36px',
                    borderRadius: 8,
                    border: '1px solid #CBD5E1',
                    fontSize: '0.94rem',
                    fontWeight: 700,
                    letterSpacing: '0.07em',
                    color: '#0F172A',
                    background: '#F8FAFC',
                  }}
                />
              </div>
              <button type="submit" className="mgmt-btn-primary" disabled={imeiLoading} style={{ minWidth: 160 }}>
                {imeiLoading ? (
                  <><Spinner animation="border" size="sm" className="me-2" />Checking...</>
                ) : (
                  <><i className="fas fa-search me-1"></i>Verify IMEI</>
                )}
              </button>
            </form>

            {imeiError && (
              <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: '0.84rem', fontWeight: 600 }}>
                <i className="fas fa-exclamation-circle me-2"></i>{imeiError}
              </div>
            )}

            {!imeiResult && !imeiLoading && (
              <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: 12, padding: '44px 20px', textAlign: 'center', color: '#64748B' }}>
                <i className="fas fa-mobile-alt fa-2x mb-2" style={{ color: '#1D4ED8', opacity: 0.45 }}></i>
                <div style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.98rem' }}>Ready to Verify a Mobile IMEI</div>
                <div style={{ fontSize: '0.84rem', marginTop: 4 }}>
                  Runs real <strong>Luhn checksum validation</strong>, decodes TAC device specs, and cross-checks your FIR records for stolen reports.
                </div>
              </div>
            )}

            {imei && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ background: '#0F172A', color: '#FFFFFF', padding: '4px 12px', borderRadius: 6, fontWeight: 800, letterSpacing: '0.08em', fontSize: '0.88rem' }}>
                      {imei.imei}
                    </span>
                    <StatusBadge status={imei.luhnValid ? 'Valid Checksum' : 'Invalid Checksum'} />
                    <span style={{ background: imeiResult.cached ? '#ECFDF5' : imeiResult.source === 'rapidapi' ? '#DBEAFE' : '#FEF3C7', color: imeiResult.cached ? '#047857' : imeiResult.source === 'rapidapi' ? '#1D4ED8' : '#B45309', padding: '3px 10px', borderRadius: 99, fontSize: '0.72rem', fontWeight: 700 }}>
                      {imeiResult.cached ? 'Cached (24h DB Cache)' : imeiResult.source === 'rapidapi' ? 'Live RapidAPI' : 'Luhn + TAC Lookup'}
                    </span>
                  </div>
                  <a
                    href={imei.ceirUrl || 'https://ceir.gov.in'}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 12px', borderRadius: 7, background: '#1D4ED8', color: '#FFFFFF', fontWeight: 700, fontSize: '0.76rem', textDecoration: 'none' }}
                  >
                    <i className="fas fa-external-link-alt"></i>Check / Block on CEIR
                  </a>
                </div>

                {imeiResult.fallbackReason && (
                  <div style={{ fontSize: '0.76rem', color: '#92400E', background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '7px 12px', marginBottom: 12 }}>
                    <i className="fas fa-info-circle me-1"></i>{imeiResult.fallbackReason}
                  </div>
                )}

                {/* Internal Stolen FIR Cross-Check */}
                {imei.stolenAlert ? (
                  <div style={{ background: '#FEF2F2', border: '1.5px solid #DC2626', borderRadius: 10, padding: '12px 16px', marginBottom: 14 }}>
                    <div style={{ fontWeight: 800, color: '#B91C1C', fontSize: '0.88rem', marginBottom: 6 }}>
                      <i className="fas fa-exclamation-triangle me-2"></i>
                      STOLEN / REPORTED ALERT — Found in {imei.linkedFirs.length} FIR(s) in System
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {imei.linkedFirs.map((f) => (
                        <div key={f.id} style={{ fontSize: '0.8rem', color: '#7F1D1D' }}>
                          <strong>{f.fir_number || f.fir_id || `FIR-${f.id}`}</strong> · {f.crime_type} · {f.location} ({f.status})
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{ background: '#ECFDF5', border: '1px solid #6EE7B7', borderRadius: 10, padding: '10px 14px', marginBottom: 14, fontSize: '0.82rem', fontWeight: 700, color: '#065F46' }}>
                    <i className="fas fa-check-circle me-2"></i>
                    No stolen/lost FIR matches found for this IMEI in your system.
                  </div>
                )}

                {/* Device Spec Card */}
                <div style={{ background: '#FFFFFF', border: '1px solid #E2E8F0', borderTop: '4px solid #1D4ED8', borderRadius: 12, padding: '18px 20px' }}>
                  <h5 style={{ fontSize: '0.96rem', fontWeight: 800, color: '#0F172A', marginBottom: 14 }}>
                    <i className="fas fa-microchip me-2" style={{ color: '#1D4ED8' }}></i>
                    Mobile Hardware &amp; TAC Details
                  </h5>
                  <div className="row g-3">
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Brand</div>
                      <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0F172A' }}>{imei.brand}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Model</div>
                      <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0F172A' }}>{imei.model}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Device Type</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{imei.deviceType}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Network Support</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#1D4ED8' }}>{imei.network}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>TAC (First 8 Digits)</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A', letterSpacing: '0.05em' }}>{imei.tac}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Serial Number (SNR)</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A', letterSpacing: '0.05em' }}>{imei.serialNumber}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Check Digit (CD)</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{imei.checkDigit}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>SIM Configuration</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{imei.dualSim}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Release Year</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{imei.releaseYear}</div>
                    </div>
                    <div className="col-6 col-md-3">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Manufacturing Region</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A' }}>{imei.origin}</div>
                    </div>
                    <div className="col-12 col-md-6">
                      <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>GSMA / Format Status</div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: imei.luhnValid ? '#047857' : '#B91C1C' }}>{imei.gsmaStatus}</div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
      </div>
    </>
  );
};

export default VehicleLookup;
