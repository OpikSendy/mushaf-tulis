import { describe, expect, test } from "bun:test";
import { DEFAULT_QIBLA_CITY, INDONESIAN_CITIES } from "@/data/indonesianCities";
import {
  EARTH_RADIUS_KM,
  KAABAH_LAT_DEG,
  KAABAH_LNG_DEG,
  calculateQiblaBearingDeg,
  calculateQiblaDistanceKm,
  computeQiblaInfo,
  extractCompassHeading,
  getCardinalDirectionId,
  normalizeAngleDiff,
} from "@/lib/qibla";

function referenceSphericalBearingDeg(latDeg: number, lngDeg: number): number {
  const toRad = Math.PI / 180;
  const phi1 = latDeg * toRad;
  const lambda1 = lngDeg * toRad;
  const phi2 = KAABAH_LAT_DEG * toRad;
  const lambda2 = KAABAH_LNG_DEG * toRad;
  const dLambda = lambda2 - lambda1;

  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);

  if (Math.abs(y) < 1e-12 && Math.abs(x) < 1e-12) {
    return 0;
  }

  return (((Math.atan2(y, x) * 180) / Math.PI) % 360 + 360) % 360;
}

function referenceHaversineKm(latDeg: number, lngDeg: number): number {
  const toRad = Math.PI / 180;
  const phi1 = latDeg * toRad;
  const lambda1 = lngDeg * toRad;
  const phi2 = KAABAH_LAT_DEG * toRad;
  const lambda2 = KAABAH_LNG_DEG * toRad;
  const dPhi = phi2 - phi1;
  const dLambda = lambda2 - lambda1;

  const sPhi = Math.sin(dPhi / 2);
  const sLambda = Math.sin(dLambda / 2);
  const a = sPhi * sPhi + Math.cos(phi1) * Math.cos(phi2) * sLambda * sLambda;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_KM * c;
}

describe("Qibla spherical trigonometry", () => {
  const referenceTargets = [
    {
      name: "Jakarta",
      lat: -6.2088,
      lng: 106.8456,
      expectedBearing: 295.15,
      expectedDistanceKm: 7920.14,
      expectedCardinal: "Barat Laut",
    },
    {
      name: "Banda Aceh",
      lat: 5.5483,
      lng: 95.3238,
      expectedBearing: 292.17,
      expectedDistanceKm: 6219.57,
      expectedCardinal: "Barat",
    },
    {
      name: "Surabaya",
      lat: -7.2575,
      lng: 112.7521,
      expectedBearing: 294.03,
      expectedDistanceKm: 8561.75,
      expectedCardinal: "Barat Laut",
    },
    {
      name: "Makassar",
      lat: -5.1477,
      lng: 119.4327,
      expectedBearing: 292.48,
      expectedDistanceKm: 9148.08,
      expectedCardinal: "Barat",
    },
    {
      name: "Jayapura",
      lat: -2.5916,
      lng: 140.669,
      expectedBearing: 291.33,
      expectedDistanceKm: 11234.89,
      expectedCardinal: "Barat",
    },
  ] as const;

  test("matches spherical trigonometry reference values for key Indonesian cities", () => {
    for (const target of referenceTargets) {
      const bearing = calculateQiblaBearingDeg(target.lat, target.lng);
      const distance = calculateQiblaDistanceKm(target.lat, target.lng);
      const info = computeQiblaInfo(target.lat, target.lng);

      expect(bearing).toBeCloseTo(
        referenceSphericalBearingDeg(target.lat, target.lng),
        8,
      );
      expect(distance).toBeCloseTo(
        referenceHaversineKm(target.lat, target.lng),
        6,
      );
      expect(Math.abs(bearing - target.expectedBearing)).toBeLessThan(0.05);
      expect(Math.abs(distance - target.expectedDistanceKm)).toBeLessThan(0.5);
      expect(info.bearingDeg).toBe(bearing);
      expect(info.distanceKm).toBe(distance);
      expect(info.cardinalLabel).toBe(target.expectedCardinal);
      expect(info.isAtKaabah).toBe(false);
    }
  });

  test("handles exact Ka'bah coordinates edge case", () => {
    const bearing = calculateQiblaBearingDeg(KAABAH_LAT_DEG, KAABAH_LNG_DEG);
    const distance = calculateQiblaDistanceKm(KAABAH_LAT_DEG, KAABAH_LNG_DEG);
    const info = computeQiblaInfo(KAABAH_LAT_DEG, KAABAH_LNG_DEG);

    expect(bearing).toBe(0);
    expect(distance).toBe(0);
    expect(info.bearingDeg).toBe(0);
    expect(info.distanceKm).toBe(0);
    expect(info.isAtKaabah).toBe(true);
  });

  test("computes cardinal bearings along Ka'bah meridian and handles non-finite inputs", () => {
    expect(calculateQiblaBearingDeg(10, KAABAH_LNG_DEG)).toBeCloseTo(0, 8);
    expect(calculateQiblaBearingDeg(35, KAABAH_LNG_DEG)).toBeCloseTo(180, 8);

    expect(calculateQiblaBearingDeg(Number.NaN, 106.8)).toBe(0);
    expect(calculateQiblaDistanceKm(Number.POSITIVE_INFINITY, 106.8)).toBe(0);
    expect(getCardinalDirectionId(Number.NaN)).toBe("Utara");
    expect(getCardinalDirectionId(0)).toBe("Utara");
    expect(getCardinalDirectionId(90)).toBe("Timur");
    expect(getCardinalDirectionId(295)).toBe("Barat Laut");
  });
});

describe("Indonesian city presets", () => {
  test("contains all 14 Indonesian cities with Jakarta default and valid Barat Laut Qibla info", () => {
    expect(INDONESIAN_CITIES).toHaveLength(14);
    expect(DEFAULT_QIBLA_CITY.id).toBe("jakarta");

    const requiredIds = [
      "banda-aceh",
      "medan",
      "padang",
      "palembang",
      "jakarta",
      "bandung",
      "semarang",
      "yogyakarta",
      "surabaya",
      "denpasar",
      "balikpapan",
      "makassar",
      "manado",
      "jayapura",
    ];
    const cityIds = INDONESIAN_CITIES.map((c) => c.id);
    expect(new Set(cityIds).size).toBe(INDONESIAN_CITIES.length);
    for (const id of requiredIds) {
      expect(cityIds).toContain(id);
    }

    for (const city of INDONESIAN_CITIES) {
      expect(city.name.trim().length).toBeGreaterThan(0);
      expect(city.province.trim().length).toBeGreaterThan(0);
      expect(Number.isFinite(city.lat)).toBe(true);
      expect(Number.isFinite(city.lng)).toBe(true);

      const info = computeQiblaInfo(city.lat, city.lng);
      expect(Number.isFinite(info.bearingDeg)).toBe(true);
      expect(info.bearingDeg).toBeGreaterThanOrEqual(290);
      expect(info.bearingDeg).toBeLessThan(297);
      expect(info.distanceKm).toBeGreaterThan(5000);
      expect(["Barat", "Barat Laut"]).toContain(info.cardinalLabel);
      expect(info.cardinalLabel).toBe(
        info.bearingDeg >= 292.5 ? "Barat Laut" : "Barat",
      );
      expect(info.isAtKaabah).toBe(false);
    }
  });
});

describe("Compass sensor heading and angle normalization", () => {
  test("extractCompassHeading prioritizes webkitCompassHeading and normalizes to [0, 360)", () => {
    expect(
      extractCompassHeading({
        webkitCompassHeading: 295.25,
        alpha: 10,
      }),
    ).toBeCloseTo(295.25, 6);

    expect(
      extractCompassHeading({
        webkitCompassHeading: 360,
        alpha: 90,
      }),
    ).toBe(0);

    expect(
      extractCompassHeading({
        webkitCompassHeading: -45,
      }),
    ).toBe(315);
  });

  test("extractCompassHeading falls back to standard alpha and returns null for missing/NaN values", () => {
    expect(
      extractCompassHeading({
        alpha: 90,
        absolute: true,
      }),
    ).toBe(270);

    expect(
      extractCompassHeading({
        alpha: 0,
      }),
    ).toBe(0);

    expect(
      extractCompassHeading({
        alpha: 360,
      }),
    ).toBe(0);

    expect(
      extractCompassHeading({
        webkitCompassHeading: Number.NaN,
        alpha: 65,
      }),
    ).toBe(295);

    expect(extractCompassHeading(null)).toBeNull();
    expect(extractCompassHeading(undefined)).toBeNull();
    expect(extractCompassHeading({})).toBeNull();
    expect(extractCompassHeading({ alpha: null })).toBeNull();
    expect(extractCompassHeading({ alpha: Number.NaN })).toBeNull();
    expect(
      extractCompassHeading({
        webkitCompassHeading: Number.POSITIVE_INFINITY,
        alpha: Number.NaN,
      }),
    ).toBeNull();
  });

  test("normalizeAngleDiff returns signed difference in (-180, 180]", () => {
    const cases: Array<[number, number, number]> = [
      [295, 295, 0],
      [0, 360, 0],
      [10, 350, 20],
      [350, 10, -20],
      [180, 0, 180],
      [0, 180, 180],
      [270, 90, 180],
      [90, 270, 180],
      [5, 359, 6],
      [359, 5, -6],
    ];

    for (const [target, current, expected] of cases) {
      const diff = normalizeAngleDiff(target, current);
      expect(diff).toBe(expected);
      expect(diff).toBeGreaterThan(-180);
      expect(diff).toBeLessThanOrEqual(180);
    }

    expect(normalizeAngleDiff(Number.NaN, 100)).toBe(0);
    expect(normalizeAngleDiff(100, Number.POSITIVE_INFINITY)).toBe(0);
  });
});
