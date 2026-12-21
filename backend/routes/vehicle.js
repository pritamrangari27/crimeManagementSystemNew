const express = require('express');
const router = express.Router();
const { verifyToken } = require('../utils/jwtAuth');

// =========================================================================
// RapidAPI RTO Endpoints Configuration (set real values in backend .env)
// =========================================================================
const RAPIDAPI_KEY = process.env.RAPIDAPI_KEY || '';
const RAPIDAPI_RC_HOST = process.env.RAPIDAPI_RC_HOST || 'YOUR_RC_API_HOST.p.rapidapi.com';
const RAPIDAPI_RC_URL = process.env.RAPIDAPI_RC_URL || `https://${RAPIDAPI_RC_HOST}/api/v1/rc/vehicle-details`;
const RAPIDAPI_CHALLAN_HOST = process.env.RAPIDAPI_CHALLAN_HOST || 'YOUR_CHALLAN_API_HOST.p.rapidapi.com';
const RAPIDAPI_CHALLAN_URL = process.env.RAPIDAPI_CHALLAN_URL || `https://${RAPIDAPI_CHALLAN_HOST}/api/v1/challan/details`;
const RAPIDAPI_DL_HOST = process.env.RAPIDAPI_DL_HOST || 'YOUR_DL_API_HOST.p.rapidapi.com';
const RAPIDAPI_DL_URL = process.env.RAPIDAPI_DL_URL || `https://${RAPIDAPI_DL_HOST}/api/v1/dl/details`;
const RAPIDAPI_IMEI_HOST = process.env.RAPIDAPI_IMEI_HOST || 'YOUR_IMEI_API_HOST.p.rapidapi.com';
const RAPIDAPI_IMEI_URL = process.env.RAPIDAPI_IMEI_URL || `https://${RAPIDAPI_IMEI_HOST}/api/v1/imei/check`;

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PLATE_REGEX = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/;
const DL_REGEX = /^[A-Z]{2}\d{2}[A-Z0-9]{4,13}$/;
const IMEI_REGEX = /^\d{15}$/;

let vehicleCacheInitialized = false;
let vehicleCachePromise = null;
let dlCacheInitialized = false;
let dlCachePromise = null;
let imeiCacheInitialized = false;
let imeiCachePromise = null;

const ensureIMEICacheTable = (db, cb) => {
  if (imeiCacheInitialized) return cb(null);
  if (!imeiCachePromise) {
    imeiCachePromise = new Promise((resolve, reject) => {
      db.run(
        `CREATE TABLE IF NOT EXISTS imei_cache (
          imei VARCHAR(20) PRIMARY KEY,
          imei_data TEXT NOT NULL,
          source VARCHAR(40) DEFAULT 'tac_fallback',
          fetched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        (err) => {
          if (err) {
            imeiCachePromise = null;
            return reject(err);
          }
          imeiCacheInitialized = true;
          resolve();
        }
      );
    });
  }
  imeiCachePromise.then(() => cb(null)).catch((err) => cb(err));
};

// Real Luhn checksum validation for 15-digit IMEI numbers
const isValidIMEILuhn = (imei) => {
  if (!IMEI_REGEX.test(imei)) return false;
  let sum = 0;
  for (let i = 0; i < 15; i += 1) {
    let digit = Number(imei[i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
};

const ensureDLCacheTable = (db, cb) => {
  if (dlCacheInitialized) return cb(null);
  if (!dlCachePromise) {
    dlCachePromise = new Promise((resolve, reject) => {
      db.run(
        `CREATE TABLE IF NOT EXISTS dl_cache (
          dl_number VARCHAR(30) PRIMARY KEY,
          dl_data TEXT NOT NULL,
          source VARCHAR(40) DEFAULT 'sample_fallback',
          fetched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        (err) => {
          if (err) {
            dlCachePromise = null;
            return reject(err);
          }
          dlCacheInitialized = true;
          resolve();
        }
      );
    });
  }
  dlCachePromise.then(() => cb(null)).catch((err) => cb(err));
};

const ensureVehicleCacheTable = (db, cb) => {
  if (vehicleCacheInitialized) return cb(null);
  if (!vehicleCachePromise) {
    vehicleCachePromise = new Promise((resolve, reject) => {
      db.run(
        `CREATE TABLE IF NOT EXISTS vehicle_cache (
          plate_number VARCHAR(20) PRIMARY KEY,
          rc_data TEXT NOT NULL,
          challans_data TEXT NOT NULL,
          source VARCHAR(40) DEFAULT 'sample_fallback',
          fetched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )`,
        (err) => {
          if (err) {
            vehicleCachePromise = null;
            return reject(err);
          }
          vehicleCacheInitialized = true;
          resolve();
        }
      );
    });
  }
  vehicleCachePromise.then(() => cb(null)).catch((err) => cb(err));
};

// Normalize & validate Indian vehicle registration plate
const normalizePlate = (raw) =>
  String(raw || '')
    .toUpperCase()
    .replace(/[\s-]+/g, '')
    .trim();

// Deterministic hash so sample fallback data stays consistent per plate
const hashPlate = (plate) => {
  let hash = 0;
  for (let i = 0; i < plate.length; i += 1) {
    hash = (hash * 31 + plate.charCodeAt(i)) >>> 0;
  }
  return hash;
};

const RTO_NAMES = {
  MH01: 'Mumbai Central (Tardeo) RTO',
  MH02: 'Mumbai West (Andheri) RTO',
  MH03: 'Mumbai East (Wadala) RTO',
  MH12: 'Pune RTO',
  MH14: 'Pimpri-Chinchwad RTO',
  MH27: 'Amravati RTO',
  MH31: 'Nagpur City RTO',
  DL01: 'Delhi North (Mall Road) RTO',
  DL03: 'Delhi South (Sheikh Sarai) RTO',
  KA01: 'Bengaluru Central (Koramangala) RTO',
  KA03: 'Bengaluru East (Indiranagar) RTO',
  GJ01: 'Ahmedabad RTO',
  TN01: 'Chennai Central RTO',
  UP16: 'Noida RTO',
};

const buildSampleData = (plate) => {
  const h = hashPlate(plate);
  const owners = [
    'Rajesh Kulkarni', 'Sneha Deshmukh', 'Amitabh Joshi', 'Priya Nair',
    'Vikram Patil', 'Neha Sharma', 'Suresh Gaikwad', 'Ananya Verma',
  ];
  const models = [
    { maker: 'Maruti Suzuki', model: 'Swift ZXi+', fuel: 'PETROL' },
    { maker: 'Hyundai', model: 'Creta SX(O)', fuel: 'DIESEL' },
    { maker: 'Tata Motors', model: 'Nexon EV Max', fuel: 'ELECTRIC' },
    { maker: 'Honda', model: 'City ZX CVT', fuel: 'PETROL' },
    { maker: 'Mahindra', model: 'XUV700 AX7', fuel: 'DIESEL' },
    { maker: 'Toyota', model: 'Innova Hycross', fuel: 'HYBRID' },
  ];

  const pickedModel = models[h % models.length];
  const rtoCode = plate.slice(0, 4);
  const rtoName = RTO_NAMES[rtoCode] || `${plate.slice(0, 2)} District RTO (${rtoCode})`;
  const regYear = 2018 + (h % 7);
  const regMonth = String((h % 12) + 1).padStart(2, '0');
  const regDay = String(((h >> 3) % 28) + 1).padStart(2, '0');

  const now = new Date();
  const insActive = (h % 3) !== 0;
  const pucActive = (h % 4) !== 0;

  const insDate = new Date(now);
  insDate.setMonth(insDate.getMonth() + (insActive ? 5 + (h % 7) : -(1 + (h % 4))));
  const pucDate = new Date(now);
  pucDate.setMonth(pucDate.getMonth() + (pucActive ? 2 + (h % 5) : -(1 + (h % 3))));

  const rc = {
    plateNumber: plate,
    ownerName: owners[(h >> 2) % owners.length],
    makerModel: `${pickedModel.maker} ${pickedModel.model}`,
    fuelType: pickedModel.fuel,
    registrationDate: `${regYear}-${regMonth}-${regDay}`,
    rtoName,
    insuranceExpiry: insDate.toISOString().split('T')[0],
    insuranceStatus: insActive ? 'Active' : 'Expired',
    pucExpiry: pucDate.toISOString().split('T')[0],
    pucStatus: pucActive ? 'Active' : 'Expired',
    vehicleClass: 'Motor Car (LMV)',
  };

  const offenses = [
    { offense: 'Over Speeding (Above 80 km/h)', amount: 2000, location: 'Mumbai-Pune Expressway KM 42' },
    { offense: 'Red Light Jumping', amount: 1000, location: 'FC Road Signal Junction' },
    { offense: 'No Seat Belt', amount: 1000, location: 'Western Express Highway, Andheri' },
    { offense: 'Wrong Side Driving', amount: 1500, location: 'Wakad Bridge Underpass' },
    { offense: 'Improper Parking / No-Parking Zone', amount: 500, location: 'Station Road, Main Market' },
  ];

  const challanCount = (h % 3) + 1; // 1 to 3 challans
  const challans = Array.from({ length: challanCount }, (_, idx) => {
    const o = offenses[(h + idx) % offenses.length];
    const cDate = new Date(now);
    cDate.setDate(cDate.getDate() - (12 + idx * 38 + (h % 20)));
    const isPending = idx === 0 || (h + idx) % 2 === 1;
    return {
      challanId: `${plate.slice(0, 2)}${String(104200 + ((h + idx * 7919) % 890000))}`,
      offense: o.offense,
      date: cDate.toISOString().split('T')[0],
      location: o.location,
      amount: o.amount,
      status: isPending ? 'Pending' : 'Paid',
      paymentUrl: 'https://parivahan.gov.in',
    };
  });

  return { rc, challans };
};

// Safely extract fields from diverse RapidAPI RTO response shapes
const mapRapidAPIRC = (plate, payload) => {
  const d = payload?.data || payload?.result || payload || {};
  const insExpiry = d.insurance_upto || d.insuranceExpiry || d.insurance_validity || null;
  const pucExpiry = d.pucc_upto || d.puc_upto || d.pucExpiry || null;
  const today = new Date().toISOString().split('T')[0];

  return {
    plateNumber: plate,
    ownerName: d.owner_name || d.ownerName || 'N/A',
    makerModel: [d.maker_description || d.maker, d.maker_model || d.model].filter(Boolean).join(' ') || d.vehicle_model || 'N/A',
    fuelType: d.fuel_type || d.fuelType || 'N/A',
    registrationDate: d.registration_date || d.reg_date || d.registrationDate || 'N/A',
    rtoName: d.registered_at || d.rto || d.rtoName || 'N/A',
    insuranceExpiry: insExpiry || 'N/A',
    insuranceStatus: insExpiry ? (insExpiry >= today ? 'Active' : 'Expired') : 'Unknown',
    pucExpiry: pucExpiry || 'N/A',
    pucStatus: pucExpiry ? (pucExpiry >= today ? 'Active' : 'Expired') : 'Unknown',
    vehicleClass: d.vehicle_category_description || d.vehicle_class || 'LMV',
  };
};

const mapRapidAPIChallans = (payload) => {
  const list = payload?.data?.challans || payload?.challans || payload?.data || payload?.result || [];
  if (!Array.isArray(list)) return [];
  return list.map((c, idx) => ({
    challanId: c.challan_no || c.challan_number || c.challanId || `CHL-${idx + 1}`,
    offense: c.offense_details || c.offense || c.violation || 'Traffic Violation',
    date: c.challan_date || c.date || 'N/A',
    location: c.challan_place || c.location || c.area || 'N/A',
    amount: Number(c.amount || c.fine_imposed || c.fineAmount || 0),
    status: String(c.challan_status || c.status || 'Pending').toLowerCase().includes('paid') ? 'Paid' : 'Pending',
    paymentUrl: 'https://parivahan.gov.in',
  }));
};

const fetchWithTimeout = async (url, options, timeoutMs = 8000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
};

const buildSampleDLData = (dlNumber, dob) => {
  const h = hashPlate(dlNumber);
  const holders = [
    { name: 'Siddharth Kulkarni', father: 'Madhav Kulkarni', address: 'Kothrud, Pune, Maharashtra' },
    { name: 'Pooja Deshmukh', father: 'Anil Deshmukh', address: 'Camp Area, Amravati, Maharashtra' },
    { name: 'Rohan Sharma', father: 'Virendra Sharma', address: 'Andheri West, Mumbai, Maharashtra' },
    { name: 'Meera Nair', father: 'Ramesh Nair', address: 'Indiranagar, Bengaluru, Karnataka' },
    { name: 'Karan Verma', father: 'Suresh Verma', address: 'Sector 62, Noida, Uttar Pradesh' },
    { name: 'Snehal Patil', father: 'Prakash Patil', address: 'Dharampeth, Nagpur, Maharashtra' },
  ];
  const classSets = [
    ['MCWG', 'LMV'],
    ['MCWG', 'LMV', 'TRANS'],
    ['MCWOG', 'LMV'],
    ['LMV'],
  ];
  const bloodGroups = ['O+', 'A+', 'B+', 'AB+', 'O-', 'A-'];
  const person = holders[h % holders.length];
  const rtoCode = dlNumber.slice(0, 4);
  const rtoName = RTO_NAMES[rtoCode] || `${dlNumber.slice(0, 2)} District RTO (${rtoCode})`;
  const issueYear = 2013 + (h % 9);
  const issueMonth = String((h % 12) + 1).padStart(2, '0');
  const issueDay = String(((h >> 2) % 28) + 1).padStart(2, '0');
  const isActive = (h % 5) !== 0;

  const nonTransExpiry = new Date();
  nonTransExpiry.setFullYear(nonTransExpiry.getFullYear() + (isActive ? 4 + (h % 10) : -1));
  const transExpiry = new Date();
  transExpiry.setMonth(transExpiry.getMonth() + (isActive ? 14 : -4));

  const classes = classSets[h % classSets.length];
  const hasTransport = classes.includes('TRANS');

  return {
    dlNumber,
    holderName: person.name,
    fatherOrSpouseName: person.father,
    dob: dob || `${1985 + (h % 15)}-${String((h % 12) + 1).padStart(2, '0')}-${String((h % 25) + 1).padStart(2, '0')}`,
    rtoName,
    issueDate: `${issueYear}-${issueMonth}-${issueDay}`,
    nonTransportValidUpto: nonTransExpiry.toISOString().split('T')[0],
    nonTransportStatus: isActive ? 'Active' : 'Expired',
    transportValidUpto: hasTransport ? transExpiry.toISOString().split('T')[0] : 'N/A',
    transportStatus: hasTransport ? (isActive ? 'Active' : 'Expired') : 'Not Applicable',
    vehicleClasses: classes,
    bloodGroup: bloodGroups[h % bloodGroups.length],
    address: person.address,
    status: isActive ? 'Active' : 'Expired',
    endorsements: (h % 4) === 0 ? '1 prior overspeeding warning on record' : 'No active suspensions or disqualifications',
  };
};

const mapRapidAPIDL = (dlNumber, payload, dob) => {
  const d = payload?.data || payload?.result || payload || {};
  const today = new Date().toISOString().split('T')[0];
  const ntExpiry = d.non_transport_validity_to || d.validity_non_transport || d.valid_upto || null;
  const trExpiry = d.transport_validity_to || d.validity_transport || null;
  const rawClasses = d.vehicle_classes || d.cov_details || d.class_of_vehicle || ['LMV'];
  const classes = Array.isArray(rawClasses)
    ? rawClasses.map((c) => (typeof c === 'string' ? c : c?.cov || c?.class || '')).filter(Boolean)
    : String(rawClasses).split(',').map((s) => s.trim()).filter(Boolean);

  return {
    dlNumber,
    holderName: d.name || d.holder_name || d.full_name || 'N/A',
    fatherOrSpouseName: d.father_or_husband_name || d.swd_name || d.father_name || 'N/A',
    dob: d.dob || dob || 'N/A',
    rtoName: d.rto || d.issuing_authority || d.ola_name || 'N/A',
    issueDate: d.issue_date || d.doi || 'N/A',
    nonTransportValidUpto: ntExpiry || 'N/A',
    nonTransportStatus: ntExpiry ? (ntExpiry >= today ? 'Active' : 'Expired') : 'Unknown',
    transportValidUpto: trExpiry || 'N/A',
    transportStatus: trExpiry ? (trExpiry >= today ? 'Active' : 'Expired') : 'Not Applicable',
    vehicleClasses: classes,
    bloodGroup: d.blood_group || 'N/A',
    address: d.present_address || d.address || 'N/A',
    status: String(d.status || '').toLowerCase().includes('suspend')
      ? 'Suspended'
      : ntExpiry && ntExpiry < today
        ? 'Expired'
        : 'Active',
    endorsements: d.endorsements || 'No active suspensions on record',
  };
};

// GET /api/vehicle/dl/:dlNumber (must be registered BEFORE /:plateNumber)
router.get('/dl/:dlNumber', verifyToken, (req, res) => {
  const dlNumber = normalizePlate(req.params.dlNumber);
  const dob = String(req.query.dob || '').trim();

  if (!DL_REGEX.test(dlNumber)) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid Indian Driving Licence format. Example: MH1420180012345',
    });
  }

  ensureDLCacheTable(req.db, (tableErr) => {
    if (tableErr) {
      return res.status(500).json({ status: 'error', message: 'Driving licence cache database error' });
    }

    req.db.get(
      `SELECT dl_number, dl_data, source, fetched_at FROM dl_cache WHERE dl_number = ?`,
      [dlNumber],
      async (cacheErr, cachedRow) => {
        if (!cacheErr && cachedRow && cachedRow.fetched_at) {
          const fetchedTime = new Date(cachedRow.fetched_at).getTime();
          if (Number.isFinite(fetchedTime) && Date.now() - fetchedTime < CACHE_TTL_MS) {
            try {
              return res.json({
                status: 'success',
                cached: true,
                source: cachedRow.source,
                fetchedAt: cachedRow.fetched_at,
                data: JSON.parse(cachedRow.dl_data),
              });
            } catch {
              // Fall through to refresh
            }
          }
        }

        const hasRealDLAPI =
          Boolean(RAPIDAPI_KEY) && !RAPIDAPI_DL_HOST.includes('YOUR_DL_API_HOST');

        let dlData = null;
        let source = 'sample_fallback';
        let fallbackReason = null;

        if (hasRealDLAPI) {
          try {
            const url = `${RAPIDAPI_DL_URL}?dl_number=${encodeURIComponent(dlNumber)}${dob ? `&dob=${encodeURIComponent(dob)}` : ''}`;
            const payload = await fetchWithTimeout(url, {
              method: 'GET',
              headers: {
                'X-RapidAPI-Key': RAPIDAPI_KEY,
                'X-RapidAPI-Host': RAPIDAPI_DL_HOST,
              },
            });
            dlData = mapRapidAPIDL(dlNumber, payload, dob);
            source = 'rapidapi';
          } catch {
            dlData = buildSampleDLData(dlNumber, dob);
            source = 'sample_fallback';
            fallbackReason = 'RapidAPI DL rate limit reached or endpoint unavailable — showing fallback data.';
          }
        } else {
          dlData = buildSampleDLData(dlNumber, dob);
          source = 'sample_fallback';
          fallbackReason = 'RAPIDAPI_DL_HOST not configured in .env — showing realistic demo data.';
        }

        req.db.run(
          `INSERT INTO dl_cache (dl_number, dl_data, source, fetched_at)
           VALUES (?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT (dl_number) DO UPDATE SET
             dl_data = EXCLUDED.dl_data,
             source = EXCLUDED.source,
             fetched_at = CURRENT_TIMESTAMP`,
          [dlNumber, JSON.stringify(dlData), source],
          () => {
            res.json({
              status: 'success',
              cached: false,
              source,
              fallbackReason,
              fetchedAt: new Date().toISOString(),
              data: dlData,
            });
          }
        );
      }
    );
  });
});

const buildSampleIMEIData = (imei) => {
  const tac = imei.slice(0, 8);
  const serial = imei.slice(8, 14);
  const checkDigit = imei.slice(14, 15);

  const tacCatalog = {
    '35391510': { brand: 'Apple', model: 'iPhone 13 (A2633)', network: '5G / 4G LTE', year: '2021', origin: 'India / China', dualSim: 'Nano + eSIM' },
    '35674111': { brand: 'Apple', model: 'iPhone 14 Pro', network: '5G / 4G LTE', year: '2022', origin: 'India / China', dualSim: 'Nano + eSIM' },
    '35824005': { brand: 'Samsung', model: 'Galaxy S23 Ultra', network: '5G / 4G LTE', year: '2023', origin: 'India (Noida)', dualSim: 'Dual Nano + eSIM' },
    '86489105': { brand: 'Xiaomi', model: 'Redmi Note 12 Pro 5G', network: '5G / 4G LTE', year: '2023', origin: 'India', dualSim: 'Dual Nano SIM' },
    '86712304': { brand: 'OnePlus', model: 'OnePlus 11R 5G', network: '5G / 4G LTE', year: '2023', origin: 'India', dualSim: 'Dual Nano SIM' },
  };

  const fallbackModels = [
    { brand: 'Samsung', model: 'Galaxy A54 5G', network: '5G / 4G LTE', year: '2023', origin: 'India (Noida)', dualSim: 'Dual Nano SIM' },
    { brand: 'Apple', model: 'iPhone 15', network: '5G / 4G LTE', year: '2023', origin: 'India (Chennai)', dualSim: 'Nano + eSIM' },
    { brand: 'OnePlus', model: 'Nord CE 3 Lite 5G', network: '5G / 4G LTE', year: '2023', origin: 'India', dualSim: 'Dual Nano SIM' },
    { brand: 'Vivo', model: 'V29 Pro 5G', network: '5G / 4G LTE', year: '2023', origin: 'India', dualSim: 'Dual Nano SIM' },
    { brand: 'Realme', model: 'Narzo 60 Pro 5G', network: '5G / 4G LTE', year: '2023', origin: 'India', dualSim: 'Dual Nano SIM' },
    { brand: 'Motorola', model: 'Edge 40 5G', network: '5G / 4G LTE', year: '2023', origin: 'India', dualSim: 'Nano + eSIM' },
  ];

  const h = hashPlate(tac);
  const spec = tacCatalog[tac] || fallbackModels[h % fallbackModels.length];

  return {
    imei,
    tac,
    serialNumber: serial,
    checkDigit,
    luhnValid: isValidIMEILuhn(imei),
    brand: spec.brand,
    model: spec.model,
    deviceType: 'Smartphone',
    network: spec.network,
    releaseYear: spec.year,
    dualSim: spec.dualSim,
    origin: spec.origin,
    gsmaStatus: isValidIMEILuhn(imei) ? 'Valid GSMA Format' : 'Invalid Checksum',
    ceirUrl: 'https://ceir.gov.in',
  };
};

// GET /api/vehicle/imei/:imei (must be registered BEFORE /:plateNumber)
router.get('/imei/:imei', verifyToken, (req, res) => {
  const imei = String(req.params.imei || '').replace(/\D/g, '');

  if (!IMEI_REGEX.test(imei)) {
    return res.status(400).json({
      status: 'error',
      message: 'IMEI number must be exactly 15 digits.',
    });
  }

  ensureIMEICacheTable(req.db, (tableErr) => {
    if (tableErr) {
      return res.status(500).json({ status: 'error', message: 'IMEI cache database error' });
    }

    // Always run live internal FIR cross-check for stolen/lost device reports
    const likePattern = `%${imei}%`;
    req.db.all(
      `SELECT id, fir_number, crime_type, location, status, created_at FROM firs WHERE crime_description LIKE ? OR accused LIKE ? OR evidence LIKE ? ORDER BY id DESC LIMIT 10`,
      [likePattern, likePattern, likePattern],
      (fErr, matchedFirs) => {
        const linkedFirs = !fErr && Array.isArray(matchedFirs) ? matchedFirs : [];

        req.db.get(
          `SELECT imei, imei_data, source, fetched_at FROM imei_cache WHERE imei = ?`,
          [imei],
          async (cacheErr, cachedRow) => {
            if (!cacheErr && cachedRow && cachedRow.fetched_at) {
              const fetchedTime = new Date(cachedRow.fetched_at).getTime();
              if (Number.isFinite(fetchedTime) && Date.now() - fetchedTime < CACHE_TTL_MS) {
                try {
                  return res.json({
                    status: 'success',
                    cached: true,
                    source: cachedRow.source,
                    fetchedAt: cachedRow.fetched_at,
                    data: {
                      ...JSON.parse(cachedRow.imei_data),
                      linkedFirs,
                      stolenAlert: linkedFirs.length > 0,
                    },
                  });
                } catch {
                  // Fall through to refresh
                }
              }
            }

            const hasRealIMEIAPI =
              Boolean(RAPIDAPI_KEY) && !RAPIDAPI_IMEI_HOST.includes('YOUR_IMEI_API_HOST');

            let device = buildSampleIMEIData(imei);
            let source = 'tac_fallback';
            let fallbackReason = 'RAPIDAPI_IMEI_HOST not configured in .env — using Luhn validation + TAC device lookup.';

            if (hasRealIMEIAPI) {
              try {
                const payload = await fetchWithTimeout(
                  `${RAPIDAPI_IMEI_URL}?imei=${encodeURIComponent(imei)}`,
                  {
                    method: 'GET',
                    headers: {
                      'X-RapidAPI-Key': RAPIDAPI_KEY,
                      'X-RapidAPI-Host': RAPIDAPI_IMEI_HOST,
                    },
                  }
                );
                const d = payload?.data || payload?.result || payload || {};
                device = {
                  ...device,
                  brand: d.brand || d.manufacturer || device.brand,
                  model: d.model || d.device_name || device.model,
                  deviceType: d.device_type || device.deviceType,
                  network: d.network || device.network,
                  gsmaStatus: d.status || d.blacklist_status || device.gsmaStatus,
                };
                source = 'rapidapi';
                fallbackReason = null;
              } catch {
                source = 'tac_fallback';
                fallbackReason = 'RapidAPI IMEI limit reached or unavailable — using Luhn + TAC fallback.';
              }
            }

            req.db.run(
              `INSERT INTO imei_cache (imei, imei_data, source, fetched_at)
               VALUES (?, ?, ?, CURRENT_TIMESTAMP)
               ON CONFLICT (imei) DO UPDATE SET
                 imei_data = EXCLUDED.imei_data,
                 source = EXCLUDED.source,
                 fetched_at = CURRENT_TIMESTAMP`,
              [imei, JSON.stringify(device), source],
              () => {
                res.json({
                  status: 'success',
                  cached: false,
                  source,
                  fallbackReason,
                  fetchedAt: new Date().toISOString(),
                  data: {
                    ...device,
                    linkedFirs,
                    stolenAlert: linkedFirs.length > 0,
                  },
                });
              }
            );
          }
        );
      }
    );
  });
});

// GET /api/vehicle/:plateNumber
router.get('/:plateNumber', verifyToken, (req, res) => {
  const plate = normalizePlate(req.params.plateNumber);

  if (!PLATE_REGEX.test(plate)) {
    return res.status(400).json({
      status: 'error',
      message: 'Invalid Indian vehicle number format. Example: MH14AB1234',
    });
  }

  ensureVehicleCacheTable(req.db, (tableErr) => {
    if (tableErr) {
      return res.status(500).json({ status: 'error', message: 'Vehicle cache database error' });
    }

    // 1. Check 24-hour DB cache first
    req.db.get(
      `SELECT plate_number, rc_data, challans_data, source, fetched_at FROM vehicle_cache WHERE plate_number = ?`,
      [plate],
      async (cacheErr, cachedRow) => {
        if (!cacheErr && cachedRow && cachedRow.fetched_at) {
          const fetchedTime = new Date(cachedRow.fetched_at).getTime();
          if (Number.isFinite(fetchedTime) && Date.now() - fetchedTime < CACHE_TTL_MS) {
            try {
              return res.json({
                status: 'success',
                cached: true,
                source: cachedRow.source,
                fetchedAt: cachedRow.fetched_at,
                data: {
                  rc: JSON.parse(cachedRow.rc_data),
                  challans: JSON.parse(cachedRow.challans_data),
                },
              });
            } catch {
              // Fall through to re-fetch if corrupted cache JSON
            }
          }
        }

        // 2. Parallel RapidAPI calls (if key & hosts are configured)
        const hasRealRapidAPI =
          Boolean(RAPIDAPI_KEY) &&
          !RAPIDAPI_RC_HOST.includes('YOUR_RC_API_HOST') &&
          !RAPIDAPI_CHALLAN_HOST.includes('YOUR_CHALLAN_API_HOST');

        let rc = null;
        let challans = null;
        let source = 'sample_fallback';
        let fallbackReason = null;

        if (hasRealRapidAPI) {
          const [rcSettled, challanSettled] = await Promise.allSettled([
            fetchWithTimeout(`${RAPIDAPI_RC_URL}?vehicle_number=${encodeURIComponent(plate)}`, {
              method: 'GET',
              headers: {
                'X-RapidAPI-Key': RAPIDAPI_KEY,
                'X-RapidAPI-Host': RAPIDAPI_RC_HOST,
              },
            }),
            fetchWithTimeout(`${RAPIDAPI_CHALLAN_URL}?vehicle_number=${encodeURIComponent(plate)}`, {
              method: 'GET',
              headers: {
                'X-RapidAPI-Key': RAPIDAPI_KEY,
                'X-RapidAPI-Host': RAPIDAPI_CHALLAN_HOST,
              },
            }),
          ]);

          if (rcSettled.status === 'fulfilled' && challanSettled.status === 'fulfilled') {
            rc = mapRapidAPIRC(plate, rcSettled.value);
            challans = mapRapidAPIChallans(challanSettled.value);
            source = 'rapidapi';
          } else {
            const sample = buildSampleData(plate);
            rc = rcSettled.status === 'fulfilled' ? mapRapidAPIRC(plate, rcSettled.value) : sample.rc;
            challans = challanSettled.status === 'fulfilled' ? mapRapidAPIChallans(challanSettled.value) : sample.challans;
            source = 'sample_fallback';
            fallbackReason = 'RapidAPI rate limit reached or endpoint unavailable — showing fallback data.';
          }
        } else {
          const sample = buildSampleData(plate);
          rc = sample.rc;
          challans = sample.challans;
          source = 'sample_fallback';
          fallbackReason = 'RAPIDAPI_KEY / RTO endpoints not configured in .env — showing realistic demo data.';
        }

        // 3. Upsert into 24-hour cache
        const rcJson = JSON.stringify(rc);
        const challansJson = JSON.stringify(challans);
        req.db.run(
          `INSERT INTO vehicle_cache (plate_number, rc_data, challans_data, source, fetched_at)
           VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
           ON CONFLICT (plate_number) DO UPDATE SET
             rc_data = EXCLUDED.rc_data,
             challans_data = EXCLUDED.challans_data,
             source = EXCLUDED.source,
             fetched_at = CURRENT_TIMESTAMP`,
          [plate, rcJson, challansJson, source],
          () => {
            res.json({
              status: 'success',
              cached: false,
              source,
              fallbackReason,
              fetchedAt: new Date().toISOString(),
              data: { rc, challans },
            });
          }
        );
      }
    );
  });
});

module.exports = router;
