import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authAPI, stationsAPI } from '../api/client';
import { setAuthUser } from '../utils/authService';
import '../styles/landing-page.css';

const LandingPage = () => {
  const navigate = useNavigate();
  const [activeModal, setActiveModal] = useState(null);
  const [activeLoginTab, setActiveLoginTab] = useState('user');
  const [registerType, setRegisterType] = useState('user');
  const [loading, setLoading] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Login States
  const [adminLogin, setAdminLogin] = useState({ username: '', password: '' });
  const [userLogin, setUserLogin] = useState({ username: '', password: '' });
  const [policeLogin, setPoliceLogin] = useState({ username: '', password: '' });

  // Register States
  const [userRegister, setUserRegister] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: ''
  });
  const [policeRegister, setPoliceRegister] = useState({
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    phone: '',
    station_id: ''
  });

  // UI States
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [stations, setStations] = useState([]);
  const [showPasswords, setShowPasswords] = useState({
    userLogin: false,
    adminLogin: false,
    policeLogin: false,
    userRegPass: false,
    userRegConfirm: false,
    policeRegPass: false,
    policeRegConfirm: false
  });

  // Handle scroll for sticky header
  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Fetch stations for police registration
  useEffect(() => {
    if (stations.length === 0 && activeModal === 'register' && registerType === 'police') {
      const fetchStations = async () => {
        try {
          const response = await stationsAPI.getAll();
          if (response.data.status === 'success' && Array.isArray(response.data.data)) {
            setStations(response.data.data);
          }
        } catch (err) {
          // Silent fail
        }
      };
      fetchStations();
    }
  }, [stations.length, activeModal, registerType]);

  const togglePassword = (field) => {
    setShowPasswords(prev => ({ ...prev, [field]: !prev[field] }));
  };

  const openLoginModal = () => {
    setActiveModal('login');
    setError('');
    setSuccess('');
  };

  const openRegisterModal = (type) => {
    setRegisterType(type);
    setActiveModal('register');
    setError('');
    setSuccess('');
  };

  const closeModal = () => {
    setActiveModal(null);
    setError('');
    setSuccess('');
  };

  // ===== LOGIN HANDLERS =====
  const handleUserLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!userLogin.username || !userLogin.password) {
      setError('Username and password are required');
      return;
    }

    setLoading(true);
    try {
      const response = await authAPI.login(userLogin.username, userLogin.password, 'User');
      
      if (response.data.status === 'success') {
        setAuthUser(response.data.user, 'User', response.data.token);
        navigate('/user/dashboard');
      } else {
        setError(response.data.message || 'Login failed');
      }
    } catch (err) {
      let errorMessage = 'Login failed. ';
      if (err.code === 'ECONNABORTED' || err.code === 'ERR_NETWORK') {
        errorMessage += 'Server may be starting up — please try again shortly.';
      } else if (!err.response) {
        errorMessage += 'Cannot reach backend server.';
      } else if (err.response?.status === 401) {
        errorMessage = 'Wrong username or password';
      } else {
        errorMessage += err.response?.data?.message || err.message;
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!adminLogin.username || !adminLogin.password) {
      setError('Username and password are required');
      return;
    }

    setLoading(true);
    try {
      const response = await authAPI.login(adminLogin.username, adminLogin.password, 'Admin');
      
      if (response.data.status === 'success') {
        setAuthUser(response.data.user, 'Admin', response.data.token);
        navigate('/admin/dashboard');
      } else {
        setError(response.data.message || 'Login failed');
      }
    } catch (err) {
      let errorMessage = 'Login failed. ';
      if (!err.response) {
        errorMessage += 'Cannot reach backend server.';
      } else if (err.response?.status === 401) {
        errorMessage = 'Wrong username or password';
      } else {
        errorMessage += err.response?.data?.message || err.message;
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handlePoliceLogin = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!policeLogin.username || !policeLogin.password) {
      setError('Username and password are required');
      return;
    }

    setLoading(true);
    try {
      const response = await authAPI.login(policeLogin.username, policeLogin.password, 'Police');
      
      if (response.data.status === 'success') {
        setAuthUser(response.data.user, 'Police', response.data.token);
        navigate('/police/dashboard');
      } else {
        setError(response.data.message || 'Login failed');
      }
    } catch (err) {
      let errorMessage = 'Login failed. ';
      if (!err.response) {
        errorMessage += 'Cannot reach backend server.';
      } else if (err.response?.status === 401) {
        errorMessage = 'Wrong username or password';
      } else {
        errorMessage += err.response?.data?.message || err.message;
      }
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  // ===== REGISTER HANDLERS =====
  const handleUserRegister = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!userRegister.username || !userRegister.email || !userRegister.password) {
      setError('All fields are required');
      return;
    }

    if (userRegister.password !== userRegister.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (userRegister.password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      const response = await authAPI.register(
        userRegister.username,
        userRegister.password,
        userRegister.email,
        userRegister.phone,
        'User'
      );
      if (response.data.status === 'success') {
        setSuccess(`Welcome ${userRegister.username}! Registration successful. Redirecting to login...`);
        setTimeout(() => {
          setUserLogin({ username: userRegister.username, password: '' });
          setUserRegister({ username: '', email: '', password: '', confirmPassword: '', phone: '' });
          setActiveModal('login');
          setActiveLoginTab('user');
        }, 2000);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePoliceRegister = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!policeRegister.username || !policeRegister.email || !policeRegister.password || !policeRegister.station_id) {
      setError('All fields are required');
      return;
    }

    if (policeRegister.password !== policeRegister.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (policeRegister.password.length < 6) {
      setError('Password must be at least 6 characters');
      return;
    }

    setLoading(true);
    try {
      const response = await authAPI.register(
        policeRegister.username,
        policeRegister.password,
        policeRegister.email,
        policeRegister.phone,
        'Police',
        policeRegister.station_id
      );
      if (response.data.status === 'success') {
        setSuccess(`Welcome Officer ${policeRegister.username}! Registration successful. Redirecting to login...`);
        setTimeout(() => {
          setPoliceLogin({ username: policeRegister.username, password: '' });
          setPoliceRegister({ username: '', email: '', password: '', confirmPassword: '', phone: '', station_id: '' });
          setActiveModal('login');
          setActiveLoginTab('police');
        }, 2000);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="landing-page">
      {/* Top Navigation */}
      <header className={`lp-header ${scrolled ? 'scrolled' : ''}`}>
        <div className="lp-container lp-header-inner">
          <a href="#top" className="lp-brand">
            <span className="lp-brand-mark" aria-hidden="true">🛡️</span>
            <span className="lp-brand-text">
              <strong>Crime Management</strong>
              <small>FIR &amp; Case Operations</small>
            </span>
          </a>
          <div className="lp-header-actions">
            <button
              type="button"
              className="lp-btn lp-btn-ghost"
              onClick={() => {
                setActiveLoginTab('user');
                openLoginModal();
              }}
            >
              Sign In
            </button>
            <button
              type="button"
              className="lp-btn lp-btn-primary"
              onClick={() => openRegisterModal('user')}
            >
              File an FIR
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="lp-hero">
        <div className="lp-container lp-hero-grid">
          <div className="lp-hero-copy">
            <div className="lp-eyebrow">
              <span className="lp-eyebrow-dot" aria-hidden="true" />
              Public Safety &amp; Case Operations
            </div>
            <h1 className="lp-hero-title">
              Report Incidents. <span className="lp-title-accent">Coordinate Investigations.</span>
            </h1>
            <p className="lp-hero-subtitle">
              A unified platform for citizens to file geo-tagged FIRs online and for police stations to triage cases, track criminal records, and monitor crime hotspots in real time.
            </p>
            <div className="lp-hero-cta">
              <button
                type="button"
                className="lp-btn lp-btn-primary lp-btn-lg"
                onClick={() => openRegisterModal('user')}
              >
                File an FIR Online
              </button>
              <button
                type="button"
                className="lp-btn lp-btn-outline lp-btn-lg"
                onClick={() => {
                  setActiveLoginTab('police');
                  openLoginModal();
                }}
              >
                Officer / Admin Sign In
              </button>
            </div>
            <div className="lp-trust-row">
              <span><strong>Role-Based</strong> JWT Access</span>
              <span><strong>AI-Assisted</strong> Crime Tagging</span>
              <span><strong>Station-Scoped</strong> Case Routing</span>
            </div>
          </div>

          {/* Signature Element: Live FIR Triage Card */}
          <div className="lp-hero-visual" aria-label="Sample FIR Triage Preview">
            <div className="lp-dispatch-card">
              <div className="lp-dispatch-top">
                <div>
                  <span className="lp-dispatch-label">LIVE FIR TRIAGE</span>
                  <div className="lp-fir-id">FIR-2026-MH-MUM-00142</div>
                </div>
                <span className="lp-status-pill">In Review</span>
              </div>

              <div className="lp-dispatch-meta">
                <div className="lp-meta-item">
                  <span className="lp-meta-key">AI Classification</span>
                  <span className="lp-meta-val lp-meta-cobalt">Cyber Fraud · 94% match</span>
                </div>
                <div className="lp-meta-item">
                  <span className="lp-meta-key">Assigned Station</span>
                  <span className="lp-meta-val">Powai Police Station</span>
                </div>
                <div className="lp-meta-item">
                  <span className="lp-meta-key">Geo-Coordinates</span>
                  <span className="lp-meta-val lp-mono">19.1176° N, 72.9060° E</span>
                </div>
              </div>

              <div className="lp-workflow-track">
                <div className="lp-step done">
                  <span className="lp-step-dot" />
                  <span>Filed</span>
                </div>
                <div className="lp-step active">
                  <span className="lp-step-dot" />
                  <span>Station Review</span>
                </div>
                <div className="lp-step">
                  <span className="lp-step-dot" />
                  <span>Approved</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Role Portals Section */}
      <section className="lp-portals">
        <div className="lp-container">
          <div className="lp-section-head">
            <span className="lp-section-kicker">Access by Role</span>
            <h2>Built for every participant in the case lifecycle</h2>
          </div>
          <div className="lp-portals-grid">
            <div className="lp-portal-card">
              <div className="lp-portal-tag">Citizens</div>
              <h3>File &amp; Track FIRs</h3>
              <p>Submit incident reports with location coordinates, receive auto-generated FIR numbers, and follow approval updates.</p>
              <button
                type="button"
                className="lp-link-action"
                onClick={() => openRegisterModal('user')}
              >
                Register as Citizen →
              </button>
            </div>
            <div className="lp-portal-card">
              <div className="lp-portal-tag lp-tag-cobalt">Police Officers</div>
              <h3>Investigate Station Cases</h3>
              <p>Review incoming FIRs assigned to your station, approve or reject filings, and update criminal records.</p>
              <button
                type="button"
                className="lp-link-action"
                onClick={() => {
                  setActiveLoginTab('police');
                  openLoginModal();
                }}
              >
                Officer Sign In →
              </button>
            </div>
            <div className="lp-portal-card">
              <div className="lp-portal-tag lp-tag-amber">Administrators</div>
              <h3>Oversee Stations &amp; Analytics</h3>
              <p>Manage stations, officer accounts, bulk user imports, audit logs, and city-wide crime hotspot maps.</p>
              <button
                type="button"
                className="lp-link-action"
                onClick={() => {
                  setActiveLoginTab('admin');
                  openLoginModal();
                }}
              >
                Admin Sign In →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Key Features Section */}
      <section className="lp-features">
        <div className="lp-container">
          <div className="lp-section-head">
            <span className="lp-section-kicker">Platform Capabilities</span>
            <h2>Operational tools for modern policing</h2>
            <p>Everything needed from initial citizen report to station-level case resolution.</p>
          </div>
          <div className="lp-features-grid">
            <div className="lp-feature-card">
              <div className="lp-feature-icon" aria-hidden="true">📋</div>
              <h3>Online FIR Filing</h3>
              <p>Structured incident forms with automatic FIR numbering and instant receipt tracking.</p>
            </div>
            <div className="lp-feature-card">
              <div className="lp-feature-icon" aria-hidden="true">🤖</div>
              <h3>AI Crime Classification</h3>
              <p>Describe an incident in plain text and automatically classify the crime category.</p>
            </div>
            <div className="lp-feature-card">
              <div className="lp-feature-icon" aria-hidden="true">📍</div>
              <h3>Hotspot &amp; Geo-Mapping</h3>
              <p>Interactive Leaflet heatmaps and clustered incident pins for patrol and resource planning.</p>
            </div>
            <div className="lp-feature-card">
              <div className="lp-feature-icon" aria-hidden="true">🔔</div>
              <h3>Real-Time Status Alerts</h3>
              <p>Citizens and officers receive immediate notifications when an FIR moves stages.</p>
            </div>
            <div className="lp-feature-card">
              <div className="lp-feature-icon" aria-hidden="true">👥</div>
              <h3>Criminal Record Index</h3>
              <p>Searchable offender profiles and network links scoped cleanly to authorized personnel.</p>
            </div>
            <div className="lp-feature-card">
              <div className="lp-feature-icon" aria-hidden="true">💬</div>
              <h3>24/7 FIR Guidance Assistant</h3>
              <p>Built-in assistant to help citizens prepare reports and answer procedural questions.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="lp-stats">
        <div className="lp-container lp-stats-grid">
          <div className="lp-stat">
            <div className="lp-stat-num">10,000+</div>
            <div className="lp-stat-label">FIRs Processed</div>
          </div>
          <div className="lp-stat">
            <div className="lp-stat-num">500+</div>
            <div className="lp-stat-label">Active Officers</div>
          </div>
          <div className="lp-stat">
            <div className="lp-stat-num">50+</div>
            <div className="lp-stat-label">Police Stations</div>
          </div>
          <div className="lp-stat">
            <div className="lp-stat-num">98%</div>
            <div className="lp-stat-label">Triage Accuracy</div>
          </div>
        </div>
      </section>


      {/* Login Modal */}
      {activeModal === 'login' && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="premium-modal" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={closeModal}>✕</button>
            
            <div className="modal-header">
              <h2>Welcome Back</h2>
              <p>Please enter your credentials</p>
            </div>

            {/* Login Tabs */}
            <div className="premium-tabs">
              <button
                className={`tab-button ${activeLoginTab === 'user' ? 'active' : ''}`}
                onClick={() => setActiveLoginTab('user')}
              >
                User
              </button>
              <button
                className={`tab-button ${activeLoginTab === 'admin' ? 'active' : ''}`}
                onClick={() => setActiveLoginTab('admin')}
              >
                Administrator
              </button>
              <button
                className={`tab-button ${activeLoginTab === 'police' ? 'active' : ''}`}
                onClick={() => setActiveLoginTab('police')}
              >
                Police Officer
              </button>
            </div>

            {error && <div className="alert alert-error">{error}</div>}
            {success && <div className="alert alert-success">{success}</div>}

            {/* User Login */}
            {activeLoginTab === 'user' && (
              <form onSubmit={handleUserLogin} className="premium-form">
                <div className="form-group">
                  <label>Username</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="your.username"
                    value={userLogin.username}
                    onChange={(e) => setUserLogin({ ...userLogin, username: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Password</label>
                  <div className="password-field">
                    <input
                      type={showPasswords.userLogin ? 'text' : 'password'}
                      className="form-input"
                      placeholder="••••••••"
                      value={userLogin.password}
                      onChange={(e) => setUserLogin({ ...userLogin, password: e.target.value })}
                      required
                    />
                    <button type="button" className="eye-toggle" onClick={() => togglePassword('userLogin')} tabIndex={-1}>
                      {showPasswords.userLogin ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                </div>

                <button type="submit" className="btn btn-primary-block" disabled={loading}>
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}

            {/* Admin Login */}
            {activeLoginTab === 'admin' && (
              <form onSubmit={handleAdminLogin} className="premium-form">
                <div className="form-group">
                  <label>Admin Username</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="admin.username"
                    value={adminLogin.username}
                    onChange={(e) => setAdminLogin({ ...adminLogin, username: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Password</label>
                  <div className="password-field">
                    <input
                      type={showPasswords.adminLogin ? 'text' : 'password'}
                      className="form-input"
                      placeholder="••••••••"
                      value={adminLogin.password}
                      onChange={(e) => setAdminLogin({ ...adminLogin, password: e.target.value })}
                      required
                    />
                    <button type="button" className="eye-toggle" onClick={() => togglePassword('adminLogin')} tabIndex={-1}>
                      {showPasswords.adminLogin ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                </div>

                <button type="submit" className="btn btn-primary-block" disabled={loading}>
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}

            {/* Police Login */}
            {activeLoginTab === 'police' && (
              <form onSubmit={handlePoliceLogin} className="premium-form">
                <div className="form-group">
                  <label>Officer ID</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="officer.id"
                    value={policeLogin.username}
                    onChange={(e) => setPoliceLogin({ ...policeLogin, username: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Password</label>
                  <div className="password-field">
                    <input
                      type={showPasswords.policeLogin ? 'text' : 'password'}
                      className="form-input"
                      placeholder="••••••••"
                      value={policeLogin.password}
                      onChange={(e) => setPoliceLogin({ ...policeLogin, password: e.target.value })}
                      required
                    />
                    <button type="button" className="eye-toggle" onClick={() => togglePassword('policeLogin')} tabIndex={-1}>
                      {showPasswords.policeLogin ? '👁️' : '👁️‍🗨️'}
                    </button>
                  </div>
                </div>

                <button type="submit" className="btn btn-primary-block" disabled={loading}>
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>
              </form>
            )}

            {activeLoginTab !== 'admin' && (
              <div className="modal-footer">
                <p>Don't have an account? 
                  <button type="button" className="link-button" onClick={() => openRegisterModal('user')}>
                    Register here
                  </button>
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Register Modal */}
      {activeModal === 'register' && (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="premium-modal modal-lg" onClick={(e) => e.stopPropagation()}>
            <button className="modal-close" onClick={closeModal}>✕</button>
            
            <div className="modal-header">
              <h2>Create Account</h2>
              <p>Register for access</p>
            </div>

            <div className="register-type-toggle">
              <button
                className={`type-button ${registerType === 'user' ? 'active' : ''}`}
                onClick={() => setRegisterType('user')}
              >
                User Registration
              </button>
              <button
                className={`type-button ${registerType === 'police' ? 'active' : ''}`}
                onClick={() => setRegisterType('police')}
              >
                Police Registration
              </button>
            </div>

            {error && <div className="alert alert-error">{error}</div>}
            {success && <div className="alert alert-success">{success}</div>}

            {/* Citizen Register */}
            {registerType === 'user' && (
              <form onSubmit={handleUserRegister} className="premium-form">
                <div className="form-group">
                  <label>Full Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="John Doe"
                    value={userRegister.username}
                    onChange={(e) => setUserRegister({ ...userRegister, username: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="john@example.com"
                    value={userRegister.email}
                    onChange={(e) => setUserRegister({ ...userRegister, email: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Phone Number (Optional)</label>
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="+1 (555) 123-4567"
                    value={userRegister.phone}
                    onChange={(e) => setUserRegister({ ...userRegister, phone: e.target.value })}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Password</label>
                    <div className="password-field">
                      <input
                        type={showPasswords.userRegPass ? 'text' : 'password'}
                        className="form-input"
                        placeholder="••••••••"
                        value={userRegister.password}
                        onChange={(e) => setUserRegister({ ...userRegister, password: e.target.value })}
                        required
                      />
                      <button type="button" className="eye-toggle" onClick={() => togglePassword('userRegPass')} tabIndex={-1}>
                        {showPasswords.userRegPass ? '👁️' : '👁️‍🗨️'}
                      </button>
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Confirm Password</label>
                    <div className="password-field">
                      <input
                        type={showPasswords.userRegConfirm ? 'text' : 'password'}
                        className="form-input"
                        placeholder="••••••••"
                        value={userRegister.confirmPassword}
                        onChange={(e) => setUserRegister({ ...userRegister, confirmPassword: e.target.value })}
                        required
                      />
                      <button type="button" className="eye-toggle" onClick={() => togglePassword('userRegConfirm')} tabIndex={-1}>
                        {showPasswords.userRegConfirm ? '👁️' : '👁️‍🗨️'}
                      </button>
                    </div>
                  </div>
                </div>

                <button type="submit" className="btn btn-primary-block" disabled={loading}>
                  {loading ? 'Creating account...' : 'Create Citizen Account'}
                </button>
              </form>
            )}

            {/* Police Register */}
            {registerType === 'police' && (
              <form onSubmit={handlePoliceRegister} className="premium-form">
                <div className="form-group">
                  <label>Officer Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Officer Name"
                    value={policeRegister.username}
                    onChange={(e) => setPoliceRegister({ ...policeRegister, username: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Email Address</label>
                  <input
                    type="email"
                    className="form-input"
                    placeholder="officer@station.com"
                    value={policeRegister.email}
                    onChange={(e) => setPoliceRegister({ ...policeRegister, email: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Phone Number</label>
                  <input
                    type="tel"
                    className="form-input"
                    placeholder="+1 (555) 123-4567"
                    value={policeRegister.phone}
                    onChange={(e) => setPoliceRegister({ ...policeRegister, phone: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Police Station</label>
                  <select
                    className="form-input"
                    value={policeRegister.station_id}
                    onChange={(e) => setPoliceRegister({ ...policeRegister, station_id: e.target.value })}
                    required
                  >
                    <option value="">-- Select Your Station --</option>
                    {stations.map((station) => (
                      <option key={station.id} value={station.id}>{station.station_name}</option>
                    ))}
                  </select>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>Password</label>
                    <div className="password-field">
                      <input
                        type={showPasswords.policeRegPass ? 'text' : 'password'}
                        className="form-input"
                        placeholder="••••••••"
                        value={policeRegister.password}
                        onChange={(e) => setPoliceRegister({ ...policeRegister, password: e.target.value })}
                        required
                      />
                      <button type="button" className="eye-toggle" onClick={() => togglePassword('policeRegPass')} tabIndex={-1}>
                        {showPasswords.policeRegPass ? '👁️' : '👁️‍🗨️'}
                      </button>
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Confirm Password</label>
                    <div className="password-field">
                      <input
                        type={showPasswords.policeRegConfirm ? 'text' : 'password'}
                        className="form-input"
                        placeholder="••••••••"
                        value={policeRegister.confirmPassword}
                        onChange={(e) => setPoliceRegister({ ...policeRegister, confirmPassword: e.target.value })}
                        required
                      />
                      <button type="button" className="eye-toggle" onClick={() => togglePassword('policeRegConfirm')} tabIndex={-1}>
                        {showPasswords.policeRegConfirm ? '👁️' : '👁️‍🗨️'}
                      </button>
                    </div>
                  </div>
                </div>

                <button type="submit" className="btn btn-primary-block" disabled={loading}>
                  {loading ? 'Creating account...' : 'Create Officer Account'}
                </button>
              </form>
            )}

            <div className="modal-footer">
              <p>Already have an account? 
                <button type="button" className="link-button" onClick={openLoginModal}>
                  Sign in here
                </button>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <p>&copy; 2026 Crime Management System. Public Safety &amp; FIR Operations.</p>
          <div className="lp-footer-links">
            <button type="button" onClick={() => { setActiveLoginTab('user'); openLoginModal(); }}>Citizen Portal</button>
            <button type="button" onClick={() => { setActiveLoginTab('police'); openLoginModal(); }}>Police Portal</button>
            <button type="button" onClick={() => { setActiveLoginTab('admin'); openLoginModal(); }}>Admin Console</button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;

