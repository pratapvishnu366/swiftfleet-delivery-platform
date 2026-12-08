import React, { useState, useEffect } from 'react';
import { Save, Building2, MapPin, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import DeliveryMap from '../../components/maps/DeliveryMap';
import ChangePasswordCard from '../../components/common/ChangePasswordCard';
import { geocodeAddress } from '../../utils/format';

export default function BusinessProfilePage() {
  const { refreshProfile } = useAuth();
  const [form, setForm] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    businessCategory: 'retail',
    gstNumber: '',
    address: '',
    city: '',
  });
  const [pickupCoords, setPickupCoords] = useState(null);
  const [geocoding, setGeocoding] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get('/business/profile')
      .then((res) => {
        const b = res.data.business;
        setForm({
          companyName: b?.companyName || '',
          contactPerson: b?.contactPerson || res.data.user?.name || '',
          phone: res.data.user?.phone || '',
          businessCategory: b?.businessCategory || 'retail',
          gstNumber: b?.gstNumber || '',
          address: b?.address || '',
          city: b?.city || '',
        });
        if (b?.defaultPickupLocation?.coordinates?.length === 2) {
          setPickupCoords(b.defaultPickupLocation.coordinates);
        }
      })
      .catch(() => toast.error('Unable to load business profile'));
  }, []);

  const handleGeocodeAddress = async () => {
    setGeocoding(true);
    const results = await geocodeAddress(`${form.address} ${form.city}`);
    setGeocoding(false);
    if (!results.length) {
      toast.error('Address not found. Try refining the address or click directly on the map.');
      return;
    }
    setPickupCoords(results[0].coordinates);
    toast.success('Default pickup hub pinned on map.');
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      if (pickupCoords?.length === 2) {
        payload.defaultPickupLocation = {
          type: 'Point',
          coordinates: pickupCoords,
        };
      }
      await api.patch('/business/profile', payload);
      await refreshProfile();
      toast.success('Business profile and default pickup location saved!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title="Business Profile & Pickup Hub"
      subtitle="Manage your company dispatch hub details, default pickup coordinates, and security"
    >
      <div className="grid lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5"
        >
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <Building2 className="w-5 h-5 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">Company Information</h2>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Company Name *
              </label>
              <input
                required
                value={form.companyName}
                onChange={(e) => setForm((f) => ({ ...f, companyName: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Contact Person *
              </label>
              <input
                required
                value={form.contactPerson}
                onChange={(e) => setForm((f) => ({ ...f, contactPerson: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Phone *
              </label>
              <input
                required
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Category
              </label>
              <select
                value={form.businessCategory}
                onChange={(e) => setForm((f) => ({ ...f, businessCategory: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
              >
                <option value="grocery">Grocery</option>
                <option value="pharmacy">Pharmacy</option>
                <option value="food_beverage">Food &amp; Beverage</option>
                <option value="ecommerce">E-Commerce</option>
                <option value="retail">Retail</option>
                <option value="documents">Documents</option>
                <option value="logistics">Logistics</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Default Pickup Hub Address *
              </label>
              <div className="flex gap-2">
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
                <button
                  type="button"
                  disabled={geocoding}
                  onClick={handleGeocodeAddress}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Search className="w-3.5 h-3.5" />
                  {geocoding ? '...' : 'Pin'}
                </button>
              </div>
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
                GST / Tax ID
              </label>
              <input
                value={form.gstNumber}
                onChange={(e) => setForm((f) => ({ ...f, gstNumber: e.target.value }))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm uppercase"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Business Profile'}
          </button>
        </form>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <MapPin className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Default Pickup Pin</h2>
              <p className="text-xs text-slate-500">
                Click the map to set your hub coordinates for new orders.
              </p>
            </div>
          </div>

          <DeliveryMap
            pickupCoords={pickupCoords}
            pickupLabel={form.address || form.companyName || 'Default Pickup Hub'}
            height="280px"
            interactiveSelectMode="pickup"
            onSelectPoint={({ coordinates }) => {
              setPickupCoords(coordinates);
              toast.success(
                `Hub pinned at ${coordinates[1].toFixed(4)}, ${coordinates[0].toFixed(4)} — click Save to persist.`
              );
            }}
          />

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
            {pickupCoords ? (
              <span className="font-mono">
                Lat {pickupCoords[1].toFixed(5)}, Lng {pickupCoords[0].toFixed(5)}
              </span>
            ) : (
              <span>No default coordinates saved yet. Click the map or use Pin above.</span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-6">
        <ChangePasswordCard />
      </div>
    </DashboardLayout>
  );
}
