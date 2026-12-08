import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

function createPinIcon(color, label) {
  return L.divIcon({
    className: 'sf-custom-pin',
    html: `<div style="
      display:flex;align-items:center;justify-content:center;
      width:34px;height:34px;border-radius:50%;
      background:${color};color:#fff;font-weight:700;font-size:12px;
      border:3px solid #ffffff;box-shadow:0 4px 12px rgba(15,23,42,0.35);
    ">${label}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -18],
  });
}

const pickupIcon = createPinIcon('#2563EB', 'P');
const dropIcon = createPinIcon('#F97316', 'D');
const partnerIcon = createPinIcon('#10B981', '🛵');

/**
 * Interactive delivery map showing Pickup, Drop, Assigned Partner live marker,
 * route visualization, and optional interactive click-to-select pin mode.
 */
export default function DeliveryMap({
  pickupCoords, // [lng, lat]
  pickupLabel = 'Pickup Location',
  dropCoords, // [lng, lat]
  dropLabel = 'Drop Location',
  partnerCoords, // [lng, lat]
  partnerLabel = 'Assigned Delivery Partner',
  height = '340px',
  interactiveSelectMode = null, // 'pickup' | 'drop' | null
  onSelectPoint,
}) {
  const mapElRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);
  const selectModeRef = useRef(interactiveSelectMode);
  const onSelectRef = useRef(onSelectPoint);

  selectModeRef.current = interactiveSelectMode;
  onSelectRef.current = onSelectPoint;

  useEffect(() => {
    if (!mapElRef.current || mapInstanceRef.current) return;

    const map = L.map(mapElRef.current, {
      center: [12.956, 77.628],
      zoom: 12,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    map.on('click', (e) => {
      if (selectModeRef.current && onSelectRef.current) {
        const { lat, lng } = e.latlng;
        onSelectRef.current({
          mode: selectModeRef.current,
          coordinates: [Number(lng.toFixed(6)), Number(lat.toFixed(6))],
        });
      }
    });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints = [];

    const toLatLng = (coords) =>
      Array.isArray(coords) && coords.length === 2 && Number.isFinite(coords[0]) && Number.isFinite(coords[1])
        ? [coords[1], coords[0]]
        : null;

    const pLL = toLatLng(pickupCoords);
    const dLL = toLatLng(dropCoords);
    const rLL = toLatLng(partnerCoords);

    if (pLL) {
      L.marker(pLL, { icon: pickupIcon })
        .bindPopup(`<strong>Pickup</strong><br/>${pickupLabel}`)
        .addTo(group);
      boundsPoints.push(pLL);
    }

    if (dLL) {
      L.marker(dLL, { icon: dropIcon })
        .bindPopup(`<strong>Drop</strong><br/>${dropLabel}`)
        .addTo(group);
      boundsPoints.push(dLL);
    }

    if (rLL) {
      L.marker(rLL, { icon: partnerIcon })
        .bindPopup(`<strong>Live Partner</strong><br/>${partnerLabel}`)
        .addTo(group);
      boundsPoints.push(rLL);
    }

    // Route polyline visualization
    if (pLL && dLL) {
      L.polyline([pLL, dLL], {
        color: '#2563EB',
        weight: 4,
        opacity: 0.75,
        dashArray: '8, 8',
      }).addTo(group);
    }

    if (rLL && dLL) {
      L.polyline([rLL, dLL], {
        color: '#F97316',
        weight: 4,
        opacity: 0.9,
      }).addTo(group);
    }

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14);
    } else if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [45, 45], maxZoom: 15 });
    }
  }, [pickupCoords, dropCoords, partnerCoords, pickupLabel, dropLabel, partnerLabel]);

  return (
    <div className="relative isolate z-0 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
      <div ref={mapElRef} style={{ height, width: '100%' }} />
      <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-sm border border-slate-200 rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-3 text-xs font-medium text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Pickup
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> Drop
        </span>
        {partnerCoords && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Partner
          </span>
        )}
      </div>
      {interactiveSelectMode && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[400] bg-slate-900/90 text-white text-xs font-semibold px-3.5 py-1.5 rounded-full shadow-lg">
          Click anywhere on the map to set{' '}
          <span className="text-orange-400 uppercase">{interactiveSelectMode}</span> coordinates
        </div>
      )}
    </div>
  );
}
