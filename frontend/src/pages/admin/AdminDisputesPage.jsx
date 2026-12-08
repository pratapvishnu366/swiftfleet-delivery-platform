import React, { useState, useEffect, useCallback } from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import Modal from '../../components/common/Modal';
import EmptyState from '../../components/common/EmptyState';
import { TableSkeleton } from '../../components/common/LoadingSkeleton';
import { formatDateTime } from '../../utils/format';

export default function AdminDisputesPage() {
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState('resolved');
  const [resolutionNotes, setResolutionNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/admin/disputes');
      setDisputes(data.disputes || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load disputes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleResolve = async (e) => {
    e.preventDefault();
    if (!selected) return;
    try {
      const { data } = await api.patch(`/admin/disputes/${selected._id}`, {
        status,
        resolutionNotes,
      });
      toast.success(data.message);
      setSelected(null);
      setResolutionNotes('');
      load();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to update dispute');
    }
  };

  return (
    <DashboardLayout
      title="Dispute Resolution Center"
      subtitle="Review order disputes raised by businesses or delivery partners"
    >
      {loading ? (
        <TableSkeleton rows={4} />
      ) : disputes.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No disputes logged"
          description="All orders are currently dispute-free."
        />
      ) : (
        <div className="space-y-4">
          {disputes.map((d) => (
            <div
              key={d._id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <AlertTriangle className="w-4 h-4 text-orange-500" />
                  <span className="font-bold text-slate-900 text-sm">{d.disputeCode}</span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[11px] font-bold uppercase">
                    {d.category.replace(/_/g, ' ')}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                      d.status === 'resolved'
                        ? 'bg-emerald-50 text-emerald-700'
                        : d.status === 'dismissed'
                        ? 'bg-slate-100 text-slate-600'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {d.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  Order: <strong>{d.orderId?.orderCode}</strong> • Raised by{' '}
                  {d.raisedByUserId?.name} ({d.raisedByRole}) • {formatDateTime(d.createdAt)}
                </p>
                <p className="text-sm text-slate-700">{d.description}</p>
                {d.resolutionNotes && (
                  <p className="text-xs text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg inline-block">
                    Resolution: {d.resolutionNotes}
                  </p>
                )}
              </div>

              {['open', 'investigating'].includes(d.status) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelected(d);
                    setStatus('resolved');
                    setResolutionNotes(d.resolutionNotes || '');
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0"
                >
                  Resolve Dispute
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Resolve ${selected?.disputeCode || ''}`}
      >
        <form onSubmit={handleResolve} className="space-y-4">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
          >
            <option value="investigating">Mark Investigating</option>
            <option value="resolved">Mark Resolved</option>
            <option value="dismissed">Dismiss Dispute</option>
          </select>
          <textarea
            required
            rows={3}
            value={resolutionNotes}
            onChange={(e) => setResolutionNotes(e.target.value)}
            placeholder="Record final resolution notes..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
            >
              Save Decision
            </button>
          </div>
        </form>
      </Modal>
    </DashboardLayout>
  );
}
