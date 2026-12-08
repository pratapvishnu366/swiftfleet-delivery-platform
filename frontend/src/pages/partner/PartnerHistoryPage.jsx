import React, { useState, useEffect, useCallback } from 'react';
import { ClipboardList, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import EmptyState from '../../components/common/EmptyState';
import { TableSkeleton } from '../../components/common/LoadingSkeleton';
import { OrderStatusBadge } from '../../components/common/StatusBadge';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function PartnerHistoryPage() {
  const [orders, setOrders] = useState([]);
  const [status, setStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '30' });
      if (status !== 'ALL') params.set('status', status);
      if (search.trim()) params.set('search', search.trim());
      const { data } = await api.get(`/orders?${params.toString()}`);
      setOrders(data.orders || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load history');
    } finally {
      setLoading(false);
    }
  }, [status, search]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  return (
    <DashboardLayout
      title="Delivery History"
      subtitle="Complete log of your assigned, completed, and past deliveries"
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search order code, recipient, or address..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            <option value="DELIVERED">Delivered</option>
            <option value="IN_TRANSIT">In Transit</option>
            <option value="PICKED_UP">Picked Up</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : orders.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title="No matching deliveries found"
            description="Completed and assigned deliveries will appear in this log."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Order</th>
                    <th className="px-5 py-3.5">Route</th>
                    <th className="px-5 py-3.5">Distance</th>
                    <th className="px-5 py-3.5">Payout</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((order) => (
                    <tr key={order._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-slate-900">{order.orderCode}</p>
                        <p className="text-xs text-slate-500">{order.businessId?.companyName}</p>
                      </td>
                      <td className="px-5 py-3.5 max-w-xs">
                        <p className="text-xs text-slate-800 truncate">From: {order.pickup?.address}</p>
                        <p className="text-xs text-slate-500 truncate">To: {order.drop?.address}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs font-semibold text-slate-700 tabular-nums">
                        {order.distanceKm} km
                      </td>
                      <td className="px-5 py-3.5 font-bold text-emerald-600 tabular-nums">
                        {formatCurrency(order.partnerPayout)}
                      </td>
                      <td className="px-5 py-3.5">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-500 whitespace-nowrap">
                        {formatDateTime(order.timestampsLog?.deliveredAt || order.createdAt)}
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
