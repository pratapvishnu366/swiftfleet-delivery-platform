import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapPin,
  Search,
  Bike,
  Zap,
  Users,
  CheckCircle2,
  Send,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import DashboardLayout from '../../layouts/DashboardLayout';
import DeliveryMap from '../../components/maps/DeliveryMap';
import {
  CITY_HUB_PRESETS,
  calcHaversineKm,
  formatCurrency,
  geocodeAddress,
  reverseGeocode,
} from '../../utils/format';

export default function CreateOrderPage() {
  const navigate = useNavigate();
  const { profile } = useAuth();

  const initialPickupAddress = profile?.address || CITY_HUB_PRESETS[0].label;
  const initialPickupCoords =
    profile?.defaultPickupLocation?.coordinates?.length === 2
      ? profile.defaultPickupLocation.coordinates
      : CITY_HUB_PRESETS[0].coordinates;

  const [mapSelectMode, setMapSelectMode] = useState('pickup');
  const [pickupAddress, setPickupAddress] = useState(initialPickupAddress);
  const [pickupCoords, setPickupCoords] = useState(initialPickupCoords);
  const [dropAddress, setDropAddress] = useState(CITY_HUB_PRESETS[3].label);
  const [dropCoords, setDropCoords] = useState(CITY_HUB_PRESETS[3].coordinates);

  const [recipient, setRecipient] = useState({ name: '', phone: '', email: '' });
  const [packageDetails, setPackageDetails] = useState({
    description: '',
    category: 'parcel',
    weightKg: 1.5,
    fragile: false,
  });
  const [deliveryInstructions, setDeliveryInstructions] = useState('');
  const [priority, setPriority] = useState('express');
  const [matchingMode, setMatchingMode] = useState('auto');
  const [nearbyPartners, setNearbyPartners] = useState([]);
  const [selectedPartnerId, setSelectedPartnerId] = useState('');
  const [loadingPartners, setLoadingPartners] = useState(false);
  const [geocodingField, setGeocodingField] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const routeEstimate = useMemo(() => {
    const dist = Math.max(0.5, calcHaversineKm(pickupCoords, dropCoords));
    const speed = priority === 'urgent' ? 28 : priority === 'express' ? 24 : 20;
    const eta = Math.max(10, Math.round((dist / speed) * 60 + (priority === 'urgent' ? 8 : 12)));
    const weight = Number(packageDetails.weightKg || 1);
    const weightExtra = weight > 5 ? (weight - 5) * 6 : 0;
    const mult = priority === 'urgent' ? 1.45 : priority === 'express' ? 1.2 : 1;
    const fee = Math.round((45 + dist * 12 + weightExtra) * mult);
    return { dist, eta, fee };
  }, [pickupCoords, dropCoords, priority, packageDetails.weightKg]);

  useEffect(() => {
    if (!pickupCoords || pickupCoords.length !== 2) return;
    let active = true;
    setLoadingPartners(true);
    api
      .get(`/business/nearby-partners?lng=${pickupCoords[0]}&lat=${pickupCoords[1]}&radiusKm=15`)
      .then((res) => {
        if (!active) return;
        setNearbyPartners(res.data.partners || []);
        if (res.data.partners?.length && !selectedPartnerId) {
          setSelectedPartnerId(res.data.partners[0]._id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingPartners(false);
      });
    return () => {
      active = false;
    };
  }, [pickupCoords]);

  const handleGeocode = async (field) => {
    const query = field === 'pickup' ? pickupAddress : dropAddress;
    setGeocodingField(field);
    const results = await geocodeAddress(query);
    setGeocodingField(null);
    if (!results.length) {
      toast.error('Address not found. Try a more specific address or click directly on the map.');
      return;
    }
    const top = results[0];
    if (field === 'pickup') {
      setPickupCoords(top.coordinates);
      setPickupAddress(top.address);
    } else {
      setDropCoords(top.coordinates);
      setDropAddress(top.address);
    }
    toast.success(`Pinned ${field} coordinates on map`);
  };

  const handleMapSelect = async ({ mode, coordinates }) => {
    if (mode === 'pickup') {
      setPickupCoords(coordinates);
      toast.success(`Pickup pinned at ${coordinates[1].toFixed(4)}, ${coordinates[0].toFixed(4)}`);
      const resolved = await reverseGeocode(coordinates[0], coordinates[1]);
      if (resolved) setPickupAddress(resolved);
    } else {
      setDropCoords(coordinates);
      toast.success(`Drop pinned at ${coordinates[1].toFixed(4)}, ${coordinates[0].toFixed(4)}`);
      const resolved = await reverseGeocode(coordinates[0], coordinates[1]);
      if (resolved) setDropAddress(resolved);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (matchingMode === 'manual' && !selectedPartnerId) {
      toast.error('Select an eligible nearby partner or switch to Automatic Matching.');
      return;
    }
    setSubmitting(true);
    try {
      const { data } = await api.post('/business/orders', {
        pickup: { address: pickupAddress, coordinates: pickupCoords },
        drop: { address: dropAddress, coordinates: dropCoords },
        recipient,
        packageDetails: {
          ...packageDetails,
          weightKg: Number(packageDetails.weightKg || 1),
        },
        deliveryInstructions,
        priority,
        matchingMode,
        preferredPartnerId: matchingMode === 'manual' ? selectedPartnerId : null,
      });
      toast.success(data.message);
      navigate(`/business/orders/${data.order._id}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create delivery order');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout
      title="Create Delivery Order"
      subtitle="Pin real pickup & drop coordinates and dispatch to nearby verified partners"
    >
      <form onSubmit={handleSubmit} className="grid lg:grid-cols-12 gap-6">
        {/* Left: Form Inputs */}
        <div className="lg:col-span-7 space-y-5">
          {/* Locations Card */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-blue-600" /> Pickup &amp; Drop Locations
            </h2>

            {/* Pickup */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase text-blue-700">
                  Pickup Address *
                </label>
                <button
                  type="button"
                  onClick={() => setMapSelectMode('pickup')}
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    mapSelectMode === 'pickup'
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Pin on Map
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  required
                  value={pickupAddress}
                  onChange={(e) => setPickupAddress(e.target.value)}
                  placeholder="Enter pickup hub address"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={geocodingField === 'pickup'}
                  onClick={() => handleGeocode('pickup')}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Search className="w-3.5 h-3.5" />
                  {geocodingField === 'pickup' ? '...' : 'Locate'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CITY_HUB_PRESETS.slice(0, 4).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setPickupAddress(preset.label);
                      setPickupCoords(preset.coordinates);
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 text-slate-600"
                  >
                    {preset.label.split(',')[0]}
                  </button>
                ))}
              </div>
            </div>

            {/* Drop */}
            <div className="space-y-2 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase text-orange-600">
                  Drop Address *
                </label>
                <button
                  type="button"
                  onClick={() => setMapSelectMode('drop')}
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    mapSelectMode === 'drop'
                      ? 'bg-orange-500 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Pin on Map
                </button>
              </div>
              <div className="flex gap-2">
                <input
                  required
                  value={dropAddress}
                  onChange={(e) => setDropAddress(e.target.value)}
                  placeholder="Enter customer drop address"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:ring-2 focus:ring-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={geocodingField === 'drop'}
                  onClick={() => handleGeocode('drop')}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Search className="w-3.5 h-3.5" />
                  {geocodingField === 'drop' ? '...' : 'Locate'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CITY_HUB_PRESETS.slice(2, 6).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setDropAddress(preset.label);
                      setDropCoords(preset.coordinates);
                    }}
                    className="text-[11px] px-2.5 py-1 rounded-lg bg-slate-50 hover:bg-orange-50 border border-slate-200 text-slate-600"
                  >
                    {preset.label.split(',')[0]}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Recipient & Package */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900">Recipient &amp; Package Details</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Recipient Name *
                </label>
                <input
                  required
                  value={recipient.name}
                  onChange={(e) => setRecipient((r) => ({ ...r, name: e.target.value }))}
                  placeholder="Ananya Verma"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Recipient Phone *
                </label>
                <input
                  required
                  value={recipient.phone}
                  onChange={(e) => setRecipient((r) => ({ ...r, phone: e.target.value }))}
                  placeholder="+91-9900112233"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Package Description *
                </label>
                <input
                  required
                  value={packageDetails.description}
                  onChange={(e) =>
                    setPackageDetails((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="e.g., Fresh organic produce box (sealed)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Weight (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="50"
                  value={packageDetails.weightKg}
                  onChange={(e) => setPackageDetails((p) => ({ ...p, weightKg: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Category
                </label>
                <select
                  value={packageDetails.category}
                  onChange={(e) => setPackageDetails((p) => ({ ...p, category: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="parcel">Parcel / Retail</option>
                  <option value="grocery">Grocery</option>
                  <option value="food">Food &amp; Beverage</option>
                  <option value="medicine">Pharmacy / Medicine</option>
                  <option value="documents">Documents</option>
                  <option value="electronics">Electronics</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                  Delivery Priority
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white"
                >
                  <option value="standard">Standard (1.0x)</option>
                  <option value="express">Express (1.2x — Faster ETA)</option>
                  <option value="urgent">Urgent (1.45x — Top Priority)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-600 mb-1">
                Delivery Instructions
              </label>
              <textarea
                rows={2}
                value={deliveryInstructions}
                onChange={(e) => setDeliveryInstructions(e.target.value)}
                placeholder="Gate code, call upon arrival, keep upright..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={packageDetails.fragile}
                onChange={(e) => setPackageDetails((p) => ({ ...p, fragile: e.target.checked }))}
                className="rounded border-slate-300 text-blue-600"
              />
              Mark package as fragile / handle with care
            </label>
          </div>

          {/* Partner Matching Mode */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
            <h2 className="text-base font-bold text-slate-900">Partner Dispatch Method</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setMatchingMode('auto')}
                className={`p-4 rounded-xl border text-left transition-all ${
                  matchingMode === 'auto'
                    ? 'border-blue-600 bg-blue-50/50 ring-2 ring-blue-100'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <Zap className="w-5 h-5 text-blue-600 mb-2" />
                <p className="text-sm font-bold text-slate-900">Automatic Nearest Match</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  2dsphere engine automatically offers to closest eligible partner.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setMatchingMode('manual')}
                className={`p-4 rounded-xl border text-left transition-all ${
                  matchingMode === 'manual'
                    ? 'border-orange-500 bg-orange-50/50 ring-2 ring-orange-100'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <Users className="w-5 h-5 text-orange-500 mb-2" />
                <p className="text-sm font-bold text-slate-900">Manual Eligible Partner</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Choose from {nearbyPartners.length} verified online partners nearby.
                </p>
              </button>
            </div>

            {matchingMode === 'manual' && (
              <div className="space-y-2 pt-2">
                {loadingPartners ? (
                  <p className="text-xs text-slate-500">Scanning nearby eligible partners...</p>
                ) : nearbyPartners.length === 0 ? (
                  <p className="text-xs text-amber-700 bg-amber-50 p-3 rounded-xl border border-amber-200">
                    No verified online partners are currently available within 15 km. Switch to
                    Automatic Matching to keep the order queued.
                  </p>
                ) : (
                  nearbyPartners.map((p) => (
                    <label
                      key={p._id}
                      className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer ${
                        selectedPartnerId === p._id
                          ? 'border-blue-600 bg-blue-50/40'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="preferredPartner"
                          checked={selectedPartnerId === p._id}
                          onChange={() => setSelectedPartnerId(p._id)}
                        />
                        <div>
                          <p className="text-sm font-bold text-slate-900">{p.partnerName}</p>
                          <p className="text-xs text-slate-500">
                            {p.vehicleType?.toUpperCase()} • {p.distanceKm} km from pickup • ★{' '}
                            {p.ratingAverage || 'New'}
                          </p>
                        </div>
                      </div>
                      <Bike className="w-4 h-4 text-blue-600" />
                    </label>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Interactive Map & Pricing Summary */}
        <div className="lg:col-span-5 space-y-4">
          <div className="sticky top-20 space-y-4">
            <DeliveryMap
              pickupCoords={pickupCoords}
              pickupLabel={pickupAddress}
              dropCoords={dropCoords}
              dropLabel={dropAddress}
              height="360px"
              interactiveSelectMode={mapSelectMode}
              onSelectPoint={handleMapSelect}
            />

            <div className="bg-[#0F172A] text-white rounded-2xl p-6 shadow-md space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Live Dispatch Estimate
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {nearbyPartners.length} partners nearby
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-slate-800/80 rounded-xl p-3">
                  <p className="text-[11px] text-slate-400">Distance</p>
                  <p className="text-lg font-extrabold tabular-nums">{routeEstimate.dist} km</p>
                </div>
                <div className="bg-slate-800/80 rounded-xl p-3">
                  <p className="text-[11px] text-slate-400">Est. ETA</p>
                  <p className="text-lg font-extrabold tabular-nums">{routeEstimate.eta} min</p>
                </div>
                <div className="bg-slate-800/80 rounded-xl p-3">
                  <p className="text-[11px] text-slate-400">Delivery Fee</p>
                  <p className="text-lg font-extrabold text-orange-400 tabular-nums">
                    {formatCurrency(routeEstimate.fee)}
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 px-5 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-blue-900/40 flex items-center justify-center gap-2 transition-colors"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Creating & Matching Order...' : 'Dispatch Delivery Now'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </DashboardLayout>
  );
}
