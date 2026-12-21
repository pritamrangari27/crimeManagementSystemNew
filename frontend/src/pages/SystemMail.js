import React, { useEffect, useState } from 'react';
import { Container, Alert, Spinner, Form } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Sidebar from '../components/Sidebar';
import { advancedAPI } from '../api/client';
import '../styles/dashboard.css';

const SystemMail = () => {
  const navigate = useNavigate();
  const [recipients, setRecipients] = useState([]);
  const [inbox, setInbox] = useState([]);
  const [sent, setSent] = useState([]);
  const [activeTab, setActiveTab] = useState('inbox');
  const [selectedMail, setSelectedMail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [formData, setFormData] = useState({ recipient_id: '', subject: '', body: '' });
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [recipientSearch, setRecipientSearch] = useState('');

  const loadMailData = async () => {
    setLoading(true);
    setError('');
    try {
      const [recRes, inRes, sentRes] = await Promise.allSettled([
        advancedAPI.getMailRecipients(),
        advancedAPI.getInbox(),
        advancedAPI.getSentMail(),
      ]);

      let firstError = '';
      if (recRes.status === 'fulfilled' && recRes.value.data?.status === 'success') {
        setRecipients(recRes.value.data.data || []);
      } else if (recRes.status === 'rejected') {
        firstError = recRes.reason?.response?.data?.message || 'Failed to load recipients';
      }

      if (inRes.status === 'fulfilled' && inRes.value.data?.status === 'success') {
        setInbox(inRes.value.data.data || []);
      } else if (inRes.status === 'rejected' && !firstError) {
        firstError = inRes.reason?.response?.data?.message || 'Failed to load inbox';
      }

      if (sentRes.status === 'fulfilled' && sentRes.value.data?.status === 'success') {
        setSent(sentRes.value.data.data || []);
      } else if (sentRes.status === 'rejected' && !firstError) {
        firstError = sentRes.reason?.response?.data?.message || 'Failed to load sent mail';
      }

      if (firstError) setError(firstError);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load system mail');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMailData();
  }, []);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!formData.recipient_id || !formData.subject.trim() || !formData.body.trim()) {
      setError('Please select a recipient, enter a subject, and write a message.');
      return;
    }
    setSending(true);
    setError('');
    try {
      const res = await advancedAPI.sendMail(formData);
      if (res.data?.status === 'success') {
        toast.success('System mail sent!');
        setFormData({ recipient_id: '', subject: '', body: '' });
        const sentRes = await advancedAPI.getSentMail();
        if (sentRes.data?.status === 'success') setSent(sentRes.data.data || []);
        setActiveTab('sent');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send mail');
    } finally {
      setSending(false);
    }
  };

  const handleSelectMail = async (mail) => {
    setSelectedMail(mail);
    if (activeTab === 'inbox' && !mail.is_read) {
      try {
        await advancedAPI.markMailRead(mail.id);
        setInbox((prev) => prev.map((m) => (m.id === mail.id ? { ...m, is_read: true } : m)));
      } catch (e) {
        // Silent
      }
    }
  };

  const unreadCount = inbox.filter((m) => !m.is_read).length;
  const activeList = activeTab === 'inbox' ? inbox : sent;
  const selectedRecipient = recipients.find((u) => String(u.id) === String(formData.recipient_id));
  const filteredRecipients = recipients.filter((u) =>
    `${u.username} ${u.role}`.toLowerCase().includes(recipientSearch.toLowerCase())
  );

  return (
    <>
      <Sidebar />
      <div className="with-sidebar">
        <Container fluid className="dashboard-container sm-page">
          <div className="dash-header">
            <div>
              <h2>
                <i className="fas fa-envelope me-2" style={{ color: '#1D4ED8' }}></i>
                System Mail
              </h2>
              <p>Send and receive internal messages with Admins, Police Officers, and Citizens in the system.</p>
            </div>
            <button type="button" className="mgmt-btn-back" onClick={() => navigate(-1)}>
              <i className="fas fa-arrow-left me-1"></i>Back
            </button>
          </div>

          {error && <Alert variant="danger" dismissible onClose={() => setError('')} className="mb-0">{error}</Alert>}

          <div className="sm-grid">
            {/* Left: Compose Mail */}
            <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="sm-card-head">
                <span><i className="fas fa-paper-plane me-2" style={{ color: '#1D4ED8' }}></i>Compose Mail</span>
              </div>
              <Form onSubmit={handleSend} className="sm-compose-form">
                <Form.Group style={{ position: 'relative' }}>
                  <Form.Label className="sm-label">To (System User) *</Form.Label>
                  <button
                    type="button"
                    className="sm-select-btn"
                    onClick={() => setDropdownOpen((o) => !o)}
                  >
                    <span>
                      {selectedRecipient
                        ? `${selectedRecipient.username} (${selectedRecipient.role})`
                        : '-- Select Recipient --'}
                    </span>
                    <i className={`fas fa-chevron-${dropdownOpen ? 'up' : 'down'}`} style={{ fontSize: '0.75rem', color: '#64748B' }}></i>
                  </button>
                  {dropdownOpen && (
                    <div className="sm-dropdown-menu">
                      <input
                        type="text"
                        className="sm-dropdown-search"
                        placeholder="Search username or role..."
                        value={recipientSearch}
                        onChange={(e) => setRecipientSearch(e.target.value)}
                        autoFocus
                      />
                      <div className="sm-dropdown-list">
                        {filteredRecipients.length === 0 ? (
                          <div style={{ padding: '10px 12px', fontSize: '0.8rem', color: '#64748B', textAlign: 'center' }}>
                            No users found
                          </div>
                        ) : (
                          filteredRecipients.map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              className={`sm-dropdown-item ${String(formData.recipient_id) === String(u.id) ? 'is-active' : ''}`}
                              onClick={() => {
                                setFormData({ ...formData, recipient_id: String(u.id) });
                                setDropdownOpen(false);
                                setRecipientSearch('');
                              }}
                            >
                              <span>{u.username}</span>
                              <span className="sm-role-tag">{u.role}</span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </Form.Group>

                {selectedRecipient ? (
                  <>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '8px 10px',
                        background: '#EFF6FF',
                        border: '1px solid #BFDBFE',
                        borderRadius: 8,
                        fontSize: '0.82rem',
                        color: '#1E3A8A',
                      }}
                    >
                      <span>
                        <i className="fas fa-envelope me-2" style={{ color: '#1D4ED8' }}></i>
                        <strong>{selectedRecipient.email}</strong>
                      </span>
                      <span
                        style={{
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: '#DBEAFE',
                          color: '#1D4ED8',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                        }}
                      >
                        {selectedRecipient.role}
                      </span>
                    </div>

                    <Form.Group>
                      <Form.Label className="sm-label">Subject *</Form.Label>
                      <Form.Control
                        type="text"
                        placeholder="Enter mail subject"
                        value={formData.subject}
                        onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                        required
                        className="sm-input"
                      />
                    </Form.Group>

                    <Form.Group>
                      <Form.Label className="sm-label">Message *</Form.Label>
                      <Form.Control
                        as="textarea"
                        rows={5}
                        placeholder="Write your message..."
                        value={formData.body}
                        onChange={(e) => setFormData({ ...formData, body: e.target.value })}
                        required
                        className="sm-input"
                      />
                    </Form.Group>

                    <button type="submit" className="mgmt-btn-primary" disabled={sending}>
                      {sending ? <><Spinner animation="border" size="sm" className="me-1" />Sending...</> : <><i className="fas fa-paper-plane me-1"></i>Send Mail</>}
                    </button>
                  </>
                ) : (
                  <div
                    style={{
                      padding: '18px 12px',
                      textAlign: 'center',
                      background: '#F8FAFC',
                      border: '1px dashed #CBD5E1',
                      borderRadius: 8,
                      color: '#64748B',
                      fontSize: '0.84rem',
                    }}
                  >
                    <i className="fas fa-user-check me-2" style={{ color: '#1D4ED8' }}></i>
                    Select a user above to open the mail draft and view their email.
                  </div>
                )}
              </Form>
            </div>

            {/* Right: Inbox / Sent + Reader */}
            <div className="bento-card sm-right-card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="sm-card-head">
                <div className="sm-tabs">
                  <button
                    type="button"
                    className={`sm-tab ${activeTab === 'inbox' ? 'is-active' : ''}`}
                    onClick={() => { setActiveTab('inbox'); setSelectedMail(null); }}
                  >
                    <i className="fas fa-inbox me-1"></i>Inbox ({inbox.length}){unreadCount > 0 ? ` · ${unreadCount} new` : ''}
                  </button>
                  <button
                    type="button"
                    className={`sm-tab ${activeTab === 'sent' ? 'is-active' : ''}`}
                    onClick={() => { setActiveTab('sent'); setSelectedMail(null); }}
                  >
                    <i className="fas fa-paper-plane me-1"></i>Sent ({sent.length})
                  </button>
                </div>
                <button type="button" className="sm-refresh" onClick={loadMailData}>
                  <i className="fas fa-sync-alt me-1"></i>Refresh
                </button>
              </div>

              {loading ? (
                <div className="cm-inline-loader" style={{ minHeight: 280 }}>
                  <Spinner animation="border" role="status" />
                  <span>Loading messages...</span>
                </div>
              ) : (
                <div className="sm-mailbox">
                  <div className="sm-list">
                    {activeList.length === 0 ? (
                      <div className="text-center py-5" style={{ color: '#64748B', fontSize: '0.84rem' }}>
                        No messages in {activeTab}.
                      </div>
                    ) : (
                      activeList.map((m) => (
                        <div
                          key={m.id}
                          className={`sm-item ${selectedMail?.id === m.id ? 'is-selected' : ''} ${activeTab === 'inbox' && !m.is_read ? 'is-unread' : ''}`}
                          onClick={() => handleSelectMail(m)}
                        >
                          <div className="sm-item-top">
                            <strong>
                              {activeTab === 'inbox' ? `${m.sender_username} (${m.sender_role})` : `To: ${m.recipient_username} (${m.recipient_role})`}
                            </strong>
                            <span>{new Date(m.created_at).toLocaleDateString()}</span>
                          </div>
                          <div className="sm-item-sub">{m.subject}</div>
                        </div>
                      ))
                    )}
                  </div>

                  {selectedMail ? (
                    <div className="sm-reader">
                      <div className="sm-reader-head">
                        <h5>{selectedMail.subject}</h5>
                        <div className="sm-reader-meta">
                          From: <strong>{selectedMail.sender_username}</strong> ({selectedMail.sender_role}) → To: <strong>{selectedMail.recipient_username}</strong> ({selectedMail.recipient_role}) · {new Date(selectedMail.created_at).toLocaleString()}
                        </div>
                      </div>
                      <div className="sm-reader-body">{selectedMail.body}</div>
                    </div>
                  ) : (
                    <div className="sm-reader sm-reader-empty">
                      <i className="fas fa-envelope-open-text mb-2" style={{ fontSize: '1.6rem', color: '#94A3B8' }}></i>
                      <div>Select a message above to read its contents</div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <style>{`
            .sm-grid { display: grid; grid-template-columns: 380px 1fr; gap: 14px; align-items: stretch; }
            .sm-right-card { display: flex; flex-direction: column; min-height: 440px; }
            .sm-mailbox { display: flex; flex-direction: column; flex: 1; }
            .sm-card-head { padding: 11px 16px; background: #F8FAFC; border-bottom: 1.5px solid #CBD5E1; display: flex; justify-content: space-between; align-items: center; font-weight: 700; font-size: 0.85rem; color: #0F172A; }
            .sm-compose-form { padding: 16px; display: flex; flex-direction: column; gap: 12px; }
            .sm-label { font-size: 0.74rem; font-weight: 700; text-transform: uppercase; color: #475569; margin-bottom: 4px; }
            .sm-input { background: #F8FAFC !important; border: 1.5px solid #CBD5E1 !important; border-radius: 8px !important; font-size: 0.86rem !important; }
            .sm-select-btn { width: 100%; padding: 8px 12px; background: #F8FAFC; border: 1.5px solid #CBD5E1; border-radius: 8px; font-size: 0.85rem; color: #0F172A; display: flex; align-items: center; justify-content: space-between; cursor: pointer; text-align: left; }
            .sm-select-btn:hover { border-color: #1D4ED8; background: #FFFFFF; }
            .sm-dropdown-menu { position: absolute; top: 100%; left: 0; right: 0; margin-top: 4px; background: #FFFFFF; border: 1.5px solid #CBD5E1; border-radius: 10px; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.14); z-index: 1050; overflow: hidden; }
            .sm-dropdown-search { width: 100%; padding: 8px 10px; border: none; border-bottom: 1px solid #E2E8F0; font-size: 0.82rem; outline: none; background: #F8FAFC; }
            .sm-dropdown-list { max-height: 190px; overflow-y: auto; display: flex; flex-direction: column; }
            .sm-dropdown-item { width: 100%; padding: 8px 12px; border: none; background: #FFFFFF; color: #0F172A; font-size: 0.83rem; display: flex; align-items: center; justify-content: space-between; cursor: pointer; text-align: left; }
            .sm-dropdown-item:hover, .sm-dropdown-item.is-active { background: #EFF6FF; color: #1D4ED8; }
            .sm-role-tag { font-size: 0.7rem; font-weight: 700; padding: 1px 7px; border-radius: 999px; background: #F1F5F9; color: #475569; }
            .sm-tabs { display: flex; gap: 6px; }
            .sm-tab { padding: 5px 12px; border-radius: 8px; border: 1px solid #CBD5E1; background: #FFFFFF; color: #475569; font-size: 0.78rem; font-weight: 700; cursor: pointer; width: auto !important; }
            .sm-tab.is-active { background: #1D4ED8; border-color: #1D4ED8; color: #FFFFFF; }
            .sm-refresh { background: none; border: none; color: #1D4ED8; font-size: 0.78rem; font-weight: 700; cursor: pointer; width: auto !important; padding: 0; }
            .sm-list { max-height: 220px; overflow-y: auto; padding: 10px 14px; display: flex; flex-direction: column; gap: 6px; }
            .sm-item { padding: 9px 12px; border: 1px solid #E2E8F0; border-radius: 8px; cursor: pointer; background: #FFFFFF; }
            .sm-item.is-unread { border-left: 3px solid #1D4ED8; background: #F8FAFC; }
            .sm-item.is-selected, .sm-item:hover { border-color: #93C5FD; background: #EFF6FF; }
            .sm-item-top { display: flex; justify-content: space-between; font-size: 0.78rem; color: #475569; }
            .sm-item-top strong { color: #0F172A; }
            .sm-item-sub { font-size: 0.84rem; font-weight: 600; color: #1E293B; margin-top: 2px; }
            .sm-reader { border-top: 1.5px solid #CBD5E1; padding: 14px 16px; background: #F8FAFC; flex: 1; }
            .sm-reader-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; color: #64748B; font-size: 0.84rem; text-align: center; }
            .sm-reader-head h5 { margin: 0 0 4px; font-size: 0.96rem; font-weight: 700; color: #0F172A; }
            .sm-reader-meta { font-size: 0.75rem; color: #64748B; margin-bottom: 10px; }
            .sm-reader-body { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 8px; padding: 12px; font-size: 0.86rem; color: #1E293B; white-space: pre-wrap; }
            @media (max-width: 992px) { .sm-grid { grid-template-columns: 1fr; } .sm-right-card { min-height: 360px; } }
          `}</style>
          <ToastContainer position="top-right" autoClose={3000} />
        </Container>
      </div>
    </>
  );
};

export default SystemMail;
