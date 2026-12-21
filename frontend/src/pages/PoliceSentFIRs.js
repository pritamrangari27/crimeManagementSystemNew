import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Container, Row, Col, Button, Badge, Table, Modal, Form, Spinner, Alert } from 'react-bootstrap';
import Sidebar from '../components/Sidebar';
import { firsAPI, advancedAPI } from '../api/client';
import { downloadRecordPDF } from '../utils/pdfExport';
import '../styles/forms.css';
import '../styles/dashboard.css';

const PoliceSentFIRs = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const user = JSON.parse(sessionStorage.getItem('authUser'));
  const stationId = user?.station_id;
  const role = sessionStorage.getItem('userRole');

  // Derive initial filter from URL path
  const getInitialFilter = () => {
    if (location.pathname.includes('/approved')) return 'Approved';
    if (location.pathname.includes('/rejected')) return 'Rejected';
    if (location.pathname.includes('/sent')) return 'Sent';
    return '';
  };

  const [firs, setFirs] = useState([]);
  const [allFirs, setAllFirs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterStatus, setFilterStatus] = useState(getInitialFilter());
  const [actionLoading, setActionLoading] = useState(null);
  const [selectedFIR, setSelectedFIR] = useState(null);
  const [showViewModal, setShowViewModal] = useState(false);
  const [watchlistMap, setWatchlistMap] = useState({});

  useEffect(() => {
    advancedAPI.getWatchlist()
      .then((res) => {
        if (res.data?.status === 'success') {
          const map = {};
          (res.data.data?.suspects || []).forEach((s) => {
            map[s.key] = s;
          });
          setWatchlistMap(map);
        }
      })
      .catch(() => {});
  }, []);

  const firColumns = [
    { label: 'FIR Number', value: (f) => f.fir_number || `FIR-${String(f.id).padStart(4, '0')}` },
    { label: 'Crime Type', key: 'crime_type' },
    { label: 'Status', key: 'status' },
    { label: 'Workflow Stage', key: 'workflow_stage' },
    { label: 'Complainant', value: (f) => f.complainant_name || f.name || '' },
    { label: 'Complainant Phone', value: (f) => f.complainant_phone || f.number || '' },
    { label: 'Accused', key: 'accused' },
    { label: 'Station', key: 'station_name' },
    { label: 'Location', key: 'location' },
    { label: 'Address', key: 'address' },
    { label: 'Crime Date', key: 'crime_date' },
    { label: 'Crime Time', key: 'crime_time' },
    { label: 'Description', key: 'crime_description' },
  ];

  const handleViewFIR = (fir) => {
    setSelectedFIR(fir);
    setShowViewModal(true);
  };

  const handleDownloadPDF = (fir) => {
    const code = fir.fir_number || `FIR-${String(fir.id).padStart(4, '0')}`;
    const safeName = code.replace(/[^a-z0-9_-]+/gi, '_');
    downloadRecordPDF({
      title: `FIR Report — ${code}`,
      subtitle: `Crime Type: ${fir.crime_type || 'N/A'} | Status: ${fir.status || 'Sent'}`,
      row: fir,
      columns: firColumns,
      filename: `${safeName}_record.pdf`,
    });
  };

  // Sync filter when URL changes (sidebar click)
  useEffect(() => {
    setFilterStatus(getInitialFilter());
  }, [location.pathname]);

  const fetchFIRs = async () => {
    try {
      setLoading(true);
      setError('');
      let response;
      
      // Police officers see only their assigned FIRs
      if (role === 'Police') {
        response = await firsAPI.getMyAssigned();
      } else {
        // Admin sees all FIRs for the station if stationId provided
        if (stationId) {
          response = await firsAPI.getByStation(stationId);
        } else {
          response = await firsAPI.getAll();
        }
      }
      
      const data = response.data;
      
      if (data.status === 'success' && Array.isArray(data.data)) {
        setAllFirs(data.data);
        if (filterStatus) {
          setFirs(data.data.filter(f => f.status === filterStatus));
        } else {
          setFirs(data.data);
        }
      } else {
        setAllFirs([]);
        setFirs([]);
      }
    } catch (err) {
      setError('Failed to load FIRs. Please try again later.');
      console.error('Error fetching FIRs:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch FIRs for the station or police
  useEffect(() => {
    if (role === 'Police' || stationId) {
      fetchFIRs();
    }
  }, [stationId, role]);

  // Filter FIRs when filter changes
  useEffect(() => {
    if (filterStatus) {
      setFirs(allFirs.filter(f => f.status === filterStatus));
    } else {
      setFirs(allFirs);
    }
  }, [filterStatus, allFirs]);

  // Handle status change via dropdown
  const handleStatusChange = async (firId, newStatus) => {
    if (!newStatus) return;
    const action = newStatus === 'Approved' ? 'approve' : 'reject';
    if (!window.confirm(`Are you sure you want to ${action} this FIR?`)) return;

    setActionLoading(firId);
    try {
      if (newStatus === 'Approved') {
        await firsAPI.approve(firId, user?.id || null);
      } else {
        await firsAPI.reject(firId, `Rejected by officer ${user?.username || ''}`);
      }
      alert(`FIR ${newStatus.toLowerCase()} successfully!`);
      fetchFIRs();
    } catch (err) {
      alert(`Error: Could not ${action} FIR`);
      console.error(err);
    } finally {
      setActionLoading(null);
    }
  };

  // Format date
  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Status badge variant
  const getStatusVariant = (status) => {
    switch (status) {
      case 'Sent': return 'info';
      case 'Approved': return 'success';
      case 'Rejected': return 'danger';
      default: return 'secondary';
    }
  };

  if (role !== 'Police') {
    return null;
  }

  return (
    <>
      <Sidebar />
      <div className="with-sidebar">
      <Container fluid className="mgmt-container page-stagger">
        {/* Header */}
        <div className="mgmt-header">
          <div>
            <h2><i className="fas fa-file-alt me-2"></i> FIR Management</h2>
            <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>Review and manage FIRs sent to your station</p>
          </div>
          <div className="mgmt-header-actions">
            <button className="mgmt-btn-back" onClick={() => navigate(-1)}>
              <i className="fas fa-arrow-left me-2"></i> Back
            </button>
          </div>
        </div>

        {/* Filter Row */}
        <div className="mgmt-controls">
          <select
            className="mgmt-filter"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
          >
            <option value="">All FIRs ({allFirs.length})</option>
            <option value="Sent">Sent ({allFirs.filter(f => f.status === 'Sent').length})</option>
            <option value="Approved">Approved ({allFirs.filter(f => f.status === 'Approved').length})</option>
            <option value="Rejected">Rejected ({allFirs.filter(f => f.status === 'Rejected').length})</option>
          </select>
        </div>

        {/* FIR Table */}
        {loading ? (
              <div className="text-center py-3">
                <Spinner animation="border" size="sm" role="status">
                  <span className="visually-hidden">Loading...</span>
                </Spinner>
                <p className="mt-2 text-muted small">Loading FIRs...</p>
              </div>
            ) : error ? (
              <Alert variant="danger" className="m-2">
                {error}
              </Alert>
            ) : firs.length === 0 ? (
              <div className="text-center py-3">
                <i className={`fas ${filterStatus === 'Approved' ? 'fa-check-circle text-success' : filterStatus === 'Rejected' ? 'fa-times-circle text-danger' : 'fa-folder-open text-muted'}`} style={{ fontSize: '36px' }}></i>
                <h6 className="mt-2 fw-bold" style={{ color: '#334155' }}>
                  {filterStatus === 'Approved' ? 'No Approved FIRs Yet' : filterStatus === 'Rejected' ? 'No Rejected FIRs Yet' : filterStatus === 'Sent' ? 'No New FIRs' : 'No FIRs Found'}
                </h6>
                <p className="text-muted small">
                  {filterStatus === 'Approved' ? 'FIRs you approve will appear here.' : filterStatus === 'Rejected' ? 'FIRs you reject will appear here.' : filterStatus === 'Sent' ? 'No new FIRs have been sent to your station yet.' : 'There are no FIRs in your station.'}
                </p>
              </div>
            ) : (
              <div className="mgmt-table-wrap">
                <div className="mgmt-table-scroll">
                <table className="mgmt-table">
                  <thead>
                    <tr>
                      <th>FIR ID</th>
                      <th>Crime Type</th>
                      <th>Location</th>
                      <th>Accused</th>
                      <th>Complainant</th>
                      <th>Address</th>
                      <th>Filed Date</th>
                      <th>Status</th>
                      <th>Action</th>
                      <th>Download</th>
                    </tr>
                  </thead>
                  <tbody>
                    {firs.map(fir => (
                      <tr key={fir.id}>
                        <td className="fw-bold text-primary">
                          FIR-{String(fir.id).padStart(4, '0')}
                        </td>
                        <td>
                          <span className="mgmt-badge info">{fir.crime_type}</span>
                        </td>
                        <td>{fir.location || '-'}</td>
                        <td className="fw-bold">
                          {fir.accused || '-'}
                          {fir.accused && watchlistMap[fir.accused.trim().toLowerCase()] && (
                            <span
                              title={`Repeat Offender (${watchlistMap[fir.accused.trim().toLowerCase()].count} linked records)`}
                              style={{
                                display: 'inline-block',
                                marginLeft: 5,
                                padding: '1px 6px',
                                borderRadius: 999,
                                fontSize: '0.64rem',
                                fontWeight: 700,
                                background: '#FEE2E2',
                                color: '#DC2626',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              <i className="fas fa-exclamation-triangle me-1"></i>
                              {watchlistMap[fir.accused.trim().toLowerCase()].riskLevel}
                            </span>
                          )}
                        </td>
                        <td>{fir.complainant_name || fir.name || '-'}</td>
                        <td>{fir.address || '-'}</td>
                        <td className="small text-muted">
                          {formatDate(fir.created_at || fir.date)}
                        </td>
                        <td>
                          <span className={`mgmt-badge ${getStatusVariant(fir.status)}`}>{fir.status}</span>
                        </td>
                        <td>
                          <div className="mgmt-actions">
                            {fir.status === 'Sent' ? (
                              <Form.Select
                                size="sm"
                                className="mgmt-filter"
                                style={{ width: '130px', padding: '0.3rem 0.5rem', fontSize: '0.73rem' }}
                                defaultValue=""
                                disabled={actionLoading === fir.id}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val === 'view') {
                                    handleViewFIR(fir);
                                  } else if (val) {
                                    handleStatusChange(fir.id, val);
                                  }
                                  e.target.value = '';
                                }}
                              >
                                <option value="" disabled>Action...</option>
                                <option value="view">View Details</option>
                                <option value="Approved">Approve</option>
                                <option value="Rejected">Reject</option>
                              </Form.Select>
                            ) : (
                              <button
                                className="view"
                                onClick={() => handleViewFIR(fir)}
                              >
                                <i className="fas fa-eye me-1"></i> View
                              </button>
                            )}
                            {actionLoading === fir.id && (
                              <Spinner animation="border" size="sm" />
                            )}
                          </div>
                        </td>
                        <td>
                          <div className="mgmt-actions">
                            <button
                              className="view"
                              onClick={() => handleDownloadPDF(fir)}
                              title="Download FIR as PDF"
                            >
                              <i className="fas fa-file-pdf me-1"></i> Download
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              </div>
            )}
      </Container>
      </div>

      {/* FIR Details Modal */}
      <Modal show={showViewModal} onHide={() => setShowViewModal(false)} centered size="md" dialogClassName="fir-view-modal">
        <Modal.Header closeButton style={{ background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)', color: '#FFFFFF', borderBottom: 'none', padding: '12px 18px' }}>
          <Modal.Title style={{ fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <i className="fas fa-file-invoice" style={{ color: '#60A5FA' }}></i>
            <span>{selectedFIR ? (selectedFIR.fir_number || `FIR-${String(selectedFIR.id).padStart(4, '0')}`) : 'FIR Details'}</span>
            {selectedFIR && (
              <Badge bg={getStatusVariant(selectedFIR.status)} style={{ fontSize: '0.7rem' }}>
                {selectedFIR.status}
              </Badge>
            )}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ padding: '16px 20px', background: '#FFFFFF' }}>
          {selectedFIR && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px', fontSize: '0.85rem' }}>
              <div>
                <span style={{ color: '#64748B', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase' }}>Crime Type</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0F172A' }}>{selectedFIR.crime_type || 'N/A'}</p>
              </div>
              <div>
                <span style={{ color: '#64748B', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase' }}>Workflow Stage</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0F172A' }}>{selectedFIR.workflow_stage || 'FIR Filed'}</p>
              </div>
              <div>
                <span style={{ color: '#64748B', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase' }}>Complainant</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0F172A' }}>{selectedFIR.complainant_name || selectedFIR.name || 'N/A'}</p>
              </div>
              <div>
                <span style={{ color: '#64748B', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase' }}>Phone</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0F172A' }}>{selectedFIR.complainant_phone || selectedFIR.number || 'N/A'}</p>
              </div>
              <div>
                <span style={{ color: '#64748B', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase' }}>Accused</span>
                <p style={{ margin: '2px 0 0', fontWeight: 700, color: '#DC2626' }}>{selectedFIR.accused || 'Unknown'}</p>
              </div>
              <div>
                <span style={{ color: '#64748B', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase' }}>Crime Date</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0F172A' }}>{selectedFIR.crime_date || formatDate(selectedFIR.created_at)}</p>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <span style={{ color: '#64748B', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase' }}>Location</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0F172A' }}>{selectedFIR.location || 'N/A'}</p>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <span style={{ color: '#64748B', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase' }}>Address</span>
                <p style={{ margin: '2px 0 0', fontWeight: 500, color: '#334155' }}>{selectedFIR.address || 'N/A'}</p>
              </div>
              {selectedFIR.crime_description && (
                <div style={{ gridColumn: '1 / -1', background: '#F8FAFC', borderRadius: 8, padding: '8px 12px', borderLeft: '3px solid #1D4ED8' }}>
                  <span style={{ color: '#64748B', fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase' }}>Description</span>
                  <p style={{ margin: '2px 0 0', fontWeight: 500, color: '#334155', lineHeight: 1.4 }}>{selectedFIR.crime_description}</p>
                </div>
              )}
            </div>
          )}
        </Modal.Body>
        <Modal.Footer style={{ background: '#F8FAFC', borderTop: '1px solid #E2E8F0', padding: '10px 18px', justifyContent: 'space-between' }}>
          <div>
            {selectedFIR && (
              <Button variant="outline-primary" size="sm" onClick={() => handleDownloadPDF(selectedFIR)} style={{ borderRadius: 8, fontWeight: 600 }}>
                <i className="fas fa-file-pdf me-1"></i> Download PDF
              </Button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {selectedFIR?.status === 'Sent' && (
              <>
                <Button variant="success" size="sm" onClick={() => { handleStatusChange(selectedFIR.id, 'Approved'); setShowViewModal(false); }} style={{ borderRadius: 8, fontWeight: 600 }}>
                  <i className="fas fa-check me-1"></i> Approve
                </Button>
                <Button variant="danger" size="sm" onClick={() => { handleStatusChange(selectedFIR.id, 'Rejected'); setShowViewModal(false); }} style={{ borderRadius: 8, fontWeight: 600 }}>
                  <i className="fas fa-times me-1"></i> Reject
                </Button>
              </>
            )}
            <Button variant="outline-secondary" size="sm" onClick={() => setShowViewModal(false)} style={{ borderRadius: 8, fontWeight: 600 }}>
              <i className="fas fa-times me-1"></i> Close
            </Button>
          </div>
        </Modal.Footer>
      </Modal>
    </>
  );
};

export default PoliceSentFIRs;
