import React, { useState, useEffect } from 'react';
import { Star, CheckCircle2, Award, TrendingUp } from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import StatCard from '../../components/common/StatCard';
import { CardSkeletonGrid } from '../../components/common/LoadingSkeleton';
import { formatDateTime } from '../../utils/format';

export default function PartnerPerformancePage() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/partners/performance')
      .then((res) => setReport(res.data))
      .catch((err) => toast.error(err.response?.data?.message || 'Unable to load performance'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <DashboardLayout
      title="Performance Reports"
      subtitle="Delivery completion metrics, distance covered, and merchant feedback"
    >
      {loading ? (
        <CardSkeletonGrid count={4} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Completion Rate"
              value={`${report?.summary?.completionRate ?? 0}%`}
              subtitle="Delivered vs cancelled"
              icon={CheckCircle2}
              accent="emerald"
            />
            <StatCard
              title="Total Completed"
              value={report?.summary?.delivered ?? 0}
              subtitle={`Out of ${report?.summary?.totalAssigned ?? 0} assigned`}
              icon={Award}
              accent="blue"
            />
            <StatCard
              title="Average Rating"
              value={
                report?.summary?.ratingCount > 0 ? `${report.summary.ratingAverage} / 5` : 'New'
              }
              subtitle={`${report?.summary?.ratingCount || 0} ratings`}
              icon={Star}
              accent="amber"
            />
            <StatCard
              title="Cancelled"
              value={report?.summary?.cancelled ?? 0}
              subtitle="Cancelled orders"
              icon={TrendingUp}
              accent="slate"
            />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">
              30-Day Completed Deliveries
            </h3>
            {!report?.dailyStats?.length ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No completed deliveries recorded in the last 30 days.
              </p>
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={report.dailyStats}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="deliveries"
                      stroke="#2563EB"
                      fill="#DBEAFE"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-4">Recent Business Reviews</h3>
            {!report?.recentReviews?.length ? (
              <p className="text-sm text-slate-500">No reviews submitted yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {report.recentReviews.map((rev) => (
                  <div key={rev._id} className="py-3.5 flex items-start justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {rev.businessId?.companyName || 'Business'} •{' '}
                        <span className="text-xs font-mono text-slate-500">
                          {rev.orderId?.orderCode}
                        </span>
                      </p>
                      <p className="text-sm text-slate-600 mt-1">{rev.comment || 'No comment'}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-bold">
                        {rev.rating} ★
                      </span>
                      <p className="text-[11px] text-slate-400 mt-1">
                        {formatDateTime(rev.createdAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
