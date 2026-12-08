import { describe, expect, test } from "bun:test";
import { INDONESIAN_CITIES } from "@/data/indonesianCities";
import {
  computeDailyPrayerSchedule,
  computeMonthlyPrayerSchedule,
  formatCountdown,
  getIndonesianTimeZoneForLng,
} from "@/lib/prayerTimes";

describe("Kemenag RI prayer time calculations", () => {
  test("computes ordered 6 prayer slots for Jakarta on 8 Dec 2026", () => {
    const jakarta = INDONESIAN_CITIES.find((c) => c.id === "jakarta")!;
    // 08:35:54 WIB (UTC+7 -> 01:35:54Z)
    const sampleNow = new Date("2026-12-08T01:35:54.000Z");
    const schedule = computeDailyPrayerSchedule(jakarta.lat, jakarta.lng, sampleNow);

    expect(schedule.timeZone).toBe("Asia/Jakarta");
    expect(schedule.slots).toHaveLength(6);

    for (let i = 0; i < schedule.slots.length - 1; i++) {
      expect(schedule.slots[i].time.getTime()).toBeLessThan(
        schedule.slots[i + 1].time.getTime(),
      );
    }

    expect(schedule.nextPrayer.id).toBe("dzuhur");
    expect(schedule.nextPrayer.isTomorrow).toBe(false);
    expect(schedule.isNight).toBe(false);
    expect(schedule.sunArcT).toBeGreaterThan(schedule.slots[1].arcT);
    expect(schedule.sunArcT).toBeLessThan(schedule.slots[2].arcT);
  });

  test("rolls over to tomorrow Subuh and marks night state after Isya", () => {
    const jakarta = INDONESIAN_CITIES.find((c) => c.id === "jakarta")!;
    // 22:00:00 WIB (15:00:00Z)
    const nightNow = new Date("2026-12-08T15:00:00.000Z");
    const schedule = computeDailyPrayerSchedule(jakarta.lat, jakarta.lng, nightNow);

    expect(schedule.nextPrayer.id).toBe("subuh");
    expect(schedule.nextPrayer.isTomorrow).toBe(true);
    expect(schedule.isNight).toBe(true);
    expect(schedule.sunArcT).toBeGreaterThan(0.91);
  });

  test("maps Indonesian longitudes to WIB, WITA, and WIT correctly", () => {
    expect(getIndonesianTimeZoneForLng(106.8456)).toBe("Asia/Jakarta");
    expect(getIndonesianTimeZoneForLng(119.4327)).toBe("Asia/Makassar");
    expect(getIndonesianTimeZoneForLng(140.669)).toBe("Asia/Jayapura");
  });

  test("formats countdown and monthly schedule accurately", () => {
    expect(formatCountdown((3 * 3600 + 13 * 60 + 20) * 1000)).toBe("03:13:20");

    const jakarta = INDONESIAN_CITIES.find((c) => c.id === "jakarta")!;
    const monthly = computeMonthlyPrayerSchedule(
      jakarta.lat,
      jakarta.lng,
      new Date("2026-12-08T01:35:54.000Z"),
    );
    expect(monthly.rows).toHaveLength(31);
    expect(monthly.rows[7].isToday).toBe(true);
  });
});
