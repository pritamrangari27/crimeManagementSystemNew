import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Container, Modal, Form, Row, Col, Button, Badge, Table, Spinner } from 'react-bootstrap';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import { firsAPI, advancedAPI } from '../api/client';
import { downloadCSV } from '../utils/csvExport';
import { downloadRecordPDF } from '../utils/pdfExport';
import { CRIME_TYPES } from '../constants/crimeTypes';
import Sidebar from '../components/Sidebar';
import '../styles/dashboard.css';

const FIRManagement = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [firs, setFirs] = useState([]);
  const [allFirs, setAllFirs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState(searchParams.get('status') || '');
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showViewModal, setShowViewModal] = useState(false);
  const [viewingFIR, setViewingFIR] = useState(null);
  const [watchlistMap, setWatchlistMap] = useState({});
  const [formData, setFormData] = useState({
    crime_type: '',
    crime_date: '',
    location: '',
    crime_description: '',
    complainant_name: '',
    complainant_phone: '',
    accused: '',
    priority: 'Medium'
  });

  useEffect(() => {
    fetchFIRs();
  }, [filterStatus]);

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

  const fetchFIRs = async () => {
    try {
      const user = JSON.parse(sessionStorage.getItem('authUser'));
      const role = sessionStorage.getItem('userRole');
      let response;
      
      // Admin sees all FIRs, Police sees only their assigned
      if (role === 'Admin') {
        if (filterStatus) {
          response = await firsAPI.getByStatus(filterStatus);
        } else {
          response = await firsAPI.getAll();
        }
      } else if (role === 'Police') {
        // Police officers see only their assigned FIRs
        response = await firsAPI.getMyAssigned();
      } else {
        throw new Error('Unauthorized: Insufficient permissions');
      }
      
      if (response.data.status === 'success' && Array.isArray(response.data.data)) {
        setAllFirs(response.data.data);
        setFirs(response.data.data);
      } else if (Array.isArray(response.data)) {
        setAllFirs(response.data);
        setFirs(response.data);
      }
    } catch (error) {
      console.error('Error fetching FIRs:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleFormChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleCreateFIR = async (e) => {
    e.preventDefault();
    try {
      const user = JSON.parse(sessionStorage.getItem('authUser'));
      await firsAPI.create({
        user_id: user.id,
        ...formData
      });
      toast.success('FIR created successfully!');
      setFormData({
        crime_type: '',
        crime_date: '',
        location: '',
        crime_description: '',
        complainant_name: '',
        complainant_phone: '',
        accused: '',
        priority: 'Medium'
      });
      setShowForm(false);
      fetchFIRs();
    } catch (error) {
      toast.error('Error: ' + (error.response?.data?.message || 'Failed to create FIR'));
    }
  };

  const handleSearch = (e) => {
    const query = e.target.value;
    setSearchQuery(query);

    if (query.trim()) {
      const q = query.toLowerCase();
      setFirs(allFirs.filter(fir =>
        Object.values(fir).some(v => String(v || '').toLowerCase().includes(q))
      ));
    } else {
      setFirs(allFirs);
    }
  };

  const handleViewFIR = (fir) => {
    setViewingFIR(fir);
    setShowViewModal(true);
  };

  const firColumns = [
    { label: 'FIR Number', value: (f) => f.fir_number || `FIR-${String(f.id).padStart(4, '0')}` },
    { label: 'Crime Type', key: 'crime_type' },
    { label: 'Status', key: 'status' },
    { label: 'Workflow Stage', key: 'workflow_stage' },
    { label: 'Complainant Name', key: 'complainant_name' },
    { label: 'Complainant Phone', key: 'complainant_phone' },
    { label: 'Accused', key: 'accused' },
    { label: 'Station', key: 'station_name' },
    { label: 'Location', key: 'location' },
    { label: 'Crime Date', key: 'crime_date' },
    { label: 'Crime Time', key: 'crime_time' },
    { label: 'Description', key: 'crime_description' },
  ];

  const handleDownloadAll = () => {
    if (firs.length === 0) {
      toast.info('No FIR records to download');
      return;
    }
    downloadCSV(firs, firColumns, 'firs_data.csv');
    toast.success(`Downloaded ${firs.length} FIR records`);
  };

  const handleDownloadOne = (fir) => {
    const code = fir.fir_number || `FIR-${String(fir.id).padStart(4, '0')}`;
    const safeName = code.replace(/[^a-z0-9_-]+/gi, '_');
    downloadRecordPDF({
      title: `FIR Report — ${code}`,
      subtitle: `Crime Type: ${fir.crime_type || 'N/A'} | Status: ${fir.status || 'Pending'}`,
      row: fir,
      columns: firColumns,
      filename: `${safeName}_record.pdf`,
    });
  };

  return (
    <>
      <Sidebar />
      <div className="with-sidebar">
        <Container fluid className="mgmt-container page-stagger">
      <div className="mgmt-header">
        <h2>FIR Management</h2>
        <div className="mgmt-header-actions" style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          <button className="mgmt-btn-back" onClick={() => navigate(-1)}>
            <i className="fas fa-arrow-left me-2"></i>Back
          </button>
          <button className="mgmt-btn-back" onClick={handleDownloadAll} title="Download all displayed FIRs as CSV">
            <i className="fas fa-download me-2"></i>Download CSV
          </button>
          <button className="mgmt-btn-primary" onClick={() => setShowForm(true)}>
            <i className="fas fa-plus me-2"></i>File FIR
          </button>
        </div>
      </div>

      <Modal show={showForm} onHide={() => setShowForm(false)} size="lg">
        <Modal.Header closeButton>
          <Modal.Title>File New FIR</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form onSubmit={handleCreateFIR}>
            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Crime Type *</Form.Label>
                  <Form.Select
                    name="crime_type"
                    value={formData.crime_type}
                    onChange={handleFormChange}
                    required
                  >
                    <option value="">-- Select Crime Type --</option>
                    {CRIME_TYPES.map((crime) => (
                      <option key={crime.value} value={crime.value}>
                        {crime.label}
                      </option>
                    ))}
                  </Form.Select>
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Crime Date *</Form.Label>
                  <Form.Control
                    type="date"
                    name="crime_date"
                    value={formData.crime_date}
                    onChange={handleFormChange}
                    required
                  />
                </Form.Group>
              </Col>
            </Row>

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Complainant Name</Form.Label>
                  <Form.Control
                    type="text"
                    name="complainant_name"
                    value={formData.complainant_name}
                    onChange={handleFormChange}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Accused Name</Form.Label>
                  <Form.Control
                    type="text"
                    name="accused"
                    value={formData.accused}
                    onChange={handleFormChange}
                  />
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-3">
              <Form.Label>Crime Location *</Form.Label>
              <Form.Control
                type="text"
                name="location"
                value={formData.location}
                onChange={handleFormChange}
                required
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Description</Form.Label>
              <Form.Control
                as="textarea"
                name="crime_description"
                rows={3}
                value={formData.crime_description}
                onChange={handleFormChange}
              />
            </Form.Group>

            <Row>
              <Col md={6}>
                <Form.Group className="mb-3">
                  <Form.Label>Complainant Phone</Form.Label>
                  <Form.Control
                    type="text"
                    name="complainant_phone"
                    value={formData.complainant_phone}
                    onChange={handleFormChange}
                  />
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-3">
              <Form.Label>Priority</Form.Label>
              <Form.Select
                name="priority"
                value={formData.priority}
                onChange={handleFormChange}
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </Form.Select>
            </Form.Group>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowForm(false)}>
            Close
          </Button>
          <Button variant="success" onClick={(e) => handleCreateFIR(e)}>
            File FIR
          </Button>
        </Modal.Footer>
      </Modal>

      <div className="mgmt-controls">
          <input
            type="text"
            className="mgmt-search"
            placeholder="&#128269; Search by crime type, victim name, accused name..."
            value={searchQuery}
            onChange={handleSearch}
          />
          <select
            className="mgmt-filter"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
          >
            <option value="">All FIRs</option>
            <option value="Sent">Sent</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>
      </div>

      <div className="mgmt-table-wrap">
        {loading ? (
          <div className="cm-inline-loader">
            <Spinner animation="border" role="status" aria-label="Loading FIRs" />
            <span>Loading FIR records...</span>
          </div>
        ) : (
        <div className="mgmt-table-scroll">
      <table className="mgmt-table">
        <thead>
          <tr>
            <th>Sr. No.</th>
            <th>FIR Number</th>
            <th>Crime Type</th>
            <th>Status</th>
            <th>Action</th>
            <th>Download</th>
          </tr>
        </thead>
        <tbody>
          {firs.length > 0 ? (
            firs.map((fir, idx) => (
              <tr key={fir.id}>
                <td>{idx + 1}</td>
                <td>
                  FIR-{String(fir.id).padStart(4, '0')}
                  {fir.accused && watchlistMap[fir.accused.trim().toLowerCase()] && (
                    <span
                      title={`Repeat Offender (${watchlistMap[fir.accused.trim().toLowerCase()].count} linked records)`}
                      style={{
                        marginLeft: 6,
                        padding: '1px 6px',
                        borderRadius: 999,
                        fontSize: '0.65rem',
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
                <td>{fir.crime_type}</td>
                <td><span className="badge" style={{ background: fir.status === 'Open' ? '#ef4444' : fir.status === 'Under Investigation' ? '#f59e0b' : '#10b981' }}>{fir.status || 'Pending'}</span></td>
                <td>
                  <div className="mgmt-actions">
                    <button
                      onClick={() => handleViewFIR(fir)}
                      className="view"
                    >
                      <i className="fas fa-eye"></i> View
                    </button>
                  </div>
                </td>
                <td>
                  <div className="mgmt-actions">
                    <button
                      onClick={() => handleDownloadOne(fir)}
                      className="view"
                      title="Download FIR record as PDF"
                    >
                      <i className="fas fa-file-pdf"></i> Download
                    </button>
                  </div>
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan="6" className="mgmt-empty">
                No FIRs found
              </td>
            </tr>
          )}
        </tbody>
      </table>
      </div>
        )}
      </div>

      <Modal show={showViewModal} onHide={() => setShowViewModal(false)} centered size="md" dialogClassName="fir-view-modal">
        <Modal.Header closeButton style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)', padding: '12px 18px', borderBottom: 'none' }}>
          <Modal.Title style={{ color: 'white', fontSize: '1rem', fontWeight: 700 }}>
            <i className="fas fa-file-invoice me-2" style={{ color: '#10b981' }}></i>
            FIR Details
            {viewingFIR && (
              <span className={`badge bg-${viewingFIR.status === 'Approved' ? 'success' : viewingFIR.status === 'Rejected' ? 'danger' : 'info'} ms-2`} style={{ fontSize: '0.7rem', padding: '4px 8px', verticalAlign: 'middle' }}>
                {viewingFIR.status}
              </span>
            )}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ padding: '16px 20px', background: '#ffffff' }}>
          {viewingFIR && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px 16px', fontSize: '0.85rem' }}>
              {/* Row 1 */}
              <div>
                <span style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>FIR Number</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0f172a' }}>FIR-{String(viewingFIR.id).padStart(4, '0')}</p>
              </div>
              <div>
                <span style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Crime Type</span>
                <p style={{ margin: '2px 0 0' }}><span className="badge bg-danger" style={{ fontSize: '0.75rem', padding: '3px 8px' }}>{viewingFIR.crime_type}</span></p>
              </div>
              {/* Row 2 */}
              <div>
                <span style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Crime Date</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0f172a' }}><i className="far fa-calendar me-1" style={{ color: '#3b82f6', fontSize: '0.8rem' }}></i>{viewingFIR.crime_date || 'N/A'}</p>
              </div>
              <div>
                <span style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Crime Location</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0f172a' }}><i className="fas fa-map-pin me-1" style={{ color: '#f59e0b', fontSize: '0.8rem' }}></i>{viewingFIR.location || 'N/A'}</p>
              </div>
              {/* Description - full width */}
              <div style={{ gridColumn: '1 / -1', background: '#f8fafc', borderRadius: '8px', padding: '8px 12px', borderLeft: '3px solid #10b981' }}>
                <span style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Description</span>
                <p style={{ margin: '2px 0 0', fontWeight: 500, color: '#334155', lineHeight: 1.4, fontSize: '0.84rem' }}>{viewingFIR.crime_description || 'N/A'}</p>
              </div>
              {/* Divider */}
              <div style={{ gridColumn: '1 / -1', borderTop: '1px solid #e2e8f0', margin: '2px 0' }}></div>
              {/* Victim Info */}
              <div>
                <span style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Complainant Name</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0f172a' }}><i className="fas fa-user-shield me-1" style={{ color: '#10b981', fontSize: '0.8rem' }}></i>{viewingFIR.complainant_name || viewingFIR.name || 'N/A'}</p>
              </div>
              <div>
                <span style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Complainant Phone</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0f172a' }}><i className="fas fa-phone me-1" style={{ color: '#10b981', fontSize: '0.8rem' }}></i>{viewingFIR.complainant_phone || viewingFIR.number || 'N/A'}</p>
              </div>
              {/* Divider */}
              <div style={{ gridColumn: '1 / -1', borderTop: '1px solid #e2e8f0', margin: '2px 0' }}></div>
              {/* Accused & Filing */}
              <div>
                <span style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Accused Name</span>
                <p style={{ margin: '2px 0 0', fontWeight: 700, color: '#ef4444' }}><i className="fas fa-user-secret me-1" style={{ fontSize: '0.8rem' }}></i>{viewingFIR.accused || viewingFIR.accused_name || '-'}</p>
              </div>
              <div>
                <span style={{ color: '#94a3b8', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Filed On</span>
                <p style={{ margin: '2px 0 0', fontWeight: 600, color: '#0f172a' }}><i className="far fa-clock me-1" style={{ color: '#f59e0b', fontSize: '0.8rem' }}></i>{viewingFIR.created_at ? new Date(viewingFIR.created_at).toLocaleDateString() : 'N/A'}</p>
              </div>
            </div>
          )}
        </Modal.Body>
        <Modal.Footer style={{ background: '#f8fafc', borderTop: '1px solid #e2e8f0', padding: '10px 20px', justifyContent: 'center' }}>
          <Button variant="outline-secondary" size="sm" onClick={() => setShowViewModal(false)} style={{ borderRadius: '8px', padding: '5px 20px', fontWeight: 600 }}>
            <i className="fas fa-times me-1"></i>Close
          </Button>
        </Modal.Footer>
      </Modal>
        </Container>
      </div>
      <ToastContainer position="top-right" autoClose={3000} hideProgressBar={false} newestOnTop closeOnClick pauseOnHover theme="colored" />
    </>
  );
};

export default FIRManagement;
