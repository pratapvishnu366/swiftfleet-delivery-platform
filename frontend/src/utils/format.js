export function formatCurrency(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDateTime(dateInput) {
  if (!dateInput) return '—';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatRelativeTime(dateInput) {
  if (!dateInput) return '';
  const diffSec = Math.floor((Date.now() - new Date(dateInput).getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export const ORDER_STATUS_META = {
  CREATED: { label: 'Created', bg: 'bg-slate-100', text: 'text-slate-700', dot: 'bg-slate-500' },
  SEARCHING_FOR_PARTNER: {
    label: 'Searching Partner',
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    dot: 'bg-amber-500',
  },
  ASSIGNED: { label: 'Assigned', bg: 'bg-blue-50', text: 'text-blue-700', dot: 'bg-blue-600' },
  PICKED_UP: {
    label: 'Picked Up',
    bg: 'bg-indigo-50',
    text: 'text-indigo-700',
    dot: 'bg-indigo-600',
  },
  IN_TRANSIT: {
    label: 'In Transit',
    bg: 'bg-orange-50',
    text: 'text-orange-700',
    dot: 'bg-orange-500',
  },
  DELIVERED: {
    label: 'Delivered',
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    dot: 'bg-emerald-500',
  },
  CANCELLED: {
    label: 'Cancelled',
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    dot: 'bg-rose-500',
  },
};

export const VERIFICATION_META = {
  pending: { label: 'Pending Docs', bg: 'bg-slate-100', text: 'text-slate-700' },
  under_review: { label: 'Under Review', bg: 'bg-amber-50', text: 'text-amber-700' },
  approved: { label: 'Verified', bg: 'bg-emerald-50', text: 'text-emerald-700' },
  rejected: { label: 'Rejected', bg: 'bg-rose-50', text: 'text-rose-700' },
};

export const NEXT_PARTNER_STATUS = {
  ASSIGNED: { next: 'PICKED_UP', label: 'Confirm Pickup' },
  PICKED_UP: { next: 'IN_TRANSIT', label: 'Start Transit' },
  IN_TRANSIT: { next: 'DELIVERED', label: 'Mark Delivered' },
};

export const CITY_HUB_PRESETS = [
  { label: 'Indiranagar 12th Main, Bengaluru', coordinates: [77.6412, 12.9719] },
  { label: 'Koramangala 5th Block, Bengaluru', coordinates: [77.6229, 12.9344] },
  { label: 'HSR Layout Sector 2, Bengaluru', coordinates: [77.6446, 12.9121] },
  { label: 'MG Road Metro Plaza, Bengaluru', coordinates: [77.6066, 12.9756] },
  { label: 'Jayanagar 4th Block, Bengaluru', coordinates: [77.5838, 12.9299] },
  { label: 'Whitefield ITPL Main Rd, Bengaluru', coordinates: [77.7369, 12.985] },
  { label: 'BTM Layout 2nd Stage, Bengaluru', coordinates: [77.6101, 12.9166] },
];

export function calcHaversineKm(coordsA, coordsB) {
  if (!coordsA || !coordsB) return 0;
  const [lng1, lat1] = coordsA;
  const [lng2, lat2] = coordsB;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

export async function geocodeAddress(query) {
  if (!query || query.trim().length < 3) return [];
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(
      query.trim()
    )}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return [];
    const data = await res.json();
    return data.map((item) => ({
      address: item.display_name,
      coordinates: [parseFloat(item.lon), parseFloat(item.lat)],
    }));
  } catch {
    return [];
  }
}

export async function reverseGeocode(lng, lat) {
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}`;
    const res = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.display_name || null;
  } catch {
    return null;
  }
}

export function getRoleHomePath(role) {
  if (role === 'partner') return '/partner/dashboard';
  if (role === 'business') return '/business/dashboard';
  if (role === 'admin') return '/admin/dashboard';
  return '/';
}
