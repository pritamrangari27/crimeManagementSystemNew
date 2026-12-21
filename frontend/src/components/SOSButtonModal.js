import React, { useState } from 'react';
import { Modal, Form, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { advancedAPI } from '../api/client';

const SOSButtonModal = ({ show, onHide, user }) => {
  const [note, setNote] = useState('');
  const [pincode, setPincode] = useState('');
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const sendAlert = async (latitude, longitude, accuracy, finalNote) => {
    const res = await advancedAPI.triggerSOS({ latitude, longitude, accuracy, note: finalNote });
    if (res.data?.status === 'success') {
      setResult(res.data.data);
      toast.error('🚨 Emergency SOS sent to nearest police station!');
    } else {
      setError(res.data?.message || 'Failed to send SOS');
    }
  };

  const handleSendSOS = async () => {
    setError('');
    setResult(null);
    const cleanPin = pincode.trim();
    const baseNote = note.trim() || 'Immediate Emergency Assistance Requested';

    setSending(true);
    try {
      if (cleanPin) {
        if (!/^\d{6}$/.test(cleanPin)) {
          setError('Enter a valid 6-digit pincode.');
          setSending(false);
          return;
        }
        const geoRes = await fetch(
          `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(cleanPin)}&country=India&format=json&limit=1`
        );
        const geoData = await geoRes.json();
        if (!Array.isArray(geoData) || geoData.length === 0) {
          setError(`Could not locate pincode ${cleanPin}.`);
          setSending(false);
          return;
        }
        const match = geoData[0];
        const shortPlace = (match.display_name || '').split(',').slice(0, 2).join(',').trim();
        await sendAlert(
          parseFloat(match.lat),
          parseFloat(match.lon),
          500,
          `${baseNote} · PIN ${cleanPin}${shortPlace ? ` (${shortPlace})` : ''}`
        );
        return;
      }

      if (!navigator.geolocation) {
        setError('GPS unavailable in browser. Enter your 6-digit pincode above.');
        setSending(false);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          try {
            await sendAlert(
              pos.coords.latitude,
              pos.coords.longitude,
              Math.round(pos.coords.accuracy),
              baseNote
            );
          } catch (err) {
            setError(err.response?.data?.message || 'Failed to send SOS alert.');
          } finally {
            setSending(false);
          }
        },
        (geoErr) => {
          setSending(false);
          setError(geoErr.message || 'Location permission denied. Enter a 6-digit pincode instead.');
        },
        { enableHighAccuracy: true, timeout: 12000 }
      );
      return;
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send SOS alert.');
    }
    setSending(false);
  };

  return (
    <Modal show={show} onHide={() => { setResult(null); setError(''); onHide(); }} centered size="md">
      <Modal.Header closeButton style={{ background: '#DC2626', color: '#FFFFFF', borderBottom: 'none', padding: '12px 18px' }}>
        <Modal.Title style={{ fontSize: '1rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: 8 }}>
          <i className="fas fa-exclamation-triangle"></i>
          <span>Emergency SOS Dispatch</span>
        </Modal.Title>
      </Modal.Header>

      <Modal.Body style={{ padding: '18px 20px', background: '#FFFFFF' }}>
        {!result ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: '0.84rem', color: '#475569', background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8, padding: '10px 12px' }}>
              Sends a high-priority flashing alert with your live GPS / pincode to the <strong>nearest police station</strong> and notifies the <strong>closest 3 on-duty officers</strong>.
            </div>

            <Form.Group>
              <Form.Label style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#475569', marginBottom: 4 }}>
                Emergency Details (Optional)
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g., Accident, Theft, Threat, Medical emergency"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                style={{ fontSize: '0.86rem', borderColor: '#CBD5E1', background: '#F8FAFC' }}
              />
            </Form.Group>

            <Form.Group>
              <Form.Label style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#475569', marginBottom: 4 }}>
                6-Digit Pincode (Optional — for exact area)
              </Form.Label>
              <Form.Control
                type="text"
                maxLength={6}
                placeholder="Leave blank to use Live GPS"
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                style={{ fontSize: '0.86rem', borderColor: '#CBD5E1', background: '#F8FAFC' }}
              />
            </Form.Group>

            {error && (
              <div style={{ fontSize: '0.8rem', color: '#DC2626', fontWeight: 600 }}>
                <i className="fas fa-exclamation-circle me-1"></i>{error}
              </div>
            )}

            <button
              type="button"
              disabled={sending}
              onClick={handleSendSOS}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: 10,
                border: 'none',
                background: 'linear-gradient(135deg, #DC2626 0%, #991B1B 100%)',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '0.96rem',
                letterSpacing: '0.03em',
                cursor: sending ? 'wait' : 'pointer',
                boxShadow: '0 6px 18px rgba(220, 38, 38, 0.35)',
              }}
            >
              {sending ? (
                <><Spinner animation="border" size="sm" className="me-2" />Sending Emergency SOS…</>
              ) : (
                <><i className="fas fa-broadcast-tower me-2"></i>SEND EMERGENCY SOS</>
              )}
            </button>
            <div style={{ fontSize: '0.73rem', color: '#64748B', textAlign: 'center' }}>
              Caller: <strong>{user?.username}</strong> · Phone: <strong>{user?.phone || 'Not set'}</strong>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ padding: '12px 14px', borderRadius: 10, background: '#ECFDF5', border: '1.5px solid #6EE7B7', color: '#065F46' }}>
              <div style={{ fontWeight: 800, fontSize: '0.94rem', marginBottom: 4 }}>
                <i className="fas fa-check-circle me-2"></i>SOS Alert Received!
              </div>
              <div style={{ fontSize: '0.82rem' }}>
                Alerted <strong>{result.nearest_station_name}</strong>
                {result.distance_km != null ? ` (${result.distance_km} km away)` : ''}.
              </div>
            </div>

            {Array.isArray(result.nearestOfficers) && result.nearestOfficers.length > 0 && (
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', color: '#475569', marginBottom: 6 }}>
                  Closest On-Duty Officers Alerted
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {result.nearestOfficers.map((o) => (
                    <div key={o.police_id} style={{ padding: '8px 12px', borderRadius: 8, background: '#F8FAFC', border: '1px solid #CBD5E1', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                      <div>
                        <strong style={{ color: '#0F172A' }}>{o.name}</strong> <span style={{ color: '#64748B' }}>({o.police_id})</span>
                      </div>
                      <span style={{ fontWeight: 700, color: '#1D4ED8', fontSize: '0.75rem' }}>
                        {o.distance_km != null ? `~${o.distance_km} km` : 'On Duty'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal.Body>
    </Modal>
  );
};

export default SOSButtonModal;
