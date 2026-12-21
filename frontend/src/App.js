import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';

// Context
import { ChangePasswordProvider } from './context/ChangePasswordContext';

// Pages
import LandingPage from './pages/LandingPage';
import AdminDashboard from './pages/AdminDashboard';
import UserDashboard from './pages/UserDashboard';
import PoliceDashboard from './pages/PoliceDashboard';
import CriminalsManagement from './pages/CriminalsManagement';
import PoliceManagement from './pages/PoliceManagement';
import StationsManagement from './pages/StationsManagement';
import FIRManagement from './pages/FIRManagement';
import UserFIRForm from './pages/UserFIRForm';
import UserFIRList from './pages/UserFIRList';
import PoliceSentFIRs from './pages/PoliceSentFIRs';
import UserProfile from './pages/UserProfile';
import AdminProfile from './pages/AdminProfile';
import PoliceProfile from './pages/PoliceProfile';
import StationDetails from './pages/StationDetails';
import CriminalDetails from './pages/CriminalDetails';
import PoliceDetails from './pages/PoliceDetails';
import CrimeAnalysis from './pages/CrimeAnalysis';
import CrimeHotspotMap from './pages/CrimeHotspotMap';
import CaseWorkflow from './pages/CaseWorkflow';
import CrimePatterns from './pages/CrimePatterns';
import ExportReports from './pages/ExportReports';
import SuspectGraph from './pages/SuspectGraph';
import PhoneIntelligence from './pages/PhoneIntelligence';
import LiveCheckIns from './pages/LiveCheckIns';
import CourtHearings from './pages/CourtHearings';
import VehicleLookup from './pages/VehicleLookup';
import RecordsHub from './pages/RecordsHub';
import NOCCertificate from './pages/NOCCertificate';
import DigiLockerVault from './pages/DigiLockerVault';
import SystemMail from './pages/SystemMail';
import ChangePassword from './pages/ChangePassword';

// Components
import PrivateRoute from './api/PrivateRoute';
import Chatbot from './components/Chatbot';
import GlobalLoaderOverlay from './components/GlobalLoaderOverlay';
import { useLocation } from 'react-router-dom';

// Layout wrapper to conditionally show navbar
function AppLayout() {
  const location = useLocation();
  const isAuthPage = location.pathname === '/';

  return (
    <>
      <Routes>
        {/* Landing Page - Home */}
        <Route path="/" element={<LandingPage />} />
        
        {/* Admin Routes */}
          <Route
            path="/admin/dashboard"
            element={
              <PrivateRoute>
                <AdminDashboard />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/records"
            element={
              <PrivateRoute>
                <RecordsHub />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/stations"
            element={
              <PrivateRoute>
                <StationsManagement />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/station/:id"
            element={
              <PrivateRoute>
                <StationDetails />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/criminals"
            element={
              <PrivateRoute>
                <CriminalsManagement />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/criminal/:id"
            element={
              <PrivateRoute>
                <CriminalDetails />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/police"
            element={
              <PrivateRoute>
                <PoliceManagement />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/police/:id"
            element={
              <PrivateRoute>
                <PoliceDetails />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/firs"
            element={
              <PrivateRoute>
                <FIRManagement />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/analytics"
            element={
              <PrivateRoute>
                <CrimeAnalysis />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/hotspot-map"
            element={
              <PrivateRoute>
                <CrimeHotspotMap />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/workflow"
            element={
              <PrivateRoute>
                <CaseWorkflow />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/patterns"
            element={
              <PrivateRoute>
                <CrimePatterns />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/export"
            element={
              <PrivateRoute>
                <ExportReports />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/suspect-graph"
            element={
              <PrivateRoute>
                <SuspectGraph />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/phone-intel"
            element={
              <PrivateRoute>
                <PhoneIntelligence />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/live-checkins"
            element={
              <PrivateRoute>
                <LiveCheckIns />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/hearings"
            element={
              <PrivateRoute>
                <CourtHearings />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/vehicle-lookup"
            element={
              <PrivateRoute>
                <VehicleLookup />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/noc"
            element={
              <PrivateRoute>
                <NOCCertificate />
              </PrivateRoute>
            }
          />
          <Route
            path="/admin/mail"
            element={
              <PrivateRoute>
                <SystemMail />
              </PrivateRoute>
            }
          />
          {/* User Routes */}
          <Route
            path="/user/dashboard"
            element={
              <PrivateRoute>
                <UserDashboard />
              </PrivateRoute>
            }
          />
          <Route
            path="/fir/form"
            element={
              <PrivateRoute>
                <UserFIRForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/fir/list"
            element={
              <PrivateRoute>
                <UserFIRList />
              </PrivateRoute>
            }
          />
          <Route
            path="/user/live-checkins"
            element={
              <PrivateRoute>
                <LiveCheckIns />
              </PrivateRoute>
            }
          />
          <Route
            path="/user/noc"
            element={
              <PrivateRoute>
                <NOCCertificate />
              </PrivateRoute>
            }
          />
          <Route
            path="/user/digilocker"
            element={
              <PrivateRoute>
                <DigiLockerVault />
              </PrivateRoute>
            }
          />
          <Route
            path="/user/mail"
            element={
              <PrivateRoute>
                <SystemMail />
              </PrivateRoute>
            }
          />

          {/* Police Routes */}
          <Route
            path="/police/dashboard"
            element={
              <PrivateRoute>
                <PoliceDashboard />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/firs"
            element={
              <PrivateRoute>
                <PoliceSentFIRs />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/firs/sent"
            element={
              <PrivateRoute>
                <PoliceSentFIRs />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/firs/approved"
            element={
              <PrivateRoute>
                <PoliceSentFIRs />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/firs/rejected"
            element={
              <PrivateRoute>
                <PoliceSentFIRs />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/criminals"
            element={
              <PrivateRoute>
                <CriminalsManagement />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/workflow"
            element={
              <PrivateRoute>
                <CaseWorkflow />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/suspect-graph"
            element={
              <PrivateRoute>
                <SuspectGraph />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/phone-intel"
            element={
              <PrivateRoute>
                <PhoneIntelligence />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/live-checkins"
            element={
              <PrivateRoute>
                <LiveCheckIns />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/hearings"
            element={
              <PrivateRoute>
                <CourtHearings />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/vehicle-lookup"
            element={
              <PrivateRoute>
                <VehicleLookup />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/mail"
            element={
              <PrivateRoute>
                <SystemMail />
              </PrivateRoute>
            }
          />
          {/* Profile Routes */}
          <Route
            path="/admin/profile"
            element={
              <PrivateRoute>
                <AdminProfile />
              </PrivateRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <PrivateRoute>
                <UserProfile />
              </PrivateRoute>
            }
          />
          <Route
            path="/police/profile"
            element={
              <PrivateRoute>
                <PoliceProfile />
              </PrivateRoute>
            }
          />

          {/* Change Password Route */}
          <Route
            path="/change-password"
            element={
              <PrivateRoute>
                <ChangePassword />
              </PrivateRoute>
            }
          />

          {/* Redirect */}
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
        {!isAuthPage && (
          <footer className="app-global-footer">
            <span>
              © 2026 Made by{' '}
              <a href="https://pritamrangari.me/" target="_blank" rel="noopener noreferrer">
                Pritam Rangari
              </a>
            </span>
          </footer>
        )}
        {isAuthPage && <Chatbot />}
        <GlobalLoaderOverlay />
      </>
    );
  }

function App() {
  return (
    <Router>
      <ChangePasswordProvider>
        <div className="App">
          <AppLayout />
        </div>
      </ChangePasswordProvider>
    </Router>
  );
}

export default App;
