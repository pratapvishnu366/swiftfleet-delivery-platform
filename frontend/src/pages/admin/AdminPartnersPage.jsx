import React, { useState, useEffect, useCallback } from 'react';
import { Search, CheckCircle2, XCircle, FileText, ShieldCheck, Ban } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import DashboardLayout from '../../layouts/DashboardLayout';
import Modal from '../../components/common/Modal';
import EmptyState from '../../components/common/EmptyState';
import { TableSkeleton } from '../../components/common/LoadingSkeleton';
import { VerificationBadge } from '../../components/common/StatusBadge';
import { formatCurrency } from '../../utils/format';

export default function AdminPartnersPage() {
  const [partners, setPartners] = useState([]);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [rejectTarget, setRejectTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [docPreview, setDocPreview] = useState(null);

  const loadPartners = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '40' });
      if (filterStatus !== 'ALL') params.set('verificationStatus', filterStatus);
      if (search.trim()) params.set('search', search.trim());
      const { data } = await api.get(`/admin/partners?${params.toString()}`);
      setPartners(data.partners || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load partners');
    } finally {
      setLoading(false);
    }
  }, [filterStatus, search]);

  useEffect(() => {
    loadPartners();
  }, [loadPartners]);

  const handleApprove = async (partnerId) => {
    try {
      const { data } = await api.patch(`/admin/partners/${partnerId}/approve`, {
        note: 'KYC verified by administrator',
      });
      toast.success(data.message);
      loadPartners();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Approval failed');
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectTarget) return;
    try {
      const { data } = await api.patch(`/admin/partners/${rejectTarget._id}/reject`, {
        reason: rejectReason,
      });
      toast.success(data.message);
      setRejectTarget(null);
      setRejectReason('');
      loadPartners();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Rejection failed');
    }
  };

  const handleToggleUserStatus = async (userObj) => {
    const nextStatus = userObj.status === 'active' ? 'suspended' : 'active';
    try {
      const { data } = await api.patch(`/admin/users/${userObj._id}/status`, {
        status: nextStatus,
        reason: nextStatus === 'suspended' ? 'Suspended from partner review panel' : 'Reactivated by admin',
      });
      toast.success(data.message);
      loadPartners();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed');
    }
  };

  const handleInspectDocument = async (doc) => {
    try {
      if (doc.storage === 'cloudinary' && doc.url.startsWith('http')) {
        window.open(doc.url, '_blank', 'noopener,noreferrer');
        return;
      }
      const relativeUrl = doc.url.replace(/^\/api/, '');
      const res = await api.get(relativeUrl, { responseType: 'blob' });
      const blobUrl = URL.createObjectURL(res.data);
      setDocPreview({
        name: doc.originalName || doc.docType,
        mimeType: doc.mimeType || res.data.type,
        blobUrl,
      });
    } catch {
      toast.error('Unable to fetch protected document.');
    }
  };

  return (
    <DashboardLayout
      title="Partner Management & KYC Verification"
      subtitle="Inspect protected identity documents, approve eligible adult partners, or reject with reason"
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search partner name, email, vehicle or license number..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm"
            />
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium"
          >
            <option value="ALL">All Verification States</option>
            <option value="under_review">Under Review</option>
            <option value="pending">Pending Docs</option>
            <option value="approved">Verified</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>

        {loading ? (
          <TableSkeleton rows={5} />
        ) : partners.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No partners match this filter"
            description="Registered delivery partners and pending verification applications appear here."
          />
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-3.5 py-3">Partner</th>
                    <th className="px-3.5 py-3">Vehicle &amp; Age</th>
                    <th className="px-3.5 py-3">Documents</th>
                    <th className="px-3.5 py-3">Stats</th>
                    <th className="px-3.5 py-3">Status</th>
                    <th className="px-3.5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {partners.map((p) => (
                    <tr key={p._id} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-3">
                        <p className="font-bold text-slate-900">{p.userId?.name}</p>
                        <p className="text-xs text-slate-500">{p.userId?.email}</p>
                        <p className="text-xs text-slate-400">{p.userId?.phone}</p>
                      </td>
                      <td className="px-3.5 py-3 text-xs">
                        <p className="font-semibold text-slate-800 uppercase">
                          {p.vehicleType} • {p.vehicleNumber || '—'}
                        </p>
                        <p className="text-slate-500">
                          Age: {p.age ?? '—'} yrs • ID: {p.idProofNumber || '—'}
                        </p>
                      </td>
                      <td className="px-3.5 py-3">
                        {p.documents?.length ? (
                          <div className="flex flex-wrap gap-1.5">
                            {p.documents.map((doc) => (
                              <button
                                key={doc._id}
                                type="button"
                                onClick={() => handleInspectDocument(doc)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold whitespace-nowrap"
                              >
                                <FileText className="w-3 h-3" />
                                {doc.docType.replace(/_/g, ' ')}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">No files</span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-xs whitespace-nowrap">
                        <p className="font-semibold text-slate-800">
                          {p.completedDeliveries} deliveries
                        </p>
                        <p className="text-slate-500">{formatCurrency(p.totalEarnings)} earned</p>
                      </td>
                      <td className="px-3.5 py-3 space-y-1">
                        <VerificationBadge status={p.verificationStatus} />
                        {p.userId?.status === 'suspended' && (
                          <span className="block text-[10px] font-bold text-rose-600 uppercase">
                            Suspended
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                        {p.verificationStatus !== 'approved' && (
                          <button
                            type="button"
                            onClick={() => handleApprove(p._id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                          </button>
                        )}
                        {p.verificationStatus !== 'rejected' && (
                          <button
                            type="button"
                            onClick={() => setRejectTarget(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        )}
                        {p.userId && (
                          <button
                            type="button"
                            onClick={() => handleToggleUserStatus(p.userId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 text-xs font-semibold"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            {p.userId.status === 'active' ? 'Suspend' : 'Reactivate'}
                          </button>
                        )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Reject Reason Modal */}
      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Verification: ${rejectTarget?.userId?.name || ''}`}
        subtitle="Provide a clear reason so the partner knows what to fix and re-upload."
      >
        <form onSubmit={handleReject} className="space-y-4">
          <textarea
            required
            minLength={5}
            rows={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder="e.g., Driving license image is blurry or expired."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejectTarget(null)}
              className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold"
            >
              Confirm Rejection
            </button>
          </div>
        </form>
      </Modal>

      {/* Secure Document Preview Modal */}
      <Modal
        isOpen={Boolean(docPreview)}
        onClose={() => {
          if (docPreview?.blobUrl) URL.revokeObjectURL(docPreview.blobUrl);
          setDocPreview(null);
        }}
        title={docPreview?.name || 'Verification Document'}
        subtitle="Served exclusively via authenticated administrator endpoint"
      >
        {docPreview && (
          <div className="flex flex-col items-center gap-4">
            {docPreview.mimeType?.includes('pdf') ? (
              <iframe
                src={docPreview.blobUrl}
                title="Document PDF"
                className="w-full h-96 rounded-xl border border-slate-200"
              />
            ) : (
              <img
                src={docPreview.blobUrl}
                alt={docPreview.name}
                className="max-h-96 rounded-xl border border-slate-200 object-contain bg-slate-50 p-2"
              />
            )}
          </div>
        )}
      </Modal>
    </DashboardLayout>
  );
}
