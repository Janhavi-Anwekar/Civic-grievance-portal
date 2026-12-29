import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import {
  AdminLayout,
  CitizenLayout,
  OfficerLayout,
  PublicLayout,
} from './layouts/PortalLayout';
import { AboutUsPage } from './pages/AboutUsPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { ComplaintDetailsPage } from './pages/ComplaintDetailsPage';
import { ComplaintRegistrationPage } from './pages/ComplaintRegistrationPage';
import { DepartmentDetailsPage } from './pages/DepartmentDetailsPage';
import { DepartmentsPage } from './pages/DepartmentsPage';
import { GuidelinesPage } from './pages/GuidelinesPage';
import { HomePage } from './pages/HomePage';
import { StaffLogin } from './components/StaffTools';
import { LoginPage } from './pages/LoginPage';
import { OfficerDashboardPage } from './pages/OfficerDashboardPage';
import { RegisterPage } from './pages/RegisterPage';
import { TrackComplaintPage } from './pages/TrackComplaintPage';
import { UserProfilePage } from './pages/UserProfilePage';

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/staff" element={<PublicLayout><StaffLogin /></PublicLayout>} />
          <Route
            path="/"
            element={
              <PublicLayout>
                <HomePage />
              </PublicLayout>
            }
          />
          <Route
            path="/departments"
            element={
              <PublicLayout>
                <DepartmentsPage />
              </PublicLayout>
            }
          />
          <Route
            path="/departments/:id"
            element={
              <PublicLayout>
                <DepartmentDetailsPage />
              </PublicLayout>
            }
          />
          <Route
            path="/register-complaint"
            element={
              <PublicLayout>
                <ComplaintRegistrationPage />
              </PublicLayout>
            }
          />
          <Route
            path="/track"
            element={
              <PublicLayout>
                <TrackComplaintPage />
              </PublicLayout>
            }
          />
          <Route
            path="/guidelines"
            element={
              <PublicLayout>
                <GuidelinesPage />
              </PublicLayout>
            }
          />
          <Route
            path="/about"
            element={
              <PublicLayout>
                <AboutUsPage />
              </PublicLayout>
            }
          />
          <Route
            path="/login"
            element={
              <PublicLayout>
                <LoginPage />
              </PublicLayout>
            }
          />
          <Route
            path="/register"
            element={
              <PublicLayout>
                <RegisterPage />
              </PublicLayout>
            }
          />
          <Route
            path="/profile"
            element={
              <CitizenLayout>
                <UserProfilePage />
              </CitizenLayout>
            }
          />
          <Route
            path="/profile/complaints/:id"
            element={
              <CitizenLayout>
                <ComplaintDetailsPage />
              </CitizenLayout>
            }
          />
          <Route
            path="/officer"
            element={
              <OfficerLayout>
                <OfficerDashboardPage />
              </OfficerLayout>
            }
          />
          <Route
            path="/admin"
            element={
              <AdminLayout>
                <AdminDashboardPage />
              </AdminLayout>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
