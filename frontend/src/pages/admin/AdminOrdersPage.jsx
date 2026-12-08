import React, { useState, useEffect, useCallback } from 'react';
import { Search, Package, Eye, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import Modal from '../../components/common/Modal';
import DeliveryMap from '../../components/maps/DeliveryMap';
import EmptyState from '../../components/common/EmptyState';
import { TableSkeleton } from '../../components/common/LoadingSkeleton';
import { OrderStatusBadge, PriorityBadge } from '../../components/common/StatusBadge';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [inspectData, setInspectData] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '40' });
      if (status !== 'ALL') params.set('status', status);
      if (search.trim()) params.set('search', search.trim());
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const { data } = await api.get(`/admin/orders?${params.toString()}`);
      setOrders(data.orders || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load orders');
    } finally {
      setLoading(false);
    }
  }, [status, search, fromDate, toDate]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleInspect = async (orderId) => {
    try {
      const { data } = await api.get(`/orders/${orderId}`);
      setInspectData(data);
      setCancelReason('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to inspect order');
    }
  };

  const handleAdminCancel = async (orderId) => {
    if (!cancelReason.trim() || cancelReason.trim().length < 5) {
      toast.error('Enter an administrative cancellation reason (at least 5 characters).');
      return;
    }
    setCancelling(true);
    try {
      const { data } = await api.post(`/orders/${orderId}/cancel`, {
        reason: cancelReason.trim(),
      });
      toast.success(data.message);
      setInspectData(null);
      setCancelReason('');
      loadOrders();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cancellation failed');
    } finally {
      setCancelling(false);
    }
  };

  return (
    <DashboardLayout
      title="Platform Order Monitor"
      subtitle="Inspect every order, assigned partner, live map route, and event log"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
          <div className="relative lg:col-span-5">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order code, recipient, or address..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="lg:col-span-3 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active Deliveries</option>
            <option value="SEARCHING_FOR_PARTNER">Searching Partner</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="PICKED_UP">Picked Up</option>
            <option value="IN_TRANSIT">In Transit</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
          <input
            type="date"
            aria-label="Filter from date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="lg:col-span-2 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700"
          />
          <input
            type="date"
            aria-label="Filter to date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="lg:col-span-2 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-700"
          />
        </div>

        {loading ? (
          <TableSkeleton rows={6} />
        ) : orders.length === 0 ? (
          <EmptyState icon={Package} title="No orders match this filter" />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Order</th>
                    <th className="px-5 py-3.5">Business</th>
                    <th className="px-5 py-3.5">Assigned Partner</th>
                    <th className="px-5 py-3.5">Fee</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((order) => (
                    <tr key={order._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{order.orderCode}</span>
                          <PriorityBadge priority={order.priority} />
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {formatDateTime(order.createdAt)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-semibold text-slate-800">
                        {order.businessId?.companyName || '—'}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-700">
                        {order.assignedPartnerId?.userId?.name || (
                          <span className="text-slate-400">Unassigned</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-bold tabular-nums">
                        {formatCurrency(order.deliveryFee)}
                      </td>
                      <td className="px-5 py-3.5">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleInspect(order._id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 text-xs font-semibold transition-colors"
                        >
                          <Eye className="w-3.5 h-3.5" /> Inspect
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <Modal
        isOpen={Boolean(inspectData)}
        onClose={() => setInspectData(null)}
        title={`Order Audit: ${inspectData?.order?.orderCode || ''}`}
        subtitle={`${inspectData?.order?.businessId?.companyName || ''} • ${
          inspectData?.order?.distanceKm || 0
        } km`}
        size="lg"
      >
        {inspectData?.order && (
          <div className="space-y-5">
            <DeliveryMap
              pickupCoords={inspectData.order.pickup?.location?.coordinates}
              pickupLabel={inspectData.order.pickup?.address}
              dropCoords={inspectData.order.drop?.location?.coordinates}
              dropLabel={inspectData.order.drop?.address}
              partnerCoords={inspectData.order.assignedPartnerId?.lastKnownLocation?.coordinates}
              partnerLabel={inspectData.order.assignedPartnerId?.userId?.name || 'Partner'}
              height="260px"
            />
            <div className="grid sm:grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
              <p>
                <strong>Status:</strong> {inspectData.order.status}
              </p>
              <p>
                <strong>Delivery Fee:</strong> {formatCurrency(inspectData.order.deliveryFee)} (
                Partner: {formatCurrency(inspectData.order.partnerPayout)})
              </p>
              <p>
                <strong>Pickup:</strong> {inspectData.order.pickup?.address}
              </p>
              <p>
                <strong>Drop:</strong> {inspectData.order.drop?.address}
              </p>
            </div>
            <div>
              <h4 className="text-xs font-bold uppercase text-slate-500 mb-2">Event Timeline</h4>
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {(inspectData.events || []).map((ev) => (
                  <div
                    key={ev._id}
                    className="p-2.5 rounded-xl bg-white border border-slate-200 text-xs flex justify-between gap-2"
                  >
                    <div>
                      <span className="font-bold text-slate-800">{ev.eventType}</span>
                      <p className="text-slate-600">{ev.note}</p>
                    </div>
                    <span className="text-slate-400 shrink-0">{formatDateTime(ev.timestamp)}</span>
                  </div>
                ))}
              </div>
            </div>
            {!['DELIVERED', 'CANCELLED'].includes(inspectData.order.status) && (
              <div className="pt-4 border-t border-slate-200 space-y-2.5">
                <h4 className="text-xs font-bold uppercase text-rose-700">
                  Administrative Cancellation (Audited)
                </h4>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Enter administrative reason to cancel this order..."
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                  <button
                    type="button"
                    disabled={cancelling}
                    onClick={() => handleAdminCancel(inspectData.order._id)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    {cancelling ? 'Cancelling...' : 'Cancel Order'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
