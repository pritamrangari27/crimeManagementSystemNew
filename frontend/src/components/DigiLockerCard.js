import React, { useEffect, useState, useCallback } from 'react';
import { Modal, Form, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { digilockerAPI } from '../api/client';

const DigiLockerCard = ({ returnTo = '/profile', compact = false, onVerified }) => {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showConsent, setShowConsent] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await digilockerAPI.getMyDocuments();
      if (res.data?.status === 'success') {
        const list = res.data.data || [];
        setDocs(list);
        if (onVerified && list.length > 0) onVerified(list[0]);
      }
    } catch {
      // Non-blocking
    } finally {
      setLoading(false);
    }
  }, [onVerified]);

  useEffect(() => {
    loadDocuments();
    // Handle redirect query params from OAuth callback
    const params = new URLSearchParams(window.location.search);
    const dlStatus = params.get('digilocker');
    if (dlStatus === 'verified') {
      toast.success('Aadhaar verified via DigiLocker!');
      window.history.replaceState({}, '', window.location.pathname);
    } else if (dlStatus === 'error') {
      const reason = params.get('reason') || 'DigiLocker verification failed.';
      setErrorMsg(reason);
      toast.error(reason);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [loadDocuments]);

  const handleProceedOAuth = async () => {
    if (!consentChecked) return;
    setConnecting(true);
    setErrorMsg('');
    try {
      const res = await digilockerAPI.authorize(returnTo);
      if (res.data?.status === 'success' && res.data?.authUrl) {
        window.location.href = res.data.authUrl;
        return;
      }
      if (res.data?.useMock) {
        const mockRes = await digilockerAPI.mockVerify();
        if (mockRes.data?.status === 'success') {
          toast.success(mockRes.data.message || 'Aadhaar verified (mock mode)!');
          setShowConsent(false);
          await loadDocuments();
          return;
        }
      }
      setErrorMsg(res.data?.message || 'Unable to start DigiLocker authorization.');
    } catch (err) {
      const msg = err.response?.data?.message || 'Unable to connect to DigiLocker right now.';
      setErrorMsg(msg);
      toast.error(msg);
      setShowConsent(false);
    } finally {
      setConnecting(false);
    }
  };

  const aadhaarDoc = docs.find((d) => d.doc_type === 'AADHAAR');

  return (
    <>
      <div
        style={{
          background: '#FFFFFF',
          border: '1.5px solid #CBD5E1',
          borderTop: aadhaarDoc ? '3px solid #059669' : '3px solid #1D4ED8',
          borderRadius: 12,
          padding: compact ? '12px 14px' : '16px 20px',
          marginTop: compact ? 10 : 16,
          boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: compact ? 34 : 40,
                height: compact ? 34 : 40,
                borderRadius: 10,
                background: aadhaarDoc ? '#ECFDF5' : '#EFF6FF',
                color: aadhaarDoc ? '#059669' : '#1D4ED8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: compact ? '1rem' : '1.15rem',
              }}
            >
              <i className={`fas ${aadhaarDoc ? 'fa-check-circle' : 'fa-id-card'}`}></i>
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: compact ? '0.86rem' : '0.95rem', color: '#0F172A' }}>
                DigiLocker Aadhaar Verification
              </div>
              <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
                {aadhaarDoc
                  ? `Verified · ${aadhaarDoc.doc_number_masked}`
                  : 'Securely verify your Aadhaar via official API Setu OAuth 2.0'}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => { setConsentChecked(false); setShowConsent(true); }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: compact ? '6px 12px' : '7px 14px',
              borderRadius: 8,
              border: 'none',
              background: aadhaarDoc ? '#059669' : '#1D4ED8',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '0.78rem',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <i className="fas fa-shield-alt"></i>
            {aadhaarDoc ? 'Re-verify Aadhaar' : 'Fetch from DigiLocker'}
          </button>
        </div>

        {errorMsg && (
          <div style={{ marginTop: 10, fontSize: '0.78rem', color: '#B91C1C', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '8px 12px' }}>
            <i className="fas fa-exclamation-circle me-1"></i>{errorMsg}
          </div>
        )}

        {aadhaarDoc && (
          <div className="row g-2 mt-2" style={{ fontSize: '0.82rem', background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '10px 12px' }}>
            <div className="col-6 col-md-3">
              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Holder Name</div>
              <div style={{ fontWeight: 700, color: '#0F172A' }}>{aadhaarDoc.holder_name}</div>
            </div>
            <div className="col-6 col-md-3">
              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Masked Aadhaar</div>
              <div style={{ fontWeight: 700, color: '#047857' }}>{aadhaarDoc.doc_number_masked}</div>
            </div>
            <div className="col-6 col-md-3">
              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>DOB / Gender</div>
              <div style={{ fontWeight: 600, color: '#334155' }}>
                {aadhaarDoc.dob || '—'}{aadhaarDoc.gender ? ` · ${aadhaarDoc.gender}` : ''}
              </div>
            </div>
            <div className="col-6 col-md-3">
              <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Verified On</div>
              <div style={{ fontWeight: 600, color: '#334155' }}>
                {aadhaarDoc.verified_at ? new Date(aadhaarDoc.verified_at).toLocaleDateString('en-IN') : '—'}
              </div>
            </div>
            {aadhaarDoc.address && (
              <div className="col-12">
                <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Verified Address</div>
                <div style={{ fontWeight: 600, color: '#334155' }}>{aadhaarDoc.address}</div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Consent Flow Modal */}
      <Modal show={showConsent} onHide={() => setShowConsent(false)} centered>
        <Modal.Header closeButton style={{ background: '#0F172A', color: '#FFFFFF', borderBottom: 'none' }}>
          <Modal.Title style={{ fontSize: '0.98rem', fontWeight: 700 }}>
            <i className="fas fa-shield-alt me-2"></i>DigiLocker Consent &amp; Verification
          </Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ padding: '18px 20px', fontSize: '0.86rem', color: '#334155' }}>
          <p style={{ marginBottom: 10 }}>
            You will be redirected to the official <strong>DigiLocker / MeriPehchaan OAuth 2.0</strong> portal to securely authorize sharing your verified <strong>Aadhaar Card</strong> details:
          </p>
          <ul style={{ paddingLeft: 18, marginBottom: 14, color: '#0F172A' }}>
            <li>Full Name &amp; Date of Birth</li>
            <li>Gender &amp; Verified Address</li>
            <li>Masked Aadhaar Number (last 4 digits only)</li>
          </ul>
          <Form.Check
            type="checkbox"
            id="digilocker-consent-check"
            checked={consentChecked}
            onChange={(e) => setConsentChecked(e.target.checked)}
            label="I consent to fetch and verify my Aadhaar document from DigiLocker for identity and NOC verification."
            style={{ fontWeight: 600, color: '#1E3A8A', fontSize: '0.82rem' }}
          />
        </Modal.Body>
        <Modal.Footer>
          <button type="button" className="mgmt-btn-back" onClick={() => setShowConsent(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="mgmt-btn-primary"
            disabled={!consentChecked || connecting}
            onClick={handleProceedOAuth}
          >
            {connecting ? (
              <><Spinner animation="border" size="sm" className="me-1" />Connecting...</>
            ) : (
              <><i className="fas fa-external-link-alt me-1"></i>Continue to DigiLocker</>
            )}
          </button>
        </Modal.Footer>
      </Modal>
    </>
  );
};

export default DigiLockerCard;
