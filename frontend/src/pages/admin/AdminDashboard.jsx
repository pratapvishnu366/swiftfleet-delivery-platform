import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  Bike,
  ShieldCheck,
  Clock,
  Building2,
  Package,
  Truck,
  CheckCircle2,
  XCircle,
  TrendingUp,
  AlertTriangle,
  History,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import StatCard from '../../components/common/StatCard';
import { CardSkeletonGrid } from '../../components/common/LoadingSkeleton';
import { OrderStatusBadge } from '../../components/common/StatusBadge';
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function AdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/admin/dashboard');
      setData(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load admin dashboard');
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

  const s = data?.stats;

  return (
    <DashboardLayout
      title="Administrator Control Center"
      subtitle="Platform-wide fleet verification, live order operations, and governance"
    >
      {loading ? (
        <CardSkeletonGrid count={8} />
      ) : (
        <div className="space-y-6">
          {/* Attention Banners */}
          {(s?.pendingVerification > 0 || s?.openDisputes > 0) && (
            <div className="grid sm:grid-cols-2 gap-4">
              {s.pendingVerification > 0 && (
                <Link
                  to="/admin/partners"
                  className="p-4 rounded-2xl bg-amber-50 border border-amber-200 hover:border-amber-300 flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-amber-600" />
                    <div>
                      <p className="text-sm font-bold text-amber-950">
                        {s.pendingVerification} Partner KYC Pending Review
                      </p>
                      <p className="text-xs text-amber-800">
                        Inspect uploaded identity documents and approve eligible riders
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-amber-700 whitespace-nowrap shrink-0 ml-3">Review →</span>
                </Link>
              )}
              {s.openDisputes > 0 && (
                <Link
                  to="/admin/disputes"
                  className="p-4 rounded-2xl bg-rose-50 border border-rose-200 hover:border-rose-300 flex items-center justify-between transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <AlertTriangle className="w-5 h-5 text-rose-600" />
                    <div>
                      <p className="text-sm font-bold text-rose-950">
                        {s.openDisputes} Open Order Dispute(s)
                      </p>
                      <p className="text-xs text-rose-800">
                        Requires administrator investigation and resolution
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-rose-700 whitespace-nowrap shrink-0 ml-3">Resolve →</span>
                </Link>
              )}
            </div>
          )}

          {/* 10 Platform KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <StatCard
              title="Total Users"
              value={s?.totalUsers ?? 0}
              subtitle={
                s?.usersByRole
                  ? `${s.usersByRole.partner}P • ${s.usersByRole.business}B • ${s.usersByRole.admin}A`
                  : undefined
              }
              icon={Users}
              accent="blue"
            />
            <StatCard
              title="Total Partners"
              value={s?.totalPartners ?? 0}
              subtitle={`${s?.onlinePartners ?? 0} online now`}
              icon={Bike}
              accent="orange"
            />
            <StatCard
              title="Verified Partners"
              value={s?.verifiedPartners ?? 0}
              icon={ShieldCheck}
              accent="emerald"
            />
            <StatCard
              title="Pending KYC"
              value={s?.pendingVerification ?? 0}
              icon={Clock}
              accent="amber"
            />
            <StatCard
              title="Businesses"
              value={s?.registeredBusinesses ?? 0}
              icon={Building2}
              accent="indigo"
            />
            <StatCard
              title="Total Orders"
              value={s?.totalOrders ?? 0}
              subtitle={`Gross ${formatCurrency(s?.totalGrossFees)}`}
              icon={Package}
              accent="blue"
            />
            <StatCard title="Active Orders" value={s?.activeOrders ?? 0} icon={Truck} accent="orange" />
            <StatCard
              title="Completed"
              value={s?.completedDeliveries ?? 0}
              icon={CheckCircle2}
              accent="emerald"
            />
            <StatCard title="Cancelled" value={s?.cancelledOrders ?? 0} icon={XCircle} accent="rose" />
            <StatCard
              title="Completion Rate"
              value={`${s?.deliveryCompletionRate ?? 0}%`}
              subtitle={`Commission ${formatCurrency(s?.totalCommission)}`}
              icon={TrendingUp}
              accent="emerald"
            />
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Recent Orders */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">Recent Platform Orders</h3>
                <Link
                  to="/admin/orders"
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  View all →
                </Link>
              </div>
              <div className="divide-y divide-slate-100">
                {(data?.recentOrders || []).map((order) => (
                  <div
                    key={order._id}
                    className="px-6 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900">{order.orderCode}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {order.businessId?.companyName} •{' '}
                        {order.assignedPartnerId?.userId?.name || 'Unassigned'}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs font-bold text-slate-800 tabular-nums">
                        {formatCurrency(order.deliveryFee)}
                      </span>
                      <OrderStatusBadge status={order.status} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Admin Audit Log */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-100 flex items-center gap-2">
                <History className="w-4 h-4 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900">Administrative Audit Trail</h3>
              </div>
              <div className="divide-y divide-slate-100">
                {!data?.recentAuditLogs?.length ? (
                  <p className="p-6 text-xs text-slate-500">No administrative actions recorded yet.</p>
                ) : (
                  data.recentAuditLogs.map((log) => (
                    <div key={log._id} className="px-6 py-3 text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-800">
                          {log.action.replace(/_/g, ' ')}
                        </span>
                        <span className="text-slate-400">{formatDateTime(log.createdAt)}</span>
                      </div>
                      <p className="text-slate-600">
                        By {log.adminUserId?.name || 'Admin'}
                        {log.reason ? ` — ${log.reason}` : ''}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
