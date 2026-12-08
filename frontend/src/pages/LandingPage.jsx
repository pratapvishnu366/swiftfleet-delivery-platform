import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Truck,
  MapPin,
  ShieldCheck,
  Zap,
  BarChart3,
  Clock,
  CheckCircle2,
  ArrowRight,
  Building2,
  Bike,
  Radio,
  Wallet,
  Menu,
  X,
  Lock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getRoleHomePath } from '../utils/format';

export default function LandingPage() {
  const { isAuthenticated, user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const steps = [
    {
      step: '01',
      title: 'Business Creates Dispatch',
      desc: 'Enter pickup & drop addresses on the map, recipient details, package specs, and delivery priority.',
      icon: Building2,
    },
    {
      step: '02',
      title: 'Geo-Proximity Matching',
      desc: 'MongoDB 2dsphere engine locates nearby verified, online partners ranked by real distance.',
      icon: MapPin,
    },
    {
      step: '03',
      title: 'Atomic Partner Acceptance',
      desc: 'Nearest eligible partner accepts with race-condition-proof assignment and begins live GPS tracking.',
      icon: Bike,
    },
    {
      step: '04',
      title: 'Live Tracking & Ledger',
      desc: 'Real-time Socket.IO status updates through delivery completion with idempotent partner earnings.',
      icon: CheckCircle2,
    },
  ];

  const features = [
    {
      title: 'Real-Time Geospatial Dispatch',
      desc: '2dsphere proximity search with configurable search radius, offer expiration, and automatic fallback.',
      icon: MapPin,
      color: 'bg-blue-50 text-blue-600',
    },
    {
      title: 'Race-Condition-Safe Assignment',
      desc: 'Atomic MongoDB operations prevent duplicate partner acceptance and conflicting active assignments.',
      icon: Lock,
      color: 'bg-orange-50 text-orange-600',
    },
    {
      title: 'Live Socket.IO Telemetry',
      desc: 'Instant delivery offers, status transitions, live courier coordinates, ETA updates, and persistent alerts.',
      icon: Radio,
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      title: 'Verified Adult Workforce KYC',
      desc: 'Protected document uploads via Cloudinary with strict administrator verification and audit trails.',
      icon: ShieldCheck,
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      title: 'Idempotent Earnings Ledger',
      desc: 'Transparent fee breakdown and single-entry earnings calculation triggered strictly on verified delivery.',
      icon: Wallet,
      color: 'bg-amber-50 text-amber-600',
    },
    {
      title: 'Enterprise Operations Analytics',
      desc: 'Role-isolated dashboards with completion rates, partner performance, dispute workflows, and live charts.',
      icon: BarChart3,
      color: 'bg-slate-100 text-slate-700',
    },
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-orange-500 flex items-center justify-center shadow-md shadow-blue-600/20">
              <Truck className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-slate-900">
                Swift<span className="text-blue-600">Fleet</span>
              </span>
              <span className="hidden sm:block text-[10px] font-semibold uppercase tracking-wider text-slate-400 leading-none">
                Delivery Workforce Platform
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#how-it-works" className="hover:text-blue-600 transition-colors">
              How It Works
            </a>
            <a href="#features" className="hover:text-blue-600 transition-colors">
              Platform Features
            </a>
            <a href="#benefits" className="hover:text-blue-600 transition-colors">
              Partners &amp; Businesses
            </a>
            <a href="#metrics" className="hover:text-blue-600 transition-colors">
              Architecture
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated ? (
              <Link
                to={getRoleHomePath(user?.role)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors"
              >
                Open Dashboard
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm shadow-blue-600/20 transition-colors"
                >
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
            aria-label="Toggle navigation"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden bg-white border-b border-slate-200 px-4 py-4 space-y-3">
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-medium text-slate-700 py-1.5"
            >
              How It Works
            </a>
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-medium text-slate-700 py-1.5"
            >
              Platform Features
            </a>
            <a
              href="#benefits"
              onClick={() => setMobileMenuOpen(false)}
              className="block text-sm font-medium text-slate-700 py-1.5"
            >
              Partners &amp; Businesses
            </a>
            <div className="pt-2 border-t border-slate-100 flex gap-2">
              {isAuthenticated ? (
                <Link
                  to={getRoleHomePath(user?.role)}
                  className="w-full text-center px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold"
                >
                  Open Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="flex-1 text-center px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-sm font-semibold"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    className="flex-1 text-center px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#0F172A] text-white">
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 20%, #2563EB 0%, transparent 45%), radial-gradient(circle at 80% 70%, #F97316 0%, transparent 45%)',
          }}
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-xs font-semibold">
              <Zap className="w-3.5 h-3.5 text-orange-400" />
              Hyperlocal Crowdsourced Delivery Infrastructure
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]">
              On-Demand Local Delivery,{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-orange-400">
                Dispatched in Seconds.
              </span>
            </h1>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              Connect local businesses with verified nearby delivery partners through real-time
              geospatial matching, atomic order assignment, live route tracking, and transparent
              earnings ledgers.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/register?role=business"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-lg shadow-blue-600/30 transition-all"
              >
                Dispatch as a Business
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/register?role=partner"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white font-semibold text-sm shadow-lg shadow-orange-500/30 transition-all"
              >
                Join as Delivery Partner
                <Bike className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-sm transition-colors"
              >
                Portal Login
              </Link>
            </div>
          </div>

          {/* Dispatch Architecture Visual Card */}
          <div className="lg:col-span-5">
            <div className="bg-slate-900/90 border border-slate-700/80 rounded-3xl p-6 shadow-2xl space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Dispatch Engine Lifecycle
                  </p>
                  <p className="text-base font-bold text-white mt-0.5">
                    End-to-End Verified Pipeline
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-semibold">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Socket.IO Real-Time
                </span>
              </div>

              <div className="space-y-3">
                {[
                  {
                    stage: 'CREATED → SEARCHING',
                    detail: '2dsphere proximity match within configurable radius',
                    badge: 'GeoJSON',
                    color: 'border-blue-500/40 bg-blue-500/10 text-blue-300',
                  },
                  {
                    stage: 'ASSIGNED (ATOMIC)',
                    detail: 'Single-winner lock prevents duplicate acceptance',
                    badge: 'Zero Race',
                    color: 'border-indigo-500/40 bg-indigo-500/10 text-indigo-300',
                  },
                  {
                    stage: 'PICKED UP → IN TRANSIT',
                    detail: 'Live GPS coordinate updates & dynamic ETA',
                    badge: 'Live Map',
                    color: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
                  },
                  {
                    stage: 'DELIVERED & LEDGERED',
                    detail: 'Idempotent partner earnings & business confirmation',
                    badge: '1x Payout',
                    color: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
                  },
                ].map((item) => (
                  <div
                    key={item.stage}
                    className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-slate-800/70 border border-slate-700/60"
                  >
                    <div>
                      <p className="text-xs font-bold text-white tracking-wide">{item.stage}</p>
                      <p className="text-xs text-slate-400 mt-0.5">{item.detail}</p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold shrink-0 ${item.color}`}
                    >
                      {item.badge}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20 bg-slate-50 border-b border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">
              Workflow Architecture
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold text-slate-900">
              How SwiftFleet Connects Demand to Workforce
            </h2>
            <p className="mt-3 text-slate-600">
              Every order transitions cleanly through validated server-side states with full event
              history and real-time alerts.
            </p>
          </div>

          <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {steps.map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.step}
                  className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm hover:shadow-md transition-shadow relative"
                >
                  <span className="text-xs font-extrabold text-orange-500 tracking-widest">
                    STEP {s.step}
                  </span>
                  <div className="mt-4 w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900">{s.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Platform Features */}
      <section id="features" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-bold uppercase tracking-widest text-orange-500">
              Production Capabilities
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-extrabold text-slate-900">
              Engineered for Reliability, Speed, and Security
            </h2>
          </div>

          <div className="mt-14 grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="p-6 rounded-2xl border border-slate-200 hover:border-blue-300 transition-colors bg-white shadow-sm"
                >
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${f.color}`}>
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900">{f.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Partner & Business Benefits */}
      <section id="benefits" className="py-20 bg-slate-50 border-y border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-8">
          <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm flex flex-col justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-bold">
                <Building2 className="w-3.5 h-3.5" /> For Businesses &amp; Merchants
              </span>
              <h3 className="mt-4 text-2xl font-extrabold text-slate-900">
                Scale Hyperlocal Fulfillment Without Managing a Fleet
              </h3>
              <ul className="mt-6 space-y-3 text-sm text-slate-600">
                {[
                  'Create instant dispatches with map-pinned pickup & drop coordinates',
                  'Automatic nearest-partner matching or manual eligible partner selection',
                  'Live courier GPS tracking, dynamic ETA, and full event audit timeline',
                  'Pre-pickup cancellation controls, delivery confirmation, and partner ratings',
                ].map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link
              to="/register?role=business"
              className="mt-8 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
            >
              Register Business Account <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="bg-[#0F172A] text-white rounded-3xl border border-slate-800 p-8 shadow-sm flex flex-col justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500/20 text-orange-300 text-xs font-bold">
                <Bike className="w-3.5 h-3.5" /> For Delivery Partners
              </span>
              <h3 className="mt-4 text-2xl font-extrabold">
                Flexible Shifts, Proximity Offers, and Transparent Earnings
              </h3>
              <ul className="mt-6 space-y-3 text-sm text-slate-300">
                {[
                  'Go online or offline anytime once verified (18+ KYC approved)',
                  'Receive nearby delivery offers with upfront distance & payout breakdown',
                  'One active delivery at a time — zero conflicting dispatch assignments',
                  'Real-time internal earnings ledger, performance analytics, and ratings',
                ].map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Link
              to="/register?role=partner"
              className="mt-8 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-sm font-semibold transition-colors"
            >
              Apply as Delivery Partner <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Platform Architecture Highlights */}
      <section id="metrics" className="py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              { label: 'Dedicated Role Portals', value: '3 Roles', sub: 'Partner, Business & Admin' },
              { label: 'Order Lifecycle States', value: '6 Stages', sub: 'Strict State Machine + Cancel' },
              { label: 'Geospatial Matching', value: '2dsphere', sub: 'MongoDB GeoJSON Proximity' },
              { label: 'Real-Time Event Bus', value: 'Socket.IO', sub: 'Live Offers, Status & GPS' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center"
              >
                <p className="text-2xl sm:text-3xl font-extrabold text-blue-600">{stat.value}</p>
                <p className="mt-1 text-sm font-bold text-slate-900">{stat.label}</p>
                <p className="mt-0.5 text-xs text-slate-500">{stat.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#0F172A] text-slate-400 py-12 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-orange-500 flex items-center justify-center">
              <Truck className="w-4 h-4 text-white" />
            </div>
            <span className="text-sm font-bold text-white">
              SwiftFleet — Crowdsourced Delivery Workforce Platform
            </span>
          </div>
          <div className="flex items-center gap-6 text-xs">
            <Link to="/login" className="hover:text-white transition-colors">
              Sign In
            </Link>
            <Link to="/register?role=business" className="hover:text-white transition-colors">
              For Businesses
            </Link>
            <Link to="/register?role=partner" className="hover:text-white transition-colors">
              For Partners
            </Link>
            <span className="text-slate-500">Developed for Unified Mentor</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
