import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Wallet,
  Calendar,
  TrendingUp,
  CheckCircle2,
  Truck,
  Radio,
  Star,
  Power,
  ShieldAlert,
  MapPin,
  ArrowRight,
  Navigation,
  ClipboardList,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import StatCard from '../../components/common/StatCard';
import Modal from '../../components/common/Modal';
import { CardSkeletonGrid } from '../../components/common/LoadingSkeleton';
import { OrderStatusBadge, VerificationBadge, PriorityBadge } from '../../components/common/StatusBadge';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function PartnerDashboard() {
  const [data, setData] = useState(null);
  const [availableOrders, setAvailableOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [locating, setLocating] = useState(false);
  const [acceptingId, setAcceptingId] = useState(null);
  const [confirmOfflineOpen, setConfirmOfflineOpen] = useState(false);
  const navigate = useNavigate();

  const loadDashboard = useCallback(async () => {
    try {
      const [profileRes, availRes] = await Promise.all([
        api.get('/partners/profile'),
        api.get('/orders/available'),
      ]);
      setData(profileRes.data);
      setAvailableOrders(availRes.data.orders || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load partner dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const onRefresh = () => loadDashboard();
    window.addEventListener('sf:data-refresh', onRefresh);
    return () => window.removeEventListener('sf:data-refresh', onRefresh);
  }, [loadDashboard]);

  const executeToggleAvailability = async (targetOnline, coords = null) => {
    setToggling(true);
    try {
      const body = { isOnline: targetOnline };
      if (coords) {
        body.longitude = coords[0];
        body.latitude = coords[1];
      }
      const res = await api.patch('/partners/availability', body);
      toast.success(res.data.message);
      setConfirmOfflineOpen(false);
      await loadDashboard();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to change availability');
    } finally {
      setToggling(false);
    }
  };

  const handleToggleClick = async () => {
    if (!data?.partner) return;
    if (data.partner.isOnline) {
      setConfirmOfflineOpen(true);
      return;
    }

    if (!data.partner.lastKnownLocation?.coordinates?.length) {
      if (!navigator.geolocation) {
        toast.error(
          'Browser location access is required before going online. Enable GPS in your browser.'
        );
        return;
      }
      setToggling(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => executeToggleAvailability(true, [pos.coords.longitude, pos.coords.latitude]),
        () => {
          setToggling(false);
          toast.error(
            'Location permission is required before going online. Allow location access and try again.'
          );
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
      return;
    }

    await executeToggleAvailability(true);
  };

  const handleUpdateGPS = () => {
    if (!navigator.geolocation) {
      toast.error('Browser geolocation is unavailable on this device.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await api.patch('/partners/location', {
            longitude: pos.coords.longitude,
            latitude: pos.coords.latitude,
          });
          toast.success('GPS location updated from device.');
          await loadDashboard();
        } catch (err) {
          toast.error(err.response?.data?.message || 'Location update failed');
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        toast.error('Location permission denied. Enable browser location services to update GPS.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleAccept = async (orderId) => {
    if (acceptingId) return;
    setAcceptingId(orderId);
    try {
      const res = await api.post(`/orders/${orderId}/accept`);
      toast.success(res.data.message);
      navigate('/partner/active');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not accept order');
      loadDashboard();
    } finally {
      setAcceptingId(null);
    }
  };

  const partner = data?.partner;
  const stats = data?.stats;
  const eligibility = data?.eligibility;
  const recentDeliveries = data?.recentDeliveries || [];

  return (
    <DashboardLayout
      title="Partner Overview"
      subtitle="Manage your shift availability, live requests, recent deliveries, and earnings"
      actions={
        partner && (
          <button
            type="button"
            disabled={toggling || (!partner.isOnline && !eligibility?.canGoOnline)}
            onClick={handleToggleClick}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-sm transition-all disabled:opacity-50 ${
              partner.isOnline
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            <Power className="w-4 h-4" />
            {toggling ? 'Updating...' : partner.isOnline ? 'Online' : 'Go Online'}
          </button>
        )
      }
    >
      {loading ? (
        <CardSkeletonGrid count={8} />
      ) : (
        <div className="space-y-6">
          {/* Verification / Eligibility Banner */}
          {partner?.verificationStatus !== 'approved' && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-sm font-bold text-amber-950">
                      Identity Verification Required
                    </h3>
                    <VerificationBadge status={partner?.verificationStatus} />
                  </div>
                  <p className="text-xs text-amber-800 mt-1">
                    {partner?.verificationStatus === 'rejected'
                      ? `Verification rejected: ${partner.verificationRejectionReason}. Please re-upload valid documents.`
                      : partner?.verificationStatus === 'under_review'
                      ? 'Your documents are currently being reviewed by an administrator.'
                      : 'Upload your government ID and driving license to unlock online delivery shifts.'}
                  </p>
                </div>
              </div>
              <Link
                to="/partner/profile"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shrink-0"
              >
                {partner?.verificationStatus === 'rejected' ? 'Resubmit KYC' : 'Complete KYC'}{' '}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* 8 Partner KPIs including Today's Completed Deliveries */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Total Earnings"
              value={formatCurrency(stats?.totalEarnings)}
              subtitle="Recorded internal ledger"
              icon={Wallet}
              accent="blue"
            />
            <StatCard
              title="Today's Earnings"
              value={formatCurrency(stats?.todayEarnings)}
              subtitle={`${stats?.todayCompletedDeliveries ?? 0} completed today`}
              icon={Calendar}
              accent="emerald"
            />
            <StatCard
              title="Weekly Earnings"
              value={formatCurrency(stats?.weeklyEarnings)}
              subtitle="Last 7 days"
              icon={TrendingUp}
              accent="indigo"
            />
            <StatCard
              title="Completed Deliveries"
              value={stats?.completedDeliveries ?? 0}
              subtitle={`${stats?.todayCompletedDeliveries ?? 0} today`}
              icon={CheckCircle2}
              accent="emerald"
            />
            <StatCard
              title="Active Deliveries"
              value={stats?.activeDeliveries ?? 0}
              subtitle={partner?.currentOrderId ? 'In progress' : 'Ready for dispatch'}
              icon={Truck}
              accent="orange"
            />
            <StatCard
              title="Pending Requests"
              value={availableOrders.length}
              subtitle="Open nearby offers"
              icon={Radio}
              accent="blue"
            />
            <StatCard
              title="Average Rating"
              value={stats?.ratingCount > 0 ? `${stats.averageRating} ★` : 'New'}
              subtitle={`${stats?.ratingCount || 0} business reviews`}
              icon={Star}
              accent="amber"
            />
            <StatCard
              title="Availability Status"
              value={partner?.isOnline ? (partner.isAvailable ? 'Online' : 'On Delivery') : 'Offline'}
              subtitle={partner?.vehicleType?.toUpperCase() || 'Vehicle'}
              icon={Power}
              accent={partner?.isOnline ? 'emerald' : 'slate'}
            />
          </div>

          {/* Active Assignment / Nearby Requests + GPS Position */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-4">
              {partner?.currentOrderId ? (
                <div className="bg-gradient-to-br from-[#0F172A] to-slate-900 text-white rounded-2xl p-6 shadow-md">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-orange-400">
                      Current Assigned Delivery
                    </span>
                    <OrderStatusBadge status={partner.currentOrderId.status} />
                  </div>
                  <h2 className="mt-2 text-xl font-extrabold">
                    {partner.currentOrderId.orderCode}
                  </h2>
                  <div className="mt-4 space-y-2 text-sm text-slate-300">
                    <p className="flex items-start gap-2">
                      <span className="text-blue-400 font-bold">P:</span>
                      <span>{partner.currentOrderId.pickup?.address}</span>
                    </p>
                    <p className="flex items-start gap-2">
                      <span className="text-orange-400 font-bold">D:</span>
                      <span>{partner.currentOrderId.drop?.address}</span>
                    </p>
                  </div>
                  <div className="mt-5 flex items-center justify-between pt-4 border-t border-slate-800">
                    <span className="text-sm font-bold text-emerald-400">
                      Payout: {formatCurrency(partner.currentOrderId.partnerPayout)}
                    </span>
                    <Link
                      to="/partner/active"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold"
                    >
                      Open Active Delivery <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Nearby Delivery Requests
                      </h3>
                      <p className="text-xs text-slate-500">
                        Ranked by distance to your last recorded GPS coordinates
                      </p>
                    </div>
                    <Link
                      to="/partner/requests"
                      className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                    >
                      View all ({availableOrders.length})
                    </Link>
                  </div>

                  {availableOrders.length === 0 ? (
                    <div className="text-center py-8 text-sm text-slate-500">
                      {partner?.isOnline
                        ? 'No open delivery requests in your radius right now. New offers arrive in real time.'
                        : 'Go online to start receiving nearby delivery requests.'}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {availableOrders.slice(0, 3).map((order) => (
                        <div
                          key={order._id}
                          className="p-4 rounded-xl border border-slate-200 hover:border-blue-300 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-bold text-slate-900">
                                {order.orderCode}
                              </span>
                              <PriorityBadge priority={order.priority} />
                              {order.isDirectOffer && (
                                <span className="px-2 py-0.5 rounded-md bg-orange-100 text-orange-700 text-[10px] font-bold uppercase">
                                  Direct Offer
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 truncate">
                              {order.pickup?.address} → {order.drop?.address}
                            </p>
                            <p className="text-xs text-slate-500">
                              {order.distanceToPickupKm} km to pickup • {order.distanceKm} km trip
                            </p>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right">
                              <p className="text-sm font-extrabold text-emerald-600">
                                {formatCurrency(order.partnerPayout)}
                              </p>
                              <p className="text-[11px] text-slate-400">Net payout</p>
                            </div>
                            <button
                              type="button"
                              disabled={acceptingId === order._id}
                              onClick={() => handleAccept(order._id)}
                              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold transition-colors"
                            >
                              {acceptingId === order._id ? 'Claiming...' : 'Accept'}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* GPS Location Card */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-blue-600" />
                  <h3 className="text-base font-bold text-slate-900">Your Dispatch Position</h3>
                </div>
                <VerificationBadge status={partner?.verificationStatus} />
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-800">Last Verified Coordinates</p>
                {partner?.lastKnownLocation?.coordinates?.length === 2 ? (
                  <>
                    <p className="font-mono text-slate-700">
                      Lat {partner.lastKnownLocation.coordinates[1].toFixed(5)}, Lng{' '}
                      {partner.lastKnownLocation.coordinates[0].toFixed(5)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Updated: {formatDateTime(partner.locationUpdatedAt)}
                    </p>
                  </>
                ) : (
                  <p className="text-amber-700">
                    No GPS coordinates recorded yet. Grant location permission below to receive
                    proximity-matched offers.
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={locating}
                onClick={handleUpdateGPS}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors disabled:opacity-60"
              >
                <Navigation className="w-4 h-4" />
                {locating ? 'Detecting Device GPS...' : 'Update Real GPS Location'}
              </button>

              <p className="text-[11px] text-slate-500 leading-relaxed">
                SwiftFleet uses real device GPS coordinates only when you grant browser permission.
                Simulated locations are disabled.
              </p>
            </div>
          </div>

          {/* Recent Delivery History */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">Recent Delivery History</h3>
              </div>
              <Link
                to="/partner/history"
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Full history →
              </Link>
            </div>
            {recentDeliveries.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 text-center">
                No deliveries recorded yet. Accept your first request to build your history.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Order</th>
                      <th className="px-5 py-3">Destination</th>
                      <th className="px-5 py-3">Payout</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentDeliveries.map((order) => (
                      <tr key={order._id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3 font-bold text-slate-900">{order.orderCode}</td>
                        <td className="px-5 py-3 text-xs text-slate-600 max-w-xs truncate">
                          {order.drop?.address}
                        </td>
                        <td className="px-5 py-3 font-bold text-emerald-600 tabular-nums">
                          {formatCurrency(order.partnerPayout)}
                        </td>
                        <td className="px-5 py-3">
                          <OrderStatusBadge status={order.status} />
                        </td>
                        <td className="px-5 py-3 text-right text-xs text-slate-500 whitespace-nowrap">
                          {formatDateTime(order.timestampsLog?.deliveredAt || order.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirm Going Offline Modal */}
      <Modal
        isOpen={confirmOfflineOpen}
        onClose={() => setConfirmOfflineOpen(false)}
        title="Switch Shift to Offline?"
        subtitle="You will stop receiving new nearby delivery offers until you go back online."
      >
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setConfirmOfflineOpen(false)}
            className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
          >
            Stay Online
          </button>
          <button
            type="button"
            disabled={toggling}
            onClick={() => executeToggleAvailability(false)}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold disabled:opacity-60"
          >
            {toggling ? 'Switching...' : 'Go Offline'}
          </button>
        </div>
      </Modal>
    </DashboardLayout>
  );
}
