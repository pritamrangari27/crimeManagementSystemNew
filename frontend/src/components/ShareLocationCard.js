import React, { useState } from 'react';
import { Spinner } from 'react-bootstrap';
import { advancedAPI } from '../api/client';

const ShareLocationCard = ({ user }) => {
  const [sharing, setSharing] = useState(false);
  const [note, setNote] = useState('');
  const [lastLoc, setLastLoc] = useState(null);
  const [error, setError] = useState('');

  const handleShareGPS = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    setSharing(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const phoneLabel = user?.phone ? `Mobile: ${user.phone}` : 'No phone on file';
          const finalNote = note.trim()
            ? `${note.trim()} (${phoneLabel})`
            : `Profile GPS Check-In (${phoneLabel})`;
          const res = await advancedAPI.submitCheckIn({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
            note: finalNote,
          });
          if (res.data?.status === 'success') {
            setLastLoc(res.data.data);
            setNote('');
          } else {
            setError(res.data?.message || 'Failed to record location');
          }
        } catch (err) {
          setError(err.response?.data?.message || 'Failed to share GPS location');
        } finally {
          setSharing(false);
        }
      },
      (geoErr) => {
        setSharing(false);
        setError(geoErr.message || 'Location permission denied. Please allow GPS access.');
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  return (
    <div className="up-card">
      <div className="up-card-head">
        <h4>
          <i className="fas fa-satellite-dish me-2" style={{ color: '#1D4ED8' }}></i>
          Live GPS Location Sharing
        </h4>
        <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#475569' }}>
          <i className="fas fa-phone me-1" style={{ color: '#059669' }}></i>
          {user?.phone || 'No mobile set'}
        </span>
      </div>

      <div style={{ padding: '14px 20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ fontSize: '0.82rem', color: '#475569' }}>
          Share your consented live GPS coordinates linked to your account &amp; mobile number for station/admin tracking.
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            className="up-form-input"
            style={{ flex: 1, minWidth: 180 }}
            placeholder="Optional check-in note (e.g., On Duty, Home Check-In)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button
            type="button"
            className="up-btn up-btn-primary"
            onClick={handleShareGPS}
            disabled={sharing}
          >
            {sharing ? (
              <><Spinner animation="border" size="sm" /> Acquiring GPS...</>
            ) : (
              <><i className="fas fa-crosshairs"></i> Share Live GPS</>
            )}
          </button>
        </div>

        {error && (
          <div style={{ fontSize: '0.8rem', color: '#DC2626', fontWeight: 600 }}>
            <i className="fas fa-exclamation-circle me-1"></i>{error}
          </div>
        )}

        {lastLoc && (
          <div style={{ fontSize: '0.8rem', color: '#059669', background: '#ECFDF5', border: '1px solid #A7F3D0', borderRadius: 8, padding: '8px 12px', fontWeight: 600 }}>
            <i className="fas fa-check-circle me-1"></i>
            Shared: {Number(lastLoc.latitude).toFixed(5)}, {Number(lastLoc.longitude).toFixed(5)}
            {lastLoc.accuracy ? ` (±${lastLoc.accuracy}m)` : ''} — visible on Live GPS Check-Ins map.
          </div>
        )}
      </div>
    </div>
  );
};

export default ShareLocationCard;
