import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Phone,
  Bike,
  Star,
  Clock,
  RefreshCw,
  XCircle,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useNotifications } from '../../context/NotificationContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import DeliveryMap from '../../components/maps/DeliveryMap';
import Modal from '../../components/common/Modal';
import { OrderStatusBadge, PriorityBadge } from '../../components/common/StatusBadge';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function OrderTrackingPage() {
  const { id } = useParams();
  const { socket } = useNotifications();

  const [order, setOrder] = useState(null);
  const [events, setEvents] = useState([]);
  const [review, setReview] = useState(null);
  const [livePartnerCoords, setLivePartnerCoords] = useState(null);
  const [liveTelemetry, setLiveTelemetry] = useState(null);
  const [loading, setLoading] = useState(true);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeForm, setDisputeForm] = useState({ category: 'late_delivery', description: '' });

  const loadOrder = useCallback(async () => {
    try {
      const { data } = await api.get(`/orders/${id}`);
      setOrder(data.order);
      setEvents(data.events || []);
      setReview(data.review || null);
      if (data.order?.assignedPartnerId?.lastKnownLocation?.coordinates?.length === 2) {
        setLivePartnerCoords(data.order.assignedPartnerId.lastKnownLocation.coordinates);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load order details');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    if (!socket || !id) return;
    socket.emit('join_order_room', id);

    const onLocation = (payload) => {
      if (payload.orderId === id && payload.coordinates) {
        setLivePartnerCoords(payload.coordinates);
        setLiveTelemetry(payload);
      }
    };

    const onStatus = (payload) => {
      if (payload.orderId === id) {
        loadOrder();
      }
    };

    socket.on('partner_location_updated', onLocation);
    socket.on('order_status_updated', onStatus);
    socket.on('delivery_accepted', loadOrder);
    socket.on('delivery_completed', onStatus);

    return () => {
      socket.emit('leave_order_room', id);
      socket.off('partner_location_updated', onLocation);
      socket.off('order_status_updated', onStatus);
      socket.off('delivery_accepted', loadOrder);
      socket.off('delivery_completed', onStatus);
    };
  }, [socket, id, loadOrder]);

  const handleCancelOrder = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post(`/orders/${id}/cancel`, { reason: cancelReason });
      toast.success(data.message);
      setCancelOpen(false);
      loadOrder();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to cancel order');
    }
  };

  const handleRematch = async () => {
    try {
      const { data } = await api.post(`/orders/${id}/rematch`);
      toast.success(data.message);
      loadOrder();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Rematch failed');
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post(`/orders/${id}/review`, { rating, comment });
      toast.success(data.message);
      setReviewOpen(false);
      loadOrder();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not submit review');
    }
  };

  const handleDispute = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post(`/orders/${id}/dispute`, disputeForm);
      toast.success(data.message);
      setDisputeOpen(false);
      setDisputeForm({ category: 'late_delivery', description: '' });
      loadOrder();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to log dispute');
    }
  };

  const canCancel =
    order && ['CREATED', 'SEARCHING_FOR_PARTNER', 'ASSIGNED'].includes(order.status);

  return (
    <DashboardLayout
      title={order ? `Tracking ${order.orderCode}` : 'Order Tracking'}
      subtitle="Real-time route map, courier telemetry, and audit trail"
      actions={
        <Link
          to="/business/orders"
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> All Orders
        </Link>
      }
    >
      {loading || !order ? (
        <div className="h-96 bg-white rounded-2xl border border-slate-200 animate-pulse" />
      ) : (
        <div className="grid lg:grid-cols-12 gap-6">
          {/* Left: Live Map & Event History */}
          <div className="lg:col-span-7 space-y-5">
            <DeliveryMap
              pickupCoords={order.pickup?.location?.coordinates}
              pickupLabel={order.pickup?.address}
              dropCoords={order.drop?.location?.coordinates}
              dropLabel={order.drop?.address}
              partnerCoords={
                ['ASSIGNED', 'PICKED_UP', 'IN_TRANSIT'].includes(order.status)
                  ? livePartnerCoords
                  : null
              }
              partnerLabel={order.assignedPartnerId?.userId?.name || 'Delivery Partner'}
              height="400px"
            />

            {liveTelemetry && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900">
                <span className="font-bold">
                  Live Courier Telemetry Active • Remaining: {liveTelemetry.remainingKm} km
                </span>
                <span className="font-semibold">
                  Updated ETA: ~{liveTelemetry.etaMinutes} min
                </span>
              </div>
            )}

            {/* Order Event Audit Timeline */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-4 flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600" /> Order Lifecycle History
              </h3>
              <ol className="relative border-l-2 border-slate-200 ml-2 space-y-4">
                {events.map((ev) => (
                  <li key={ev._id} className="ml-5">
                    <span className="absolute -left-[9px] mt-1 w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-sm" />
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                        {ev.eventType.replace(/_/g, ' ')}
                        {ev.toStatus ? ` → ${ev.toStatus.replace(/_/g, ' ')}` : ''}
                      </p>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {formatDateTime(ev.timestamp)}
                      </span>
                    </div>
                    {ev.note && <p className="text-xs text-slate-600 mt-0.5">{ev.note}</p>}
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* Right: Summary, Partner Card, Actions */}
          <div className="lg:col-span-5 space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-extrabold text-slate-900">{order.orderCode}</h2>
                    <PriorityBadge priority={order.priority} />
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {order.distanceKm} km • Est. {order.estimatedMinutes} min
                  </p>
                </div>
                <OrderStatusBadge status={order.status} />
              </div>

              <div className="space-y-2.5 text-xs bg-slate-50 p-4 rounded-xl border border-slate-100">
                <p>
                  <strong className="text-blue-700">Pickup:</strong> {order.pickup?.address}
                </p>
                <p>
                  <strong className="text-orange-600">Drop:</strong> {order.drop?.address}
                </p>
                <p>
                  <strong>Recipient:</strong> {order.recipient?.name} ({order.recipient?.phone})
                </p>
                <p>
                  <strong>Package:</strong> {order.packageDetails?.description} (
                  {order.packageDetails?.weightKg} kg)
                </p>
                <p className="pt-1 border-t border-slate-200 font-bold text-sm text-slate-900">
                  Delivery Fee: {formatCurrency(order.deliveryFee)}
                </p>
              </div>

              {/* Delivery Confirmation Proof */}
              {order.status === 'DELIVERED' && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                  <p className="font-bold flex items-center gap-1.5 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Delivery Confirmed
                  </p>
                  <p>Received by: {order.deliveryConfirmation?.recipientReceivedBy}</p>
                  {order.deliveryConfirmation?.notes && (
                    <p>Notes: {order.deliveryConfirmation.notes}</p>
                  )}
                  <p className="text-emerald-700">
                    Completed: {formatDateTime(order.timestampsLog?.deliveredAt)}
                  </p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="flex flex-wrap gap-2 pt-2">
                {order.status === 'SEARCHING_FOR_PARTNER' && (
                  <button
                    type="button"
                    onClick={handleRematch}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Retry Partner Match
                  </button>
                )}
                {canCancel && (
                  <button
                    type="button"
                    onClick={() => setCancelOpen(true)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-bold"
                  >
                    <XCircle className="w-3.5 h-3.5" /> Cancel Order
                  </button>
                )}
                {order.status === 'DELIVERED' && !review && (
                  <button
                    type="button"
                    onClick={() => setReviewOpen(true)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold"
                  >
                    <Star className="w-3.5 h-3.5" /> Rate Partner
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDisputeOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 text-slate-600 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold"
                >
                  <AlertTriangle className="w-3.5 h-3.5" /> Dispute
                </button>
              </div>
            </div>

            {/* Assigned Partner Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <h3 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                <Bike className="w-4 h-4 text-orange-500" /> Assigned Delivery Partner
              </h3>
              {order.assignedPartnerId?.userId ? (
                <div className="space-y-2 text-sm">
                  <p className="font-bold text-slate-900">
                    {order.assignedPartnerId.userId.name}
                  </p>
                  <p className="text-xs text-slate-600 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5" /> {order.assignedPartnerId.userId.phone}
                  </p>
                  <p className="text-xs text-slate-500">
                    Vehicle: {order.assignedPartnerId.vehicleType?.toUpperCase()} (
                    {order.assignedPartnerId.vehicleNumber || 'Registered'}) • Rating:{' '}
                    {order.assignedPartnerId.ratingAverage || 'New'} ★
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No partner assigned yet. Nearby verified partners have been notified.
                </p>
              )}
              {review && (
                <div className="mt-4 pt-3 border-t border-slate-100 text-xs">
                  <p className="font-bold text-amber-700">Your Rating: {review.rating} / 5 ★</p>
                  <p className="text-slate-600 mt-0.5">{review.comment}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Cancel Modal */}
      <Modal
        isOpen={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel Delivery Order"
        subtitle="Cancellation is permitted before package pickup."
      >
        <form onSubmit={handleCancelOrder} className="space-y-4">
          <textarea
            required
            rows={3}
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="Reason for cancellation..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
            >
              Keep Order
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold"
            >
              Confirm Cancel
            </button>
          </div>
        </form>
      </Modal>

      {/* Review Modal */}
      <Modal
        isOpen={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Rate Your Delivery Partner"
      >
        <form onSubmit={handleSubmitReview} className="space-y-4">
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className={`px-3 py-2 rounded-xl text-sm font-bold border ${
                  rating >= star
                    ? 'bg-amber-50 border-amber-400 text-amber-700'
                    : 'border-slate-200 text-slate-400'
                }`}
              >
                {star} ★
              </button>
            ))}
          </div>
          <textarea
            rows={3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share feedback on timeliness and package care..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReviewOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
            >
              Submit Rating
            </button>
          </div>
        </form>
      </Modal>

      {/* Dispute Modal */}
      <Modal
        isOpen={disputeOpen}
        onClose={() => setDisputeOpen(false)}
        title="Raise Order Dispute"
        subtitle="Administrators will review the order timeline and respond."
      >
        <form onSubmit={handleDispute} className="space-y-4">
          <select
            value={disputeForm.category}
            onChange={(e) => setDisputeForm((f) => ({ ...f, category: e.target.value }))}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="late_delivery">Late Delivery</option>
            <option value="damaged_package">Damaged Package</option>
            <option value="wrong_drop">Wrong Drop Location</option>
            <option value="fee_discrepancy">Fee Discrepancy</option>
            <option value="partner_conduct">Partner Conduct</option>
            <option value="other">Other</option>
          </select>
          <textarea
            required
            minLength={10}
            rows={3}
            value={disputeForm.description}
            onChange={(e) => setDisputeForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="Describe the issue clearly (at least 10 characters)..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDisputeOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold"
            >
              Submit Dispute
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
