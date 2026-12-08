import React, { useState, useEffect, useCallback } from 'react';
import { Search, Building2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import EmptyState from '../../components/common/EmptyState';
import { TableSkeleton } from '../../components/common/LoadingSkeleton';

export default function AdminBusinessesPage() {
  const [businesses, setBusinesses] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '40' });
      if (search.trim()) params.set('search', search.trim());
      const { data } = await api.get(`/admin/businesses?${params.toString()}`);
      setBusinesses(data.businesses || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load businesses');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    load();
  }, [load]);

  const toggleStatus = async (userObj) => {
    const nextStatus = userObj.status === 'active' ? 'suspended' : 'active';
    try {
      const { data } = await api.patch(`/admin/users/${userObj._id}/status`, {
        status: nextStatus,
        reason: `Business account ${nextStatus} by administrator`,
      });
      toast.success(data.message);
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Status update failed');
    }
  };

  return (
    <DashboardLayout
      title="Registered Businesses"
      subtitle="Inspect business profiles, dispatch volume, and account standing"
    >
      <div className="space-y-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company name, contact person, or city..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
          />
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : businesses.length === 0 ? (
          <EmptyState icon={Building2} title="No businesses found" />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Company</th>
                    <th className="px-5 py-3.5">Contact</th>
                    <th className="px-5 py-3.5">Location</th>
                    <th className="px-5 py-3.5">Orders</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {businesses.map((b) => (
                    <tr key={b._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-bold text-slate-900">{b.companyName}</p>
                        <p className="text-xs text-slate-400 uppercase">{b.businessCategory}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-semibold text-slate-800">{b.contactPerson}</p>
                        <p className="text-slate-500">{b.userId?.email}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs text-slate-600 max-w-xs truncate">
                        {b.address}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-semibold text-slate-700">
                        {b.totalOrders} total ({b.completedOrders} completed)
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                            b.userId?.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {b.userId?.status || 'active'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {b.userId && (
                          <button
                            type="button"
                            onClick={() => toggleStatus(b.userId)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                          >
                            {b.userId.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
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
