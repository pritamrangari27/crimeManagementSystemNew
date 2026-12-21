import React, { useEffect, useState, useMemo, useCallback } from 'react';
import { Modal, Form, Spinner, Row, Col } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { ToastContainer, toast } from 'react-toastify';
import Sidebar from '../components/Sidebar';
import DigiLockerCard from '../components/DigiLockerCard';
import { advancedAPI, digilockerAPI } from '../api/client';
import { getCurrentUser, getUserRole } from '../utils/authService';
import { downloadRecordPDF } from '../utils/pdfExport';
import '../styles/dashboard.css';

const PURPOSES = [
  'Employment / Job Verification',
  'Passport / Visa Application',
  'Rental / Tenant Verification',
  'Higher Education',
  'Government Tender / License',
  'General Police Clearance',
];

const ID_TYPES = ['Aadhaar Card', 'PAN Card', 'Passport', 'Voter ID', 'Driving Licence'];

const getStatusBadgeStyle = (status) => {
  switch (status) {
    case 'Approved':
    case 'Cleared':
      return { bg: '#ECFDF5', color: '#047857', border: '#6EE7B7' };
    case 'Flagged':
    case 'Under Review':
      return { bg: '#FEF3C7', color: '#B45309', border: '#FCD34D' };
    case 'Rejected':
      return { bg: '#FEE2E2', color: '#B91C1C', border: '#FCA5A5' };
    default:
      return { bg: '#F1F5F9', color: '#334155', border: '#CBD5E1' };
  }
};

const NOCCertificate = () => {
  const navigate = useNavigate();
  const user = getCurrentUser();
  const role = getUserRole();
  const isAdmin = role === 'Admin';
  const isUser = role === 'User';

  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');

  // Apply modal (User)
  const [showApply, setShowApply] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    applicant_name: user?.username || '',
    email: user?.email || '',
    phone: user?.phone || '',
    address: user?.address || '',
    purpose: PURPOSES[0],
    id_type: ID_TYPES[0],
    id_number: '',
  });

  // View / Review modal
  const [selected, setSelected] = useState(null);
  const [selectedDigiDoc, setSelectedDigiDoc] = useState(null);
  const [reviewRemarks, setReviewRemarks] = useState('');
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    if (!selected?.user_id || isUser) {
      setSelectedDigiDoc(null);
      return;
    }
    digilockerAPI
      .getUserDocuments(selected.user_id)
      .then((res) => {
        const docs = res.data?.data || [];
        setSelectedDigiDoc(docs.find((d) => d.doc_type === 'AADHAAR') || null);
      })
      .catch(() => setSelectedDigiDoc(null));
  }, [selected, isUser]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = isUser ? await advancedAPI.getMyNOC() : await advancedAPI.getAllNOC();
      if (res.data?.status === 'success') {
        setApplications(res.data.data || []);
      }
    } catch {
      toast.error('Failed to load NOC applications');
    } finally {
      setLoading(false);
    }
  }, [isUser]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    if (statusFilter === 'All') return applications;
    return applications.filter((a) => a.status === statusFilter);
  }, [applications, statusFilter]);

  const stats = useMemo(() => ({
    total: applications.length,
    approved: applications.filter((a) => a.status === 'Approved').length,
    review: applications.filter((a) => a.status === 'Under Review').length,
    rejected: applications.filter((a) => a.status === 'Rejected').length,
  }), [applications]);

  const handleApply = async (e) => {
    e.preventDefault();
    if (!form.applicant_name.trim() || !form.purpose) {
      toast.warning('Applicant name and purpose are required.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await advancedAPI.applyNOC(form);
      if (res.data?.status === 'success') {
        const created = res.data.data;
        if (created.status === 'Approved') {
          toast.success(res.data.message);
        } else {
          toast.warning(res.data.message);
        }
        setShowApply(false);
        setSelected(created);
        loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit NOC application');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (status) => {
    if (!selected) return;
    setReviewing(true);
    try {
      const res = await advancedAPI.reviewNOC(selected.id, { status, remarks: reviewRemarks });
      if (res.data?.status === 'success') {
        toast.success(`Application marked as ${status}.`);
        setSelected(null);
        setReviewRemarks('');
        loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to review application');
    } finally {
      setReviewing(false);
    }
  };

  const handleDownloadPDF = (app) => {
    const isApproved = app.status === 'Approved';
    downloadRecordPDF({
      title: isApproved ? 'NO OBJECTION CERTIFICATE (NOC)' : 'NOC VERIFICATION REPORT',
      subtitle: `Certificate No: ${app.certificate_number} · Status: ${String(app.status || '').toUpperCase()}`,
      row: app,
      columns: [
        { label: 'Certificate Number', key: 'certificate_number' },
        { label: 'Applicant Name', key: 'applicant_name' },
        { label: 'Email Address', key: 'email' },
        { label: 'Phone Number', key: 'phone' },
        { label: 'Address', key: 'address' },
        { label: 'Purpose of NOC', key: 'purpose' },
        { label: 'ID Verification', value: (r) => `${r.id_type || 'ID'} — ${r.id_number || 'Provided on File'}` },
        { label: 'Criminal DB Matches', key: 'matched_criminals_count' },
        { label: 'Accused FIR Matches', key: 'matched_firs_count' },
        { label: 'Verification Check', key: 'verification_status' },
        { label: 'Final Status', key: 'status' },
        { label: 'Verified By', key: 'verified_by' },
        { label: 'Remarks', key: 'remarks' },
        { label: 'Issued Date', value: (r) => r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : 'N/A' },
      ],
      filename: `${String(app.certificate_number || `NOC_${app.id}`).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
    });
  };

  const parsedMatches = useMemo(() => {
    if (!selected?.matched_details) return { criminals: [], firs: [] };
    try {
      return JSON.parse(selected.matched_details);
    } catch {
      return { criminals: [], firs: [] };
    }
  }, [selected]);

  return (
    <>
      <Sidebar />
      <ToastContainer position="top-right" autoClose={3500} />
      <div className="with-sidebar">
        <div className="mgmt-container page-stagger">
          {/* Header */}
          <div className="mgmt-header" style={{ padding: '12px 18px', marginBottom: 12 }}>
            <div>
              <h2 style={{ fontSize: '1.18rem', margin: 0 }}>
                <i className="fas fa-certificate me-2" style={{ color: '#1D4ED8' }}></i>
                {isUser ? 'NOC / Police Clearance Certificate' : 'NOC Applications & Verification'}
              </h2>
              <p className="mb-0" style={{ fontSize: '0.82rem', color: '#64748B' }}>
                {isUser
                  ? 'Apply for a Police Clearance NOC — automatically verified against criminal & FIR records.'
                  : 'Review automated background checks and approve or reject flagged NOC applications.'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, marginLeft: 'auto', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="mgmt-btn-back"
                onClick={() => navigate(isAdmin ? '/admin/dashboard' : role === 'Police' ? '/police/dashboard' : '/user/dashboard')}
              >
                <i className="fas fa-arrow-left me-1"></i>Back
              </button>
              {isUser && (
                <button
                  type="button"
                  className="mgmt-btn-primary"
                  onClick={() => setShowApply(true)}
                >
                  <i className="fas fa-plus me-1"></i>Apply for NOC
                </button>
              )}
            </div>
          </div>

          {/* KPI Strip */}
          <div className="row g-2 mb-3">
            <div className="col-6 col-md-3">
              <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderLeft: '4px solid #1D4ED8', borderRadius: 10, padding: '12px 14px' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Total</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0F172A' }}>{stats.total}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderLeft: '4px solid #059669', borderRadius: 10, padding: '12px 14px' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Approved / Issued</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#047857' }}>{stats.approved}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderLeft: '4px solid #D97706', borderRadius: 10, padding: '12px 14px' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Under Review</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#B45309' }}>{stats.review}</div>
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderLeft: '4px solid #DC2626', borderRadius: 10, padding: '12px 14px' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Rejected</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#B91C1C' }}>{stats.rejected}</div>
              </div>
            </div>
          </div>

          {/* DigiLocker Aadhaar Quick Verification (User) */}
          {isUser && (
            <div style={{ marginBottom: 12 }}>
              <DigiLockerCard returnTo="/user/noc" compact />
            </div>
          )}

          {/* Filter Bar */}
          <div className="mgmt-controls" style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: 10, padding: '8px 12px', marginBottom: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#475569' }}>
              Showing {filtered.length} application{filtered.length === 1 ? '' : 's'}
            </span>
            <Form.Select
              className="mgmt-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ width: 175, fontSize: '0.84rem', border: '1.5px solid #CBD5E1', borderRadius: 8 }}
            >
              <option value="All">All Statuses</option>
              <option value="Approved">Approved</option>
              <option value="Under Review">Under Review</option>
              <option value="Rejected">Rejected</option>
            </Form.Select>
          </div>

          {/* Applications Table */}
          <div className="mgmt-table-wrap" style={{ background: '#FFFFFF', border: '1.5px solid #CBD5E1', borderRadius: 12, overflow: 'hidden' }}>
            {loading ? (
              <div style={{ padding: 40, textAlign: 'center', color: '#64748B' }}>
                <Spinner animation="border" size="sm" className="me-2" />Loading NOC applications...
              </div>
            ) : filtered.length === 0 ? (
              <div style={{ padding: 48, textAlign: 'center', color: '#64748B' }}>
                <i className="fas fa-certificate fa-2x mb-2" style={{ color: '#1D4ED8', opacity: 0.4 }}></i>
                <div style={{ fontWeight: 700, color: '#0F172A' }}>No NOC Applications Yet</div>
                {isUser && (
                  <div style={{ fontSize: '0.82rem', marginTop: 4 }}>
                    Click <strong>+ Apply for NOC</strong> to run an automated verification and generate your certificate.
                  </div>
                )}
              </div>
            ) : (
              <div className="mgmt-table-scroll">
                <table className="mgmt-table">
                  <thead>
                    <tr>
                      <th>Certificate No.</th>
                      <th>Applicant</th>
                      <th>Purpose</th>
                      <th>DB Check</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'center' }}>Action</th>
                      <th style={{ textAlign: 'center' }}>Download</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((app) => {
                      const st = getStatusBadgeStyle(app.status);
                      const vs = getStatusBadgeStyle(app.verification_status);
                      return (
                        <tr key={app.id}>
                          <td style={{ fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap' }}>{app.certificate_number}</td>
                          <td>
                            <div style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.84rem' }}>{app.applicant_name}</div>
                            <div style={{ fontSize: '0.73rem', color: '#64748B' }}>{app.phone || app.email || '—'}</div>
                          </td>
                          <td style={{ fontSize: '0.82rem', color: '#334155' }}>{app.purpose}</td>
                          <td>
                            <span className="mgmt-badge" style={{ background: vs.bg, color: vs.color, border: `1px solid ${vs.border}`, whiteSpace: 'nowrap' }}>
                              {app.verification_status} ({Number(app.matched_criminals_count || 0) + Number(app.matched_firs_count || 0)})
                            </span>
                          </td>
                          <td>
                            <span className="mgmt-badge" style={{ background: st.bg, color: st.color, border: `1px solid ${st.border}`, whiteSpace: 'nowrap' }}>
                              {app.status}
                            </span>
                          </td>
                          <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              onClick={() => { setSelected(app); setReviewRemarks(app.remarks || ''); }}
                              style={{ padding: '5px 11px', borderRadius: 7, background: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
                            >
                              <i className="fas fa-eye me-1"></i>{isAdmin && app.status === 'Under Review' ? 'Review' : 'View'}
                            </button>
                          </td>
                          <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              onClick={() => handleDownloadPDF(app)}
                              style={{ padding: '5px 11px', borderRadius: 7, background: '#FEF2F2', color: '#DC2626', border: '1px solid #FECACA', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
                            >
                              <i className="fas fa-file-pdf me-1"></i>PDF
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Apply for NOC Modal (User) */}
      <Modal show={showApply} onHide={() => setShowApply(false)} centered size="lg">
        <Modal.Header closeButton style={{ background: '#0F172A', color: '#FFFFFF', borderBottom: 'none' }}>
          <Modal.Title style={{ fontSize: '1rem', fontWeight: 700 }}>
            <i className="fas fa-certificate me-2"></i>Apply for Police Clearance / NOC
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleApply}>
          <Modal.Body style={{ padding: '18px 20px' }}>
            <div style={{ fontSize: '0.82rem', color: '#1E3A8A', background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 8, padding: '9px 12px', marginBottom: 14 }}>
              Our system automatically cross-checks your name, phone, and email against all <strong>Criminal Records</strong> and <strong>FIR Records</strong> to verify and generate your NOC report.
            </div>
            <Row className="g-3">
              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Full Name *</Form.Label>
                <Form.Control
                  required
                  value={form.applicant_name}
                  onChange={(e) => setForm({ ...form, applicant_name: e.target.value })}
                />
              </Col>
              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Purpose of NOC *</Form.Label>
                <Form.Select
                  value={form.purpose}
                  onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                >
                  {PURPOSES.map((p) => <option key={p} value={p}>{p}</option>)}
                </Form.Select>
              </Col>
              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Phone Number</Form.Label>
                <Form.Control
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="10-digit mobile number"
                />
              </Col>
              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Email Address</Form.Label>
                <Form.Control
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </Col>
              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>ID Proof Type</Form.Label>
                <Form.Select
                  value={form.id_type}
                  onChange={(e) => setForm({ ...form, id_type: e.target.value })}
                >
                  {ID_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </Form.Select>
              </Col>
              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>ID Number (Optional)</Form.Label>
                <Form.Control
                  value={form.id_number}
                  onChange={(e) => setForm({ ...form, id_number: e.target.value })}
                  placeholder="e.g., last 4 digits or ID reference"
                />
              </Col>
              <Col md={12}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Current Address</Form.Label>
                <Form.Control
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <button type="button" className="mgmt-btn-back" onClick={() => setShowApply(false)}>Cancel</button>
            <button type="submit" className="mgmt-btn-primary" disabled={submitting}>
              {submitting ? <><Spinner animation="border" size="sm" className="me-1" />Verifying...</> : <><i className="fas fa-shield-alt me-1"></i>Verify &amp; Generate NOC</>}
            </button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* View / Review Report Modal */}
      <Modal show={Boolean(selected)} onHide={() => setSelected(null)} centered size="lg">
        <Modal.Header closeButton style={{ background: selected?.status === 'Approved' ? '#047857' : selected?.status === 'Rejected' ? '#B91C1C' : '#B45309', color: '#FFFFFF', borderBottom: 'none' }}>
          <Modal.Title style={{ fontSize: '1rem', fontWeight: 700 }}>
            <i className={`fas ${selected?.status === 'Approved' ? 'fa-check-circle' : 'fa-file-alt'} me-2`}></i>
            {selected?.certificate_number} — {selected?.status}
          </Modal.Title>
        </Modal.Header>
        {selected && (
          <Modal.Body style={{ padding: '18px 20px' }}>
            <div className="row g-2 mb-3" style={{ fontSize: '0.86rem' }}>
              <div className="col-6"><strong>Applicant:</strong> {selected.applicant_name}</div>
              <div className="col-6"><strong>Purpose:</strong> {selected.purpose}</div>
              <div className="col-6"><strong>Phone:</strong> {selected.phone || '—'}</div>
              <div className="col-6"><strong>Email:</strong> {selected.email || '—'}</div>
              <div className="col-6"><strong>Criminal DB Matches:</strong> {selected.matched_criminals_count || 0}</div>
              <div className="col-6"><strong>Accused FIR Matches:</strong> {selected.matched_firs_count || 0}</div>
              <div className="col-12"><strong>Verified By:</strong> {selected.verified_by}</div>
              <div className="col-12"><strong>Remarks:</strong> {selected.remarks}</div>
            </div>

            {((parsedMatches.criminals || []).length > 0 || (parsedMatches.firs || []).length > 0) && (
              <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '10px 14px', marginBottom: 12, fontSize: '0.8rem', color: '#7F1D1D' }}>
                <div style={{ fontWeight: 800, marginBottom: 4 }}>Flagged System Matches:</div>
                {(parsedMatches.criminals || []).map((c) => (
                  <div key={`c-${c.id}`}>• Criminal Record: <strong>{c.name}</strong> — {c.crime} ({c.status})</div>
                ))}
                {(parsedMatches.firs || []).map((f) => (
                  <div key={`f-${f.id}`}>• FIR Record: <strong>{f.fir_number}</strong> — {f.crime} ({f.status})</div>
                ))}
              </div>
            )}

            {!isUser && (
              <div style={{ background: selectedDigiDoc ? '#ECFDF5' : '#F8FAFC', border: `1px solid ${selectedDigiDoc ? '#6EE7B7' : '#CBD5E1'}`, borderRadius: 8, padding: '10px 14px', marginBottom: 12, fontSize: '0.8rem' }}>
                {selectedDigiDoc ? (
                  <div style={{ color: '#065F46' }}>
                    <strong><i className="fas fa-check-circle me-1"></i>DigiLocker Aadhaar Verified:</strong>{' '}
                    {selectedDigiDoc.holder_name} · {selectedDigiDoc.doc_number_masked}
                    {selectedDigiDoc.dob ? ` · DOB: ${selectedDigiDoc.dob}` : ''}
                    {selectedDigiDoc.address ? ` · ${selectedDigiDoc.address}` : ''}
                  </div>
                ) : (
                  <div style={{ color: '#64748B' }}>
                    <i className="fas fa-info-circle me-1"></i>Applicant has not verified Aadhaar via DigiLocker yet.
                  </div>
                )}
              </div>
            )}

            {isAdmin && selected.status === 'Under Review' && (
              <Form.Group className="mt-2">
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Admin Review Remarks</Form.Label>
                <Form.Control
                  value={reviewRemarks}
                  onChange={(e) => setReviewRemarks(e.target.value)}
                  placeholder="Enter reason for approval or rejection..."
                />
              </Form.Group>
            )}
          </Modal.Body>
        )}
        <Modal.Footer>
          <button
            type="button"
            onClick={() => selected && handleDownloadPDF(selected)}
            style={{ padding: '7px 14px', borderRadius: 8, background: '#FEF2F2', color: '#DC2626', border: '1px solid #FECACA', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
          >
            <i className="fas fa-file-pdf me-1"></i>Download Report PDF
          </button>
          {isAdmin && selected?.status === 'Under Review' && (
            <>
              <button
                type="button"
                disabled={reviewing}
                onClick={() => handleReview('Rejected')}
                style={{ padding: '7px 14px', borderRadius: 8, background: '#DC2626', color: '#FFFFFF', border: 'none', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
              >
                <i className="fas fa-times me-1"></i>Reject
              </button>
              <button
                type="button"
                disabled={reviewing}
                onClick={() => handleReview('Approved')}
                style={{ padding: '7px 14px', borderRadius: 8, background: '#059669', color: '#FFFFFF', border: 'none', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
              >
                <i className="fas fa-check me-1"></i>Approve NOC
              </button>
            </>
          )}
          <button type="button" className="mgmt-btn-back" onClick={() => setSelected(null)}>Close</button>
        </Modal.Footer>
      </Modal>
    </>
  );
};

export default NOCCertificate;
