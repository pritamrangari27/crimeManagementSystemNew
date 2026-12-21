import React, { useEffect, useState, useMemo } from 'react';
import { Modal, Form, Spinner, Row, Col } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { ToastContainer, toast } from 'react-toastify';
import Sidebar from '../components/Sidebar';
import { advancedAPI, firsAPI, policeAPI } from '../api/client';
import { getUserRole } from '../utils/authService';
import { downloadCSV } from '../utils/csvExport';
import { downloadRecordPDF } from '../utils/pdfExport';
import '../styles/dashboard.css';

const HEARING_TYPES = [
  'First Hearing',
  'Witness Testimony',
  'Evidence Review',
  'Charge Sheet Hearing',
  'Bail Hearing',
  'Final Arguments',
  'Verdict',
];

const STATUS_OPTIONS = ['Scheduled', 'Reminded', 'Adjourned', 'Completed', 'Cancelled'];

const getDaysBadge = (dateStr, status) => {
  if (!dateStr || status === 'Completed' || status === 'Cancelled') return null;
  const target = new Date(`${dateStr}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff = Math.round((target - today) / (1000 * 60 * 60 * 24));
  if (diff < 0) return { label: `${Math.abs(diff)}d ago`, bg: '#F1F5F9', color: '#475569' };
  if (diff === 0) return { label: 'Today', bg: '#FEE2E2', color: '#B91C1C' };
  if (diff === 1) return { label: 'Tomorrow', bg: '#FEF3C7', color: '#B45309' };
  if (diff <= 7) return { label: `In ${diff}d`, bg: '#DBEAFE', color: '#1D4ED8' };
  return { label: `In ${diff}d`, bg: '#ECFDF5', color: '#047857' };
};

const getStatusStyle = (status) => {
  switch (status) {
    case 'Reminded':
      return { bg: '#DBEAFE', color: '#1D4ED8', border: '#93C5FD' };
    case 'Completed':
      return { bg: '#ECFDF5', color: '#047857', border: '#6EE7B7' };
    case 'Adjourned':
      return { bg: '#FEF3C7', color: '#B45309', border: '#FCD34D' };
    case 'Cancelled':
      return { bg: '#FEE2E2', color: '#B91C1C', border: '#FCA5A5' };
    default:
      return { bg: '#F1F5F9', color: '#334155', border: '#CBD5E1' };
  }
};

const CourtHearings = () => {
  const navigate = useNavigate();
  const userRole = getUserRole();
  const [hearings, setHearings] = useState([]);
  const [firs, setFirs] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [remindingId, setRemindingId] = useState(null);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fir_id: '',
    court_name: '',
    judge_name: '',
    hearing_date: '',
    hearing_time: '10:30 AM',
    hearing_type: 'Witness Testimony',
    investigating_officer_id: '',
    investigating_officer_name: '',
    investigating_officer_phone: '',
    investigating_officer_email: '',
    witness_names: '',
    witness_contacts: '',
    status: 'Scheduled',
    notes: '',
    send_reminder: true,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [hRes, fRes, pRes] = await Promise.allSettled([
        advancedAPI.getHearings(),
        firsAPI.getAll(),
        policeAPI.getAll(),
      ]);
      if (hRes.status === 'fulfilled' && hRes.value.data?.status === 'success') {
        setHearings(hRes.value.data.data || []);
      }
      if (fRes.status === 'fulfilled') {
        const list = fRes.value.data?.data || fRes.value.data || [];
        setFirs(Array.isArray(list) ? list : []);
      }
      if (pRes.status === 'fulfilled') {
        const list = pRes.value.data?.data || pRes.value.data || [];
        setOfficers(Array.isArray(list) ? list : []);
      }
    } catch {
      toast.error('Failed to load court hearings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredHearings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hearings.filter((h) => {
      if (statusFilter !== 'All' && h.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(h.fir_number || '').toLowerCase().includes(q) ||
        String(h.case_title || '').toLowerCase().includes(q) ||
        String(h.court_name || '').toLowerCase().includes(q) ||
        String(h.investigating_officer_name || '').toLowerCase().includes(q) ||
        String(h.witness_names || '').toLowerCase().includes(q)
      );
    });
  }, [hearings, search, statusFilter]);

  const stats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const in7Days = hearings.filter((h) => {
      if (!h.hearing_date || h.status === 'Completed' || h.status === 'Cancelled') return false;
      const d = new Date(`${h.hearing_date}T00:00:00`);
      const diff = (d - today) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff <= 7;
    }).length;
    const testimony = hearings.filter((h) => h.hearing_type === 'Witness Testimony').length;
    const reminded = hearings.reduce((acc, h) => acc + Number(h.reminder_count || 0), 0);
    return { total: hearings.length, in7Days, testimony, reminded };
  }, [hearings]);

  const openScheduleModal = () => {
    setEditing(null);
    setForm({
      fir_id: '',
      court_name: '',
      judge_name: '',
      hearing_date: '',
      hearing_time: '10:30 AM',
      hearing_type: 'Witness Testimony',
      investigating_officer_id: '',
      investigating_officer_name: '',
      investigating_officer_phone: '',
      investigating_officer_email: '',
      witness_names: '',
      witness_contacts: '',
      status: 'Scheduled',
      notes: '',
      send_reminder: true,
    });
    setShowModal(true);
  };

  const openEditModal = (h) => {
    setEditing(h);
    setForm({
      fir_id: h.fir_id || '',
      court_name: h.court_name || '',
      judge_name: h.judge_name || '',
      hearing_date: h.hearing_date || '',
      hearing_time: h.hearing_time || '10:30 AM',
      hearing_type: h.hearing_type || 'Witness Testimony',
      investigating_officer_id: h.investigating_officer_id || '',
      investigating_officer_name: h.investigating_officer_name || '',
      investigating_officer_phone: h.investigating_officer_phone || '',
      investigating_officer_email: h.investigating_officer_email || '',
      witness_names: h.witness_names || '',
      witness_contacts: h.witness_contacts || '',
      status: h.status || 'Scheduled',
      notes: h.notes || '',
      send_reminder: false,
    });
    setShowModal(true);
  };

  const handleSelectOfficer = (policeId) => {
    const found = officers.find((o) => String(o.police_id) === String(policeId));
    if (found) {
      setForm((prev) => ({
        ...prev,
        investigating_officer_id: found.police_id,
        investigating_officer_name: found.name || '',
        investigating_officer_phone: found.phone || '',
        investigating_officer_email: found.email || '',
      }));
    } else {
      setForm((prev) => ({ ...prev, investigating_officer_id: policeId }));
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.court_name || !form.hearing_date || (!editing && !form.fir_id)) {
      toast.warning('Please select an FIR, court name, and hearing date.');
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const res = await advancedAPI.updateHearing(editing.id, form);
        if (res.data?.status === 'success') {
          toast.success('Court hearing updated!');
          setShowModal(false);
          loadData();
        }
      } else {
        const res = await advancedAPI.createHearing(form);
        if (res.data?.status === 'success') {
          toast.success(res.data.message || 'Hearing scheduled!');
          setShowModal(false);
          loadData();
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save hearing');
    } finally {
      setSaving(false);
    }
  };

  const handleSendReminder = async (h) => {
    setRemindingId(h.id);
    try {
      const res = await advancedAPI.remindHearing(h.id);
      if (res.data?.status === 'success') {
        toast.success(res.data.message || 'Summons reminders sent!');
        loadData();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send reminder');
    } finally {
      setRemindingId(null);
    }
  };

  const handleDownloadCSV = () => {
    downloadCSV(
      filteredHearings,
      [
        { label: 'FIR Number', key: 'fir_number' },
        { label: 'Case Title', key: 'case_title' },
        { label: 'Court', key: 'court_name' },
        { label: 'Judge', key: 'judge_name' },
        { label: 'Hearing Date', key: 'hearing_date' },
        { label: 'Time', key: 'hearing_time' },
        { label: 'Type', key: 'hearing_type' },
        { label: 'Investigating Officer', key: 'investigating_officer_name' },
        { label: 'Officer Phone', key: 'investigating_officer_phone' },
        { label: 'Witnesses', key: 'witness_names' },
        { label: 'Witness Contacts', key: 'witness_contacts' },
        { label: 'Status', key: 'status' },
        { label: 'Reminders Sent', key: 'reminder_count' },
        { label: 'Channels', key: 'reminder_channels' },
      ],
      `court-hearings-${new Date().toISOString().split('T')[0]}.csv`
    );
  };

  const handleDownloadSummonsPDF = (h) => {
    downloadRecordPDF({
      title: `Court Summons — ${h.fir_number}`,
      subtitle: `${h.court_name} · ${h.hearing_type}`,
      row: h,
      columns: [
        { label: 'FIR Number', key: 'fir_number' },
        { label: 'Case Title', key: 'case_title' },
        { label: 'Workflow Stage', key: 'fir_workflow_stage' },
        { label: 'Court Name', key: 'court_name' },
        { label: 'Presiding Judge', key: 'judge_name' },
        { label: 'Hearing Date', key: 'hearing_date' },
        { label: 'Hearing Time', key: 'hearing_time' },
        { label: 'Hearing Type', key: 'hearing_type' },
        { label: 'Investigating Officer', key: 'investigating_officer_name' },
        { label: 'Officer Phone', key: 'investigating_officer_phone' },
        { label: 'Officer Email', key: 'investigating_officer_email' },
        { label: 'Witnesses Required', key: 'witness_names' },
        { label: 'Witness Contacts', key: 'witness_contacts' },
        { label: 'Status', key: 'status' },
        { label: 'Reminders Sent', value: (r) => `${r.reminder_count || 0} (${r.reminder_channels || 'Not sent yet'})` },
        { label: 'Instructions / Notes', key: 'notes' },
      ],
      filename: `summons-${String(h.fir_number || h.id).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`,
    });
  };

  return (
    <>
      <Sidebar />
      <ToastContainer position="top-right" autoClose={3000} />
      <div className="with-sidebar">
        <div className="mgmt-container page-stagger">
        {/* Header Card */}
        <div className="mgmt-header">
          <div>
            <h2>
              <i className="fas fa-gavel me-2" style={{ color: '#1D4ED8' }}></i>
              Court Hearing &amp; Summons Tracker
            </h2>
            <p className="mb-0" style={{ fontSize: '0.84rem', color: '#64748B' }}>
              Sync FIR cases with court dates and send SMS / System Mail / Bell reminders to officers &amp; witnesses.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="mgmt-btn-back"
              onClick={() => navigate(userRole === 'Admin' ? '/admin/dashboard' : '/police/dashboard')}
            >
              <i className="fas fa-arrow-left me-1"></i>Back
            </button>
            <button type="button" className="mgmt-btn-back" onClick={handleDownloadCSV} disabled={filteredHearings.length === 0}>
              <i className="fas fa-download me-1"></i>Download CSV
            </button>
            <button type="button" className="mgmt-btn-primary" onClick={openScheduleModal}>
              <i className="fas fa-plus me-1"></i>Schedule Hearing
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="row g-2 mb-3">
          <div className="col-6 col-md-3">
            <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderLeft: '4px solid #1D4ED8', borderRadius: 12, padding: '14px 16px', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748B' }}>Total Hearings</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#0F172A' }}>{stats.total}</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderLeft: '4px solid #D97706', borderRadius: 12, padding: '14px 16px', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748B' }}>Next 7 Days</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#B45309' }}>{stats.in7Days}</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderLeft: '4px solid #059669', borderRadius: 12, padding: '14px 16px', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748B' }}>Witness Testimony</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#047857' }}>{stats.testimony}</div>
            </div>
          </div>
          <div className="col-6 col-md-3">
            <div style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderLeft: '4px solid #7C3AED', borderRadius: 12, padding: '14px 16px', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)' }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748B' }}>Reminders Sent</div>
              <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#6D28D9' }}>{stats.reminded}</div>
            </div>
          </div>
        </div>

        {/* Search & Filter */}
        <div className="mgmt-controls" style={{ background: '#FFFFFF', border: '1.5px solid #E2E8F0', borderRadius: 12, padding: '12px 14px', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.04)', display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14, flexWrap: 'wrap' }}>
          <input
            type="text"
            className="mgmt-search"
            style={{ flex: 1, minWidth: 240, borderRadius: 8, padding: '9px 14px', border: '1.5px solid #CBD5E1', background: '#F8FAFC', fontSize: '0.88rem', outline: 'none' }}
            placeholder="Search by FIR ID, court, officer, or witness name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Form.Select
            className="mgmt-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ width: 185, fontSize: '0.86rem', border: '1.5px solid #CBD5E1', borderRadius: 8, background: '#F8FAFC', padding: '8px 12px' }}
          >
            <option value="All">All Statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </Form.Select>
        </div>

        {/* Hearings Table */}
        <div className="mgmt-table-wrap" style={{ background: '#FFFFFF', border: '1.5px solid #CBD5E1', borderRadius: 12, boxShadow: '0 4px 14px rgba(15, 23, 42, 0.05)', overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: 48, textAlign: 'center', color: '#64748B' }}>
              <Spinner animation="border" size="sm" className="me-2" />Loading court hearings...
            </div>
          ) : filteredHearings.length === 0 ? (
            <div style={{ padding: 52, textAlign: 'center', color: '#64748B' }}>
              <div style={{ width: 52, height: 52, borderRadius: '50%', background: '#EFF6FF', color: '#1D4ED8', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
                <i className="fas fa-gavel fa-lg"></i>
              </div>
              <div style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.96rem' }}>No Court Hearings Found</div>
              <div style={{ fontSize: '0.82rem', marginTop: 4 }}>Click <strong>+ Schedule Hearing</strong> to link an FIR case with a court date.</div>
            </div>
          ) : (
            <div className="mgmt-table-scroll">
              <table className="mgmt-table">
                <thead>
                  <tr>
                    <th>FIR / Case</th>
                    <th>Court &amp; Schedule</th>
                    <th>Officer &amp; Witnesses</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'center' }}>Action</th>
                    <th style={{ textAlign: 'center' }}>Download</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredHearings.map((h) => {
                    const daysBadge = getDaysBadge(h.hearing_date, h.status);
                    const st = getStatusStyle(h.status);
                    return (
                      <tr key={h.id}>
                        <td>
                          <div style={{ fontWeight: 700, color: '#0F172A', fontSize: '0.86rem' }}>{h.fir_number}</div>
                          <div style={{ fontSize: '0.76rem', color: '#475569' }}>{h.case_title}</div>
                          {h.fir_workflow_stage && (
                            <span style={{ fontSize: '0.68rem', color: '#1D4ED8', fontWeight: 600 }}>
                              Stage: {h.fir_workflow_stage}
                            </span>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: '#0F172A', fontSize: '0.84rem' }}>{h.court_name}</div>
                          <div style={{ fontSize: '0.76rem', color: '#334155', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span><i className="far fa-calendar-alt me-1"></i>{h.hearing_date} · {h.hearing_time}</span>
                            {daysBadge && (
                              <span style={{ background: daysBadge.bg, color: daysBadge.color, padding: '1px 6px', borderRadius: 99, fontSize: '0.66rem', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                {daysBadge.label}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{h.hearing_type}</div>
                        </td>
                        <td>
                          <div style={{ fontSize: '0.8rem', color: '#0F172A' }}>
                            <i className="fas fa-user-shield me-1" style={{ color: '#1D4ED8' }}></i>
                            <strong>{h.investigating_officer_name || 'Unassigned'}</strong>
                            {h.investigating_officer_phone && (
                              <span style={{ color: '#64748B', fontSize: '0.72rem' }}> · {h.investigating_officer_phone}</span>
                            )}
                          </div>
                          {h.witness_names && (
                            <div style={{ fontSize: '0.73rem', color: '#475569', marginTop: 2 }}>
                              <i className="fas fa-users me-1" style={{ color: '#059669' }}></i>
                              {h.witness_names}
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            className="mgmt-badge"
                            style={{
                              background: st.bg,
                              color: st.color,
                              border: `1px solid ${st.border}`,
                              whiteSpace: 'nowrap',
                              display: 'inline-block',
                            }}
                          >
                            {h.status}
                          </span>
                          {Number(h.reminder_count || 0) > 0 && (
                            <div style={{ fontSize: '0.68rem', color: '#6D28D9', fontWeight: 600, marginTop: 3, whiteSpace: 'nowrap' }}>
                              <i className="fas fa-bell me-1"></i>{h.reminder_count}x reminded
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
                            <button
                              type="button"
                              disabled={remindingId === h.id}
                              onClick={() => handleSendReminder(h)}
                              title="Send System Mail, Bell & SMS Reminder"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '5px 11px',
                                borderRadius: 7,
                                background: '#EFF6FF',
                                color: '#1D4ED8',
                                border: '1px solid #BFDBFE',
                                fontWeight: 700,
                                fontSize: '0.75rem',
                                cursor: remindingId === h.id ? 'wait' : 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              {remindingId === h.id ? (
                                <Spinner animation="border" size="sm" />
                              ) : (
                                <><i className="fas fa-paper-plane"></i>Remind</>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(h)}
                              title="Edit Hearing"
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                padding: '5px 11px',
                                borderRadius: 7,
                                background: '#FFFFFF',
                                color: '#334155',
                                border: '1px solid #CBD5E1',
                                fontWeight: 700,
                                fontSize: '0.75rem',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                              }}
                            >
                              <i className="fas fa-edit"></i>Edit
                            </button>
                          </div>
                        </td>
                        <td style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <button
                            type="button"
                            onClick={() => handleDownloadSummonsPDF(h)}
                            title="Download Summons PDF"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '5px 11px',
                              borderRadius: 7,
                              background: '#FEF2F2',
                              color: '#DC2626',
                              border: '1px solid #FECACA',
                              fontWeight: 700,
                              fontSize: '0.75rem',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <i className="fas fa-file-pdf"></i>PDF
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

      {/* Schedule / Edit Modal */}
      <Modal show={showModal} onHide={() => setShowModal(false)} centered size="lg">
        <Modal.Header closeButton style={{ background: '#0F172A', color: '#FFFFFF', borderBottom: 'none' }}>
          <Modal.Title style={{ fontSize: '1rem', fontWeight: 700 }}>
            <i className="fas fa-gavel me-2"></i>
            {editing ? `Edit Hearing — ${editing.fir_number}` : 'Schedule Court Hearing & Summons'}
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleSave}>
          <Modal.Body style={{ padding: '18px 20px' }}>
            <Row className="g-3">
              {!editing && (
                <Col md={12}>
                  <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Linked FIR Case *</Form.Label>
                  <Form.Select
                    required
                    value={form.fir_id}
                    onChange={(e) => setForm({ ...form, fir_id: e.target.value })}
                  >
                    <option value="">Select FIR case...</option>
                    {firs.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.fir_number || f.fir_id || `FIR-${f.id}`} — {f.crime_type} ({f.accused || f.accused_name || 'Pending Accused'})
                      </option>
                    ))}
                  </Form.Select>
                </Col>
              )}

              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Court Name *</Form.Label>
                <Form.Control
                  required
                  placeholder="e.g., Sessions Court, Mumbai"
                  value={form.court_name}
                  onChange={(e) => setForm({ ...form, court_name: e.target.value })}
                />
              </Col>
              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Presiding Judge</Form.Label>
                <Form.Control
                  placeholder="e.g., Hon. Justice R. K. Deshmukh"
                  value={form.judge_name}
                  onChange={(e) => setForm({ ...form, judge_name: e.target.value })}
                />
              </Col>

              <Col md={4}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Hearing Date *</Form.Label>
                <Form.Control
                  type="date"
                  required
                  value={form.hearing_date}
                  onChange={(e) => setForm({ ...form, hearing_date: e.target.value })}
                />
              </Col>
              <Col md={4}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Hearing Time</Form.Label>
                <Form.Control
                  placeholder="e.g., 10:30 AM"
                  value={form.hearing_time}
                  onChange={(e) => setForm({ ...form, hearing_time: e.target.value })}
                />
              </Col>
              <Col md={4}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Hearing Type</Form.Label>
                <Form.Select
                  value={form.hearing_type}
                  onChange={(e) => setForm({ ...form, hearing_type: e.target.value })}
                >
                  {HEARING_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </Form.Select>
              </Col>

              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Investigating Officer</Form.Label>
                <Form.Select
                  value={form.investigating_officer_id}
                  onChange={(e) => handleSelectOfficer(e.target.value)}
                >
                  <option value="">Select officer...</option>
                  {officers.map((o) => (
                    <option key={o.police_id || o.id} value={o.police_id}>
                      {o.name} ({o.police_id})
                    </option>
                  ))}
                </Form.Select>
              </Col>
              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Officer Phone</Form.Label>
                <Form.Control
                  placeholder="10-digit mobile number"
                  value={form.investigating_officer_phone}
                  onChange={(e) => setForm({ ...form, investigating_officer_phone: e.target.value })}
                />
              </Col>

              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Witness Name(s)</Form.Label>
                <Form.Control
                  placeholder="e.g., Rohan Mehta, Sunita Desai"
                  value={form.witness_names}
                  onChange={(e) => setForm({ ...form, witness_names: e.target.value })}
                />
              </Col>
              <Col md={6}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Witness Contact(s) (SMS Log)</Form.Label>
                <Form.Control
                  placeholder="e.g., 9820112233, 9820445566"
                  value={form.witness_contacts}
                  onChange={(e) => setForm({ ...form, witness_contacts: e.target.value })}
                />
              </Col>

              {editing && (
                <Col md={4}>
                  <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Status</Form.Label>
                  <Form.Select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </Form.Select>
                </Col>
              )}

              <Col md={editing ? 8 : 12}>
                <Form.Label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Notes / Summons Instructions</Form.Label>
                <Form.Control
                  placeholder="e.g., Bring original case diary and forensic report"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </Col>

              {!editing && (
                <Col md={12}>
                  <Form.Check
                    type="checkbox"
                    id="send-reminder-now"
                    label="Immediately dispatch System Mail, Bell Notification & SMS reminder log to officer and witnesses"
                    checked={form.send_reminder}
                    onChange={(e) => setForm({ ...form, send_reminder: e.target.checked })}
                    style={{ fontSize: '0.82rem', color: '#1E3A8A', fontWeight: 600 }}
                  />
                </Col>
              )}
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <button type="button" className="mgmt-btn-back" onClick={() => setShowModal(false)}>Cancel</button>
            <button type="submit" className="mgmt-btn-primary" disabled={saving}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Schedule Hearing'}
            </button>
          </Modal.Footer>
        </Form>
      </Modal>
      </div>
    </>
  );
};

export default CourtHearings;
