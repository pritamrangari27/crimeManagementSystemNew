import React, { useState, useEffect } from 'react';
import { Modal, Form, Spinner } from 'react-bootstrap';
import { advancedAPI } from '../api/client';

const ShareLocationModal = ({ show, onHide, user }) => {
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [sharing, setSharing] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [lastLoc, setLastLoc] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!show) return;
    setError('');
    setSuccess('');
    setLoadingHistory(true);
    advancedAPI.getCheckIns()
      .then((res) => {
        if (res.data?.status === 'success' && Array.isArray(res.data.data)) {
          const mine = res.data.data.find((c) => !user?.id || c.user_id === user.id) || res.data.data[0];
          if (mine) setLastLoc(mine);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingHistory(false));
  }, [show, user?.id]);

  const phoneLabel = user?.phone ? `Mobile: ${user.phone}` : 'No mobile set';

  const saveCoordinates = async (latitude, longitude, accuracy, noteText, successMsg) => {
    const res = await advancedAPI.submitCheckIn({
      latitude,
      longitude,
      accuracy,
      note: `${noteText} (${phoneLabel})`,
    });
    if (res.data?.status === 'success') {
      setLastLoc(res.data.data);
      setSuccess(successMsg);
      setAddress('');
      setPincode('');
    } else {
      setError(res.data?.message || 'Failed to save location');
    }
  };

  const handleSaveManualLocation = async (e) => {
    e.preventDefault();
    const cleanAddr = address.trim();
    const cleanPin = pincode.trim();
    setError('');
    setSuccess('');

    if (!cleanAddr && !cleanPin) {
      setError('Enter a complete address or a 6-digit pincode.');
      return;
    }
    if (cleanPin && !/^\d{6}$/.test(cleanPin)) {
      setError('Please enter a valid 6-digit pincode (e.g., 444601).');
      return;
    }

    setSharing(true);
    try {
      const url = cleanAddr
        ? `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(cleanPin ? `${cleanAddr}, ${cleanPin}, India` : `${cleanAddr}, India`)}&format=json&limit=1`
        : `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(cleanPin)}&country=India&format=json&limit=1`;

      const geoRes = await fetch(url);
      const geoData = await geoRes.json();
      if (!Array.isArray(geoData) || geoData.length === 0) {
        setError('Could not find coordinates for that address/pincode. Try adding city or pincode.');
        setSharing(false);
        return;
      }

      const match = geoData[0];
      const shortPlace = (match.display_name || '').split(',').slice(0, 3).join(',').trim();
      const noteText = cleanAddr
        ? `${cleanAddr}${cleanPin ? ` - ${cleanPin}` : ''}`
        : `PIN ${cleanPin}${shortPlace ? ` (${shortPlace})` : ''}`;

      await saveCoordinates(
        parseFloat(match.lat),
        parseFloat(match.lon),
        cleanAddr ? 250 : 500,
        noteText,
        `Location saved: ${shortPlace || noteText}`
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to resolve address/pincode.');
    } finally {
      setSharing(false);
    }
  };

  const handleTrackLiveGPS = () => {
    setError('');
    setSuccess('');
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by this browser. Enter an address or pincode above.');
      return;
    }

    setSharing(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const acc = Math.round(pos.coords.accuracy);
          const noteText = acc > 5000
            ? `Browser IP Location (±${Math.round(acc / 1000)} km)`
            : 'Live GPS Check-In';
          await saveCoordinates(
            pos.coords.latitude,
            pos.coords.longitude,
            acc,
            noteText,
            acc > 5000
              ? `Saved coarse ISP location (±${Math.round(acc / 1000)} km). Enter address or pincode above for exact location.`
              : `Live GPS location saved (±${acc}m).`
          );
        } catch (err) {
          setError(err.response?.data?.message || 'Failed to save live GPS location.');
        } finally {
          setSharing(false);
        }
      },
      (geoErr) => {
        setSharing(false);
        setError(geoErr.message || 'Location permission denied. Enter your address or pincode above.');
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  return (
    <Modal show={show} onHide={onHide} centered size="md">
      <Modal.Header
        closeButton
        style={{
          background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)',
          color: '#FFFFFF',
          borderBottom: 'none',
          padding: '12px 18px',
        }}
      >
        <Modal.Title style={{ fontSize: '0.98rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
          <i className="fas fa-map-marker-alt" style={{ color: '#60A5FA' }}></i>
          <span>Update Location &amp; Live GPS</span>
        </Modal.Title>
      </Modal.Header>

      <Modal.Body style={{ padding: '16px 18px', background: '#FFFFFF' }}>
        <Form onSubmit={handleSaveManualLocation} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Form.Group>
            <Form.Label style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#475569', marginBottom: 4 }}>
              Complete Address
            </Form.Label>
            <Form.Control
              as="textarea"
              rows={2}
              placeholder="House/Street, Area, City (e.g., Rajkamal Square, Amravati)"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              style={{ fontSize: '0.85rem', borderColor: '#CBD5E1', background: '#F8FAFC' }}
            />
          </Form.Group>

          <Form.Group>
            <Form.Label style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#475569', marginBottom: 4 }}>
              Pincode (6 digits)
            </Form.Label>
            <Form.Control
              type="text"
              placeholder="e.g., 444601"
              maxLength={6}
              value={pincode}
              onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
              style={{ fontSize: '0.85rem', borderColor: '#CBD5E1', background: '#F8FAFC' }}
            />
          </Form.Group>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="submit"
              disabled={sharing}
              className="mgmt-btn-primary"
              style={{ flex: 1, justifyContent: 'center', fontSize: '0.84rem' }}
            >
              {sharing ? (
                <><Spinner animation="border" size="sm" className="me-1" /> Saving...</>
              ) : (
                <><i className="fas fa-map-pin me-1"></i> Save Address / Pincode</>
              )}
            </button>
            <button
              type="button"
              disabled={sharing}
              onClick={handleTrackLiveGPS}
              className="mgmt-btn-back"
              style={{ flex: 1, justifyContent: 'center', fontSize: '0.84rem' }}
            >
              <i className="fas fa-crosshairs me-1" style={{ color: '#059669' }}></i> Track Live GPS
            </button>
          </div>
        </Form>

        {error && (
          <div style={{ marginTop: 12, padding: '8px 12px', borderRadius: 8, background: '#FEF2F2', border: '1px solid #FECACA', color: '#DC2626', fontSize: '0.8rem', fontWeight: 600 }}>
            <i className="fas fa-exclamation-circle me-1"></i>{error}
          </div>
        )}

        {success && (
          <div style={{ marginTop: 12, padding: '8px 12px', borderRadius: 8, background: '#ECFDF5', border: '1px solid #A7F3D0', color: '#047857', fontSize: '0.8rem', fontWeight: 600 }}>
            <i className="fas fa-check-circle me-1"></i>{success}
          </div>
        )}

        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #E2E8F0', fontSize: '0.78rem', color: '#475569' }}>
          <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: 4 }}>
            <i className="fas fa-satellite-dish me-1" style={{ color: '#1D4ED8' }}></i>
            Current Saved Location
          </div>
          {loadingHistory ? (
            <span style={{ color: '#64748B' }}>Loading last location...</span>
          ) : lastLoc ? (
            <div style={{ padding: '8px 10px', borderRadius: 8, background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
              <div style={{ fontWeight: 600, color: '#0F172A' }}>{lastLoc.note || 'Saved Location'}</div>
              <div style={{ fontSize: '0.74rem', color: '#64748B', marginTop: 2 }}>
                {Number(lastLoc.latitude).toFixed(5)}, {Number(lastLoc.longitude).toFixed(5)}
                {lastLoc.accuracy ? ` · ±${lastLoc.accuracy}m` : ''}
                {lastLoc.created_at ? ` · ${new Date(lastLoc.created_at).toLocaleString()}` : ''}
              </div>
            </div>
          ) : (
            <span style={{ color: '#64748B' }}>No location shared yet for {phoneLabel}.</span>
          )}
        </div>
      </Modal.Body>
    </Modal>
  );
};

export default ShareLocationModal;
