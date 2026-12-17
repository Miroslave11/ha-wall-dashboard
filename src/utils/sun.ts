/**
 * Výpočty polohy slunce (algoritmus NOAA, přesnost na jednotky minut) pro okno Slunce.
 * Vše čistě z data a zeměpisné polohy, takže funguje i offline a v demu.
 */

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;

/** Výška slunce pro východ/západ (refrakce + poloměr kotouče) a pro soumraky. */
export const SUN_ALT = { rise: -0.833, civil: -6, nautical: -12, astronomical: -18 } as const;

export interface GeoPoint {
  lat: number;
  lon: number;
}

/** Julianské století od J2000.0. */
function julianCentury(ms: number): number {
  return (ms / DAY_MS + 2440587.5 - 2451545) / 36525;
}

/** Deklinace slunce (°) a časová rovnice (min) pro daný okamžik. */
function solarParams(ms: number): { decl: number; eqTime: number } {
  const t = julianCentury(ms);
  const l0 = (280.46646 + t * (36000.76983 + t * 0.0003032)) % 360;
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c =
    Math.sin(m * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * m * RAD) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * m * RAD) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const lambda = l0 + c - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) / RAD;
  const y = Math.tan((eps / 2) * RAD) ** 2;
  const eqTime =
    (4 / RAD) *
    (y * Math.sin(2 * l0 * RAD) -
      2 * e * Math.sin(m * RAD) +
      4 * e * y * Math.sin(m * RAD) * Math.cos(2 * l0 * RAD) -
      0.5 * y * y * Math.sin(4 * l0 * RAD) -
      1.25 * e * e * Math.sin(2 * m * RAD));
  return { decl, eqTime };
}

/** Výška nad obzorem (°, bez refrakce) a azimut (° od severu po směru hodin) v daném okamžiku. */
export function sunPosition(date: Date, { lat, lon }: GeoPoint): { elevation: number; azimuth: number } {
  const ms = date.getTime();
  const { decl, eqTime } = solarParams(ms);
  const utcMin = ((ms % DAY_MS) + DAY_MS) % DAY_MS / 60000;
  const trueSolar = (((utcMin + eqTime + 4 * lon) % 1440) + 1440) % 1440;
  const hourAngle = trueSolar / 4 - 180;
  const cosZen =
    Math.sin(lat * RAD) * Math.sin(decl * RAD) + Math.cos(lat * RAD) * Math.cos(decl * RAD) * Math.cos(hourAngle * RAD);
  const zenith = Math.acos(Math.min(1, Math.max(-1, cosZen))) / RAD;
  const elevation = 90 - zenith;
  const azDen = Math.cos(lat * RAD) * Math.sin(zenith * RAD);
  let azimuth = 180;
  if (Math.abs(azDen) > 1e-9) {
    const cosAz = (Math.sin(lat * RAD) * Math.cos(zenith * RAD) - Math.sin(decl * RAD)) / azDen;
    const a = Math.acos(Math.min(1, Math.max(-1, cosAz))) / RAD;
    azimuth = hourAngle > 0 ? (a + 180) % 360 : (540 - a) % 360;
  }
  return { elevation, azimuth };
}

/** Události jednoho dne. Chybějící čas (polární den/noc) = null. */
export interface SunDay {
  /** Začátek občanského svítání (slunce −6°). */
  dawn: Date | null;
  sunrise: Date | null;
  noon: Date;
  sunset: Date | null;
  /** Konec občanského soumraku (slunce −6°). */
  dusk: Date | null;
  /** Výška slunce v poledne (°). */
  noonElevation: number;
  /** Délka dne (východ → západ) v ms; polární den = 24 h, polární noc = 0. */
  dayLength: number;
}

/** Půlnoc místního kalendářního dne v UTC (základ pro výpočet časů dne). */
function utcDayStart(date: Date): number {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Časy slunce pro místní kalendářní den `date`. */
export function sunDay(date: Date, geo: GeoPoint): SunDay {
  const base = utcDayStart(date);
  // poledne: dvě iterace (časová rovnice se počítá pro odhadnutý okamžik poledne)
  let noonMin = 720 - 4 * geo.lon;
  for (let i = 0; i < 2; i++) noonMin = 720 - 4 * geo.lon - solarParams(base + noonMin * 60000).eqTime;
  const noonMs = base + noonMin * 60000;
  const { decl } = solarParams(noonMs);
  const phi = geo.lat * RAD;
  const d = decl * RAD;
  const at = (alt: number): [Date | null, Date | null, number] => {
    const cosH = (Math.sin(alt * RAD) - Math.sin(phi) * Math.sin(d)) / (Math.cos(phi) * Math.cos(d));
    if (cosH >= 1) return [null, null, 0];
    if (cosH <= -1) return [null, null, DAY_MS];
    const h = Math.acos(cosH) / RAD;
    return [new Date(noonMs - h * 4 * 60000), new Date(noonMs + h * 4 * 60000), h * 8 * 60000];
  };
  const [sunrise, sunset, dayLength] = at(SUN_ALT.rise);
  const [dawn, dusk] = at(SUN_ALT.civil);
  return {
    dawn,
    sunrise,
    noon: new Date(noonMs),
    sunset,
    dusk,
    noonElevation: sunPosition(new Date(noonMs), geo).elevation,
    dayLength,
  };
}

/** Fáze dne podle výšky slunce (barva křivky v grafu). */
export type SunPhase = "day" | "golden" | "civil" | "nautical" | "night";

export function sunPhase(elevation: number): SunPhase {
  if (elevation >= 6) return "day";
  if (elevation >= SUN_ALT.rise) return "golden";
  if (elevation >= SUN_ALT.civil) return "civil";
  if (elevation >= SUN_ALT.nautical) return "nautical";
  return "night";
}

/** Bod křivky dne: hodina od místní půlnoci (0–24) a výška slunce. */
export interface ElevationPoint {
  h: number;
  elevation: number;
}

/** Výška slunce během místního dne `date` po `stepMin` minutách (včetně 24:00). */
export function elevationCurve(date: Date, geo: GeoPoint, stepMin = 10): ElevationPoint[] {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const out: ElevationPoint[] = [];
  for (let m = 0; m <= 1440; m += stepMin) {
    out.push({ h: m / 60, elevation: sunPosition(new Date(start + m * 60000), geo).elevation });
  }
  return out;
}

/** Úseky křivky se stejnou fází (pro obarvení). Sousední úseky sdílejí krajní bod, aby křivka nebyla přerušená. */
export function splitByPhase(points: ElevationPoint[]): Array<{ phase: SunPhase; points: ElevationPoint[] }> {
  const segs: Array<{ phase: SunPhase; points: ElevationPoint[] }> = [];
  points.forEach((p, i) => {
    const phase = sunPhase(p.elevation);
    const last = segs[segs.length - 1];
    if (last && last.phase === phase) last.points.push(p);
    else segs.push({ phase, points: i > 0 ? [points[i - 1], p] : [p] });
  });
  return segs;
}

/** Délka dne (ms) pro každý den roku `year` (index 0 = 1. ledna). */
export function yearDayLengths(year: number, geo: GeoPoint): number[] {
  const out: number[] = [];
  for (let d = new Date(year, 0, 1, 12); d.getFullYear() === year; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 12)) {
    out.push(sunDay(d, geo).dayLength);
  }
  return out;
}

/** Pořadí dne v roce (0 = 1. ledna) podle místního kalendáře. */
export function dayOfYear(date: Date): number {
  return Math.round((utcDayStart(date) - Date.UTC(date.getFullYear(), 0, 1)) / DAY_MS);
}

/**
 * Nejbližší slunovrat od `date` (včetně dneška): extrém deklinace slunce.
 * `kind` je pro severní polokouli (zimní = nejkratší den); na jižní se prohodí.
 */
export function nextSolstice(date: Date, geo: GeoPoint): { date: Date; days: number; kind: "winter" | "summer" } {
  const declAt = (offset: number) => {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, 12);
    return solarParams(d.getTime()).decl;
  };
  let prev = declAt(-1);
  let cur = declAt(0);
  for (let i = 0; i < 370; i++) {
    const next = declAt(i + 1);
    const isMax = cur >= prev && cur > next;
    const isMin = cur <= prev && cur < next;
    if (isMax || isMin) {
      const winter = isMin === geo.lat >= 0;
      return { date: new Date(date.getFullYear(), date.getMonth(), date.getDate() + i), days: i, kind: winter ? "winter" : "summer" };
    }
    prev = cur;
    cur = next;
  }
  return { date, days: 0, kind: "winter" };
}

/** "7:40" (hodiny bez úvodní nuly); null → "–". */
export function formatSunTime(d: Date | null): string {
  if (!d) return "–";
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Délka v ms → "8 h 06 min". */
export function formatDuration(ms: number): string {
  const mins = Math.round(ms / 60000);
  return `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")} min`;
}

/** Rozdíl délek dne → "+1 min 12 s" / "−42 s". */
export function formatDelta(ms: number): string {
  const s = Math.round(ms / 1000);
  const sign = s > 0 ? "+" : s < 0 ? "−" : "±";
  const abs = Math.abs(s);
  if (abs < 60) return `${sign}${abs} s`;
  return `${sign}${Math.floor(abs / 60)} min ${abs % 60} s`;
}

/** Zeměpisná poloha z atributů entity (zone.home) nebo null. */
export function geoFromAttributes(attrs: Record<string, unknown> | undefined): GeoPoint | null {
  const lat = Number(attrs?.latitude);
  const lon = Number(attrs?.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) return null;
  return { lat, lon };
}
