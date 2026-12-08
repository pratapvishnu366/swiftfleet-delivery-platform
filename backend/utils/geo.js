const config = require('../config/env');

const EARTH_RADIUS_KM = 6371;

function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

function isValidCoordinates(lng, lat) {
  return (
    typeof lng === 'number' &&
    typeof lat === 'number' &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90 &&
    !(lng === 0 && lat === 0)
  );
}

/**
 * Haversine distance in kilometers between two [lng, lat] GeoJSON points.
 */
function calculateDistanceKm(coordsA, coordsB) {
  const [lng1, lat1] = coordsA;
  const [lng2, lat2] = coordsB;

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

function estimateDeliveryMinutes(distanceKm, priority = 'standard') {
  const avgSpeedKmPerHr = priority === 'urgent' ? 28 : priority === 'express' ? 24 : 20;
  const travelMinutes = (distanceKm / avgSpeedKmPerHr) * 60;
  const handlingBuffer = priority === 'urgent' ? 8 : 12;
  return Math.max(10, Math.round(travelMinutes + handlingBuffer));
}

function calculateDeliveryPricing(distanceKm, priority = 'standard', weightKg = 1) {
  const baseFee = 45;
  const perKmRate = 12;
  const weightSurcharge = weightKg > 5 ? (weightKg - 5) * 6 : 0;
  const priorityMultiplier =
    priority === 'urgent' ? 1.45 : priority === 'express' ? 1.2 : 1.0;

  const deliveryFee = Math.round((baseFee + distanceKm * perKmRate + weightSurcharge) * priorityMultiplier);
  const platformCommission = Math.round(deliveryFee * config.platformCommissionRate);
  const partnerPayout = Math.max(0, deliveryFee - platformCommission);

  return {
    deliveryFee,
    platformCommission,
    partnerPayout,
  };
}

module.exports = {
  isValidCoordinates,
  calculateDistanceKm,
  estimateDeliveryMinutes,
  calculateDeliveryPricing,
};
