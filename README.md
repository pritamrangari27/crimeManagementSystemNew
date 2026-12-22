# 🛡️ Crime Management System

A full-stack, role-based **Crime Management & Civic Safety Platform** built with **React**, **Node.js / Express**, **PostgreSQL (Supabase)**, and **Python FastAPI**.

It connects **Citizens**, **Police Officers**, and **Administrators** in one unified workflow — from online FIR filing, live GPS & SOS emergency dispatch, suspect network tracking, court hearings, NOC clearance verification, RC/DL/IMEI lookups, and DigiLocker document vault access to real-time crime hotspot mapping and analytics.

> **Live Demo:** [https://crime-management-system-new.vercel.app](https://crime-management-system-new.vercel.app)  
> **Backend API:** [https://rime-management-api.onrender.com/api](https://rime-management-api.onrender.com/api)  
> **AI Classification Service:** [https://crime-management-ai.onrender.com](https://crime-management-ai.onrender.com)

---

## ✨ Highlights & Key Features

### 👤 For Citizens (Users)
- **Online FIR Filing & Tracking** — file geo-tagged FIRs with auto-generated numbers (`FIR-YYYY-MH-MUM-XXXXX`) and track status updates.
- **Automated Stage Update Mail** — receive an automatic **in-app System Mail** and bell notification every time your case advances through workflow stages.
- **Emergency SOS Dispatch** — one-tap SOS alert capturing live GPS or 6-digit pincode, alerting the nearest police station and calculating the closest 3 on-duty officers via the **Haversine formula**.
- **Police Clearance / NOC Certificate** — apply online; the system auto-verifies against **Criminal** and **FIR** databases, issues a certificate number (`NOC-YYYY-MH-XXXXX`), alerts admins if flagged, and generates a downloadable **A4 PDF Certificate / Verification Report**.
- **DigiLocker Document Vault** — fetch, preview, and download official-format sample PDFs of **Aadhaar**, **PAN**, **Driving Licence**, **Vehicle RC**, and **Voter ID** *(supports real API Setu OAuth 2.0 PKCE + built-in mock simulation mode)*.
- **AI Crime Assistant** — floating navy/cobalt assistant on the landing page for FIR guidance, safety help, and FAQs.
- **Live Location Sharing** — top-right **Location** modal supporting complete address, 6-digit pincode geocoding, and continuous live GPS check-ins.

### 👮 For Police Officers
- **Unified FIR Management** — filter, review, approve, reject, and inspect FIRs in an in-page modal with single-entry **PDF download**.
- **6-Stage Case Workflow** — advance or set stages (`FIR Filed` → `Under Review` → `Investigation` → `Charge Sheet Filed` → `Court Proceedings` → `Closed`) with live sync and automated complainant mail alerts.
- **Court Hearing & Summons Tracker** — link FIRs to court dates, send scoped reminders (System Mail + Bell Notification + SMS log) **only** to the attached officer and admins, and download **Summons PDFs**.
- **RC / DL / IMEI Lookup** — tabbed verification hub with format validation, 24-hour PostgreSQL caching, mock/demo fallback notices, **Parivahan** & **CEIR** links, Luhn checksum validation, and internal stolen-device FIR cross-check.
- **Track Phone & Repeat-Offender Watchlist** — exact 10-digit lookup restricted to citizen/criminal records (admin/police numbers protected), linked FIRs, live GPS check-ins, and automatic **High Risk / Repeat Offender** badges (3+ records).
- **Suspect Crime Graph & Timeline** — interactive SVG network timeline visualizing accused connections across years.

### 🛡️ For Administrators
- **Unified `Records & FIRs` Hub** — single tabbed workspace combining **Criminals**, **Police**, **Stations**, and **FIRs** with bulk **CSV export** and single-entry **PDF downloads**.
- **Admin-Only SOS Dispatch** — flashing real-time SOS banner where **only Admins** can dispatch the closest 3 officers and resolve active alerts.
- **NOC Verification Desk** — inspect automated background checks, see applicants' **DigiLocker Aadhaar verification** status, and approve/reject flagged NOC requests with remarks.
- **Crime Hotspot Map** — interactive Leaflet map with **Cluster**, **Heatmap**, and **Both** views plus crime type filtering.
- **Analytics Modal** — KPI overview with monthly Crime & FIR line trends and status doughnut breakdown.
- **Internal System Mail** — Gmail-style inbox/sent modal with searchable recipient dropdown, real message popup viewer, and one-click **Reply**.

---

## 📸 Screenshots
<img width="1846" height="967" alt="image" src="https://github.com/user-attachments/assets/a54ddecd-56a5-4d0f-98ef-77ab7750b917" />
<img width="1847" height="970" alt="image" src="https://github.com/user-attachments/assets/bfce1c44-b352-48a7-9748-2705eb78c9ac" />
<img width="1845" height="967" alt="image" src="https://github.com/user-attachments/assets/2fc3f5cc-86fc-426e-9158-bee1eecd5bbf" />
<img width="1846" height="970" alt="image" src="https://github.com/user-attachments/assets/a6b96d41-4e8b-4283-867d-e4f2f139fd25" />
<img width="1847" height="962" alt="image" src="https://github.com/user-attachments/assets/7134cd19-3625-4223-bc17-2c334b249bf3" />
<img width="1852" height="972" alt="image" src="https://github.com/user-attachments/assets/baa45b9c-06d2-47a5-b79b-b81c7272d0f3" />
<img width="1852" height="972" alt="image" src="https://github.com/user-attachments/assets/46949b39-70a1-443d-9834-9ce8c2cb3457" />
<img width="1857" height="975" alt="image" src="https://github.com/user-attachments/assets/a5138914-f6bd-48ca-a551-569bc089d5f9" />
<img width="1858" height="967" alt="image" src="https://github.com/user-attachments/assets/0106469d-21ae-4d7a-aff2-470bcfacd133" />
<img width="1850" height="976" alt="image" src="https://github.com/user-attachments/assets/1fa2e3c5-5d2d-4755-af26-3d2e6363f957" />
<img width="1848" height="972" alt="image" src="https://github.com/user-attachments/assets/7116ed19-9825-484d-8e37-7e5c59a9084e" />
![Uploading image.png…]()










---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 18, React Router v6, React Bootstrap, Axios, Chart.js, Leaflet (`leaflet.heat`, `markercluster`) |
| **Backend** | Node.js 18+, Express.js 4, JWT + bcrypt, pure-JS A4 PDF generator (`pdfExport.js`) |
| **Database** | PostgreSQL (Supabase) with custom `pg` pool wrapper |
| **AI Service** | Python FastAPI (crime classification) |
| **Hosting** | Vercel (Frontend) · Render (Backend API & AI Service) |

---

## 🔐 Roles & Permissions

| Feature | User | Police | Admin |
| :--- | :---: | :---: | :---: |
| File FIR & View Own FIRs | ✅ | ✅ | ✅ |
| DigiLocker Document Vault | ✅ | ❌ | View Verified Status |
| Apply for NOC Certificate | ✅ | ❌ | Review / Approve / Reject |
| Trigger Emergency SOS | ✅ | ❌ | ❌ |
| Dispatch Officers to SOS | ❌ | ❌ (View Only) | ✅ |
| Court Hearing & Summons Tracker | ❌ | ✅ | ✅ |
| RC / DL / IMEI Lookup | ❌ | ✅ | ✅ |
| Track Phone | ❌ | Users & Criminals Only | Everyone |
| Manage Criminals / Police / Stations / FIRs | ❌ | Assigned FIRs & Criminals | ✅ Full Hub |
| Crime Hotspot Map & Analytics | ❌ | ❌ | ✅ |
| Internal System Mail & Live Location | ✅ | ✅ | ✅ |

---

## 🔌 Key API Endpoints

| Group | Endpoint | Description |
| :--- | :--- | :--- |
| **Auth** | `POST /api/auth/login` · `PUT /api/auth/update-profile` | JWT auth & live DB profile updates |
| **FIRs** | `GET /api/firs/all` · `POST /api/firs` · `PUT /api/firs/:id/approve` | FIR lifecycle & watchlist alerts |
| **Workflow** | `PUT /api/advanced/workflow/fir/:id/advance` · `.../set` | Stage changes + automated System Mail |
| **SOS** | `POST /api/advanced/sos` · `GET /api/advanced/sos` · `PUT .../dispatch` | Haversine nearest-station SOS (Admin dispatch) |
| **Court Hearings** | `GET/POST/PUT /api/advanced/hearings` · `POST .../:id/remind` | Synced hearings & scoped reminders |
| **NOC** | `POST /api/advanced/noc/apply` · `GET .../my` · `GET .../all` · `PUT .../:id/review` | Auto DB verification & PDF reports |
| **RC / DL / IMEI** | `GET /api/vehicle/:plate` · `.../dl/:dl` · `.../imei/:imei` | 24h DB cache, Luhn check & FIR cross-check |
| **DigiLocker** | `GET /api/digilocker/status` · `POST .../authorize` · `POST .../mock-verify` | API Setu OAuth 2.0 PKCE + mock vault |
| **Intelligence** | `GET /api/advanced/phone-intelligence` · `.../suspect-history` · `.../watchlist` | Cross-case intelligence |
| **Mail** | `GET /api/advanced/mail/inbox` · `.../sent` · `POST .../send` | Internal system mail |

---

## ⚙️ Environment Variables

### Backend (`backend/.env` or Render Environment)

```env
PORT=5000
NODE_ENV=production
DATABASE_URL=your_supabase_postgres_connection_string
JWT_SECRET=your_jwt_secret
FRONTEND_URL=https://crime-management-system-new.vercel.app

# Optional — Live RapidAPI RTO / e-Challan / DL / IMEI Lookups
RAPIDAPI_KEY=your_rapidapi_key
RAPIDAPI_RC_HOST=YOUR_RC_API_HOST.p.rapidapi.com
RAPIDAPI_RC_URL=https://YOUR_RC_API_HOST.p.rapidapi.com/api/v1/rc/vehicle-details
RAPIDAPI_CHALLAN_HOST=YOUR_CHALLAN_API_HOST.p.rapidapi.com
RAPIDAPI_CHALLAN_URL=https://YOUR_CHALLAN_API_HOST.p.rapidapi.com/api/v1/challan/details
RAPIDAPI_DL_HOST=YOUR_DL_API_HOST.p.rapidapi.com
RAPIDAPI_DL_URL=https://YOUR_DL_API_HOST.p.rapidapi.com/api/v1/dl/details
RAPIDAPI_IMEI_HOST=YOUR_IMEI_API_HOST.p.rapidapi.com
RAPIDAPI_IMEI_URL=https://YOUR_IMEI_API_HOST.p.rapidapi.com/api/v1/imei/check

# Optional — Live API Setu / DigiLocker OAuth 2.0 (falls back to mock vault if unset)
DIGILOCKER_CLIENT_ID=your_client_id
DIGILOCKER_CLIENT_SECRET=your_client_secret
DIGILOCKER_REDIRECT_URI=https://rime-management-api.onrender.com/api/digilocker/callback
```

### Frontend (`frontend/.env`)

```env
REACT_APP_API_URL=https://rime-management-api.onrender.com/api
```

---

## 🚀 Quick Start (Local Development)

```bash
# 1. Clone the repository
git clone https://github.com/pritamrangari27/crimeManagementSystemNew.git
cd crimeManagementSystemNew

# 2. Start Backend
cd backend
npm install
npm run dev

# 3. Start Frontend (in a new terminal)
cd ../frontend
npm install
npm start
```

---

## 👨‍💻 Author

**Pritam Rangari** — [https://pritamrangari.me](https://pritamrangari.me)  
© 2026 Crime Management System. Built for educational & demonstration purposes.
