import type { QiblaInfo } from "@/types/prayer";

export const KAABAH_LAT_DEG = 21.4225;
export const KAABAH_LNG_DEG = 39.8262;
export const EARTH_RADIUS_KM = 6371.0088;

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

const CARDINAL_DIRECTIONS_ID = [
  "Utara",
  "Timur Laut",
  "Timur",
  "Tenggara",
  "Selatan",
  "Barat Daya",
  "Barat",
  "Barat Laut",
] as const;

function degToRad(deg: number): number {
  return deg * DEG_TO_RAD;
}

function radToDeg(rad: number): number {
  return rad * RAD_TO_DEG;
}

function normalizeDeg360(deg: number): number {
  const mod = ((deg % 360) + 360) % 360;
  if (mod >= 360 || Object.is(mod, -0) || mod === 0) {
    return 0;
  }
  return mod;
}

export function calculateQiblaBearingDeg(latDeg: number, lngDeg: number): number {
  if (!Number.isFinite(latDeg) || !Number.isFinite(lngDeg)) {
    return 0;
  }

  const phi1 = degToRad(latDeg);
  const lambda1 = degToRad(lngDeg);
  const phi2 = degToRad(KAABAH_LAT_DEG);
  const lambda2 = degToRad(KAABAH_LNG_DEG);
  const dLambda = lambda2 - lambda1;

  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);

  if (Math.abs(y) < 1e-12 && Math.abs(x) < 1e-12) {
    return 0;
  }

  return normalizeDeg360(radToDeg(Math.atan2(y, x)));
}

export function calculateQiblaDistanceKm(latDeg: number, lngDeg: number): number {
  if (!Number.isFinite(latDeg) || !Number.isFinite(lngDeg)) {
    return 0;
  }

  const phi1 = degToRad(latDeg);
  const lambda1 = degToRad(lngDeg);
  const phi2 = degToRad(KAABAH_LAT_DEG);
  const lambda2 = degToRad(KAABAH_LNG_DEG);

  const dPhi = phi2 - phi1;
  const dLambda = lambda2 - lambda1;

  const sinHalfDPhi = Math.sin(dPhi / 2);
  const sinHalfDLambda = Math.sin(dLambda / 2);

  const a =
    sinHalfDPhi * sinHalfDPhi +
    Math.cos(phi1) * Math.cos(phi2) * sinHalfDLambda * sinHalfDLambda;

  const clampedA = Math.min(1, Math.max(0, a));
  const c = 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(Math.max(0, 1 - clampedA)));

  return EARTH_RADIUS_KM * c;
}

export function getCardinalDirectionId(bearingDeg: number): string {
  if (!Number.isFinite(bearingDeg)) {
    return CARDINAL_DIRECTIONS_ID[0];
  }
  const normalized = normalizeDeg360(bearingDeg);
  const index = Math.floor(((normalized + 22.5) % 360) / 45);
  return CARDINAL_DIRECTIONS_ID[index] ?? CARDINAL_DIRECTIONS_ID[0];
}

export function computeQiblaInfo(latDeg: number, lngDeg: number): QiblaInfo {
  const bearingDeg = calculateQiblaBearingDeg(latDeg, lngDeg);
  const distanceKm = calculateQiblaDistanceKm(latDeg, lngDeg);
  const cardinalLabel = getCardinalDirectionId(bearingDeg);
  const isAtKaabah = distanceKm < 0.05;

  return {
    bearingDeg,
    distanceKm,
    cardinalLabel,
    isAtKaabah,
  };
}

export type CompassOrientationEventLike = {
  alpha?: number | null;
  absolute?: boolean;
  webkitCompassHeading?: number | null;
};

function getScreenOrientationOffsetDeg(): number {
  if (typeof window === "undefined") {
    return 0;
  }

  const orientationAngle = window.screen?.orientation?.angle;
  if (typeof orientationAngle === "number" && Number.isFinite(orientationAngle)) {
    return orientationAngle;
  }

  const legacyWindow = window as Window & { orientation?: number };
  if (typeof legacyWindow.orientation === "number" && Number.isFinite(legacyWindow.orientation)) {
    return legacyWindow.orientation;
  }

  return 0;
}

export function extractCompassHeading(
  event: DeviceOrientationEvent | CompassOrientationEventLike | null | undefined,
): number | null {
  if (!event) {
    return null;
  }

  const webkitHeading = (
    event as CompassOrientationEventLike
  ).webkitCompassHeading;

  if (typeof webkitHeading === "number" && Number.isFinite(webkitHeading)) {
    return normalizeDeg360(webkitHeading);
  }

  if (typeof event.alpha === "number" && Number.isFinite(event.alpha)) {
    const screenOffset = getScreenOrientationOffsetDeg();
    return normalizeDeg360(360 - event.alpha + screenOffset);
  }

  return null;
}

export function normalizeAngleDiff(targetDeg: number, currentDeg: number): number {
  if (!Number.isFinite(targetDeg) || !Number.isFinite(currentDeg)) {
    return 0;
  }

  let diff = ((targetDeg - currentDeg) % 360 + 360) % 360;
  if (diff > 180) {
    diff -= 360;
  }
  return diff === 0 ? 0 : diff;
}
