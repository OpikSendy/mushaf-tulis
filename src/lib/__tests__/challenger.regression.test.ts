import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { INDONESIAN_CITIES } from "@/data/indonesianCities";
import { PRAYER_STAGES } from "@/data/prayerStages";
import {
  getFingerGeometry,
  getHandPalmGeometry,
  getJointSphereGeometry,
  getSculptedFootGeometry,
  getSculptedHeadGeometry,
} from "@/lib/prayerGeometryCache";
import {
  KAABAH_LAT_DEG,
  KAABAH_LNG_DEG,
  calculateQiblaBearingDeg,
  calculateQiblaDistanceKm,
  computeQiblaInfo,
  extractCompassHeading,
  normalizeAngleDiff,
} from "@/lib/qibla";
import {
  RIG_DIMENSIONS,
  type PrayerGender,
  type PrayerJointPose,
} from "@/types/prayer";

interface FkEvaluation {
  headMinY: number;
  leftFootMinY: number;
  rightFootMinY: number;
  leftKneeMinY: number;
  rightKneeMinY: number;
  leftHandMinY: number;
  rightHandMinY: number;
  leftHandCenter: THREE.Vector3;
  rightHandCenter: THREE.Vector3;
  leftKneeCenter: THREE.Vector3;
  rightKneeCenter: THREE.Vector3;
  torsoPitchDeg: number;
}

function getWorldBBox(
  obj: THREE.Object3D,
  geo: THREE.BufferGeometry,
): THREE.Box3 {
  geo.computeBoundingBox();
  const box = new THREE.Box3();
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
    box.expandByPoint(v);
  }
  return box;
}

function evaluatePoseFK(pose: PrayerJointPose): FkEvaluation {
  const root = new THREE.Group();

  const pelvis = new THREE.Group();
  pelvis.position.set(0, pose.pelvisPosY, pose.pelvisPosZ);
  pelvis.rotation.set(...pose.pelvis);
  root.add(pelvis);

  const torso = new THREE.Group();
  torso.position.set(0, RIG_DIMENSIONS.pelvisToTorsoPivot, 0);
  torso.rotation.set(...pose.torso);
  pelvis.add(torso);

  const neckHead = new THREE.Group();
  neckHead.position.set(0, RIG_DIMENSIONS.torsoHeight, 0);
  neckHead.rotation.set(...pose.neckHead);
  torso.add(neckHead);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, RIG_DIMENSIONS.neckHeight, 0);
  neckHead.add(headGroup);

  const leftShoulder = new THREE.Group();
  leftShoulder.position.set(
    RIG_DIMENSIONS.shoulderHalfWidth,
    RIG_DIMENSIONS.shoulderYInTorso,
    0,
  );
  leftShoulder.rotation.set(...pose.leftShoulder);
  torso.add(leftShoulder);

  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -RIG_DIMENSIONS.upperArmLength, 0);
  leftElbow.rotation.set(...pose.leftElbow);
  leftShoulder.add(leftElbow);

  const leftWrist = new THREE.Group();
  leftWrist.position.set(0, -RIG_DIMENSIONS.forearmLength, 0);
  leftWrist.rotation.set(...pose.leftWrist);
  leftElbow.add(leftWrist);

  const rightShoulder = new THREE.Group();
  rightShoulder.position.set(
    -RIG_DIMENSIONS.shoulderHalfWidth,
    RIG_DIMENSIONS.shoulderYInTorso,
    0,
  );
  rightShoulder.rotation.set(...pose.rightShoulder);
  torso.add(rightShoulder);

  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -RIG_DIMENSIONS.upperArmLength, 0);
  rightElbow.rotation.set(...pose.rightElbow);
  rightShoulder.add(rightElbow);

  const rightWrist = new THREE.Group();
  rightWrist.position.set(0, -RIG_DIMENSIONS.forearmLength, 0);
  rightWrist.rotation.set(...pose.rightWrist);
  rightElbow.add(rightWrist);

  const rightIndexFinger = new THREE.Group();
  rightIndexFinger.position.set(0.017, -RIG_DIMENSIONS.handLength * 0.5, 0);
  const fingerAngle = THREE.MathUtils.lerp(0.75, -0.22, pose.rightIndexFinger);
  rightIndexFinger.rotation.set(fingerAngle, 0, 0);
  rightWrist.add(rightIndexFinger);

  const leftHip = new THREE.Group();
  leftHip.position.set(RIG_DIMENSIONS.hipHalfWidth, 0, 0);
  leftHip.rotation.set(...pose.leftHip);
  pelvis.add(leftHip);

  const leftKnee = new THREE.Group();
  leftKnee.position.set(0, -RIG_DIMENSIONS.kneeToHip, 0);
  leftKnee.rotation.set(...pose.leftKnee);
  leftHip.add(leftKnee);

  const leftAnkle = new THREE.Group();
  leftAnkle.position.set(0, -RIG_DIMENSIONS.ankleToKnee, 0);
  leftAnkle.rotation.set(...pose.leftAnkle);
  leftKnee.add(leftAnkle);

  const rightHip = new THREE.Group();
  rightHip.position.set(-RIG_DIMENSIONS.hipHalfWidth, 0, 0);
  rightHip.rotation.set(...pose.rightHip);
  pelvis.add(rightHip);

  const rightKnee = new THREE.Group();
  rightKnee.position.set(0, -RIG_DIMENSIONS.kneeToHip, 0);
  rightKnee.rotation.set(...pose.rightKnee);
  rightHip.add(rightKnee);

  const rightAnkle = new THREE.Group();
  rightAnkle.position.set(0, -RIG_DIMENSIONS.ankleToKnee, 0);
  rightAnkle.rotation.set(...pose.rightAnkle);
  rightKnee.add(rightAnkle);

  root.updateMatrixWorld(true);

  const headBox = getWorldBBox(
    headGroup,
    getSculptedHeadGeometry(RIG_DIMENSIONS.headRadius),
  );
  const footGeo = getSculptedFootGeometry(RIG_DIMENSIONS.footSoleHeight);
  const leftFootBox = getWorldBBox(leftAnkle, footGeo);
  const rightFootBox = getWorldBBox(rightAnkle, footGeo);
  const leftHandBox = getWorldBBox(
    leftWrist,
    getHandPalmGeometry(RIG_DIMENSIONS.handLength, true),
  );
  const rightPalmBox = getWorldBBox(
    rightWrist,
    getHandPalmGeometry(RIG_DIMENSIONS.handLength, false),
  );
  const rightFingerBox = getWorldBBox(
    rightIndexFinger,
    getFingerGeometry(RIG_DIMENSIONS.handLength * 0.48, 0.0085),
  );
  const kneeGeo = getJointSphereGeometry(0.048);
  const leftKneeBox = getWorldBBox(leftKnee, kneeGeo);
  const rightKneeBox = getWorldBBox(rightKnee, kneeGeo);

  const torsoDir = new THREE.Vector3(0, 1, 0).transformDirection(
    torso.matrixWorld,
  );
  const torsoPitchDeg =
    (Math.acos(THREE.MathUtils.clamp(torsoDir.y, -1, 1)) * 180) / Math.PI;

  return {
    headMinY: headBox.min.y,
    leftFootMinY: leftFootBox.min.y,
    rightFootMinY: rightFootBox.min.y,
    leftKneeMinY: leftKneeBox.min.y,
    rightKneeMinY: rightKneeBox.min.y,
    leftHandMinY: leftHandBox.min.y,
    rightHandMinY: Math.min(rightPalmBox.min.y, rightFingerBox.min.y),
    leftHandCenter: leftHandBox.getCenter(new THREE.Vector3()),
    rightHandCenter: rightPalmBox.getCenter(new THREE.Vector3()),
    leftKneeCenter: new THREE.Vector3().setFromMatrixPosition(
      leftKnee.matrixWorld,
    ),
    rightKneeCenter: new THREE.Vector3().setFromMatrixPosition(
      rightKnee.matrixWorld,
    ),
    torsoPitchDeg,
  };
}

describe("Challenger boundary & differential probes: Qibla and orientation", () => {
  test("handles antipodal, polar, equatorial, and antimeridian coordinates without NaN or -0", () => {
    const edgeCases: Array<[number, number]> = [
      [-KAABAH_LAT_DEG, KAABAH_LNG_DEG - 180], // Antipode
      [-KAABAH_LAT_DEG, KAABAH_LNG_DEG + 180],
      [0, 0],
      [0, 180],
      [0, -180],
      [90, 0],
      [-90, 0],
      [-6.2, -179.999],
      [-6.2, 179.999],
    ];

    for (const [lat, lng] of edgeCases) {
      const info = computeQiblaInfo(lat, lng);
      expect(Number.isFinite(info.bearingDeg)).toBe(true);
      expect(Object.is(info.bearingDeg, -0)).toBe(false);
      expect(info.bearingDeg).toBeGreaterThanOrEqual(0);
      expect(info.bearingDeg).toBeLessThan(360);
      expect(Number.isFinite(info.distanceKm)).toBe(true);
      expect(info.distanceKm).toBeGreaterThanOrEqual(0);
    }

    // Antimeridian continuity
    const bNeg = calculateQiblaBearingDeg(-6.2, -179.999);
    const bPos = calculateQiblaBearingDeg(-6.2, 179.999);
    expect(Math.abs(normalizeAngleDiff(bPos, bNeg))).toBeLessThan(0.01);

    // Ka'bah 50m boundary
    expect(computeQiblaInfo(KAABAH_LAT_DEG + 0.0001, KAABAH_LNG_DEG).isAtKaabah).toBe(true);
    expect(computeQiblaInfo(KAABAH_LAT_DEG + 0.0005, KAABAH_LNG_DEG).isAtKaabah).toBe(false);

    // All 14 Indonesian cities have finite distance > 5000 km
    for (const city of INDONESIAN_CITIES) {
      expect(calculateQiblaDistanceKm(city.lat, city.lng)).toBeGreaterThan(5000);
    }
  });

  test("extractCompassHeading & normalizeAngleDiff handle tricky boundary payloads", () => {
    expect(Object.is(extractCompassHeading({ webkitCompassHeading: -0 }), -0)).toBe(false);
    expect(extractCompassHeading({ webkitCompassHeading: -15 })).toBe(345);
    expect(extractCompassHeading({ webkitCompassHeading: Number.POSITIVE_INFINITY, alpha: 90 })).toBe(270);
    expect(extractCompassHeading({ alpha: -15 })).toBe(15);
    expect(extractCompassHeading({ alpha: 720 })).toBe(0);
    expect(extractCompassHeading({ webkitCompassHeading: Number.NEGATIVE_INFINITY })).toBeNull();

    expect(normalizeAngleDiff(359, 1)).toBe(-2);
    expect(normalizeAngleDiff(1, 359)).toBe(2);
    expect(normalizeAngleDiff(0, 180)).toBe(180);
    expect(normalizeAngleDiff(-180, 0)).toBe(180);
  });
});

describe("Challenger regression: 3D forward kinematics & floor contact invariants", () => {
  test("standing poses place both soles flush on sajadah (|footMinY| <= 0.02m)", () => {
    const standingIds = new Set([
      "niat-berdiri",
      "takbiratul-ihram",
      "bersedekap-alfatihah",
      "rukuk",
      "itidal",
    ]);

    for (const stage of PRAYER_STAGES) {
      if (!standingIds.has(stage.id)) continue;
      for (const gender of ["male", "female"] as PrayerGender[]) {
        const fk = evaluatePoseFK(stage.poses[gender]);
        expect(Math.abs(fk.leftFootMinY)).toBeLessThanOrEqual(0.02);
        expect(Math.abs(fk.rightFootMinY)).toBeLessThanOrEqual(0.02);
      }
    }
  });

  test("no stage buries hands, knees, head, or feet deep below the floor (y < -0.03m relative to sajadah)", () => {
    for (const stage of PRAYER_STAGES) {
      for (const gender of ["male", "female"] as PrayerGender[]) {
        const fk = evaluatePoseFK(stage.poses[gender]);
        expect(fk.headMinY).toBeGreaterThanOrEqual(-0.03);
        expect(fk.leftHandMinY).toBeGreaterThanOrEqual(-0.03);
        expect(fk.rightHandMinY).toBeGreaterThanOrEqual(-0.03);
        expect(fk.leftKneeMinY).toBeGreaterThanOrEqual(-0.03);
        expect(fk.rightKneeMinY).toBeGreaterThanOrEqual(-0.03);
        expect(fk.leftFootMinY).toBeGreaterThanOrEqual(-0.03);
        expect(fk.rightFootMinY).toBeGreaterThanOrEqual(-0.03);
      }
    }
  });

  test("sujud-1 and sujud-2 place forehead, hands, knees, and toes near sajadah top (y=0) without floating > 4cm or clipping < -3cm", () => {
    for (const stageId of ["sujud-1", "sujud-2"] as const) {
      const stage = PRAYER_STAGES.find((s) => s.id === stageId)!;
      for (const gender of ["male", "female"] as PrayerGender[]) {
        const fk = evaluatePoseFK(stage.poses[gender]);
        for (const y of [
          fk.headMinY,
          fk.leftHandMinY,
          fk.rightHandMinY,
          fk.leftKneeMinY,
          fk.rightKneeMinY,
          fk.leftFootMinY,
          fk.rightFootMinY,
        ]) {
          expect(y).toBeGreaterThanOrEqual(-0.03);
          expect(y).toBeLessThanOrEqual(0.04);
        }
      }
    }
  });

  test("rukuk maintains ~90deg torso pitch and positions palms close to knees (<= 0.10m)", () => {
    const rukuk = PRAYER_STAGES.find((s) => s.id === "rukuk")!;
    for (const gender of ["male", "female"] as PrayerGender[]) {
      const fk = evaluatePoseFK(rukuk.poses[gender]);
      expect(fk.torsoPitchDeg).toBeGreaterThanOrEqual(80);
      expect(fk.torsoPitchDeg).toBeLessThanOrEqual(100);
      expect(fk.leftHandCenter.distanceTo(fk.leftKneeCenter)).toBeLessThanOrEqual(0.1);
      expect(fk.rightHandCenter.distanceTo(fk.rightKneeCenter)).toBeLessThanOrEqual(0.1);
    }
  });
});
