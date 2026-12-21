import React, { useEffect, useState } from 'react';
import { Modal, Alert, Spinner, Form } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { advancedAPI } from '../api/client';

const MailModal = ({ show, onHide, initialReply = null }) => {
  const [recipients, setRecipients] = useState([]);
  const [inbox, setInbox] = useState([]);
  const [sent, setSent] = useState([]);
  const [activeTab, setActiveTab] = useState('inbox');
  const [selectedMail, setSelectedMail] = useState(null);
  const [loading, setLoading] = useState(false);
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
      setError(err.response?.data?.message || 'Failed to load mail');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (show) {
      loadMailData();
      if (initialReply && initialReply.recipient_id) {
        const cleanSubj = (initialReply.subject || '').replace(/^re:\s*/i, '').trim();
        setFormData({
          recipient_id: String(initialReply.recipient_id),
          subject: cleanSubj ? `Re: ${cleanSubj}` : '',
          body: '',
        });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, initialReply]);

  const handleReply = (mail) => {
    const cleanSubj = (mail.subject || '').replace(/^re:\s*/i, '').trim();
    setFormData({
      recipient_id: String(mail.sender_id),
      subject: cleanSubj ? `Re: ${cleanSubj}` : '',
      body: '',
    });
    setDropdownOpen(false);
    setRecipientSearch('');
    setError('');
  };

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
        toast.success('Mail sent!');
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
    <Modal show={show} onHide={onHide} size="xl" centered dialogClassName="fir-view-modal">
      <Modal.Header closeButton style={{ background: 'linear-gradient(135deg, #0F172A 0%, #1E293B 100%)', color: '#FFFFFF', borderBottom: 'none', padding: '12px 18px' }}>
        <Modal.Title style={{ fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
          <i className="fas fa-envelope" style={{ color: '#60A5FA' }}></i>
          <span>Mail</span>
        </Modal.Title>
      </Modal.Header>
      <Modal.Body style={{ padding: '16px', background: '#F1F5F9' }}>
        {error && <Alert variant="danger" dismissible onClose={() => setError('')} className="mb-3">{error}</Alert>}

        <div className="mm-grid">
          {/* Left: Compose Mail */}
          <div className="bento-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="mm-card-head">
              <span><i className="fas fa-paper-plane me-2" style={{ color: '#1D4ED8' }}></i>Compose Mail</span>
            </div>
            <Form onSubmit={handleSend} className="mm-compose-form">
              <Form.Group style={{ position: 'relative' }}>
                <Form.Label className="mm-label">To *</Form.Label>
                <button
                  type="button"
                  className="mm-select-btn"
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
                  <div className="mm-dropdown-menu">
                    <input
                      type="text"
                      className="mm-dropdown-search"
                      placeholder="Search username or role..."
                      value={recipientSearch}
                      onChange={(e) => setRecipientSearch(e.target.value)}
                      autoFocus
                    />
                    <div className="mm-dropdown-list">
                      {filteredRecipients.length === 0 ? (
                        <div style={{ padding: '10px 12px', fontSize: '0.8rem', color: '#64748B', textAlign: 'center' }}>
                          No users found
                        </div>
                      ) : (
                        filteredRecipients.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            className={`mm-dropdown-item ${String(formData.recipient_id) === String(u.id) ? 'is-active' : ''}`}
                            onClick={() => {
                              setFormData({ ...formData, recipient_id: String(u.id) });
                              setDropdownOpen(false);
                              setRecipientSearch('');
                            }}
                          >
                            <span>{u.username}</span>
                            <span className="mm-role-tag">{u.role}</span>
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
                    <Form.Label className="mm-label">Subject *</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="Enter mail subject"
                      value={formData.subject}
                      onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                      required
                      className="mm-input"
                    />
                  </Form.Group>

                  <Form.Group>
                    <Form.Label className="mm-label">Message *</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={4}
                      placeholder="Write your message..."
                      value={formData.body}
                      onChange={(e) => setFormData({ ...formData, body: e.target.value })}
                      required
                      className="mm-input"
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
          <div className="bento-card mm-right-card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="mm-card-head">
              <div className="mm-tabs">
                <button
                  type="button"
                  className={`mm-tab ${activeTab === 'inbox' ? 'is-active' : ''}`}
                  onClick={() => { setActiveTab('inbox'); setSelectedMail(null); }}
                >
                  <i className="fas fa-inbox me-1"></i>Inbox ({inbox.length}){unreadCount > 0 ? ` · ${unreadCount} new` : ''}
                </button>
                <button
                  type="button"
                  className={`mm-tab ${activeTab === 'sent' ? 'is-active' : ''}`}
                  onClick={() => { setActiveTab('sent'); setSelectedMail(null); }}
                >
                  <i className="fas fa-paper-plane me-1"></i>Sent ({sent.length})
                </button>
              </div>
              <button type="button" className="mm-refresh" onClick={loadMailData}>
                <i className="fas fa-sync-alt me-1"></i>Refresh
              </button>
            </div>

            {loading ? (
              <div className="cm-inline-loader" style={{ minHeight: 280 }}>
                <Spinner animation="border" role="status" />
                <span>Loading messages...</span>
              </div>
            ) : (
              <div className="mm-mailbox">
                <div className="mm-list">
                  {activeList.length === 0 ? (
                    <div className="text-center py-5" style={{ color: '#64748B', fontSize: '0.84rem' }}>
                      No messages in {activeTab}.
                    </div>
                  ) : (
                    activeList.map((m) => (
                      <div
                        key={m.id}
                        className={`mm-item ${selectedMail?.id === m.id ? 'is-selected' : ''} ${activeTab === 'inbox' && !m.is_read ? 'is-unread' : ''}`}
                        onClick={() => handleSelectMail(m)}
                      >
                        <div className="mm-item-top">
                          <strong>
                            {activeTab === 'inbox' ? `${m.sender_username} (${m.sender_role})` : `To: ${m.recipient_username} (${m.recipient_role})`}
                          </strong>
                          <span>{new Date(m.created_at).toLocaleDateString()}</span>
                        </div>
                        <div className="mm-item-sub">{m.subject}</div>
                      </div>
                    ))
                  )}
                </div>

                {selectedMail ? (
                  <div className="mm-reader">
                    <div className="mm-reader-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <div>
                        <h5>{selectedMail.subject}</h5>
                        <div className="mm-reader-meta">
                          From: <strong>{selectedMail.sender_username}</strong> ({selectedMail.sender_role}) → To: <strong>{selectedMail.recipient_username}</strong> ({selectedMail.recipient_role}) · {new Date(selectedMail.created_at).toLocaleString()}
                        </div>
                      </div>
                      {activeTab === 'inbox' && (
                        <button
                          type="button"
                          className="mm-tab is-active"
                          onClick={() => handleReply(selectedMail)}
                          style={{ flexShrink: 0 }}
                        >
                          <i className="fas fa-reply me-1"></i>Reply
                        </button>
                      )}
                    </div>
                    <div className="mm-reader-body">{selectedMail.body}</div>
                  </div>
                ) : (
                  <div className="mm-reader mm-reader-empty">
                    <i className="fas fa-envelope-open-text mb-2" style={{ fontSize: '1.5rem', color: '#94A3B8' }}></i>
                    <div>Select a message above to read its contents</div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <style>{`
          .mm-grid { display: grid; grid-template-columns: 350px 1fr; gap: 14px; align-items: stretch; }
          .mm-right-card { display: flex; flex-direction: column; min-height: 400px; }
          .mm-mailbox { display: flex; flex-direction: column; flex: 1; }
          .mm-card-head { padding: 10px 14px; background: #F8FAFC; border-bottom: 1.5px solid #CBD5E1; display: flex; justify-content: space-between; align-items: center; font-weight: 700; font-size: 0.84rem; color: #0F172A; }
          .mm-compose-form { padding: 14px; display: flex; flex-direction: column; gap: 10px; }
          .mm-label { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; color: #475569; margin-bottom: 4px; }
          .mm-input { background: #F8FAFC !important; border: 1.5px solid #CBD5E1 !important; border-radius: 8px !important; font-size: 0.85rem !important; }
          .mm-select-btn { width: 100%; padding: 8px 12px; background: #F8FAFC; border: 1.5px solid #CBD5E1; border-radius: 8px; font-size: 0.85rem; color: #0F172A; display: flex; align-items: center; justify-content: space-between; cursor: pointer; text-align: left; }
          .mm-select-btn:hover { border-color: #1D4ED8; background: #FFFFFF; }
          .mm-dropdown-menu { position: absolute; top: 100%; left: 0; right: 0; margin-top: 4px; background: #FFFFFF; border: 1.5px solid #CBD5E1; border-radius: 10px; box-shadow: 0 10px 25px rgba(15, 23, 42, 0.14); z-index: 1050; overflow: hidden; }
          .mm-dropdown-search { width: 100%; padding: 8px 10px; border: none; border-bottom: 1px solid #E2E8F0; font-size: 0.82rem; outline: none; background: #F8FAFC; }
          .mm-dropdown-list { max-height: 190px; overflow-y: auto; display: flex; flex-direction: column; }
          .mm-dropdown-item { width: 100%; padding: 8px 12px; border: none; background: #FFFFFF; color: #0F172A; font-size: 0.83rem; display: flex; align-items: center; justify-content: space-between; cursor: pointer; text-align: left; }
          .mm-dropdown-item:hover, .mm-dropdown-item.is-active { background: #EFF6FF; color: #1D4ED8; }
          .mm-role-tag { font-size: 0.7rem; font-weight: 700; padding: 1px 7px; border-radius: 999px; background: #F1F5F9; color: #475569; }
          .mm-tabs { display: flex; gap: 6px; }
          .mm-tab { padding: 5px 11px; border-radius: 8px; border: 1px solid #CBD5E1; background: #FFFFFF; color: #475569; font-size: 0.77rem; font-weight: 700; cursor: pointer; width: auto !important; }
          .mm-tab.is-active { background: #1D4ED8; border-color: #1D4ED8; color: #FFFFFF; }
          .mm-refresh { background: none; border: none; color: #1D4ED8; font-size: 0.77rem; font-weight: 700; cursor: pointer; width: auto !important; padding: 0; }
          .mm-list { max-height: 190px; overflow-y: auto; padding: 10px 14px; display: flex; flex-direction: column; gap: 6px; }
          .mm-item { padding: 8px 11px; border: 1px solid #E2E8F0; border-radius: 8px; cursor: pointer; background: #FFFFFF; }
          .mm-item.is-unread { border-left: 3px solid #1D4ED8; background: #F8FAFC; }
          .mm-item.is-selected, .mm-item:hover { border-color: #93C5FD; background: #EFF6FF; }
          .mm-item-top { display: flex; justify-content: space-between; font-size: 0.76rem; color: #475569; }
          .mm-item-top strong { color: #0F172A; }
          .mm-item-sub { font-size: 0.83rem; font-weight: 600; color: #1E293B; margin-top: 2px; }
          .mm-reader { border-top: 1.5px solid #CBD5E1; padding: 12px 14px; background: #F8FAFC; flex: 1; }
          .mm-reader-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; color: #64748B; font-size: 0.83rem; text-align: center; }
          .mm-reader-head h5 { margin: 0 0 4px; font-size: 0.94rem; font-weight: 700; color: #0F172A; }
          .mm-reader-meta { font-size: 0.74rem; color: #64748B; margin-bottom: 8px; }
          .mm-reader-body { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 8px; padding: 10px 12px; font-size: 0.84rem; color: #1E293B; white-space: pre-wrap; }
          @media (max-width: 992px) { .mm-grid { grid-template-columns: 1fr; } .mm-right-card { min-height: 320px; } }
        `}</style>
      </Modal.Body>
    </Modal>
  );
};

export default MailModal;
