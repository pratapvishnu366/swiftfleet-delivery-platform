import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Truck,
  CheckCircle2,
  Clock,
  XCircle,
  Timer,
  PlusCircle,
  ArrowRight,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import StatCard from '../../components/common/StatCard';
import EmptyState from '../../components/common/EmptyState';
import { CardSkeletonGrid } from '../../components/common/LoadingSkeleton';
import { OrderStatusBadge, PriorityBadge } from '../../components/common/StatusBadge';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function BusinessDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/business/dashboard');
      setData(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load business dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const onRefresh = () => load();
    window.addEventListener('sf:data-refresh', onRefresh);
    return () => window.removeEventListener('sf:data-refresh', onRefresh);
  }, [load]);

  const stats = data?.stats;
  const business = data?.business;

  return (
    <DashboardLayout
      title={business?.companyName || 'Business Dispatch Dashboard'}
      subtitle="Create hyperlocal deliveries, match nearby verified partners, and track live"
      actions={
        <Link
          to="/business/create-order"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-sm transition-colors"
        >
          <PlusCircle className="w-4 h-4" />
          New Delivery
        </Link>
      }
    >
      {loading ? (
        <CardSkeletonGrid count={6} />
      ) : (
        <div className="space-y-6">
          {/* 6 Required Business KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <StatCard
              title="Total Orders"
              value={stats?.totalOrders ?? 0}
              subtitle={`Total spend ${formatCurrency(stats?.totalSpend)}`}
              icon={Package}
              accent="blue"
            />
            <StatCard
              title="Active Orders"
              value={stats?.activeOrders ?? 0}
              subtitle="Assigned, picked up, or in transit"
              icon={Truck}
              accent="orange"
            />
            <StatCard
              title="Completed Orders"
              value={stats?.completedOrders ?? 0}
              subtitle="Verified deliveries"
              icon={CheckCircle2}
              accent="emerald"
            />
            <StatCard
              title="Pending Assignments"
              value={stats?.pendingAssignments ?? 0}
              subtitle="Matching nearby partners"
              icon={Clock}
              accent="amber"
            />
            <StatCard
              title="Cancelled Orders"
              value={stats?.cancelledOrders ?? 0}
              subtitle="Pre-pickup or admin cancels"
              icon={XCircle}
              accent="rose"
            />
            <StatCard
              title="Avg. Delivery Time"
              value={stats?.averageDeliveryMinutes ? `${stats.averageDeliveryMinutes} min` : '—'}
              subtitle="Order creation to drop-off"
              icon={Timer}
              accent="indigo"
            />
          </div>

          {/* 14-day Trend Chart */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              Recent Dispatch Volume (Last 14 Days)
            </h3>
            {!data?.dailyTrend?.length ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                Dispatch your first delivery order to view volume analytics.
              </p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dailyTrend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="orders" name="Created" fill="#2563EB" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="delivered" name="Delivered" fill="#10B981" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Recent Orders */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Recent Delivery Orders</h3>
              <Link
                to="/business/orders"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                View all orders <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            {!data?.recentOrders?.length ? (
              <div className="p-6">
                <EmptyState
                  title="No delivery orders created yet"
                  description="Create your first delivery request to match with nearby verified partners."
                  action={
                    <Link
                      to="/business/create-order"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
                    >
                      <PlusCircle className="w-4 h-4" /> Create Delivery Order
                    </Link>
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Order</th>
                      <th className="px-5 py-3">Recipient &amp; Drop</th>
                      <th className="px-5 py-3">Partner</th>
                      <th className="px-5 py-3">Fee</th>
                      <th className="px-5 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.recentOrders.map((order) => (
                      <tr key={order._id} className="hover:bg-slate-50/80">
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
                            {order.recipient?.name}
                          </p>
                          <p className="text-xs text-slate-500 truncate">{order.drop?.address}</p>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-slate-700">
                          {order.assignedPartnerId?.userId?.name || (
                            <span className="text-slate-400">Matching...</span>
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
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-blue-600 hover:text-white text-slate-700 text-xs font-semibold transition-colors"
                          >
                            Track
                          </Link>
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
    </DashboardLayout>
  );
}
