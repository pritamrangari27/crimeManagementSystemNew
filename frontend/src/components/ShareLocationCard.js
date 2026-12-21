import React, { useState } from 'react';
import { Spinner } from 'react-bootstrap';
import { advancedAPI } from '../api/client';

const ShareLocationCard = ({ user }) => {
  const [sharing, setSharing] = useState(false);
  const [isOn, setIsOn] = useState(false);
  const [pincode, setPincode] = useState('');
  const [lastLoc, setLastLoc] = useState(null);
  const [error, setError] = useState('');

  const handleToggleGPS = async () => {
    if (isOn && !pincode.trim()) {
      setIsOn(false);
      setLastLoc(null);
      setError('');
      return;
    }

    const cleanPin = pincode.trim();
    const phoneLabel = user?.phone ? `Mobile: ${user.phone}` : 'No phone on file';

    if (cleanPin) {
      if (!/^\d{6}$/.test(cleanPin)) {
        setError('Enter a valid 6-digit pincode (e.g., 444601).');
        return;
      }
      setSharing(true);
      setError('');
      try {
        const geoRes = await fetch(
          `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(cleanPin)}&country=India&format=json&limit=1`
        );
        const geoData = await geoRes.json();
        if (!Array.isArray(geoData) || geoData.length === 0) {
          setError(`No coordinates found for pincode ${cleanPin}.`);
          setSharing(false);
          return;
        }
        const match = geoData[0];
        const shortPlace = (match.display_name || '').split(',').slice(0, 2).join(',').trim();
        const res = await advancedAPI.submitCheckIn({
          latitude: parseFloat(match.lat),
          longitude: parseFloat(match.lon),
          accuracy: 500,
          note: `PIN ${cleanPin}${shortPlace ? ` (${shortPlace})` : ''} (${phoneLabel})`,
        });
        if (res.data?.status === 'success') {
          setIsOn(true);
          setLastLoc(res.data.data);
        } else {
          setError(res.data?.message || 'Failed to record location');
        }
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to resolve pincode');
      } finally {
        setSharing(false);
      }
      return;
    }

    if (!navigator.geolocation) {
      setError('Geolocation is not supported. Enter a 6-digit pincode.');
      return;
    }
    setSharing(true);
    setError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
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
        setError(geoErr.message || 'Location permission denied. Enter a 6-digit pincode.');
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  return (
    <div className="up-card" style={{ border: 'none', boxShadow: 'none' }}>
      <div
        style={{
          padding: '12px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <i className="fas fa-satellite-dish" style={{ color: isOn ? '#059669' : '#1D4ED8', fontSize: '1.05rem' }}></i>
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0F172A' }}>
              Live GPS Location
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
              {isOn && lastLoc
                ? `Active (${Number(lastLoc.latitude).toFixed(4)}, ${Number(lastLoc.longitude).toFixed(4)})`
                : `Mobile: ${user?.phone || 'Not set'}`}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="up-form-input"
            style={{ width: 135, padding: '6px 10px', fontSize: '0.82rem' }}
            placeholder="Pincode (444601)"
            maxLength={6}
            value={pincode}
            onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
          />
          <button
            type="button"
            className={`up-btn ${isOn ? 'up-btn-success' : 'up-btn-primary'}`}
            onClick={handleToggleGPS}
            disabled={sharing}
            style={isOn ? { background: '#059669', borderColor: '#059669', color: '#FFFFFF' } : undefined}
          >
            {sharing ? (
              <><Spinner animation="border" size="sm" /> Locating...</>
            ) : isOn ? (
              <><i className="fas fa-toggle-on"></i> Live GPS On</>
            ) : (
              <><i className="fas fa-crosshairs"></i> {pincode.trim() ? 'Set via Pincode' : 'Turn On Live GPS'}</>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '0 16px 10px', fontSize: '0.78rem', color: '#DC2626', fontWeight: 600 }}>
          <i className="fas fa-exclamation-circle me-1"></i>{error}
        </div>
      )}
    </div>
  );
};

export default ShareLocationCard;
