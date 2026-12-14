import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import HomeDashboardPage from './pages/HomeDashboardPage.jsx';
import MealSubmissionPage from './pages/MealSubmissionPage.jsx';
import SubmissionConfirmationPage from './pages/SubmissionConfirmationPage.jsx';
import AdminLoginPage from './pages/AdminLoginPage.jsx';
import AdminDashboardPage from './pages/AdminDashboardPage.jsx';
import DailyReportsPage from './pages/DailyReportsPage.jsx';
import SubmissionHistoryPage from './pages/SubmissionHistoryPage.jsx';
import RoomTimetablePage from './pages/RoomTimetablePage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<HomeDashboardPage />} />
            <Route path="/boys-submission" element={<MealSubmissionPage hostel="boys" />} />
            <Route path="/girls-submission" element={<MealSubmissionPage hostel="girls" />} />
            <Route path="/confirmation/:id" element={<SubmissionConfirmationPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/admin" element={<AdminDashboardPage />} />
            <Route path="/reports" element={<DailyReportsPage />} />
            <Route path="/history" element={<SubmissionHistoryPage />} />
            <Route path="/timetable" element={<RoomTimetablePage />} />
            <Route path="/admin/settings" element={<SettingsPage />} />
            <Route path="/settings" element={<Navigate to="/admin/settings" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </AuthProvider>
  );
}
