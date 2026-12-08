import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Radio, MapPin, Package, Check, X, RefreshCw, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import { PriorityBadge } from '../../components/common/StatusBadge';
import { TableSkeleton } from '../../components/common/LoadingSkeleton';
import { formatCurrency } from '../../utils/format';

export default function PartnerRequestsPage() {
  const [orders, setOrders] = useState([]);
  const [eligible, setEligible] = useState(true);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const navigate = useNavigate();

  const fetchAvailable = useCallback(async () => {
    try {
      const { data } = await api.get('/orders/available');
      setOrders(data.orders || []);
      setEligible(data.eligible !== false);
      setReason(data.reason || '');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load requests');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAvailable();
    const onRefresh = () => fetchAvailable();
    window.addEventListener('sf:data-refresh', onRefresh);
    return () => window.removeEventListener('sf:data-refresh', onRefresh);
  }, [fetchAvailable]);

  const handleAccept = async (orderId) => {
    setBusyId(orderId);
    try {
      const { data } = await api.post(`/orders/${orderId}/accept`);
      toast.success(data.message);
      navigate('/partner/active');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to accept request');
      fetchAvailable();
    } finally {
      setBusyId(null);
    }
  };

  const handleRejectConfirm = async (e) => {
    e.preventDefault();
    if (!rejectTarget || busyId) return;
    const orderId = rejectTarget._id;
    setBusyId(orderId);
    try {
      const { data } = await api.post(`/orders/${orderId}/reject`, {
        reason: rejectReason.trim() || 'Declined by delivery partner from queue',
      });
      toast.success(
        data.reoffered
          ? 'Request declined and reassigned to next nearby partner.'
          : 'Request declined.'
      );
      setOrders((prev) => prev.filter((o) => o._id !== orderId));
      setRejectTarget(null);
      setRejectReason('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to reject request');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <DashboardLayout
      title="Available Delivery Requests"
      subtitle="Live geo-matched delivery offers within your operating radius"
      actions={
        <button
          type="button"
          onClick={fetchAvailable}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      }
    >
      {loading ? (
        <TableSkeleton rows={4} />
      ) : !eligible ? (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-amber-950">Not Eligible for New Offers</h3>
            <p className="text-sm text-amber-800 mt-1">{reason}</p>
          </div>
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={Radio}
          title="No nearby delivery requests right now"
          description="You are online and ready. As soon as a nearby business dispatches an order within your radius, it will appear here in real time."
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {orders.map((order) => (
            <div
              key={order._id}
              className={`bg-white rounded-2xl border p-5 shadow-sm flex flex-col justify-between space-y-4 ${
                order.isDirectOffer ? 'border-orange-300 ring-2 ring-orange-100' : 'border-slate-200'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-base font-extrabold text-slate-900">
                        {order.orderCode}
                      </span>
                      <PriorityBadge priority={order.priority} />
                      {order.isDirectOffer && (
                        <span className="px-2 py-0.5 rounded-full bg-orange-500 text-white text-[10px] font-bold uppercase">
                          Priority Offer
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {order.businessId?.companyName || 'Business Dispatch'} •{' '}
                      {order.distanceToPickupKm} km from you
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-extrabold text-emerald-600 tabular-nums">
                      {formatCurrency(order.partnerPayout)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Est. {order.estimatedMinutes} min • {order.distanceKm} km
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 bg-slate-50 p-3.5 rounded-xl border border-slate-100 text-xs">
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-slate-700 block">Pickup</span>
                      <span className="text-slate-600">{order.pickup?.address}</span>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold text-slate-700 block">Drop</span>
                      <span className="text-slate-600">{order.drop?.address}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Package className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="truncate">
                    {order.packageDetails?.description} ({order.packageDetails?.weightKg} kg)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={busyId === order._id}
                  onClick={() => {
                    setRejectTarget(order);
                    setRejectReason('');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl border border-slate-300 hover:bg-rose-50 hover:border-rose-300 hover:text-rose-700 text-slate-700 text-xs font-bold transition-colors disabled:opacity-50"
                >
                  <X className="w-4 h-4" /> Decline
                </button>
                <button
                  type="button"
                  disabled={busyId === order._id}
                  onClick={() => handleAccept(order._id)}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  {busyId === order._id ? 'Claiming...' : 'Accept Order'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Decline Delivery ${rejectTarget?.orderCode || ''}?`}
        subtitle="This offer will be removed from your queue and offered to the next nearest eligible partner."
      >
        <form onSubmit={handleRejectConfirm} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
              Reason (Optional)
            </label>
            <input
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g., Too far, vehicle break, package size"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
            >
              Keep Offer
            </button>
            <button
              type="submit"
              disabled={Boolean(busyId)}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold disabled:opacity-60"
            >
              {busyId ? 'Declining...' : 'Confirm Decline'}
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
