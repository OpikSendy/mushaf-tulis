import { describe, expect, test } from "bun:test";
import { PRAYER_STAGES } from "@/data/prayerStages";
import { RIG_DIMENSIONS, type PrayerJointPose, type Vec3Tuple } from "@/types/prayer";

const EXPECTED_STAGE_IDS = [
  "niat-berdiri",
  "takbiratul-ihram",
  "doa-iftitah",
  "bersedekap-alfatihah",
  "surah-pendek",
  "rukuk",
  "itidal",
  "sujud-1",
  "duduk-iftirasy",
  "sujud-2",
  "duduk-tawarruk",
  "salam",
] as const;

const JOINT_TUPLE_KEYS: Array<
  keyof Omit<PrayerJointPose, "pelvisPosY" | "pelvisPosZ" | "rightIndexFinger">
> = [
  "pelvis",
  "torso",
  "neckHead",
  "leftShoulder",
  "leftElbow",
  "leftWrist",
  "rightShoulder",
  "rightElbow",
  "rightWrist",
  "leftHip",
  "leftKnee",
  "leftAnkle",
  "rightHip",
  "rightKnee",
  "rightAnkle",
];

function expectFiniteTuple(tuple: Vec3Tuple) {
  expect(Array.isArray(tuple)).toBe(true);
  expect(tuple).toHaveLength(3);
  for (const val of tuple) {
    expect(typeof val).toBe("number");
    expect(Number.isFinite(val)).toBe(true);
  }
}

function expectUntruncatedText(text: string) {
  expect(typeof text).toBe("string");
  expect(text.trim().length).toBeGreaterThan(0);
  expect(text.includes("...")).toBe(false);
  expect(text.includes("…")).toBe(false);
}

describe("Canonical 12 prayer stages", () => {
  test("contains exactly 12 ordered stages with stepNumber 1..12 and canonical unique IDs", () => {
    expect(PRAYER_STAGES).toHaveLength(12);

    const ids = PRAYER_STAGES.map((stage) => stage.id);
    expect(new Set(ids).size).toBe(12);

    PRAYER_STAGES.forEach((stage, index) => {
      expect(stage.stepNumber).toBe((index + 1) as typeof stage.stepNumber);
      expect(stage.id).toBe(EXPECTED_STAGE_IDS[index]);
      expect(stage.durationSec).toBeGreaterThan(0);
      expect(Number.isFinite(stage.durationSec)).toBe(true);
    });
  });

  test("contains complete untruncated Arabic, Latin, Indonesian translation, posture summary, and fiqh notes", () => {
    for (const stage of PRAYER_STAGES) {
      expectUntruncatedText(stage.name);
      expectUntruncatedText(stage.shortLabel);
      expectUntruncatedText(stage.arabicText);
      expectUntruncatedText(stage.latinText);
      expectUntruncatedText(stage.indonesianTranslation);
      expectUntruncatedText(stage.postureSummary);
      expectUntruncatedText(stage.fiqhDifferences.male);
      expectUntruncatedText(stage.fiqhDifferences.female);
      expectUntruncatedText(stage.fiqhDifferences.commonNote);
    }

    const alFatihahStage = PRAYER_STAGES.find(
      (stage) => stage.id === "bersedekap-alfatihah",
    );
    expect(alFatihahStage).toBeDefined();
    expect(alFatihahStage!.arabicText).toContain("بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ");
    expect(alFatihahStage!.arabicText).toContain("الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ");
    expect(alFatihahStage!.arabicText).toContain("مَالِكِ يَوْمِ الدِّينِ");
    expect(alFatihahStage!.arabicText).toContain("إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ");
    expect(alFatihahStage!.arabicText).toContain("اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ");
    expect(alFatihahStage!.arabicText).toContain("وَلَا الضَّالِّينَ");

    const tawarrukStage = PRAYER_STAGES.find(
      (stage) => stage.id === "duduk-tawarruk",
    );
    expect(tawarrukStage).toBeDefined();
    expect(tawarrukStage!.arabicText).toContain("التَّحِيَّاتُ الْمُبَارَكَاتُ");
    expect(tawarrukStage!.arabicText).toContain("أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا اللَّهُ");
    expect(tawarrukStage!.arabicText).toContain("اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ");
    expect(tawarrukStage!.arabicText).toContain("عَلَى آلِ إِبْرَاهِيمَ");
    expect(tawarrukStage!.arabicText).toContain("إِنَّكَ حَمِيدٌ مَجِيدٌ");
  });

  test("validates male and female pose kinematics, standingPelvisY invariant, and Tahiyat isyarat", () => {
    const standingStages = new Set([
      "niat-berdiri",
      "takbiratul-ihram",
      "bersedekap-alfatihah",
      "rukuk",
      "itidal",
    ]);

    for (const stage of PRAYER_STAGES) {
      for (const gender of ["male", "female"] as const) {
        const pose = stage.poses[gender];
        expect(Number.isFinite(pose.pelvisPosY)).toBe(true);
        expect(pose.pelvisPosY).toBeGreaterThan(0);
        expect(Number.isFinite(pose.pelvisPosZ)).toBe(true);
        expect(Number.isFinite(pose.rightIndexFinger)).toBe(true);

        for (const key of JOINT_TUPLE_KEYS) {
          expectFiniteTuple(pose[key]);
        }

        if (standingStages.has(stage.id)) {
          expect(pose.pelvisPosY).toBe(RIG_DIMENSIONS.standingPelvisY);
        }

        if (stage.id === "duduk-tawarruk") {
          expect(pose.rightIndexFinger).toBe(1);
        } else {
          expect(pose.rightIndexFinger).toBe(0);
        }
      }
    }

    const sujud1 = PRAYER_STAGES.find((stage) => stage.id === "sujud-1")!;
    expect(sujud1.poses.male.leftShoulder[2]).toBeGreaterThan(
      sujud1.poses.female.leftShoulder[2],
    );
  });
});
