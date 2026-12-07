export const RIG_DIMENSIONS = {
  sajadahTopY: 0.014, // World Y of sajadah top surface (= rootGroup Y)
  footSoleHeight: 0.055, // Ankle joint center down to sole bottom
  ankleToKnee: 0.41, // Shin length (knee pivot to ankle pivot)
  kneeToHip: 0.41, // Thigh length (hip pivot to knee pivot)
  hipHalfWidth: 0.095, // +/- X hip offset from pelvis center
  pelvisToTorsoPivot: 0.08, // Pelvis pivot up to lower torso pivot
  torsoHeight: 0.46, // Torso pivot up to neck base
  neckHeight: 0.085, // Neck base up to head center/neckHead pivot
  headRadius: 0.105, // Head sphere/cranium radius
  shoulderYInTorso: 0.41, // Shoulder pivot Y relative to torsoGroup
  shoulderHalfWidth: 0.185, // +/- X shoulder offset from torso center
  upperArmLength: 0.27, // Shoulder pivot to elbow pivot
  forearmLength: 0.25, // Elbow pivot to wrist/hand base
  handLength: 0.16, // Wrist to fingertip length
  standingPelvisY: 0.875, // footSoleHeight + ankleToKnee + kneeToHip
} as const;

export type PrayerGender = "male" | "female";

export type Vec3Tuple = [number, number, number]; // [rx, ry, rz] in radians

export type PrayerStageId =
  | "niat-berdiri"
  | "takbiratul-ihram"
  | "doa-iftitah"
  | "bersedekap-alfatihah"
  | "surah-pendek"
  | "rukuk"
  | "itidal"
  | "sujud-1"
  | "duduk-iftirasy"
  | "sujud-2"
  | "duduk-tawarruk"
  | "salam";

export interface PrayerJointPose {
  pelvisPosY: number; // Pelvis root Y relative to rootGroup (meters; rootGroup y=0 equals sajadah top surface at world y=0.014)
  pelvisPosZ: number; // Pelvis root Z offset on sajadah (meters; negative shifts back so sujud head stays on mat)
  pelvis: Vec3Tuple;
  torso: Vec3Tuple;
  neckHead: Vec3Tuple;
  leftShoulder: Vec3Tuple;
  leftElbow: Vec3Tuple;
  leftWrist: Vec3Tuple;
  rightShoulder: Vec3Tuple;
  rightElbow: Vec3Tuple;
  rightWrist: Vec3Tuple;
  rightIndexFinger: number; // 0 = relaxed/curled in fist, 1 = extended pointing forward (Tahiyat isyarat)
  leftHip: Vec3Tuple;
  leftKnee: Vec3Tuple;
  leftAnkle: Vec3Tuple;
  rightHip: Vec3Tuple;
  rightKnee: Vec3Tuple;
  rightAnkle: Vec3Tuple;
}

export interface PrayerFiqhNotes {
  male: string;
  female: string;
  commonNote: string;
}

export interface PrayerStage {
  stepNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
  id: PrayerStageId;
  name: string;
  shortLabel: string;
  durationSec: number;
  arabicText: string;
  latinText: string;
  indonesianTranslation: string;
  postureSummary: string;
  fiqhDifferences: PrayerFiqhNotes;
  poses: Record<PrayerGender, PrayerJointPose>;
}

export type CameraViewPreset = "three-quarter" | "side" | "front" | "top";

export interface IndonesianCityPreset {
  id: string;
  name: string;
  province: string;
  lat: number;
  lng: number;
}

export interface QiblaInfo {
  bearingDeg: number; // [0, 360) clockwise from True North
  distanceKm: number; // >= 0 km to Masjidil Haram
  cardinalLabel: string; // e.g., "Barat Laut"
  isAtKaabah: boolean; // distanceKm < 0.05
}
