import { describe, expect, it } from "vitest";
import {
  dayOfYear,
  elevationCurve,
  formatDelta,
  formatDuration,
  formatSunTime,
  geoFromAttributes,
  nextSolstice,
  splitByPhase,
  sunDay,
  sunPhase,
  sunPosition,
  yearDayLengths,
} from "./sun";

const PRAHA = { lat: 50.0755, lon: 14.4378 };
const MIN = 60_000;

/** Minuty od půlnoci UTC (testy nezávisí na časovém pásmu stroje). */
const utcMin = (d: Date | null) => (d ? d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60 : NaN);

describe("sunDay", () => {
  it("Praha 17. 12. 2026: východ ~6:59 UTC, západ ~15:01 UTC, poledne ~10:59 UTC", () => {
    const day = sunDay(new Date(Date.UTC(2026, 11, 17, 12)), PRAHA);
    expect(Math.abs(utcMin(day.sunrise) - (6 * 60 + 59))).toBeLessThan(4);
    expect(Math.abs(utcMin(day.sunset) - (15 * 60 + 1))).toBeLessThan(4);
    expect(Math.abs(utcMin(day.noon) - (10 * 60 + 59))).toBeLessThan(3);
    expect(day.noonElevation).toBeGreaterThan(16);
    expect(day.noonElevation).toBeLessThan(17);
    expect(day.dayLength / MIN).toBeGreaterThan(8 * 60);
    expect(day.dayLength / MIN).toBeLessThan(8 * 60 + 8);
    // svítání před východem, soumrak po západu
    expect(day.dawn!.getTime()).toBeLessThan(day.sunrise!.getTime());
    expect(day.dusk!.getTime()).toBeGreaterThan(day.sunset!.getTime());
  });

  it("letní slunovrat v Praze: den kolem 16 h 22 min", () => {
    const day = sunDay(new Date(Date.UTC(2026, 5, 21, 12)), PRAHA);
    expect(Math.abs(day.dayLength / MIN - (16 * 60 + 22))).toBeLessThan(4);
  });

  it("polární noc a polární den", () => {
    const north = { lat: 78.2, lon: 15.6 };
    const winter = sunDay(new Date(Date.UTC(2026, 11, 21, 12)), north);
    expect(winter.sunrise).toBeNull();
    expect(winter.dayLength).toBe(0);
    const summer = sunDay(new Date(Date.UTC(2026, 5, 21, 12)), north);
    expect(summer.sunset).toBeNull();
    expect(summer.dayLength).toBe(24 * 60 * MIN);
  });
});

describe("sunPosition", () => {
  it("v poledne je slunce na jihu a ve výšce z sunDay", () => {
    const day = sunDay(new Date(Date.UTC(2026, 11, 17, 12)), PRAHA);
    const pos = sunPosition(day.noon, PRAHA);
    expect(Math.abs(pos.azimuth - 180)).toBeLessThan(1);
    expect(pos.elevation).toBeCloseTo(day.noonElevation, 5);
  });

  it("při východu je výška kolem −0,83° a slunce na jihovýchodě", () => {
    const day = sunDay(new Date(Date.UTC(2026, 11, 17, 12)), PRAHA);
    const pos = sunPosition(day.sunrise!, PRAHA);
    expect(Math.abs(pos.elevation + 0.833)).toBeLessThan(0.3);
    expect(pos.azimuth).toBeGreaterThan(120);
    expect(pos.azimuth).toBeLessThan(135);
  });
});

describe("křivka a fáze", () => {
  it("sunPhase podle výšky", () => {
    expect(sunPhase(20)).toBe("day");
    expect(sunPhase(3)).toBe("golden");
    expect(sunPhase(-3)).toBe("civil");
    expect(sunPhase(-9)).toBe("nautical");
    expect(sunPhase(-30)).toBe("night");
  });

  it("elevationCurve má body 0–24 h a splitByPhase úseky navazují", () => {
    const pts = elevationCurve(new Date(2026, 11, 17), PRAHA, 10);
    expect(pts).toHaveLength(145);
    expect(pts[0].h).toBe(0);
    expect(pts[pts.length - 1].h).toBe(24);
    const segs = splitByPhase(pts);
    expect(segs.map((s) => s.phase)).toEqual(["night", "nautical", "civil", "golden", "day", "golden", "civil", "nautical", "night"]);
    for (let i = 1; i < segs.length; i++) {
      const prevEnd = segs[i - 1].points[segs[i - 1].points.length - 1];
      expect(segs[i].points[0]).toBe(prevEnd);
    }
    expect(segs.reduce((n, s) => n + s.points.length, 0)).toBe(pts.length + segs.length - 1);
  });
});

describe("rok", () => {
  it("yearDayLengths: 365 dní, minimum kolem 21. 12., maximum kolem 21. 6.", () => {
    const l = yearDayLengths(2026, PRAHA);
    expect(l).toHaveLength(365);
    const min = l.indexOf(Math.min(...l));
    const max = l.indexOf(Math.max(...l));
    expect(Math.abs(min - dayOfYear(new Date(2026, 11, 21)))).toBeLessThanOrEqual(2);
    expect(Math.abs(max - dayOfYear(new Date(2026, 5, 21)))).toBeLessThanOrEqual(2);
  });

  it("dayOfYear", () => {
    expect(dayOfYear(new Date(2026, 0, 1, 15))).toBe(0);
    expect(dayOfYear(new Date(2026, 11, 31, 1))).toBe(364);
    expect(dayOfYear(new Date(2028, 11, 31))).toBe(365);
  });

  it("nextSolstice: ze 17. 12. za 4 dny zimní, z 1. 3. letní", () => {
    const w = nextSolstice(new Date(2026, 11, 17, 10), PRAHA);
    expect(w.days).toBe(4);
    expect(w.kind).toBe("winter");
    expect(w.date.getDate()).toBe(21);
    const s = nextSolstice(new Date(2026, 2, 1), PRAHA);
    expect(s.kind).toBe("summer");
    expect(s.date.getMonth()).toBe(5);
    // jižní polokoule: prosincový slunovrat je letní
    expect(nextSolstice(new Date(2026, 11, 17), { lat: -33.9, lon: 18.4 }).kind).toBe("summer");
  });
});

describe("formátování", () => {
  it("časy a délky", () => {
    expect(formatSunTime(new Date(2026, 0, 1, 7, 5))).toBe("7:05");
    expect(formatSunTime(null)).toBe("–");
    expect(formatDuration((8 * 60 + 6) * MIN)).toBe("8 h 06 min");
    expect(formatDelta(-42_000)).toBe("−42 s");
    expect(formatDelta(72_000)).toBe("+1 min 12 s");
    expect(formatDelta(200)).toBe("±0 s");
  });

  it("geoFromAttributes", () => {
    expect(geoFromAttributes({ latitude: 50.1, longitude: 14.4 })).toEqual({ lat: 50.1, lon: 14.4 });
    expect(geoFromAttributes({ latitude: "x" })).toBeNull();
    expect(geoFromAttributes(undefined)).toBeNull();
  });
});
