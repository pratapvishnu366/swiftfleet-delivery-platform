import React, { useState, useEffect } from 'react';
import { ShieldCheck, Upload, Save, FileText, CheckCircle2, Eye, Clock, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import Modal from '../../components/common/Modal';
import ChangePasswordCard from '../../components/common/ChangePasswordCard';
import { VerificationBadge } from '../../components/common/StatusBadge';
import { formatDateTime } from '../../utils/format';

export default function PartnerProfilePage() {
  const { refreshProfile } = useAuth();
  const [partner, setPartner] = useState(null);
  const [form, setForm] = useState({
    name: '',
    phone: '',
    address: '',
    city: '',
    vehicleType: 'bike',
    vehicleNumber: '',
    licenseNumber: '',
    idProofType: 'driving_license',
    idProofNumber: '',
  });
  const [files, setFiles] = useState([]);
  const [docType, setDocType] = useState('driving_license');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [docPreview, setDocPreview] = useState(null);

  const handlePreviewDoc = async (doc) => {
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
      toast.error('Unable to preview private verification document.');
    }
  };

  const load = async () => {
    try {
      const { data } = await api.get('/partners/profile');
      setPartner(data.partner);
      setForm({
        name: data.user?.name || '',
        phone: data.user?.phone || '',
        address: data.partner?.address || '',
        city: data.partner?.city || '',
        vehicleType: data.partner?.vehicleType || 'bike',
        vehicleNumber: data.partner?.vehicleNumber || '',
        licenseNumber: data.partner?.licenseNumber || '',
        idProofType: data.partner?.idProofType || 'driving_license',
        idProofNumber: data.partner?.idProofNumber || '',
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to load profile');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.patch('/partners/profile', form);
      setPartner(data.partner);
      await refreshProfile();
      toast.success('Partner profile updated!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadVerification = async (e) => {
    e.preventDefault();
    if (!files.length) {
      toast.error('Please select at least one verification document (JPG, PNG, WEBP, or PDF).');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('idProofType', form.idProofType);
      formData.append('idProofNumber', form.idProofNumber);
      formData.append('licenseNumber', form.licenseNumber);
      formData.append('vehicleType', form.vehicleType);
      formData.append('vehicleNumber', form.vehicleNumber);
      formData.append('docType', docType);
      for (const file of files) {
        formData.append('documents', file);
      }

      const { data } = await api.post('/partners/verification', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPartner(data.partner);
      setFiles([]);
      await refreshProfile();
      toast.success(data.message);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Document upload failed');
    } finally {
      setUploading(false);
    }
  };

  return (
    <DashboardLayout
      title="Partner Profile & KYC Verification"
      subtitle="Update vehicle details and submit protected identity verification documents"
    >
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-900">Personal &amp; Vehicle Details</h2>
            {partner && <VerificationBadge status={partner.verificationStatus} />}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Full Name
              </label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Phone
              </label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Residential Address
              </label>
              <input
                required
                value={form.address}
                onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                City
              </label>
              <input
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Vehicle Type
              </label>
              <select
                value={form.vehicleType}
                onChange={(e) => setForm((f) => ({ ...f, vehicleType: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="bike">Motorcycle / Bike</option>
                <option value="scooter">Scooter</option>
                <option value="ev_bike">EV Bike</option>
                <option value="cycle">Cycle</option>
                <option value="van">Mini Van</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Vehicle Number
              </label>
              <input
                value={form.vehicleNumber}
                onChange={(e) => setForm((f) => ({ ...f, vehicleNumber: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                License Number
              </label>
              <input
                value={form.licenseNumber}
                onChange={(e) => setForm((f) => ({ ...f, licenseNumber: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </form>

        {/* Verification Document Upload */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <ShieldCheck className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Identity Verification (KYC)</h2>
          </div>

          {partner?.verificationStatus === 'pending' && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
              <span>
                <strong>Pending Document Upload:</strong> Upload a clear government ID or driving
                license to initiate administrator verification.
              </span>
            </div>
          )}

          {partner?.verificationStatus === 'under_review' && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2">
              <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                <strong>Under Administrator Review:</strong> Your KYC submission is queued for
                approval. You will be notified in real time once verified.
              </span>
            </div>
          )}

          {partner?.verificationStatus === 'rejected' && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
              <p className="font-bold">Verification Rejected — Resubmission Required</p>
              {partner.verificationRejectionReason && (
                <p>Reason: {partner.verificationRejectionReason}</p>
              )}
              <p>Upload updated, legible documents below to resubmit for review.</p>
            </div>
          )}

          {partner?.verificationStatus === 'approved' && (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Your identity is verified. Approved on {formatDateTime(partner.verifiedAt)}.</span>
            </div>
          )}

          <form onSubmit={handleUploadVerification} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Document Type
                </label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                >
                  <option value="driving_license">Driving License</option>
                  <option value="government_id">Government ID</option>
                  <option value="vehicle_rc">Vehicle RC</option>
                  <option value="profile_photo">Profile Photo</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  ID Proof Number
                </label>
                <input
                  value={form.idProofNumber}
                  onChange={(e) => setForm((f) => ({ ...f, idProofNumber: e.target.value }))}
                  placeholder="ID number"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs uppercase"
                />
              </div>
            </div>

            <div className="border-2 border-dashed border-slate-300 rounded-xl p-4 text-center bg-slate-50">
              <Upload className="w-6 h-6 text-slate-400 mx-auto mb-2" />
              <input
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                multiple
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
                className="text-xs text-slate-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 file:font-semibold hover:file:bg-blue-100"
              />
              <p className="text-[11px] text-slate-400 mt-2">
                Accepted: JPEG, PNG, WEBP, PDF • Max 5MB • Stored privately
              </p>
            </div>

            <button
              type="submit"
              disabled={uploading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold disabled:opacity-60"
            >
              <Upload className="w-4 h-4" />
              {uploading
                ? 'Uploading...'
                : partner?.verificationStatus === 'rejected'
                ? 'Resubmit Verification Documents'
                : 'Submit Verification Documents'}
            </button>
          </form>

          {partner?.documents?.length > 0 && (
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-xs font-bold uppercase text-slate-500">Submitted Private Documents</p>
              {partner.documents.map((doc) => (
                <div
                  key={doc._id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">
                        {doc.originalName || doc.docType}
                      </p>
                      <p className="text-[11px] text-slate-400 uppercase">
                        {doc.docType.replace(/_/g, ' ')} • {formatDateTime(doc.uploadedAt)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePreviewDoc(doc)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-blue-50 hover:text-blue-700 text-slate-700 font-semibold shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" /> View
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="mt-6">
        <ChangePasswordCard />
      </div>

      <Modal
        isOpen={Boolean(docPreview)}
        onClose={() => {
          if (docPreview?.blobUrl) URL.revokeObjectURL(docPreview.blobUrl);
          setDocPreview(null);
        }}
        title={docPreview?.name || 'Verification Document'}
        subtitle="Private document loaded via authenticated access control"
      >
        {docPreview && (
          <div className="flex justify-center">
            {docPreview.mimeType?.includes('pdf') ? (
              <iframe
                src={docPreview.blobUrl}
                title="KYC Document"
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
