import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Phone,
  Package,
  CheckCircle2,
  FileText,
  Radio,
  AlertTriangle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useNotifications } from '../../context/NotificationContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import DeliveryMap from '../../components/maps/DeliveryMap';
import EmptyState from '../../components/common/EmptyState';
import Modal from '../../components/common/Modal';
import { OrderStatusBadge, PriorityBadge } from '../../components/common/StatusBadge';
import { formatCurrency, NEXT_PARTNER_STATUS } from '../../utils/format';

export default function PartnerActiveDeliveryPage() {
  const [order, setOrder] = useState(null);
  const [partnerCoords, setPartnerCoords] = useState(null);
  const [loading, setLoading] = useState(true);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [liveSharing, setLiveSharing] = useState(false);
  const [deliverModalOpen, setDeliverModalOpen] = useState(false);
  const [recipientReceivedBy, setRecipientReceivedBy] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [disputeModalOpen, setDisputeModalOpen] = useState(false);
  const [disputeForm, setDisputeForm] = useState({ category: 'other', description: '' });
  const [gpsError, setGpsError] = useState('');

  const watchIdRef = useRef(null);
  const { socket } = useNotifications();

  const loadActiveOrder = useCallback(async () => {
    try {
      const profileRes = await api.get('/partners/profile');
      const partner = profileRes.data.partner;
      if (partner?.lastKnownLocation?.coordinates?.length === 2) {
        setPartnerCoords(partner.lastKnownLocation.coordinates);
      }

      const activeId = partner?.currentOrderId?._id || partner?.currentOrderId;
      if (activeId) {
        const orderRes = await api.get(`/orders/${activeId}`);
        setOrder(orderRes.data.order);
        setRecipientReceivedBy(orderRes.data.order?.recipient?.name || '');
      } else {
        setOrder(null);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load active delivery');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadActiveOrder();
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, [loadActiveOrder]);

  const sendLocationUpdate = useCallback(
    async (lng, lat, speedKmh = 20) => {
      setPartnerCoords([lng, lat]);
      if (socket?.connected) {
        socket.emit('partner:location_update', { longitude: lng, latitude: lat, speedKmh });
      } else {
        await api.patch('/partners/location', { longitude: lng, latitude: lat, speedKmh });
      }
    },
    [socket]
  );

  const toggleLiveSharing = () => {
    setGpsError('');
    if (liveSharing) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setLiveSharing(false);
      toast('Live GPS tracking paused');
      return;
    }

    if (!navigator.geolocation) {
      const msg = 'Browser geolocation is not supported on this device.';
      setGpsError(msg);
      toast.error(msg);
      return;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError('');
        setLiveSharing(true);
        sendLocationUpdate(
          pos.coords.longitude,
          pos.coords.latitude,
          Math.round((pos.coords.speed || 0) * 3.6)
        );
      },
      (err) => {
        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
        setLiveSharing(false);
        const msg =
          err.code === 1
            ? 'Location permission denied. Live GPS tracking remains inactive.'
            : 'Unable to acquire a real GPS signal right now.';
        setGpsError(msg);
        toast.error(msg);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 }
    );
    toast('Requesting device GPS permission...');
  };

  const handleAdvanceStatus = async (nextStatus, extra = {}) => {
    if (!order) return;
    setUpdatingStatus(true);
    try {
      const { data } = await api.patch(`/orders/${order._id}/status`, {
        status: nextStatus,
        ...extra,
      });
      toast.success(data.message);
      setDeliverModalOpen(false);
      if (nextStatus === 'DELIVERED') {
        if (watchIdRef.current !== null && navigator.geolocation) {
          navigator.geolocation.clearWatch(watchIdRef.current);
          watchIdRef.current = null;
        }
        setLiveSharing(false);
      }
      await loadActiveOrder();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Status update failed');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleRaiseDispute = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post(`/orders/${order._id}/dispute`, disputeForm);
      toast.success(data.message);
      setDisputeModalOpen(false);
      setDisputeForm({ category: 'other', description: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not log dispute');
    }
  };

  const nextStep = order ? NEXT_PARTNER_STATUS[order.status] : null;

  return (
    <DashboardLayout
      title="Active Delivery Workspace"
      subtitle="Live route navigation, GPS telemetry, and delivery status controls"
    >
      {loading ? (
        <div className="h-72 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : !order ? (
        <EmptyState
          icon={MapPin}
          title="No active delivery assigned"
          description="Accept an available nearby delivery request to start navigation and live tracking."
          action={
            <Link
              to="/partner/requests"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
            >
              Browse Available Requests
            </Link>
          }
        />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Map & Live GPS Panel */}
          <div className="lg:col-span-7 space-y-4">
            <DeliveryMap
              pickupCoords={order.pickup?.location?.coordinates}
              pickupLabel={order.pickup?.address}
              dropCoords={order.drop?.location?.coordinates}
              dropLabel={order.drop?.address}
              partnerCoords={partnerCoords}
              partnerLabel="Your Live Position"
              height="400px"
            />

            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Radio
                  className={`w-5 h-5 ${
                    liveSharing ? 'text-emerald-500 animate-pulse' : 'text-slate-400'
                  }`}
                />
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {liveSharing ? 'Broadcasting Real Device GPS' : 'Live GPS Tracking Inactive'}
                  </p>
                  <p className="text-xs text-slate-500">
                    {gpsError ||
                      'Requires explicit browser location permission; stops automatically on delivery completion.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleLiveSharing}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                    liveSharing
                      ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {liveSharing ? 'Stop GPS' : 'Enable Live GPS'}
                </button>
              </div>
            </div>
          </div>

          {/* Order Details & Status Controls */}
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-extrabold text-slate-900">{order.orderCode}</h2>
                    <PriorityBadge priority={order.priority} />
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {order.businessId?.companyName} • {order.distanceKm} km • Est.{' '}
                    {order.estimatedMinutes} min
                  </p>
                </div>
                <OrderStatusBadge status={order.status} />
              </div>

              {/* Action CTA */}
              {nextStep && (
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => {
                    if (nextStep.next === 'DELIVERED') setDeliverModalOpen(true);
                    else handleAdvanceStatus(nextStep.next);
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm shadow-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {updatingStatus ? 'Updating Status...' : nextStep.label}
                </button>
              )}

              <div className="space-y-3 text-sm">
                <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-100">
                  <p className="text-[11px] font-bold uppercase text-blue-700">Pickup Details</p>
                  <p className="text-slate-800 font-medium mt-0.5">{order.pickup?.address}</p>
                  <p className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" />
                    {order.pickup?.contactName} ({order.pickup?.contactPhone})
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-orange-50/60 border border-orange-100">
                  <p className="text-[11px] font-bold uppercase text-orange-700">
                    Drop &amp; Recipient Details
                  </p>
                  <p className="text-slate-800 font-medium mt-0.5">{order.drop?.address}</p>
                  <p className="text-xs text-slate-600 mt-1 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" />
                    {order.recipient?.name} ({order.recipient?.phone})
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                  <p className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-slate-500" />
                    {order.packageDetails?.description} ({order.packageDetails?.weightKg} kg)
                  </p>
                  {order.deliveryInstructions && (
                    <p className="text-xs text-slate-600 flex items-start gap-1.5">
                      <FileText className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                      {order.deliveryInstructions}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <div>
                  <p className="text-xs text-slate-500">Your Net Payout</p>
                  <p className="text-xl font-extrabold text-emerald-600 tabular-nums">
                    {formatCurrency(order.partnerPayout)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDisputeModalOpen(true)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600"
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> Report Issue
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delivery Confirmation Modal */}
      <Modal
        isOpen={deliverModalOpen}
        onClose={() => setDeliverModalOpen(false)}
        title="Confirm Delivery Completion"
        subtitle="Record recipient handoff details to complete the order and credit your earnings ledger."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAdvanceStatus('DELIVERED', { recipientReceivedBy, deliveryNotes });
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
              Received By *
            </label>
            <input
              required
              value={recipientReceivedBy}
              onChange={(e) => setRecipientReceivedBy(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
              Delivery Notes
            </label>
            <textarea
              rows={3}
              value={deliveryNotes}
              onChange={(e) => setDeliveryNotes(e.target.value)}
              placeholder="e.g., Handed over at reception desk in sealed condition."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setDeliverModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={updatingStatus}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-60"
            >
              {updatingStatus ? 'Completing...' : 'Confirm Delivered'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Dispute Modal */}
      <Modal
        isOpen={disputeModalOpen}
        onClose={() => setDisputeModalOpen(false)}
        title="Report Delivery Issue"
        subtitle="Log an incident for platform administrator investigation."
      >
        <form onSubmit={handleRaiseDispute} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
              Issue Category
            </label>
            <select
              value={disputeForm.category}
              onChange={(e) => setDisputeForm((f) => ({ ...f, category: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
            >
              <option value="damaged_package">Damaged Package</option>
              <option value="wrong_drop">Address / Recipient Issue</option>
              <option value="fee_discrepancy">Fee Discrepancy</option>
              <option value="other">Other Incident</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
              Details *
            </label>
            <textarea
              required
              minLength={10}
              rows={3}
              value={disputeForm.description}
              onChange={(e) => setDisputeForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDisputeModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold"
            >
              Submit Report
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
