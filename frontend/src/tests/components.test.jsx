import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { OrderStatusBadge, VerificationBadge, PriorityBadge } from '../components/common/StatusBadge';
import StatCard from '../components/common/StatCard';
import EmptyState from '../components/common/EmptyState';
import NotFoundPage from '../pages/NotFoundPage';
import UnauthorizedPage from '../pages/UnauthorizedPage';
import ChangePasswordCard from '../components/common/ChangePasswordCard';
import ProtectedRoute, { GuestRoute } from '../routes/ProtectedRoute';

const mockUseAuth = vi.fn();

vi.mock('../context/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('SwiftFleet Frontend Core Components & Auth Guards', () => {
  beforeEach(() => {
    mockUseAuth.mockReset();
  });

  it('renders order status, verification, and priority badges cleanly', () => {
    render(
      <div>
        <OrderStatusBadge status="IN_TRANSIT" />
        <VerificationBadge status="under_review" />
        <PriorityBadge priority="urgent" />
      </div>
    );
    expect(screen.getByText('In Transit')).toBeInTheDocument();
    expect(screen.getByText('Under Review')).toBeInTheDocument();
    expect(screen.getByText('urgent')).toBeInTheDocument();
  });

  it('renders StatCard KPI values and EmptyState action', () => {
    render(
      <div>
        <StatCard title="Completed Deliveries" value={42} subtitle="100% verified" />
        <EmptyState
          title="No active orders"
          description="Create an order to begin."
          action={<button type="button">Create Order</button>}
        />
      </div>
    );
    expect(screen.getByText('Completed Deliveries')).toBeInTheDocument();
    expect(screen.getByText('42')).toBeInTheDocument();
    expect(screen.getByText('No active orders')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Order' })).toBeInTheDocument();
  });

  it('ProtectedRoute redirects unauthenticated visitors to /login', () => {
    mockUseAuth.mockReturnValue({ isAuthenticated: false, loading: false, user: null });

    render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <Routes>
          <Route path="/login" element={<div>Login Screen</div>} />
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <div>Admin Secret</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Login Screen')).toBeInTheDocument();
    expect(screen.queryByText('Admin Secret')).not.toBeInTheDocument();
  });

  it('ProtectedRoute redirects unauthorized roles to /unauthorized', () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      loading: false,
      user: { role: 'partner', name: 'Arjun' },
    });

    render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <Routes>
          <Route path="/unauthorized" element={<UnauthorizedPage />} />
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <div>Admin Secret</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Unauthorized Portal')).toBeInTheDocument();
    expect(screen.getByText(/Error 403/i)).toBeInTheDocument();
    expect(screen.queryByText('Admin Secret')).not.toBeInTheDocument();
  });

  it('GuestRoute redirects authenticated business user away from /login to /business/dashboard', () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      loading: false,
      user: { role: 'business', name: 'Meera' },
    });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/business/dashboard" element={<div>Business Portal Home</div>} />
          <Route
            path="/login"
            element={
              <GuestRoute>
                <div>Public Login Form</div>
              </GuestRoute>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    expect(screen.getByText('Business Portal Home')).toBeInTheDocument();
    expect(screen.queryByText('Public Login Form')).not.toBeInTheDocument();
  });

  it('NotFoundPage renders friendly 404 screen with role-aware return link', () => {
    mockUseAuth.mockReturnValue({
      isAuthenticated: true,
      loading: false,
      user: { role: 'partner' },
    });

    render(
      <MemoryRouter>
        <NotFoundPage />
      </MemoryRouter>
    );

    expect(screen.getByText('Route Not Found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Back to My Dashboard/i })).toHaveAttribute(
      'href',
      '/partner/dashboard'
    );
  });

  it('ChangePasswordCard blocks submission when new password confirmation mismatches', () => {
    const changePassword = vi.fn();
    mockUseAuth.mockReturnValue({ changePassword });

    const { container } = render(<ChangePasswordCard />);
    const inputs = container.querySelectorAll('input[type="password"]');
    fireEvent.change(inputs[0], { target: { value: 'OldPass123' } });
    fireEvent.change(inputs[1], { target: { value: 'NewPass456' } });
    fireEvent.change(inputs[2], { target: { value: 'Mismatch789' } });
    fireEvent.click(screen.getByRole('button', { name: /Update Password/i }));

    expect(screen.getByText(/do not match/i)).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });
});
