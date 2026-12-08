import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute, { GuestRoute } from './routes/ProtectedRoute';

import LandingPage from './pages/LandingPage';
import NotFoundPage from './pages/NotFoundPage';
import UnauthorizedPage from './pages/UnauthorizedPage';
import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage';
import ResetPasswordPage from './pages/auth/ResetPasswordPage';

// Partner Pages
import PartnerDashboard from './pages/partner/PartnerDashboard';
import PartnerRequestsPage from './pages/partner/PartnerRequestsPage';
import PartnerActiveDeliveryPage from './pages/partner/PartnerActiveDeliveryPage';
import PartnerHistoryPage from './pages/partner/PartnerHistoryPage';
import PartnerEarningsPage from './pages/partner/PartnerEarningsPage';
import PartnerPerformancePage from './pages/partner/PartnerPerformancePage';
import PartnerProfilePage from './pages/partner/PartnerProfilePage';

// Business Pages
import BusinessDashboard from './pages/business/BusinessDashboard';
import CreateOrderPage from './pages/business/CreateOrderPage';
import BusinessOrdersPage from './pages/business/BusinessOrdersPage';
import OrderTrackingPage from './pages/business/OrderTrackingPage';
import BusinessProfilePage from './pages/business/BusinessProfilePage';

// Admin Pages
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminPartnersPage from './pages/admin/AdminPartnersPage';
import AdminBusinessesPage from './pages/admin/AdminBusinessesPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';
import AdminOrdersPage from './pages/admin/AdminOrdersPage';
import AdminDisputesPage from './pages/admin/AdminDisputesPage';
import AdminAnalyticsPage from './pages/admin/AdminAnalyticsPage';

export default function App() {
  return (
    <Routes>
      {/* Public & Guest-only Auth */}
      <Route path="/" element={<LandingPage />} />
      <Route
        path="/login"
        element={
          <GuestRoute>
            <LoginPage />
          </GuestRoute>
        }
      />
      <Route
        path="/register"
        element={
          <GuestRoute>
            <RegisterPage />
          </GuestRoute>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <GuestRoute>
            <ForgotPasswordPage />
          </GuestRoute>
        }
      />
      <Route
        path="/reset-password"
        element={
          <GuestRoute>
            <ResetPasswordPage />
          </GuestRoute>
        }
      />

      {/* Partner Portal */}
      <Route
        path="/partner/dashboard"
        element={
          <ProtectedRoute allowedRoles={['partner']}>
            <PartnerDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/partner/requests"
        element={
          <ProtectedRoute allowedRoles={['partner']}>
            <PartnerRequestsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/partner/active"
        element={
          <ProtectedRoute allowedRoles={['partner']}>
            <PartnerActiveDeliveryPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/partner/history"
        element={
          <ProtectedRoute allowedRoles={['partner']}>
            <PartnerHistoryPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/partner/earnings"
        element={
          <ProtectedRoute allowedRoles={['partner']}>
            <PartnerEarningsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/partner/performance"
        element={
          <ProtectedRoute allowedRoles={['partner']}>
            <PartnerPerformancePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/partner/profile"
        element={
          <ProtectedRoute allowedRoles={['partner']}>
            <PartnerProfilePage />
          </ProtectedRoute>
        }
      />

      {/* Business Portal */}
      <Route
        path="/business/dashboard"
        element={
          <ProtectedRoute allowedRoles={['business']}>
            <BusinessDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/business/create-order"
        element={
          <ProtectedRoute allowedRoles={['business']}>
            <CreateOrderPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/business/orders"
        element={
          <ProtectedRoute allowedRoles={['business']}>
            <BusinessOrdersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/business/orders/:id"
        element={
          <ProtectedRoute allowedRoles={['business']}>
            <OrderTrackingPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/business/profile"
        element={
          <ProtectedRoute allowedRoles={['business']}>
            <BusinessProfilePage />
          </ProtectedRoute>
        }
      />

      {/* Admin Portal */}
      <Route
        path="/admin/dashboard"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminDashboard />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/partners"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminPartnersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/businesses"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminBusinessesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/users"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminUsersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/orders"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminOrdersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/disputes"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminDisputesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/analytics"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminAnalyticsPage />
          </ProtectedRoute>
        }
      />

      {/* Access Denied & 404 */}
      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
