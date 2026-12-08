import React, { useState, useEffect } from 'react';
import { Wallet, Calendar, TrendingUp, Info } from 'lucide-react';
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
import { formatCurrency, formatDateTime } from '../../utils/format';

export default function PartnerEarningsPage() {
  const [summary, setSummary] = useState(null);
  const [trend, setTrend] = useState([]);
  const [earnings, setEarnings] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [sumRes, listRes] = await Promise.all([
          api.get('/earnings/summary'),
          api.get('/earnings?limit=30'),
        ]);
        setSummary(sumRes.data.summary);
        setTrend(sumRes.data.trend || []);
        setEarnings(listRes.data.earnings || []);
        setTransactions(listRes.data.transactions || []);
      } catch (err) {
        toast.error(err.response?.data?.message || 'Failed to load earnings ledger');
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <DashboardLayout
      title="Earnings Ledger"
      subtitle="Verified per-delivery payout breakdown and transaction records"
    >
      {loading ? (
        <CardSkeletonGrid count={4} />
      ) : (
        <div className="space-y-6">
          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-start gap-2.5">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <span>
              <strong>Internal Earnings Ledger (Phase 1):</strong> Earnings are idempotently
              recorded once upon verified delivery completion. Automated external bank payouts are
              scheduled outside Phase 1.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <StatCard
              title="Finalized Earnings"
              value={formatCurrency(summary?.finalizedEarnings ?? summary?.totalEarnings)}
              subtitle={`${summary?.completedOrders || 0} completed orders`}
              icon={Wallet}
              accent="blue"
            />
            <StatCard
              title="Estimated (Active)"
              value={formatCurrency(summary?.estimatedActiveEarnings)}
              subtitle={`${summary?.estimatedActiveOrders || 0} in-progress delivery`}
              icon={TrendingUp}
              accent="amber"
            />
            <StatCard
              title="Today (Finalized)"
              value={formatCurrency(summary?.dailyEarnings)}
              subtitle={`${summary?.dailyDeliveries || 0} deliveries today`}
              icon={Calendar}
              accent="emerald"
            />
            <StatCard
              title="This Week"
              value={formatCurrency(summary?.weeklyEarnings)}
              subtitle={`${summary?.weeklyDeliveries || 0} deliveries`}
              icon={TrendingUp}
              accent="indigo"
            />
            <StatCard
              title="This Month"
              value={formatCurrency(summary?.monthlyEarnings)}
              subtitle={`Avg ${formatCurrency(summary?.averagePerOrder)} / order`}
              icon={Wallet}
              accent="orange"
            />
          </div>

          {/* Chart */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              14-Day Net Earnings Trend (INR)
            </h3>
            {trend.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                Complete deliveries to see your earnings trend chart.
              </p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(val) => formatCurrency(val)} />
                    <Bar dataKey="netEarning" name="Net Payout" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Earnings Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Delivery Fee Breakdown</h3>
            </div>
            {earnings.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Wallet}
                  title="No earnings recorded yet"
                  description="Completed deliveries automatically generate single-entry ledger payouts here."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Order</th>
                      <th className="px-5 py-3">Distance</th>
                      <th className="px-5 py-3">Gross Fee</th>
                      <th className="px-5 py-3">Platform Fee</th>
                      <th className="px-5 py-3">Net Earning</th>
                      <th className="px-5 py-3">Recorded At</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {earnings.map((e) => (
                      <tr key={e._id} className="hover:bg-slate-50">
                        <td className="px-5 py-3 font-bold text-slate-900">{e.orderCode}</td>
                        <td className="px-5 py-3 text-xs text-slate-600">{e.distanceKm} km</td>
                        <td className="px-5 py-3 tabular-nums">{formatCurrency(e.deliveryFee)}</td>
                        <td className="px-5 py-3 text-slate-500 tabular-nums">
                          -{formatCurrency(e.platformCommission)}
                        </td>
                        <td className="px-5 py-3 font-extrabold text-emerald-600 tabular-nums">
                          +{formatCurrency(e.netEarning)}
                        </td>
                        <td className="px-5 py-3 text-xs text-slate-500">
                          {formatDateTime(e.earnedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {transactions.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900 mb-3">Ledger Transaction Log</h3>
              <div className="divide-y divide-slate-100">
                {transactions.slice(0, 10).map((tx) => (
                  <div key={tx._id} className="py-3 flex items-center justify-between text-sm">
                    <div>
                      <p className="font-semibold text-slate-800">{tx.description}</p>
                      <p className="text-xs text-slate-400 font-mono">{tx.referenceCode}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-emerald-600 tabular-nums">
                        +{formatCurrency(tx.amount)}
                      </p>
                      <p className="text-[11px] text-slate-400 uppercase">{tx.status}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
