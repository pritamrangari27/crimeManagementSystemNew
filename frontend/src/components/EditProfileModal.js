import React, { useState, useEffect } from 'react';
import { Modal, Form, Alert, Spinner, Row, Col } from 'react-bootstrap';
import { authAPI } from '../api/client';
import { updateAuthUser } from '../utils/authService';
import { validateProfileForm } from '../utils/formValidators';

import '../styles/modals.css';

const EditProfileModal = ({ show, onHide, user, onSuccess }) => {
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    phone: '',
    address: ''
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (user) {
      setFormData({
        username: user.username || '',
        email: user.email || '',
        phone: user.phone || '',
        address: user.address || ''
      });
    }
  }, [user, show]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const validateForm = () => {
    const validation = validateProfileForm(formData);
    if (!validation.valid) {
      setError(validation.message);
      return false;
    }
    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setLoading(true);
    setError('');
    try {
      const response = await authAPI.updateProfile(formData);
      if (response.data.status === 'success') {
        const updatedUser = response.data.user || formData;
        updateAuthUser(updatedUser, response.data.token);
        setSuccess('✓ Profile updated successfully!');
        if (onSuccess) onSuccess();
        setTimeout(() => {
          onHide();
          setSuccess('');
        }, 1500);
      } else {
        setError(response.data.message || 'Failed to update profile');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Error updating profile. Please try again.');
      console.error('Update profile error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    if (!loading) {
      setError('');
      setSuccess('');
      setFormData({
        username: user?.username || '',
        email: user?.email || '',
        phone: user?.phone || '',
        address: user?.address || ''
      });
      onHide();
    }
  };

  return (
    <Modal show={show} onHide={handleClose} centered className="edit-profile-modal cm-modal">
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="fas fa-user-edit" style={{ color: '#93C5FD' }}></i>
          Edit Profile
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {error && (
          <Alert variant="danger" dismissible onClose={() => setError('')} className="mb-3" style={{ fontSize: '0.85rem' }}>
            <i className="fas fa-exclamation-circle me-2"></i>{error}
          </Alert>
        )}
        {success && (
          <Alert variant="success" dismissible onClose={() => setSuccess('')} className="mb-3" style={{ fontSize: '0.85rem' }}>
            <i className="fas fa-check-circle me-2"></i>{success}
          </Alert>
        )}
        <Form onSubmit={handleSubmit}>
          <Row className="g-2">
            <Col md={6} sm={12}>
              <Form.Group className="mb-3">
                <Form.Label className="fw-semibold small mb-1">
                  <i className="fas fa-user me-1" style={{ color: '#0ea5e9' }}></i>
                  Username
                </Form.Label>
                <Form.Control
                  type="text"
                  name="username"
                  value={formData.username}
                  onChange={handleChange}
                  disabled={loading}
                  placeholder="Enter username"
                  style={{ borderRadius: 8, border: '1.5px solid #e2e8f0', fontSize: '0.85rem' }}
                />
              </Form.Group>
            </Col>
            <Col md={6} sm={12}>
              <Form.Group className="mb-3">
                <Form.Label className="fw-semibold small mb-1">
                  <i className="fas fa-envelope me-1" style={{ color: '#0ea5e9' }}></i>
                  Email
                </Form.Label>
                <Form.Control
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  disabled={loading}
                  placeholder="Enter email"
                  style={{ borderRadius: 8, border: '1.5px solid #e2e8f0', fontSize: '0.85rem' }}
                />
              </Form.Group>
            </Col>
          </Row>

          <Row className="g-2">
            <Col md={6} sm={12}>
              <Form.Group className="mb-3">
                <Form.Label className="fw-semibold small mb-1">
                  <i className="fas fa-phone me-1" style={{ color: '#10b981' }}></i>
                  Phone
                </Form.Label>
                <Form.Control
                  type="tel"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  disabled={loading}
                  placeholder="Enter phone number"
                  style={{ borderRadius: 8, border: '1.5px solid #e2e8f0', fontSize: '0.85rem' }}
                />
              </Form.Group>
            </Col>
            <Col md={6} sm={12}>
              <Form.Group className="mb-3">
                <Form.Label className="fw-semibold small mb-1">
                  <i className="fas fa-map-marker-alt me-1" style={{ color: '#f59e0b' }}></i>
                  Address
                </Form.Label>
                <Form.Control
                  as="textarea"
                  rows={2}
                  name="address"
                  value={formData.address}
                  onChange={handleChange}
                  disabled={loading}
                  placeholder="Enter your address"
                  style={{ borderRadius: 8, border: '1.5px solid #e2e8f0', fontSize: '0.85rem', resize: 'none' }}
                />
              </Form.Group>
            </Col>
          </Row>

          <div className="cm-modal-actions">
            <button
              type="button"
              className="cm-btn cm-btn-cancel"
              onClick={handleClose}
              disabled={loading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cm-btn cm-btn-primary"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Spinner as="span" animation="border" size="sm" />
                  Saving...
                </>
              ) : (
                <>
                  <i className="fas fa-save"></i>
                  Save Changes
                </>
              )}
            </button>
          </div>
        </Form>
      </Modal.Body>
    </Modal>
  );
};

export default EditProfileModal;
