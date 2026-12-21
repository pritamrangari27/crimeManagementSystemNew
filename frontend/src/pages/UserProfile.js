import React, { useState, useEffect } from 'react';
import { Container, Alert, Badge } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { getCurrentUser, getUserRole } from '../utils/authService';
import Sidebar from '../components/Sidebar';
import ChangePasswordModal from '../components/ChangePasswordModal';
import EditProfileModal from '../components/EditProfileModal';
import '../styles/forms.css';
import '../styles/mobile-profile.css';

const UserProfile = () => {
  const navigate = useNavigate();
  const user = getCurrentUser();
  const role = getUserRole();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);

  useEffect(() => {
    if (!user || !role) { navigate('/login', { replace: true }); return; }
    if (role !== 'User') { navigate('/user/dashboard', { replace: true }); return; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getInitials = () =>
    (user?.username || 'U').split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);

  if (!user || !role) {
    return <div className="text-center py-5">Verifying authentication...</div>;
  }

  const personalFields = [
    { label: 'Username', value: user.username, icon: 'fas fa-user', color: '#1D4ED8' },
    { label: 'Email Address', value: user.email, icon: 'fas fa-envelope', color: '#0284C7' },
    { label: 'Phone Number', value: user.phone || 'Not provided', muted: !user.phone, icon: 'fas fa-phone', color: '#059669' },
    { label: 'Residential Address', value: user.address || 'Not provided', muted: !user.address, icon: 'fas fa-map-marker-alt', color: '#D97706' },
  ];

  const accountFields = [
    { label: 'Account Role', value: 'Citizen / Regular User', icon: 'fas fa-id-badge' },
    { label: 'Verification Status', value: 'Verified & Active', icon: 'fas fa-shield-alt', badge: true },
    { label: 'Member Since', value: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }), icon: 'fas fa-calendar-check' },
  ];

  return (
    <>
      <Sidebar />
      <div className="with-sidebar">
        <Container fluid className="mgmt-container up-page">
          {/* ── Page Header ── */}
          <div className="dash-header up-header">
            <div>
              <h2><i className="fas fa-user-circle me-2" style={{ color: '#1D4ED8' }}></i>My Profile</h2>
              <p>Manage your personal details, contact information, and account security.</p>
            </div>
            <button type="button" className="up-btn up-btn-ghost" onClick={() => navigate(-1)}>
              <i className="fas fa-arrow-left"></i> Back
            </button>
          </div>

          {/* ── Alerts ── */}
          {error && (
            <Alert variant="danger" dismissible onClose={() => setError('')} className="py-2 mb-0" style={{ fontSize: '0.85rem' }}>
              {error}
            </Alert>
          )}
          {success && (
            <Alert variant="success" dismissible onClose={() => setSuccess('')} className="py-2 mb-0" style={{ fontSize: '0.85rem' }}>
              {success}
            </Alert>
          )}

          {/* ── 2-Column Profile Layout ── */}
          <div className="up-grid">
            {/* Left Column: Identity Card */}
            <div className="up-card up-identity-card">
              <div className="up-identity-banner">
                <div className="up-avatar">{getInitials()}</div>
                <div className="up-identity-meta">
                  <h3>{user.username}</h3>
                  <p><i className="fas fa-envelope me-1"></i>{user.email}</p>
                  <div className="up-badges">
                    <Badge pill className="up-badge-role">
                      <i className="fas fa-user me-1"></i>Citizen
                    </Badge>
                    <Badge pill bg="success" className="up-badge-status">
                      <i className="fas fa-check-circle me-1"></i>Verified
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="up-identity-body">
                <div className="up-account-list">
                  {accountFields.map((item, idx) => (
                    <div key={idx} className="up-account-row">
                      <span className="up-account-label">
                        <i className={`${item.icon} me-2`}></i>{item.label}
                      </span>
                      <span className={`up-account-val ${item.badge ? 'is-active' : ''}`}>
                        {item.value}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="up-actions">
                  <button
                    type="button"
                    className="up-btn up-btn-primary"
                    onClick={() => setShowEditProfile(true)}
                  >
                    <i className="fas fa-edit"></i> Edit Profile
                  </button>
                  <button
                    type="button"
                    className="up-btn up-btn-outline"
                    onClick={() => setShowChangePassword(true)}
                  >
                    <i className="fas fa-key"></i> Change Password
                  </button>
                </div>
              </div>
            </div>

            {/* Right Column: Personal Details & Security */}
            <div className="up-right-col">
              <div className="up-card">
                <div className="up-card-head">
                  <h4><i className="fas fa-address-card me-2" style={{ color: '#1D4ED8' }}></i>Personal Information</h4>
                  <button
                    type="button"
                    className="up-inline-link"
                    onClick={() => setShowEditProfile(true)}
                  >
                    Update Details
                  </button>
                </div>
                <div className="up-details-grid">
                  {personalFields.map((item, i) => (
                    <div key={i} className="up-detail-box">
                      <div className="up-detail-icon" style={{ background: `${item.color}15`, color: item.color }}>
                        <i className={item.icon}></i>
                      </div>
                      <div className="up-detail-content">
                        <span className="up-detail-label">{item.label}</span>
                        <span className={`up-detail-value ${item.muted ? 'is-muted' : ''}`}>
                          {item.value}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="up-card up-security-card">
                <div className="up-card-head">
                  <h4><i className="fas fa-lock me-2" style={{ color: '#059669' }}></i>Account &amp; Security</h4>
                </div>
                <div className="up-security-row">
                  <div>
                    <div className="up-security-title">Password &amp; Authentication</div>
                    <div className="up-security-desc">Protected with bcrypt hashing and JWT session tokens.</div>
                  </div>
                  <button
                    type="button"
                    className="up-btn up-btn-ghost"
                    onClick={() => setShowChangePassword(true)}
                  >
                    Update Password
                  </button>
                </div>
              </div>
            </div>
          </div>

          <style>{`
            .up-page .up-btn {
              display: inline-flex;
              align-items: center;
              justify-content: center;
              gap: 6px;
              width: auto !important;
              padding: 8px 14px;
              border-radius: 8px;
              font-size: 0.84rem;
              font-weight: 600;
              text-transform: none !important;
              cursor: pointer;
              border: 1.5px solid transparent;
              transition: all 0.2s ease;
              white-space: nowrap;
            }
            .up-page .up-btn-primary {
              background: #1D4ED8;
              color: #FFFFFF;
              flex: 1;
            }
            .up-page .up-btn-primary:hover {
              background: #1E40AF;
            }
            .up-page .up-btn-outline {
              background: #FFFFFF;
              color: #0F172A;
              border-color: #CBD5E1;
              flex: 1;
            }
            .up-page .up-btn-outline:hover {
              border-color: #1D4ED8;
              color: #1D4ED8;
              background: #EFF6FF;
            }
            .up-page .up-btn-ghost {
              background: #F8FAFC;
              color: #1E293B;
              border-color: #CBD5E1;
            }
            .up-page .up-btn-ghost:hover {
              background: #E2E8F0;
            }
            .up-grid {
              display: grid;
              grid-template-columns: 360px 1fr;
              gap: 16px;
              align-items: start;
            }
            .up-right-col {
              display: flex;
              flex-direction: column;
              gap: 16px;
            }
            .up-card {
              background: #FFFFFF;
              border: 1.5px solid #CBD5E1;
              border-radius: 14px;
              box-shadow: 0 4px 16px rgba(15, 23, 42, 0.06);
              overflow: hidden;
            }
            .up-identity-banner {
              background: linear-gradient(135deg, #0F172A 0%, #1E3A8A 100%);
              padding: 24px 20px;
              display: flex;
              align-items: center;
              gap: 16px;
              border-bottom: 1.5px solid #1E293B;
            }
            .up-avatar {
              width: 64px;
              height: 64px;
              border-radius: 50%;
              background: rgba(255, 255, 255, 0.14);
              border: 2.5px solid rgba(147, 197, 253, 0.7);
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 1.35rem;
              font-weight: 800;
              color: #FFFFFF;
              flex-shrink: 0;
            }
            .up-identity-meta h3 {
              margin: 0 0 2px;
              font-size: 1.15rem;
              font-weight: 700;
              color: #FFFFFF;
            }
            .up-identity-meta p {
              margin: 0 0 8px;
              font-size: 0.82rem;
              color: #CBD5E1;
              word-break: break-all;
            }
            .up-badges {
              display: flex;
              gap: 6px;
              flex-wrap: wrap;
            }
            .up-badge-role {
              background: rgba(59, 130, 246, 0.25) !important;
              border: 1px solid rgba(147, 197, 253, 0.4);
              color: #DBEAFE !important;
              font-size: 0.72rem;
              padding: 4px 10px;
            }
            .up-badge-status {
              font-size: 0.72rem;
              padding: 4px 10px;
            }
            .up-identity-body {
              padding: 18px 20px;
            }
            .up-account-list {
              display: flex;
              flex-direction: column;
              gap: 10px;
              margin-bottom: 18px;
            }
            .up-account-row {
              display: flex;
              justify-content: space-between;
              align-items: center;
              gap: 8px;
              padding: 9px 12px;
              background: #F8FAFC;
              border: 1px solid #E2E8F0;
              border-radius: 8px;
              font-size: 0.82rem;
            }
            .up-account-label {
              color: #475569;
              font-weight: 600;
            }
            .up-account-val {
              color: #0F172A;
              font-weight: 700;
              text-align: right;
            }
            .up-account-val.is-active {
              color: #059669;
            }
            .up-actions {
              display: flex;
              gap: 10px;
              flex-wrap: wrap;
            }
            .up-card-head {
              display: flex;
              justify-content: space-between;
              align-items: center;
              padding: 14px 20px;
              background: #F8FAFC;
              border-bottom: 1.5px solid #CBD5E1;
            }
            .up-card-head h4 {
              margin: 0;
              font-size: 0.95rem;
              font-weight: 700;
              color: #0F172A;
            }
            .up-inline-link {
              background: none;
              border: none;
              color: #1D4ED8;
              font-size: 0.82rem;
              font-weight: 600;
              cursor: pointer;
              padding: 0;
              width: auto !important;
            }
            .up-inline-link:hover {
              text-decoration: underline;
            }
            .up-details-grid {
              display: grid;
              grid-template-columns: repeat(2, 1fr);
              gap: 12px;
              padding: 18px 20px;
            }
            .up-detail-box {
              display: flex;
              align-items: center;
              gap: 12px;
              padding: 12px 14px;
              background: #F8FAFC;
              border: 1.5px solid #E2E8F0;
              border-radius: 10px;
              transition: border-color 0.2s ease, background-color 0.2s ease;
            }
            .up-detail-box:hover {
              border-color: #93C5FD;
              background: #FFFFFF;
            }
            .up-detail-icon {
              width: 38px;
              height: 38px;
              border-radius: 10px;
              display: flex;
              align-items: center;
              justify-content: center;
              font-size: 0.95rem;
              flex-shrink: 0;
            }
            .up-detail-content {
              display: flex;
              flex-direction: column;
              min-width: 0;
            }
            .up-detail-label {
              font-size: 0.7rem;
              font-weight: 700;
              text-transform: uppercase;
              letter-spacing: 0.05em;
              color: #64748B;
              margin-bottom: 2px;
            }
            .up-detail-value {
              font-size: 0.9rem;
              font-weight: 600;
              color: #0F172A;
              word-break: break-word;
            }
            .up-detail-value.is-muted {
              color: #94A3B8;
              font-weight: 500;
            }
            .up-security-row {
              display: flex;
              align-items: center;
              justify-content: space-between;
              gap: 14px;
              padding: 16px 20px;
              flex-wrap: wrap;
            }
            .up-security-title {
              font-size: 0.9rem;
              font-weight: 700;
              color: #0F172A;
            }
            .up-security-desc {
              font-size: 0.82rem;
              color: #475569;
              margin-top: 2px;
            }
            @media (max-width: 992px) {
              .up-grid {
                grid-template-columns: 1fr;
              }
            }
            @media (max-width: 600px) {
              .up-details-grid {
                grid-template-columns: 1fr;
              }
              .up-actions {
                flex-direction: column;
              }
              .up-page .up-actions .up-btn {
                width: 100% !important;
              }
            }
          `}</style>
        </Container>
      </div>

      {/* Modals */}
      <EditProfileModal
        show={showEditProfile}
        onHide={() => setShowEditProfile(false)}
        user={user}
        onSuccess={() => {
          setSuccess('✓ Profile updated successfully!');
          setTimeout(() => setSuccess(''), 3000);
        }}
      />
      <ChangePasswordModal
        show={showChangePassword}
        onHide={() => setShowChangePassword(false)}
      />
    </>
  );
};

export default UserProfile;
