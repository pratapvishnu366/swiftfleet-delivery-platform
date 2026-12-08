import React, { useState, useEffect } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { TrendingUp, Wallet, Award, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import StatCard from '../../components/common/StatCard';
import { CardSkeletonGrid } from '../../components/common/LoadingSkeleton';
import { formatCurrency } from '../../utils/format';

const PIE_COLORS = ['#10B981', '#2563EB', '#F97316', '#6366F1', '#F59E0B', '#EF4444', '#64748B'];

export default function AdminAnalyticsPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/admin/analytics')
      .then((res) => setAnalytics(res.data))
      .catch((err) => toast.error(err.response?.data?.message || 'Unable to load analytics'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout
      title="Operations Analytics & Earnings Reports"
      subtitle="Live MongoDB aggregations across daily volume, completion rate, and fleet performance"
    >
      {loading ? (
        <CardSkeletonGrid count={4} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Completion Rate"
              value={`${analytics?.completionRate ?? 0}%`}
              subtitle="Delivered vs cancelled"
              icon={CheckCircle2}
              accent="emerald"
            />
            <StatCard
              title="Gross Delivery Fees"
              value={formatCurrency(analytics?.earningsReport?.grossDeliveryFees)}
              subtitle={`${analytics?.earningsReport?.recordedOrders || 0} completed orders`}
              icon={Wallet}
              accent="blue"
            />
            <StatCard
              title="Partner Payouts"
              value={formatCurrency(analytics?.earningsReport?.partnerPayouts)}
              subtitle="Recorded partner ledger"
              icon={Award}
              accent="orange"
            />
            <StatCard
              title="Platform Commission"
              value={formatCurrency(analytics?.earningsReport?.platformCommission)}
              subtitle="Service margin"
              icon={TrendingUp}
              accent="indigo"
            />
          </div>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* Daily Orders Bar Chart */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-4">
                Daily Order Volume (Last 14 Days)
              </h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics?.dailyOrders || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="total" name="Total Orders" fill="#2563EB" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="delivered" name="Delivered" fill="#10B981" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="cancelled" name="Cancelled" fill="#F43F5E" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Order Status Distribution Pie Chart */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-4">
                Order Status Distribution
              </h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics?.statusDistribution || []}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      outerRadius={90}
                      label
                    >
                      {(analytics?.statusDistribution || []).map((entry, idx) => (
                        <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Monthly Orders Area Chart */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              Monthly Gross Order Value (INR)
            </h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics?.monthlyOrders || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v) => formatCurrency(v)} />
                  <Area
                    type="monotone"
                    dataKey="grossValue"
                    name="Gross Value"
                    stroke="#F97316"
                    fill="#FFEDD5"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Partner Performance Leaderboard */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Top Partner Performance</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Partner</th>
                    <th className="px-5 py-3">Vehicle</th>
                    <th className="px-5 py-3">Completed</th>
                    <th className="px-5 py-3">Avg Rating</th>
                    <th className="px-5 py-3">Ledger Earnings</th>
                    <th className="px-5 py-3">Shift</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(analytics?.partnerPerformance || []).map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-5 py-3 font-bold text-slate-900">{p.name}</td>
                      <td className="px-5 py-3 text-xs uppercase text-slate-600">{p.vehicleType}</td>
                      <td className="px-5 py-3 font-semibold tabular-nums">
                        {p.completedDeliveries}
                      </td>
                      <td className="px-5 py-3 text-amber-600 font-bold">
                        {p.ratingAverage ? `${p.ratingAverage} ★` : 'New'}
                      </td>
                      <td className="px-5 py-3 font-bold text-emerald-600 tabular-nums">
                        {formatCurrency(p.totalEarnings)}
                      </td>
                      <td className="px-5 py-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                            p.isOnline
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {p.isOnline ? 'Online' : 'Offline'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
