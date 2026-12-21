const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const { verifyToken, requireRole } = require('../utils/jwtAuth');

// =========================================================================
// Official API Setu / DigiLocker Sandbox OAuth 2.0 Configuration
// Set real credentials in backend .env / Render Environment Variables
// =========================================================================
const DIGILOCKER_CLIENT_ID = process.env.DIGILOCKER_CLIENT_ID || '';
const DIGILOCKER_CLIENT_SECRET = process.env.DIGILOCKER_CLIENT_SECRET || '';
const DIGILOCKER_REDIRECT_URI = process.env.DIGILOCKER_REDIRECT_URI || '';
const DIGILOCKER_AUTH_URL =
  process.env.DIGILOCKER_AUTH_URL || 'https://digilocker.meripehchaan.gov.in/public/oauth2/1/authorize';
const DIGILOCKER_TOKEN_URL =
  process.env.DIGILOCKER_TOKEN_URL || 'https://digilocker.meripehchaan.gov.in/public/oauth2/2/token';
const DIGILOCKER_ISSUED_DOCS_URL =
  process.env.DIGILOCKER_ISSUED_DOCS_URL || 'https://digilocker.meripehchaan.gov.in/public/oauth2/2/files/issued';
const DIGILOCKER_EKYC_URL =
  process.env.DIGILOCKER_EKYC_URL || 'https://digilocker.meripehchaan.gov.in/public/oauth2/3/xml/eaadhaar';
const FRONTEND_URL = process.env.FRONTEND_URL || 'https://crime-management-system-new.vercel.app';

const isConfigured = () =>
  Boolean(DIGILOCKER_CLIENT_ID && DIGILOCKER_CLIENT_SECRET && DIGILOCKER_REDIRECT_URI);

let schemaInitialized = false;
let schemaPromise = null;

const ensureDigiLockerSchema = (db, cb) => {
  if (schemaInitialized) return cb(null);
  if (!schemaPromise) {
    schemaPromise = new Promise((resolve, reject) => {
      db.run(
        `CREATE TABLE IF NOT EXISTS digilocker_states (
          state VARCHAR(120) PRIMARY KEY,
          user_id INTEGER NOT NULL,
          code_verifier VARCHAR(180) NOT NULL,
          return_to VARCHAR(255) DEFAULT '/profile',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        (err1) => {
          if (err1) {
            schemaPromise = null;
            return reject(err1);
          }
          db.run(
            `CREATE TABLE IF NOT EXISTS digilocker_documents (
              id SERIAL PRIMARY KEY,
              user_id INTEGER NOT NULL,
              doc_type VARCHAR(40) NOT NULL DEFAULT 'AADHAAR',
              doc_uri VARCHAR(255),
              doc_number_masked VARCHAR(60),
              holder_name VARCHAR(180),
              dob VARCHAR(40),
              gender VARCHAR(20),
              address TEXT,
              file_link TEXT,
              verification_status VARCHAR(40) DEFAULT 'Verified',
              raw_metadata TEXT,
              verified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(user_id, doc_type)
            )`,
            (err2) => {
              if (err2) {
                schemaPromise = null;
                return reject(err2);
              }
              schemaInitialized = true;
              resolve();
            }
          );
        }
      );
    });
  }
  schemaPromise.then(() => cb(null)).catch((err) => cb(err));
};

const base64UrlEncode = (buf) =>
  buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const createPKCE = () => {
  const verifier = base64UrlEncode(crypto.randomBytes(32));
  const challenge = base64UrlEncode(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
};

// Simple XML attribute / tag parser for eAadhaar XML returned by DigiLocker
const extractXMLValue = (xml, pattern) => {
  const match = String(xml || '').match(pattern);
  return match && match[1] ? match[1].trim() : '';
};

const parseEAadhaarXML = (xml) => {
  const uid = extractXMLValue(xml, /uid="([^"]+)"/i);
  const name = extractXMLValue(xml, /<Poi[^>]*name="([^"]+)"/i);
  const dob = extractXMLValue(xml, /<Poi[^>]*dob="([^"]+)"/i);
  const gender = extractXMLValue(xml, /<Poi[^>]*gender="([^"]+)"/i);
  const poaParts = [
    extractXMLValue(xml, /<Poa[^>]*house="([^"]+)"/i),
    extractXMLValue(xml, /<Poa[^>]*street="([^"]+)"/i),
    extractXMLValue(xml, /<Poa[^>]*loc="([^"]+)"/i),
    extractXMLValue(xml, /<Poa[^>]*vtc="([^"]+)"/i),
    extractXMLValue(xml, /<Poa[^>]*dist="([^"]+)"/i),
    extractXMLValue(xml, /<Poa[^>]*state="([^"]+)"/i),
    extractXMLValue(xml, /<Poa[^>]*pc="([^"]+)"/i),
  ].filter(Boolean);

  return {
    doc_number_masked: uid ? `XXXX-XXXX-${uid.slice(-4)}` : 'Verified via DigiLocker',
    holder_name: name || 'Verified Holder',
    dob,
    gender,
    address: poaParts.join(', '),
  };
};

// GET /api/digilocker/status — check if real API Setu credentials are configured
router.get('/status', verifyToken, (req, res) => {
  res.json({
    status: 'success',
    configured: isConfigured(),
    mode: isConfigured() ? 'api_setu_oauth2' : 'mock_simulation',
    supportedDocuments: ['AADHAAR'],
  });
});

// POST /api/digilocker/mock-verify — local mock simulation when real API Setu keys are not configured
router.post('/mock-verify', verifyToken, (req, res) => {
  if (isConfigured()) {
    return res.status(400).json({
      status: 'error',
      message: 'Live DigiLocker OAuth is configured — use /authorize instead.',
    });
  }

  const allowedTypes = ['AADHAAR', 'PAN', 'DL', 'RC', 'VOTER_ID'];
  const docType = String(req.body?.doc_type || 'AADHAAR').toUpperCase().trim();
  if (!allowedTypes.includes(docType)) {
    return res.status(400).json({ status: 'error', message: 'Unsupported document type.' });
  }

  ensureDigiLockerSchema(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });

    req.db.get(`SELECT username, email, phone, address FROM users WHERE id = ?`, [req.user.id], (uErr, liveUser) => {
      const uid = Number(req.user.id) || 1;
      const holderName = (liveUser?.username || req.user.username || 'Verified Citizen').trim();
      const address = (liveUser?.address || 'Camp Area, Amravati, Maharashtra 444602').trim();
      const dob = `${1990 + (uid % 12)}-${String((uid % 12) + 1).padStart(2, '0')}-${String(((uid * 3) % 25) + 1).padStart(2, '0')}`;
      const gender = 'Not Specified';

      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      const pickL = (n) => letters[n % 26];

      let docNumberMasked = '';
      let docUri = '';
      let extraMeta = {};

      if (docType === 'AADHAAR') {
        const last4 = String(1000 + ((uid * 1373 + holderName.length * 97) % 9000));
        docNumberMasked = `XXXX-XXXX-${last4}`;
        docUri = `in.gov.uidai-ADHAR-MOCK-${uid}`;
        extraMeta = {
          issuer: 'Unique Identification Authority of India (UIDAI)',
          vid: `91${String(100000 + uid * 931).slice(0, 6)} ${String(1000 + uid * 37).slice(0, 4)} ${last4}`,
          enrollmentNote: 'DEMO / MOCK DATA — Not a valid government ID',
        };
      } else if (docType === 'PAN') {
        const pan = `${pickL(uid)}${pickL(uid + 4)}${pickL(uid + 9)}P${pickL(holderName.charCodeAt(0))}${String(1000 + ((uid * 271) % 9000))}${pickL(uid + 2)}`;
        docNumberMasked = pan;
        docUri = `in.gov.pan-PANCR-MOCK-${uid}`;
        extraMeta = {
          issuer: 'Income Tax Department, Government of India',
          fatherName: 'Sunil Kumar (Sample)',
          cardType: 'e-PAN Card',
          enrollmentNote: 'DEMO / MOCK DATA — Not a valid government ID',
        };
      } else if (docType === 'DL') {
        const dlNo = `MH27${2016 + (uid % 8)}00${String(10000 + ((uid * 733) % 89999))}`;
        docNumberMasked = dlNo;
        docUri = `in.gov.transport-DRVLC-MOCK-${uid}`;
        extraMeta = {
          issuer: 'Regional Transport Office (RTO), Maharashtra',
          vehicleClasses: 'MCWG, LMV',
          issueDate: `${2016 + (uid % 8)}-05-14`,
          validUpto: `${2036 + (uid % 6)}-05-13`,
          bloodGroup: 'O+',
          enrollmentNote: 'DEMO / MOCK DATA — Not a valid government ID',
        };
      } else if (docType === 'RC') {
        const regNo = `MH27${pickL(uid)}${pickL(uid + 7)}${String(1000 + ((uid * 419) % 8999))}`;
        docNumberMasked = regNo;
        docUri = `in.gov.transport-RVCER-MOCK-${uid}`;
        extraMeta = {
          issuer: 'Ministry of Road Transport & Highways (Vahan)',
          makerModel: 'Maruti Suzuki Swift ZXi+ (Sample)',
          fuelType: 'PETROL',
          regDate: `${2020 + (uid % 5)}-03-18`,
          insuranceValidUpto: '2027-03-17',
          pucValidUpto: '2026-12-30',
          enrollmentNote: 'DEMO / MOCK DATA — Not a valid government ID',
        };
      } else if (docType === 'VOTER_ID') {
        const epic = `${pickL(uid + 1)}${pickL(uid + 5)}${pickL(uid + 11)}${String(1000000 + ((uid * 19381) % 8999999))}`;
        docNumberMasked = epic;
        docUri = `in.gov.eci-EPIC-MOCK-${uid}`;
        extraMeta = {
          issuer: 'Election Commission of India (ECI)',
          constituency: 'Amravati Legislative Assembly (Sample)',
          partNumber: String(100 + (uid % 80)),
          enrollmentNote: 'DEMO / MOCK DATA — Not a valid government ID',
        };
      }

      const rawMeta = JSON.stringify({
        source: 'Mock Simulation (Sample Format)',
        mode: 'mock_simulation',
        ...extraMeta,
      });

      req.db.run(
        `INSERT INTO digilocker_documents (
           user_id, doc_type, doc_uri, doc_number_masked, holder_name, dob, gender, address, file_link, verification_status, raw_metadata, verified_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Verified', ?, CURRENT_TIMESTAMP)
         ON CONFLICT (user_id, doc_type) DO UPDATE SET
           doc_uri = EXCLUDED.doc_uri,
           doc_number_masked = EXCLUDED.doc_number_masked,
           holder_name = EXCLUDED.holder_name,
           dob = EXCLUDED.dob,
           gender = EXCLUDED.gender,
           address = EXCLUDED.address,
           file_link = EXCLUDED.file_link,
           verification_status = 'Verified',
           raw_metadata = EXCLUDED.raw_metadata,
           verified_at = CURRENT_TIMESTAMP`,
        [
          req.user.id,
          docType,
          docUri,
          docNumberMasked,
          holderName,
          dob,
          gender,
          address,
          'https://digilocker.gov.in',
          rawMeta,
        ],
        (insErr) => {
          if (insErr) return res.status(500).json({ status: 'error', message: 'Failed to save verification record' });
          res.json({
            status: 'success',
            mode: 'mock_simulation',
            message: `${docType} fetched in mock demo mode (official format, sample details).`,
            data: {
              user_id: req.user.id,
              doc_type: docType,
              doc_uri: docUri,
              doc_number_masked: docNumberMasked,
              holder_name: holderName,
              dob,
              gender,
              address,
              verification_status: 'Verified',
              raw_metadata: rawMeta,
              verified_at: new Date().toISOString(),
            },
          });
        }
      );
    });
  });
});

// POST /api/digilocker/authorize — generate official OAuth 2.0 PKCE consent URL (or signal mock mode)
router.post('/authorize', verifyToken, (req, res) => {
  if (!isConfigured()) {
    return res.json({
      status: 'success',
      mode: 'mock_simulation',
      useMock: true,
      message: 'Service is coming soon — using mock DigiLocker verification.',
    });
  }

  ensureDigiLockerSchema(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });

    const state = crypto.randomBytes(24).toString('hex');
    const { verifier, challenge } = createPKCE();
    const rawReturn = String(req.body?.returnTo || '/profile');
    const returnTo = rawReturn.startsWith('/') ? rawReturn : '/profile';

    req.db.run(
      `INSERT INTO digilocker_states (state, user_id, code_verifier, return_to) VALUES (?, ?, ?, ?)`,
      [state, req.user.id, verifier, returnTo],
      (err) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Failed to initialize OAuth state' });

        const params = new URLSearchParams({
          response_type: 'code',
          client_id: DIGILOCKER_CLIENT_ID,
          redirect_uri: DIGILOCKER_REDIRECT_URI,
          state,
          code_challenge: challenge,
          code_challenge_method: 'S256',
          acr: 'aadhaar',
        });

        res.json({
          status: 'success',
          authUrl: `${DIGILOCKER_AUTH_URL}?${params.toString()}`,
        });
      }
    );
  });
});

// GET /api/digilocker/callback — OAuth 2.0 callback token exchange + eAadhaar fetch
router.get('/callback', (req, res) => {
  const { code, state, error, error_description } = req.query;

  const redirectWith = (path, query) => {
    const target = `${FRONTEND_URL}${path.startsWith('/') ? path : '/profile'}?${new URLSearchParams(query).toString()}`;
    return res.redirect(target);
  };

  if (error) {
    return redirectWith('/profile', {
      digilocker: 'error',
      reason: String(error_description || error),
    });
  }

  if (!code || !state) {
    return redirectWith('/profile', { digilocker: 'error', reason: 'Missing authorization code or state.' });
  }

  if (!isConfigured()) {
    return redirectWith('/profile', { digilocker: 'error', reason: 'DigiLocker credentials not configured.' });
  }

  ensureDigiLockerSchema(req.db, (tableErr) => {
    if (tableErr) {
      return redirectWith('/profile', { digilocker: 'error', reason: 'Database error.' });
    }

    req.db.get(
      `SELECT state, user_id, code_verifier, return_to FROM digilocker_states WHERE state = ?`,
      [String(state)],
      async (stErr, stateRow) => {
        if (stErr || !stateRow) {
          return redirectWith('/profile', { digilocker: 'error', reason: 'Invalid or expired OAuth state.' });
        }

        // One-time use state token
        req.db.run(`DELETE FROM digilocker_states WHERE state = ?`, [String(state)]);

        try {
          // 1. Exchange authorization code for access token
          const tokenBody = new URLSearchParams({
            grant_type: 'authorization_code',
            code: String(code),
            client_id: DIGILOCKER_CLIENT_ID,
            client_secret: DIGILOCKER_CLIENT_SECRET,
            redirect_uri: DIGILOCKER_REDIRECT_URI,
            code_verifier: stateRow.code_verifier,
          });

          const tokenRes = await fetch(DIGILOCKER_TOKEN_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: tokenBody.toString(),
          });
          const tokenData = await tokenRes.json();

          if (!tokenRes.ok || !tokenData.access_token) {
            throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
          }

          const accessToken = tokenData.access_token;

          // 2. Fetch issued documents list to locate Aadhaar URI
          let aadhaarUri = '';
          try {
            const issuedRes = await fetch(DIGILOCKER_ISSUED_DOCS_URL, {
              headers: { Authorization: `Bearer ${accessToken}` },
            });
            if (issuedRes.ok) {
              const issuedJson = await issuedRes.json();
              const items = issuedJson?.items || issuedJson?.documents || [];
              const aadhaarItem = items.find((i) =>
                String(i.doctype || i.type || i.name || '').toUpperCase().includes('ADHAR') ||
                String(i.doctype || i.type || i.name || '').toUpperCase().includes('AADHAAR')
              );
              if (aadhaarItem?.uri) aadhaarUri = aadhaarItem.uri;
            }
          } catch {
            // Proceed to eAadhaar XML endpoint directly
          }

          // 3. Fetch verified eAadhaar XML
          const ekycRes = await fetch(DIGILOCKER_EKYC_URL, {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (!ekycRes.ok) {
            throw new Error(`Failed to fetch eAadhaar XML (HTTP ${ekycRes.status})`);
          }
          const xmlText = await ekycRes.text();
          const parsed = parseEAadhaarXML(xmlText);

          // 4. Store verified document in PostgreSQL
          req.db.run(
            `INSERT INTO digilocker_documents (
               user_id, doc_type, doc_uri, doc_number_masked, holder_name, dob, gender, address, file_link, verification_status, raw_metadata, verified_at
             ) VALUES (?, 'AADHAAR', ?, ?, ?, ?, ?, ?, ?, 'Verified', ?, CURRENT_TIMESTAMP)
             ON CONFLICT (user_id, doc_type) DO UPDATE SET
               doc_uri = EXCLUDED.doc_uri,
               doc_number_masked = EXCLUDED.doc_number_masked,
               holder_name = EXCLUDED.holder_name,
               dob = EXCLUDED.dob,
               gender = EXCLUDED.gender,
               address = EXCLUDED.address,
               file_link = EXCLUDED.file_link,
               verification_status = 'Verified',
               raw_metadata = EXCLUDED.raw_metadata,
               verified_at = CURRENT_TIMESTAMP`,
            [
              stateRow.user_id,
              aadhaarUri || 'in.gov.uidai-ADHAR',
              parsed.doc_number_masked,
              parsed.holder_name,
              parsed.dob,
              parsed.gender,
              parsed.address,
              aadhaarUri ? `${DIGILOCKER_ISSUED_DOCS_URL}/${encodeURIComponent(aadhaarUri)}` : DIGILOCKER_EKYC_URL,
              JSON.stringify({ source: 'API Setu / DigiLocker OAuth 2.0', token_type: tokenData.token_type || 'Bearer' }),
            ],
            () => {
              return redirectWith(stateRow.return_to || '/profile', { digilocker: 'verified' });
            }
          );
        } catch (err) {
          return redirectWith(stateRow.return_to || '/profile', {
            digilocker: 'error',
            reason: err.message || 'DigiLocker verification failed',
          });
        }
      }
    );
  });
});

// GET /api/digilocker/documents — current user's verified DigiLocker document(s)
router.get('/documents', verifyToken, (req, res) => {
  ensureDigiLockerSchema(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.all(
      `SELECT id, user_id, doc_type, doc_uri, doc_number_masked, holder_name, dob, gender, address, file_link, verification_status, raw_metadata, verified_at
       FROM digilocker_documents WHERE user_id = ? ORDER BY verified_at DESC`,
      [req.user.id],
      (err, rows) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
        res.json({ status: 'success', data: rows || [] });
      }
    );
  });
});

// GET /api/digilocker/documents/:userId — Admin & Police view a citizen's verified Aadhaar
router.get('/documents/:userId', verifyToken, requireRole('Admin', 'Police'), (req, res) => {
  ensureDigiLockerSchema(req.db, (tableErr) => {
    if (tableErr) return res.status(500).json({ status: 'error', message: 'Database error' });
    req.db.all(
      `SELECT id, user_id, doc_type, doc_uri, doc_number_masked, holder_name, dob, gender, address, file_link, verification_status, raw_metadata, verified_at
       FROM digilocker_documents WHERE user_id = ? ORDER BY verified_at DESC`,
      [req.params.userId],
      (err, rows) => {
        if (err) return res.status(500).json({ status: 'error', message: 'Database error' });
        res.json({ status: 'success', data: rows || [] });
      }
    );
  });
});

module.exports = router;
