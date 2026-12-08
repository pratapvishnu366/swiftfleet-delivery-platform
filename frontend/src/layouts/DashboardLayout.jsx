import React, { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import {
  Truck,
  LayoutDashboard,
  Package,
  PlusCircle,
  MapPin,
  Wallet,
  ShieldCheck,
  UserCircle,
  Users,
  Building2,
  BarChart3,
  AlertTriangle,
  LogOut,
  Menu,
  X,
  ClipboardList,
  Radio,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import NotificationBell from '../components/notifications/NotificationBell';

const NAV_BY_ROLE = {
  partner: [
    { to: '/partner/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/partner/requests', label: 'Available Requests', icon: Radio },
    { to: '/partner/active', label: 'Active Delivery', icon: MapPin },
    { to: '/partner/history', label: 'Delivery History', icon: ClipboardList },
    { to: '/partner/earnings', label: 'Earnings Ledger', icon: Wallet },
    { to: '/partner/performance', label: 'Performance', icon: TrendingUp },
    { to: '/partner/profile', label: 'Profile & KYC', icon: ShieldCheck },
  ],
  business: [
    { to: '/business/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/business/create-order', label: 'Create Delivery', icon: PlusCircle },
    { to: '/business/orders', label: 'Orders & Tracking', icon: Package },
    { to: '/business/profile', label: 'Business Profile', icon: Building2 },
  ],
  admin: [
    { to: '/admin/dashboard', label: 'Control Center', icon: LayoutDashboard },
    { to: '/admin/partners', label: 'Partner Verification', icon: ShieldCheck },
    { to: '/admin/businesses', label: 'Businesses', icon: Building2 },
    { to: '/admin/users', label: 'User Accounts', icon: Users },
    { to: '/admin/orders', label: 'All Orders', icon: Package },
    { to: '/admin/disputes', label: 'Disputes', icon: AlertTriangle },
    { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  ],
};

const ROLE_LABELS = {
  partner: 'Delivery Partner Portal',
  business: 'Business Dispatch Portal',
  admin: 'Administrator Console',
};

export default function DashboardLayout({ title, subtitle, actions, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, logout } = useAuth();
  const { connected } = useNotifications();
  const navigate = useNavigate();

  const navItems = NAV_BY_ROLE[user?.role] || [];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full bg-[#0F172A] text-slate-200">
      <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-orange-500 flex items-center justify-center shadow-lg shadow-blue-900/40">
            <Truck className="w-5 h-5 text-white" />
          </div>
          <div>
            <span className="text-base font-extrabold tracking-tight text-white block leading-none">
              SwiftFleet
            </span>
            <span className="text-[11px] font-medium text-slate-400 mt-0.5 block">
              {ROLE_LABELS[user?.role] || 'Logistics'}
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-950/50'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-3">
        <div className="flex items-center gap-3 px-2">
          <div className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-blue-400 font-bold text-sm">
            {user?.name?.charAt(0)?.toUpperCase() || <UserCircle className="w-5 h-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{user?.name}</p>
            <p className="text-xs text-slate-400 truncate">{user?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-300 bg-slate-800/80 hover:bg-rose-600 hover:text-white transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 fixed inset-y-0 left-0 z-30">
        <SidebarContent />
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] z-10 h-full">
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">{title}</h1>
              {subtitle && (
                <p className="text-xs text-slate-500 hidden sm:block truncate">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span
              className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                connected
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-slate-100 text-slate-500'
              }`}
              title="Real-time Socket.IO status"
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connected ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                }`}
              />
              {connected ? 'Live' : 'Reconnecting'}
            </span>
            {actions}
            <NotificationBell />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
