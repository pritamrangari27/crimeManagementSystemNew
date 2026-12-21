import React, { useState, useEffect, useRef } from 'react';
import { Badge, Modal, Button } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { notificationsAPI, advancedAPI } from '../api/client';
import MailModal from './MailModal';
import '../styles/notifications.css';

const NotificationBell = () => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [selectedNotif, setSelectedNotif] = useState(null);
  const [matchedMail, setMatchedMail] = useState(null);
  const [loadingMail, setLoadingMail] = useState(false);
  const [showMailModal, setShowMailModal] = useState(false);
  const [replyTarget, setReplyTarget] = useState(null);
  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  const fetchNotifications = async () => {
    try {
      const [notifRes, countRes] = await Promise.all([
        notificationsAPI.getAll(),
        notificationsAPI.getUnreadCount()
      ]);
      if (notifRes.data.status === 'success') setNotifications(notifRes.data.data || []);
      if (countRes.data.status === 'success') setUnreadCount(countRes.data.count || 0);
    } catch (err) {
      console.error('Error fetching notifications:', err);
    }
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
        setShowAll(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleMarkRead = async (id) => {
    try {
      await notificationsAPI.markRead(id);
      setNotifications(prev => prev.map(n => (n.id === id ? { ...n, is_read: true } : n)));
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (err) { console.error(err); }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsAPI.markAllRead();
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch (err) { console.error(err); }
  };

  const handleNotifClick = async (notif) => {
    if (!notif.is_read) handleMarkRead(notif.id);
    setSelectedNotif(notif);
    setMatchedMail(null);
    setOpen(false);
    setShowAll(false);

    if (notif?.title?.toLowerCase().includes('mail')) {
      setLoadingMail(true);
      try {
        const res = await advancedAPI.getInbox();
        if (res.data?.status === 'success' && Array.isArray(res.data.data)) {
          const senderHint = notif.title.replace(/^new mail from\s*/i, '').trim().toLowerCase();
          const subjHint = (notif.message || '').trim().toLowerCase();
          const exact = res.data.data.find(
            (m) =>
              (m.sender_username || '').toLowerCase() === senderHint &&
              (m.subject || '').trim().toLowerCase() === subjHint
          ) || res.data.data.find((m) => (m.sender_username || '').toLowerCase() === senderHint);
          if (exact) setMatchedMail(exact);
        }
      } catch {
        // Fallback to notification snippet
      } finally {
        setLoadingMail(false);
      }
    }
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case 'workflow': return 'fas fa-project-diagram';
      case 'assignment': return 'fas fa-user-check';
      case 'fir_status': return 'fas fa-file-alt';
      case 'warning': return 'fas fa-exclamation-triangle';
      default: return 'fas fa-bell';
    }
  };

  const timeAgo = (dateStr) => {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  const unreadNotifs = notifications.filter(n => !n.is_read);
  const displayNotifs = showAll ? notifications : notifications.slice(0, 5);

  return (
    <div className="notification-bell-wrapper" ref={dropdownRef}>
      <button className="notification-bell-btn" onClick={() => { setOpen(!open); setShowAll(false); }}>
        <i className="fas fa-bell"></i>
        {unreadCount > 0 && (
          <Badge bg="danger" className="notification-badge">{unreadCount > 9 ? '9+' : unreadCount}</Badge>
        )}
      </button>

      {open && (
        <div className="notification-dropdown">
          <div className="notification-dropdown-header">
            <span>Notifications {unreadCount > 0 && <Badge bg="danger" style={{ fontSize: '0.65rem', marginLeft: 4 }}>{unreadCount} new</Badge>}</span>
            {unreadCount > 0 && (
              <button className="mark-all-read-btn" onClick={handleMarkAllRead}>
                <i className="fas fa-check-double me-1"></i>Mark all read
              </button>
            )}
          </div>
          <div className="notification-list">
            {notifications.length === 0 ? (
              <div className="notification-empty">
                <i className="fas fa-bell-slash"></i>
                <p>No notifications</p>
              </div>
            ) : (
              <>
                {displayNotifs.map(notif => (
                  <div
                    key={notif.id}
                    className={`notification-item ${!notif.is_read ? 'unread' : ''}`}
                    onClick={() => handleNotifClick(notif)}
                  >
                    <div className="notification-icon">
                      <i className={getTypeIcon(notif.type)}></i>
                    </div>
                    <div className="notification-content">
                      <div className="notification-title">{notif.title}</div>
                      <div className="notification-message">{notif.message}</div>
                      <div className="notification-time">{timeAgo(notif.created_at)}</div>
                    </div>
                    {!notif.is_read && (
                      <span className="notification-unread-dot" title="Unread"></span>
                    )}
                  </div>
                ))}
                {!showAll && notifications.length > 5 && (
                  <button
                    className="notification-view-all-btn"
                    onClick={(e) => { e.stopPropagation(); setShowAll(true); }}
                  >
                    View All ({notifications.length})
                  </button>
                )}
                {showAll && notifications.length > 5 && (
                  <button
                    className="notification-view-all-btn"
                    onClick={(e) => { e.stopPropagation(); setShowAll(false); }}
                  >
                    Show Less
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      <Modal show={!!selectedNotif} onHide={() => { setSelectedNotif(null); setMatchedMail(null); }} centered size="lg">
        <Modal.Header closeButton style={{ background: '#0F172A', color: '#FFFFFF', borderBottom: '2px solid #1D4ED8', padding: '12px 18px' }}>
          <Modal.Title style={{ fontSize: '0.98rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
            <i
              className={selectedNotif?.title?.toLowerCase().includes('mail') ? 'fas fa-envelope-open-text' : (selectedNotif ? getTypeIcon(selectedNotif.type) : 'fas fa-bell')}
              style={{ color: '#60A5FA' }}
            ></i>
            <span>{matchedMail ? matchedMail.subject : (selectedNotif?.title || 'Notification')}</span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body style={{ padding: 0, background: '#FFFFFF' }}>
          {selectedNotif && selectedNotif.title?.toLowerCase().includes('mail') ? (
            (() => {
              const senderName = matchedMail?.sender_username || selectedNotif.title.replace(/^new mail from\s*/i, '').trim() || 'User';
              const senderRole = matchedMail?.sender_role || '';
              const subject = matchedMail?.subject || selectedNotif.message || 'No Subject';
              const body = matchedMail?.body || selectedNotif.message || '';
              const dateText = new Date(matchedMail?.created_at || selectedNotif.created_at || Date.now()).toLocaleString();
              const initial = senderName.charAt(0).toUpperCase();
              return (
                <div>
                  {/* Email Subject & Sender Header */}
                  <div style={{ padding: '16px 20px', borderBottom: '1px solid #E2E8F0', background: '#F8FAFC' }}>
                    <h5 style={{ margin: '0 0 12px', fontSize: '1.1rem', fontWeight: 800, color: '#0F172A' }}>
                      {subject}
                    </h5>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{
                          width: 38, height: 38, borderRadius: '50%',
                          background: 'linear-gradient(135deg, #1D4ED8 0%, #0F172A 100%)',
                          color: '#FFFFFF', fontWeight: 800, fontSize: '0.95rem',
                          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0
                        }}>
                          {initial}
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <strong style={{ fontSize: '0.9rem', color: '#0F172A' }}>{senderName}</strong>
                            {senderRole && (
                              <span style={{
                                padding: '1px 8px', borderRadius: 999,
                                background: '#DBEAFE', color: '#1D4ED8',
                                fontSize: '0.68rem', fontWeight: 700
                              }}>
                                {senderRole}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#64748B' }}>
                            To: {matchedMail?.recipient_username ? `${matchedMail.recipient_username} (${matchedMail.recipient_role})` : 'me'}
                          </div>
                        </div>
                      </div>
                      <div style={{ fontSize: '0.76rem', color: '#64748B', fontWeight: 500 }}>
                        <i className="far fa-clock me-1"></i>{dateText}
                      </div>
                    </div>
                  </div>

                  {/* Email Body */}
                  <div style={{
                    padding: '20px 22px',
                    minHeight: 150,
                    fontSize: '0.92rem',
                    lineHeight: 1.65,
                    color: '#1E293B',
                    whiteSpace: 'pre-wrap',
                    background: '#FFFFFF'
                  }}>
                    {loadingMail ? (
                      <div style={{ color: '#64748B', fontSize: '0.85rem' }}>
                        <i className="fas fa-spinner fa-spin me-2"></i>Loading full message...
                      </div>
                    ) : (
                      body
                    )}
                  </div>
                </div>
              );
            })()
          ) : selectedNotif ? (
            <div style={{ padding: '18px 20px' }}>
              <div style={{ fontSize: '0.78rem', color: '#64748B', marginBottom: 10 }}>
                <i className="far fa-clock me-1"></i>
                {selectedNotif.created_at ? new Date(selectedNotif.created_at).toLocaleString() : 'Just now'}
              </div>
              <div style={{
                padding: '12px 14px',
                background: '#F8FAFC',
                border: '1px solid #E2E8F0',
                borderLeft: '3px solid #1D4ED8',
                borderRadius: 8,
                color: '#0F172A',
                fontSize: '0.9rem',
                lineHeight: 1.5,
                whiteSpace: 'pre-wrap'
              }}>
                {selectedNotif.message}
              </div>
            </div>
          ) : null}
        </Modal.Body>
        <Modal.Footer style={{ background: '#F8FAFC', borderTop: '1px solid #E2E8F0', padding: '10px 18px', justifyContent: 'space-between' }}>
          <div>
            {selectedNotif?.title?.toLowerCase().includes('mail') && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setReplyTarget(
                    matchedMail
                      ? { recipient_id: matchedMail.sender_id, subject: matchedMail.subject }
                      : null
                  );
                  setSelectedNotif(null);
                  setMatchedMail(null);
                  setShowMailModal(true);
                }}
                style={{ borderRadius: 8, fontWeight: 600 }}
              >
                <i className="fas fa-reply me-1"></i> Reply / Open Mail
              </Button>
            )}
            {selectedNotif?.entity_type === 'FIR' && selectedNotif?.entity_id && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  const firId = selectedNotif.entity_id;
                  setSelectedNotif(null);
                  navigate('/fir/list', { state: { viewFIRId: firId } });
                }}
                style={{ borderRadius: 8, fontWeight: 600 }}
              >
                <i className="fas fa-file-alt me-1"></i> View FIR
              </Button>
            )}
          </div>
          <Button variant="outline-secondary" size="sm" onClick={() => { setSelectedNotif(null); setMatchedMail(null); }} style={{ borderRadius: 8, fontWeight: 600 }}>
            <i className="fas fa-times me-1"></i>Close
          </Button>
        </Modal.Footer>
      </Modal>

      <MailModal
        show={showMailModal}
        onHide={() => { setShowMailModal(false); setReplyTarget(null); }}
        initialReply={replyTarget}
      />
    </div>
  );
};

export default NotificationBell;
