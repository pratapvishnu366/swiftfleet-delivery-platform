import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Package, Search, PlusCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import EmptyState from '../../components/common/EmptyState';
import { TableSkeleton } from '../../components/common/LoadingSkeleton';
import { OrderStatusBadge, PriorityBadge } from '../../components/common/StatusBadge';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function BusinessOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '30' });
      if (status !== 'ALL') params.set('status', status);
      if (search.trim()) params.set('search', search.trim());
      const { data } = await api.get(`/business/orders?${params.toString()}`);
      setOrders(data.orders || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load orders');
    } finally {
      setLoading(false);
    }
  }, [status, search]);

  useEffect(() => {
    loadOrders();
    const onRefresh = () => loadOrders();
    window.addEventListener('sf:data-refresh', onRefresh);
    return () => window.removeEventListener('sf:data-refresh', onRefresh);
  }, [loadOrders]);

  return (
    <DashboardLayout
      title="Orders & Live Tracking"
      subtitle="Monitor active shipments, partner assignments, and delivery history"
      actions={
        <Link
          to="/business/create-order"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
        >
          <PlusCircle className="w-4 h-4" /> Create Order
        </Link>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order ID, recipient name, pickup or drop address..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700"
          >
            <option value="ALL">All Orders</option>
            <option value="ACTIVE">Active Only</option>
            <option value="SEARCHING_FOR_PARTNER">Searching Partner</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="PICKED_UP">Picked Up</option>
            <option value="IN_TRANSIT">In Transit</option>
            <option value="DELIVERED">Delivered</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={6} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={Package}
            title="No orders match this filter"
            description="Create a new delivery dispatch or adjust your search filter."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Order ID</th>
                    <th className="px-5 py-3.5">Recipient &amp; Route</th>
                    <th className="px-5 py-3.5">Assigned Partner</th>
                    <th className="px-5 py-3.5">Fee</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Details</th>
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
                      <td className="px-5 py-3.5 max-w-xs">
                        <p className="font-semibold text-slate-800 text-xs">
                          {order.recipient?.name} ({order.recipient?.phone})
                        </p>
                        <p className="text-xs text-slate-500 truncate">{order.drop?.address}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        {order.assignedPartnerId?.userId ? (
                          <div>
                            <p className="font-semibold text-slate-800">
                              {order.assignedPartnerId.userId.name}
                            </p>
                            <p className="text-slate-400">
                              {order.assignedPartnerId.vehicleType?.toUpperCase()} •{' '}
                              {order.assignedPartnerId.vehicleNumber}
                            </p>
                          </div>
                        ) : (
                          <span className="text-amber-600 font-medium">Awaiting acceptance</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 font-bold text-slate-900 tabular-nums">
                        {formatCurrency(order.deliveryFee)}
                      </td>
                      <td className="px-5 py-3.5">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Link
                          to={`/business/orders/${order._id}`}
                          className="inline-flex items-center px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white text-xs font-bold transition-colors"
                        >
                          Live Track
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
