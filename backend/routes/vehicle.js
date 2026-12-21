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

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PLATE_REGEX = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{4}$/;

let vehicleCacheInitialized = false;
let vehicleCachePromise = null;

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
