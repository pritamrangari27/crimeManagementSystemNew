import React, { useEffect, useState, useCallback } from 'react';
import { Modal, Form, Spinner } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { ToastContainer, toast } from 'react-toastify';
import Sidebar from '../components/Sidebar';
import { digilockerAPI } from '../api/client';
import { downloadRecordPDF } from '../utils/pdfExport';
import '../styles/dashboard.css';

const DOC_CATALOG = [
  {
    type: 'AADHAAR',
    title: 'Aadhaar Card (e-Aadhaar)',
    issuer: 'Unique Identification Authority of India (UIDAI)',
    icon: 'fas fa-fingerprint',
    accent: '#EA580C',
    bg: '#FFF7ED',
    desc: 'Masked Aadhaar number, VID, holder name, DOB, and verified address.',
  },
  {
    type: 'PAN',
    title: 'PAN Card (e-PAN)',
    issuer: 'Income Tax Department, Govt. of India',
    icon: 'fas fa-id-card',
    accent: '#0284C7',
    bg: '#F0F9FF',
    desc: 'Permanent Account Number (PAN), holder name, father name, and DOB.',
  },
  {
    type: 'DL',
    title: 'Driving Licence',
    issuer: 'Regional Transport Office (RTO), Maharashtra',
    icon: 'fas fa-car',
    accent: '#1D4ED8',
    bg: '#EFF6FF',
    desc: 'DL number, authorized vehicle classes, issue date, validity, and blood group.',
  },
  {
    type: 'RC',
    title: 'Vehicle RC Certificate',
    issuer: 'Ministry of Road Transport & Highways (Vahan)',
    icon: 'fas fa-motorcycle',
    accent: '#059669',
    bg: '#ECFDF5',
    desc: 'Registration plate, maker/model, fuel type, insurance & PUC validity.',
  },
  {
    type: 'VOTER_ID',
    title: 'Voter ID (e-EPIC)',
    issuer: 'Election Commission of India (ECI)',
    icon: 'fas fa-vote-yea',
    accent: '#7C3AED',
    bg: '#F5F3FF',
    desc: 'EPIC number, holder details, assembly constituency, and part number.',
  },
];

const parseMeta = (raw) => {
  if (!raw) return {};
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return {};
  }
};

const DigiLockerVault = () => {
  const navigate = useNavigate();
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyType, setBusyType] = useState(null);
  const [consentDoc, setConsentDoc] = useState(null);
  const [consentChecked, setConsentChecked] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await digilockerAPI.getMyDocuments();
      if (res.data?.status === 'success') {
        setDocs(res.data.data || []);
      }
    } catch {
      toast.error('Failed to load DigiLocker documents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const docMap = docs.reduce((acc, d) => {
    acc[d.doc_type] = d;
    return acc;
  }, {});

  const handleFetchConfirm = async () => {
    if (!consentDoc || !consentChecked) return;
    setBusyType(consentDoc.type);
    try {
      const res = await digilockerAPI.mockVerify(consentDoc.type);
      if (res.data?.status === 'success') {
        toast.success(`${consentDoc.title} fetched in mock demo format!`);
        setConsentDoc(null);
        setConsentChecked(false);
        await loadDocuments();
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to fetch document');
    } finally {
      setBusyType(null);
    }
  };

  const handleDownloadPDF = (spec, doc) => {
    const meta = parseMeta(doc.raw_metadata);
    const columns = [
      { label: 'Document Type', value: () => spec.title },
      { label: 'Issuing Authority', value: () => meta.issuer || spec.issuer },
      { label: 'Document Number', key: 'doc_number_masked' },
      { label: 'Holder Name', key: 'holder_name' },
      { label: 'Date of Birth', key: 'dob' },
      { label: 'Address', key: 'address' },
    ];

    if (doc.doc_type === 'AADHAAR' && meta.vid) {
      columns.push({ label: 'Virtual ID (VID)', value: () => meta.vid });
    }
    if (doc.doc_type === 'PAN' && meta.fatherName) {
      columns.push({ label: 'Father Name', value: () => meta.fatherName });
    }
    if (doc.doc_type === 'DL') {
      if (meta.vehicleClasses) columns.push({ label: 'Vehicle Classes', value: () => meta.vehicleClasses });
      if (meta.issueDate) columns.push({ label: 'Issue Date', value: () => meta.issueDate });
      if (meta.validUpto) columns.push({ label: 'Valid Upto', value: () => meta.validUpto });
      if (meta.bloodGroup) columns.push({ label: 'Blood Group', value: () => meta.bloodGroup });
    }
    if (doc.doc_type === 'RC') {
      if (meta.makerModel) columns.push({ label: 'Maker / Model', value: () => meta.makerModel });
      if (meta.fuelType) columns.push({ label: 'Fuel Type', value: () => meta.fuelType });
      if (meta.regDate) columns.push({ label: 'Registration Date', value: () => meta.regDate });
      if (meta.insuranceValidUpto) columns.push({ label: 'Insurance Valid Upto', value: () => meta.insuranceValidUpto });
      if (meta.pucValidUpto) columns.push({ label: 'PUC Valid Upto', value: () => meta.pucValidUpto });
    }
    if (doc.doc_type === 'VOTER_ID') {
      if (meta.constituency) columns.push({ label: 'Constituency', value: () => meta.constituency });
      if (meta.partNumber) columns.push({ label: 'Part Number', value: () => meta.partNumber });
    }

    columns.push(
      { label: 'Verification Status', value: () => 'Verified (DigiLocker Mock Demo Format)' },
      { label: 'Notice', value: () => 'SAMPLE / MOCK DOCUMENT — Official format for project demonstration only.' },
      { label: 'Fetched On', value: () => doc.verified_at ? new Date(doc.verified_at).toLocaleString('en-IN') : new Date().toLocaleString('en-IN') }
    );

    downloadRecordPDF({
      title: `${spec.title.toUpperCase()} [SAMPLE]`,
      subtitle: `${meta.issuer || spec.issuer} — MOCK DEMO DOCUMENT`,
      row: doc,
      columns,
      filename: `${doc.doc_type.toLowerCase()}_sample_${String(doc.doc_number_masked).replace(/[^a-zA-Z0-9]/g, '')}.pdf`,
    });
  };

  return (
    <>
      <Sidebar />
      <ToastContainer position="top-right" autoClose={3000} />
      <div className="with-sidebar">
        <div className="mgmt-container page-stagger">
          {/* Header */}
          <div className="mgmt-header" style={{ padding: '12px 18px', marginBottom: 12 }}>
            <div>
              <h2 style={{ fontSize: '1.16rem', margin: 0, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span>
                  <i className="fas fa-wallet me-2" style={{ color: '#1D4ED8' }}></i>
                  DigiLocker Document Vault
                </span>
                <span style={{ background: '#FEF3C7', color: '#92400E', border: '1px solid #FCD34D', fontSize: '0.7rem', fontWeight: 700, padding: '2px 9px', borderRadius: 99 }}>
                  Mock Demo — Official Format
                </span>
              </h2>
              <p className="mb-0" style={{ fontSize: '0.82rem', color: '#64748B' }}>
                Fetch, preview, and download structured sample copies of Aadhaar, PAN, Driving Licence, RC, and Voter ID.
              </p>
            </div>
            <button type="button" className="mgmt-btn-back" onClick={() => navigate('/user/dashboard')}>
              <i className="fas fa-arrow-left me-1"></i>Back
            </button>
          </div>

          {loading ? (
            <div style={{ padding: 48, textAlign: 'center', color: '#64748B', background: '#FFFFFF', borderRadius: 12, border: '1px solid #E2E8F0' }}>
              <Spinner animation="border" size="sm" className="me-2" />Loading DigiLocker Vault...
            </div>
          ) : (
            <div className="row g-3">
              {DOC_CATALOG.map((spec) => {
                const doc = docMap[spec.type];
                const meta = doc ? parseMeta(doc.raw_metadata) : {};
                return (
                  <div className="col-12 col-md-6 col-xl-4" key={spec.type}>
                    <div
                      style={{
                        background: '#FFFFFF',
                        border: '1.5px solid #CBD5E1',
                        borderTop: `4px solid ${doc ? '#059669' : spec.accent}`,
                        borderRadius: 12,
                        padding: '14px 16px',
                        height: '100%',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        boxShadow: '0 2px 10px rgba(15,23,42,0.04)',
                      }}
                    >
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, marginBottom: 10 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <div style={{ width: 38, height: 38, borderRadius: 10, background: spec.bg, color: spec.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.05rem', flexShrink: 0 }}>
                              <i className={spec.icon}></i>
                            </div>
                            <div>
                              <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#0F172A' }}>{spec.title}</div>
                              <div style={{ fontSize: '0.7rem', color: '#64748B' }}>{spec.issuer}</div>
                            </div>
                          </div>
                          {doc && (
                            <span style={{ background: '#ECFDF5', color: '#047857', border: '1px solid #6EE7B7', fontSize: '0.66rem', fontWeight: 700, padding: '2px 8px', borderRadius: 99, whiteSpace: 'nowrap' }}>
                              Verified
                            </span>
                          )}
                        </div>

                        {doc ? (
                          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '9px 11px', fontSize: '0.78rem', marginBottom: 12 }}>
                            <div style={{ fontWeight: 800, color: '#0F172A', letterSpacing: '0.04em', marginBottom: 2 }}>
                              {doc.doc_number_masked}
                            </div>
                            <div style={{ color: '#334155' }}>Holder: <strong>{doc.holder_name}</strong></div>
                            {meta.fatherName && <div style={{ color: '#475569' }}>Father: {meta.fatherName}</div>}
                            {meta.vehicleClasses && <div style={{ color: '#475569' }}>Classes: {meta.vehicleClasses}</div>}
                            {meta.makerModel && <div style={{ color: '#475569' }}>{meta.makerModel}</div>}
                            {meta.constituency && <div style={{ color: '#475569' }}>{meta.constituency}</div>}
                          </div>
                        ) : (
                          <p style={{ fontSize: '0.78rem', color: '#64748B', marginBottom: 12 }}>
                            {spec.desc}
                          </p>
                        )}
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        {doc ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setPreviewDoc({ spec, doc, meta })}
                              style={{ flex: 1, padding: '6px 10px', borderRadius: 7, background: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}
                            >
                              <i className="fas fa-eye me-1"></i>View Card
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadPDF(spec, doc)}
                              style={{ flex: 1, padding: '6px 10px', borderRadius: 7, background: '#FEF2F2', color: '#DC2626', border: '1px solid #FECACA', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}
                            >
                              <i className="fas fa-file-pdf me-1"></i>PDF
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={busyType === spec.type}
                            onClick={() => { setConsentDoc(spec); setConsentChecked(false); }}
                            style={{ width: '100%', padding: '7px 12px', borderRadius: 8, background: spec.accent, color: '#FFFFFF', border: 'none', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
                          >
                            <i className="fas fa-download me-1"></i>Fetch from DigiLocker
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Consent Modal */}
      <Modal show={Boolean(consentDoc)} onHide={() => setConsentDoc(null)} centered>
        <Modal.Header closeButton style={{ background: '#0F172A', color: '#FFFFFF', borderBottom: 'none' }}>
          <Modal.Title style={{ fontSize: '0.96rem', fontWeight: 700 }}>
            <i className="fas fa-shield-alt me-2"></i>Fetch {consentDoc?.title}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ fontSize: '0.84rem', color: '#334155', padding: '18px 20px' }}>
          <p>
            This fetches a <strong>structured mock demo copy</strong> of your <strong>{consentDoc?.title}</strong> matching the official format with sample document numbers (for project demonstration only).
          </p>
          <Form.Check
            type="checkbox"
            id="vault-consent-check"
            checked={consentChecked}
            onChange={(e) => setConsentChecked(e.target.checked)}
            label="I understand this generates a sample/mock DigiLocker document in official format."
            style={{ fontWeight: 600, color: '#1E3A8A', fontSize: '0.8rem' }}
          />
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="mgmt-btn-back" onClick={() => setConsentDoc(null)}>Cancel</button>
          <button
            type="button"
            className="mgmt-btn-primary"
            disabled={!consentChecked || busyType === consentDoc?.type}
            onClick={handleFetchConfirm}
          >
            {busyType === consentDoc?.type ? <><Spinner animation="border" size="sm" className="me-1" />Fetching...</> : 'Fetch Document'}
          </button>
        </Modal.Footer>
      </Modal>

      {/* Official-Style Card Preview Modal */}
      <Modal show={Boolean(previewDoc)} onHide={() => setPreviewDoc(null)} centered>
        <Modal.Header closeButton style={{ background: previewDoc?.spec?.accent || '#1D4ED8', color: '#FFFFFF', borderBottom: 'none' }}>
          <Modal.Title style={{ fontSize: '0.98rem', fontWeight: 800 }}>
            <i className={`${previewDoc?.spec?.icon || 'fas fa-id-card'} me-2`}></i>
            {previewDoc?.spec?.title}
          </Modal.Title>
        </Modal.Header>
        {previewDoc && (
          <Modal.Body style={{ padding: '18px 20px', fontSize: '0.84rem' }}>
            <div style={{ textAlign: 'center', fontSize: '0.68rem', fontWeight: 800, color: '#92400E', background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: 6, padding: '4px 8px', marginBottom: 12 }}>
              MOCK DEMO / SAMPLE FORMAT — NOT A VALID GOVERNMENT ID
            </div>
            <div style={{ border: '1.5px solid #CBD5E1', borderRadius: 10, padding: '14px 16px', background: '#F8FAFC' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>{previewDoc.spec.issuer}</div>
              <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#0F172A', letterSpacing: '0.07em', margin: '6px 0 10px' }}>
                {previewDoc.doc.doc_number_masked}
              </div>
              <div className="row g-2">
                <div className="col-6"><strong>Holder:</strong> {previewDoc.doc.holder_name}</div>
                <div className="col-6"><strong>DOB:</strong> {previewDoc.doc.dob}</div>
                {previewDoc.meta.vid && <div className="col-12"><strong>VID:</strong> {previewDoc.meta.vid}</div>}
                {previewDoc.meta.fatherName && <div className="col-12"><strong>Father:</strong> {previewDoc.meta.fatherName}</div>}
                {previewDoc.meta.vehicleClasses && <div className="col-6"><strong>Classes:</strong> {previewDoc.meta.vehicleClasses}</div>}
                {previewDoc.meta.validUpto && <div className="col-6"><strong>Valid Upto:</strong> {previewDoc.meta.validUpto}</div>}
                {previewDoc.meta.makerModel && <div className="col-6"><strong>Model:</strong> {previewDoc.meta.makerModel}</div>}
                {previewDoc.meta.fuelType && <div className="col-6"><strong>Fuel:</strong> {previewDoc.meta.fuelType}</div>}
                {previewDoc.meta.constituency && <div className="col-12"><strong>Constituency:</strong> {previewDoc.meta.constituency}</div>}
                <div className="col-12"><strong>Address:</strong> {previewDoc.doc.address}</div>
              </div>
            </div>
          </Modal.Body>
        )}
        <Modal.Footer>
          <button
            type="button"
            onClick={() => previewDoc && handleDownloadPDF(previewDoc.spec, previewDoc.doc)}
            style={{ padding: '7px 14px', borderRadius: 8, background: '#FEF2F2', color: '#DC2626', border: '1px solid #FECACA', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
          >
            <i className="fas fa-file-pdf me-1"></i>Download Sample PDF
          </button>
          <button type="button" className="mgmt-btn-back" onClick={() => setPreviewDoc(null)}>Close</button>
        </Modal.Footer>
      </Modal>
    </>
  );
};

export default DigiLockerVault;
