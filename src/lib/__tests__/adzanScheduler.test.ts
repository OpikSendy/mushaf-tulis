import { describe, expect, test } from "bun:test";
import {
  computeNextPrayerSummary,
  computeNextScheduledEvent,
} from "../../../electron/scheduler";
import { DEFAULT_DESKTOP_PREFS } from "@/types/desktop";

describe("Electron AdzanScheduler", () => {
  test("schedules pre-reminder 10 minutes before Dzuhur when enabled", () => {
    // 2026-12-21 11:00:00 WIB -> 04:00:00Z
    const now = new Date("2026-12-21T04:00:00.000Z");
    const event = computeNextScheduledEvent(DEFAULT_DESKTOP_PREFS, now);

    expect(event).not.toBeNull();
    expect(event?.payload.prayerId).toBe("dzuhur");
    expect(event?.payload.kind).toBe("pre-reminder");
    expect(event?.payload.cityName).toBe("Jakarta");
    expect(event?.triggerAt.getTime()).toBeGreaterThan(now.getTime());
  });

  test("skips disabled prayers and schedules exact adzan when preReminderMinutes is 0", () => {
    const now = new Date("2026-12-21T04:00:00.000Z");
    const prefs = {
      ...DEFAULT_DESKTOP_PREFS,
      preReminderMinutes: 0 as const,
      enabledPrayers: {
        ...DEFAULT_DESKTOP_PREFS.enabledPrayers,
        dzuhur: false,
      },
    };
    const event = computeNextScheduledEvent(prefs, now);

    expect(event).not.toBeNull();
    expect(event?.payload.prayerId).toBe("ashar");
    expect(event?.payload.kind).toBe("adzan");
  });

  test("rolls over to tomorrow Subuh after Isya", () => {
    // 2026-12-21 22:00:00 WIB -> 15:00:00Z
    const nightNow = new Date("2026-12-21T15:00:00.000Z");
    const summary = computeNextPrayerSummary(DEFAULT_DESKTOP_PREFS, nightNow);
    const event = computeNextScheduledEvent(DEFAULT_DESKTOP_PREFS, nightNow);

    expect(summary.prayerId).toBe("subuh");
    expect(event?.payload.prayerId).toBe("subuh");
  });
});
