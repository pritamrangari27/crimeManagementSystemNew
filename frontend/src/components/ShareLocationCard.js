import React, { useState } from 'react';
import { Spinner } from 'react-bootstrap';
import { advancedAPI } from '../api/client';

const ShareLocationCard = ({ user }) => {
  const [sharing, setSharing] = useState(false);
  const [isOn, setIsOn] = useState(false);
  const [lastLoc, setLastLoc] = useState(null);
  const [error, setError] = useState('');

  const handleToggleGPS = () => {
    if (isOn) {
      setIsOn(false);
      setLastLoc(null);
      setError('');
      return;
    }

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
          const res = await advancedAPI.submitCheckIn({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy),
            note: `Live GPS On (${phoneLabel})`,
          });
          if (res.data?.status === 'success') {
            setIsOn(true);
            setLastLoc(res.data.data);
          } else {
            setError(res.data?.message || 'Failed to record location');
          }
        } catch (err) {
          setError(err.response?.data?.message || 'Failed to turn on Live GPS');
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
      <div
        style={{
          padding: '12px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <i className="fas fa-satellite-dish" style={{ color: isOn ? '#059669' : '#1D4ED8', fontSize: '1.05rem' }}></i>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0F172A' }}>
              Live GPS Location Sharing
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
              {isOn && lastLoc
                ? `Active (${Number(lastLoc.latitude).toFixed(4)}, ${Number(lastLoc.longitude).toFixed(4)})`
                : `Linked mobile: ${user?.phone || 'Not set'}`}
            </div>
          </div>
        </div>

        <button
          type="button"
          className={`up-btn ${isOn ? 'up-btn-success' : 'up-btn-primary'}`}
          onClick={handleToggleGPS}
          disabled={sharing}
          style={isOn ? { background: '#059669', borderColor: '#059669', color: '#FFFFFF' } : undefined}
        >
          {sharing ? (
            <><Spinner animation="border" size="sm" /> Turning On...</>
          ) : isOn ? (
            <><i className="fas fa-toggle-on"></i> Live GPS On</>
          ) : (
            <><i className="fas fa-crosshairs"></i> Turn On Live GPS</>
          )}
        </button>
      </div>

      {error && (
        <div style={{ padding: '0 18px 12px', fontSize: '0.78rem', color: '#DC2626', fontWeight: 600 }}>
          <i className="fas fa-exclamation-circle me-1"></i>{error}
        </div>
      )}
    </div>
  );
};

export default ShareLocationCard;
