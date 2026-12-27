import type { HassEntities, HassEntity } from "home-assistant-js-websocket";
import type { AlertsConfig, DashboardConfig } from "../config/types";
import type { ForecastItem } from "../ha/types";
import { czPlural, formatNumber } from "./format";

/**
 * Upozornění v horní liště: čistá logika (bez DOM), z entit, konfigurace a hodinové předpovědi.
 * Každý zdroj je samostatná funkce, `collectAlerts` je spojí a seřadí podle závažnosti.
 */

export type AlertSeverity = "danger" | "warn" | "info";

/** Ikona upozornění (názvy z components/Icon.tsx). */
export type AlertIcon =
  | "window"
  | "drop"
  | "vacuum"
  | "battery"
  | "power"
  | "flame"
  | "server"
  | "wifiOff"
  | "rain"
  | "snow"
  | "wind"
  | "thermo"
  | "storm"
  | "bell";

export interface Alert {
  /** Stálé id (pro zpoždění a klíč v seznamu). */
  id: string;
  severity: AlertSeverity;
  icon: AlertIcon;
  title: string;
  detail?: string;
  /** Ukázat až poté, co upozornění trvá tolik minut (hlídá hook useAlerts). */
  delayMin?: number;
  /** Kritický poplach (kouř, voda…): ukáže se na celou obrazovku v barvě, i když jsou jinak okna vypnutá. */
  critical?: boolean;
}

export const ALERT_DEFAULTS = {
  batteryThreshold: 20,
  unavailableMinutes: 30,
  consumableHours: 10,
  volumeThreshold: 90,
  frostBelow: -3,
  windKmh: 45,
  /** Pravděpodobnost srážek (%), od které se hlásí déšť. */
  rainProbability: 60,
  /** Kolik položek se ještě ukazuje jednotlivě; víc se sloučí do jednoho upozornění. */
  groupAbove: 3,
} as const;

const SEVERITY_ORDER: Record<AlertSeverity, number> = { danger: 0, warn: 1, info: 2 };

const DEAD = ["unavailable", "unknown", ""];

function entityName(e: HassEntity | undefined, id: string): string {
  return String(e?.attributes.friendly_name ?? id);
}

function minutesSince(iso: string | undefined, now: number): number {
  const t = Date.parse(iso ?? "");
  return Number.isFinite(t) ? Math.max(0, (now - t) / 60000) : 0;
}

/** Doba trvání pro upozornění: "25 min", "2 h 10 min", "5 h", "3 dny". */
export function formatSince(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  if (m < 24 * 60) {
    const h = Math.floor(m / 60);
    const rest = m % 60;
    return h < 6 && rest ? `${h} h ${rest} min` : `${Math.round(m / 60)} h`;
  }
  const d = Math.floor(m / (24 * 60));
  return `${d} ${czPlural(d, "den", "dny", "dní")}`;
}

function hhmm(d: Date): string {
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function num(state: string | undefined): number | null {
  const n = parseFloat(state ?? "");
  return Number.isFinite(n) ? n : null;
}

/** Více položek stejného druhu → jednotlivě, nebo (nad limit) jedno souhrnné upozornění. */
function grouped(
  items: Array<{ id: string; name: string; value: string }>,
  base: { id: string; severity: AlertSeverity; icon: AlertIcon },
  single: (name: string) => string,
  summary: (n: number) => string,
): Alert[] {
  if (!items.length) return [];
  if (items.length <= ALERT_DEFAULTS.groupAbove) {
    return items.map((i) => ({ ...base, id: `${base.id}:${i.id}`, title: single(i.name), detail: i.value }));
  }
  const shown = items.slice(0, 6).map((i) => `${i.name} (${i.value})`);
  const more = items.length - shown.length;
  return [{ ...base, title: summary(items.length), detail: shown.join(", ") + (more > 0 ? ` a ${more} další` : "") }];
}

// ---------------------------------------------------------------- kritické poplachy

/** Druhy kritických čidel: ikona a popis poplachu podle device_class. */
const CRITICAL_KINDS: Record<string, { icon: AlertIcon; detail: string }> = {
  smoke: { icon: "flame", detail: "poplach kouře" },
  gas: { icon: "storm", detail: "únik plynu" },
  carbon_monoxide: { icon: "storm", detail: "oxid uhelnatý" },
  moisture: { icon: "drop", detail: "únik vody" },
  heat: { icon: "flame", detail: "vysoká teplota" },
};

/**
 * Pomocník (input_boolean) za kritickým poplachem, který má potvrzení vypnout; jinak null.
 * Skutečná čidla (kouř, voda…) vypnout nejde, jen se potvrzují.
 */
export function alarmHelper(a: Pick<Alert, "id">): string | null {
  return a.id.startsWith("crit:input_boolean.") ? a.id.slice("crit:".length) : null;
}

/** Kritická čidla (`alerts.critical`) ve stavu "on" → poplach na celou obrazovku. */
export function criticalAlerts(ids: string[] | undefined, entities: HassEntities): Alert[] {
  return (ids ?? [])
    .map((id) => ({ id, e: entities[id] }))
    .filter(({ e }) => e?.state === "on")
    .map(({ id, e }) => {
      const kind = CRITICAL_KINDS[String(e!.attributes.device_class ?? "")] ?? { icon: "bell" as const, detail: "poplach" };
      return { id: `crit:${id}`, severity: "danger" as const, icon: kind.icon, title: entityName(e, id), detail: kind.detail, critical: true };
    });
}

// ---------------------------------------------------------------- 1. okna a dveře

export function openingAlerts(ids: string[] | undefined, entities: HassEntities, now: number): Alert[] {
  return (ids ?? [])
    .map((id) => ({ id, e: entities[id] }))
    .filter(({ e }) => e?.state === "on")
    .map(({ id, e }) => ({
      id: `open:${id}`,
      severity: "warn" as const,
      icon: "window" as const,
      title: entityName(e, id),
      detail: `otevřeno ${formatSince(minutesSince(e!.last_changed, now))}`,
    }));
}

// ---------------------------------------------------------------- 7. spotřebiče

const APPLIANCE_PROBLEM = ["error", "actionrequired", "action_required", "fault"];
const OPEN = ["on", "open", "opened"];

export function applianceAlerts(cfg: AlertsConfig, entities: HassEntities, now: number): Alert[] {
  const out: Alert[] = [];
  for (const a of cfg.appliances ?? []) {
    const e = entities[a.entity];
    const done = a.doneStates?.length ? a.doneStates : ["finished"];
    if (e && done.includes(e.state)) {
      out.push({ id: `appl:${a.entity}:done`, severity: "info", icon: "drop", title: `${a.name}: hotovo`, detail: `před ${formatSince(minutesSince(e.last_changed, now))}` });
    } else if (e && APPLIANCE_PROBLEM.includes(e.state)) {
      out.push({ id: `appl:${a.entity}:err`, severity: "warn", icon: "drop", title: `${a.name}: vyžaduje zásah`, detail: e.state === "error" ? "chyba" : "zkontrolujte spotřebič" });
    }
    // dvířka otevřená chvíli (vyndávání nádobí) nevadí, hlásí se po 5 minutách
    const door = a.door ? entities[a.door] : undefined;
    const openFor = door ? minutesSince(door.last_changed, now) : 0;
    if (door && OPEN.includes(door.state) && openFor >= 5) {
      out.push({ id: `appl:${a.door}:door`, severity: "info", icon: "drop", title: `${a.name}: otevřená dvířka`, detail: formatSince(openFor) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- 9. vysavač

/** Zbývající čas dílu v hodinách podle jednotky; "%" → null (posuzuje se jinak). */
function hoursLeft(e: HassEntity): number | null {
  const v = num(e.state);
  if (v === null) return null;
  const unit = String(e.attributes.unit_of_measurement ?? "s");
  switch (unit) {
    case "s":
      return v / 3600;
    case "min":
      return v / 60;
    case "h":
      return v;
    case "d":
      return v * 24;
    default:
      return null;
  }
}

export function vacuumAlerts(config: Pick<DashboardConfig, "vacuum" | "alerts">, entities: HassEntities): Alert[] {
  const out: Alert[] = [];
  const vac = config.vacuum;
  const ve = vac ? entities[vac.entity] : undefined;
  const vName = vac?.name ?? entityName(ve, vac?.entity ?? "Vysavač");
  if (ve?.state === "error") {
    const why = ve.attributes.status ?? ve.attributes.error;
    out.push({ id: "vac:error", severity: "danger", icon: "vacuum", title: `${vName}: chyba`, detail: why ? String(why) : "zkontrolujte vysavač" });
  }
  const limit = config.alerts?.consumableHours ?? ALERT_DEFAULTS.consumableHours;
  for (const id of config.alerts?.vacuumConsumables ?? []) {
    const e = entities[id];
    if (!e || DEAD.includes(e.state)) continue;
    const name = entityName(e, id);
    if (e.attributes.unit_of_measurement === "%") {
      const p = num(e.state);
      if (p !== null && p <= 0) out.push({ id: `cons:${id}`, severity: "warn", icon: "vacuum", title: name, detail: "vyměnit nebo vyčistit" });
      else if (p !== null && p <= 10) out.push({ id: `cons:${id}`, severity: "info", icon: "vacuum", title: name, detail: `zbývá ${formatNumber(p, 0)} %` });
      continue;
    }
    const h = hoursLeft(e);
    if (h === null) continue;
    if (h <= 0) out.push({ id: `cons:${id}`, severity: "warn", icon: "vacuum", title: name, detail: "vyměnit nebo vyčistit (po termínu)" });
    else if (h <= limit) out.push({ id: `cons:${id}`, severity: "info", icon: "vacuum", title: name, detail: `zbývá ${formatNumber(h, 0)} h` });
  }
  return out;
}

// ---------------------------------------------------------------- 10. baterie

/** "pir_chodba Baterie" → "pir_chodba" (přípona názvu senzoru je v upozornění zbytečná). */
function deviceName(name: string): string {
  return name.replace(/\s+(baterie|battery( level)?|úroveň baterie)$/i, "").trim() || name;
}

export function batteryAlerts(config: Pick<DashboardConfig, "alerts" | "heating">, entities: HassEntities): Alert[] {
  const threshold = config.alerts?.batteryThreshold ?? ALERT_DEFAULTS.batteryThreshold;
  const skip = new Set([...(config.alerts?.batteryExclude ?? []), ...(config.heating ?? []).map((h) => h.battery).filter(Boolean)] as string[]);
  const items: Array<{ id: string; name: string; value: string; level: number }> = [];
  for (const [id, e] of Object.entries(entities)) {
    if (skip.has(id) || e.attributes.device_class !== "battery") continue;
    if (id.startsWith("sensor.")) {
      const unit = e.attributes.unit_of_measurement;
      const v = num(e.state);
      if (v === null || (unit !== undefined && unit !== "%") || v >= threshold) continue;
      items.push({ id, name: deviceName(entityName(e, id)), value: `${formatNumber(v, 0)} %`, level: v });
    } else if (id.startsWith("binary_sensor.") && e.state === "on") {
      items.push({ id, name: deviceName(entityName(e, id)), value: "slabá", level: 5 });
    }
  }
  items.sort((a, b) => a.level - b.level);
  const severity: AlertSeverity = items.some((i) => i.level <= 10) ? "warn" : "info";
  return grouped(
    items,
    { id: "battery", severity, icon: "battery" },
    (n) => `Slabá baterie: ${n}`,
    (n) => `Slabá baterie: ${n} ${czPlural(n, "zařízení", "zařízení", "zařízení")}`,
  );
}

// ---------------------------------------------------------------- 11. nedostupná zařízení

const ENTITY_DOMAINS = [
  "light", "sensor", "binary_sensor", "climate", "vacuum", "cover", "switch", "weather", "sun", "media_player", "image",
  "camera", "text", "todo", "calendar", "input_boolean", "fan", "lock", "number", "select", "device_tracker", "person",
];
const ENTITY_RE = new RegExp(`^(${ENTITY_DOMAINS.join("|")})\\.[a-z0-9_]+$`);

/** Všechny entity, které dashboard používá (půdorys, karty, topení, upozornění…), bez webkamer a fotorámečku. */
export function dashboardEntityIds(cfg: Partial<DashboardConfig>): string[] {
  const found = new Set<string>();
  const walk = (v: unknown) => {
    if (typeof v === "string") {
      if (ENTITY_RE.test(v)) found.add(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk([cfg.floorplan, cfg.header, cfg.weather, cfg.temperatures, cfg.vacuum, cfg.blinds, cfg.heating, cfg.alerts]);
  for (const id of cfg.alerts?.batteryExclude ?? []) found.delete(id);
  return [...found];
}

export function unavailableAlerts(cfg: Partial<DashboardConfig>, entities: HassEntities, now: number): Alert[] {
  const after = cfg.alerts?.unavailableMinutes ?? ALERT_DEFAULTS.unavailableMinutes;
  if (after <= 0) return [];
  const items = dashboardEntityIds(cfg)
    .map((id) => ({ id, e: entities[id] }))
    .filter(({ e }) => e?.state === "unavailable" && minutesSince(e.last_changed, now) >= after)
    .map(({ id, e }) => ({ id, name: entityName(e, id), value: formatSince(minutesSince(e!.last_changed, now)) }));
  return grouped(
    items,
    { id: "unavail", severity: "warn", icon: "power" },
    (n) => `Nedostupné: ${n}`,
    (n) => `Nedostupná ${czPlural(n, "zařízení", "zařízení", "zařízení")}: ${n}`,
  );
}

// ---------------------------------------------------------------- 12. topení

export function heatingAlerts(cfg: Pick<DashboardConfig, "heating">, entities: HassEntities): Alert[] {
  const out: Alert[] = [];
  for (const h of cfg.heating ?? []) {
    if (h.battery && entities[h.battery]?.state === "on") {
      out.push({ id: `heat:${h.entity}:bat`, severity: "warn", icon: "battery", title: `${h.name}: vyměnit baterie`, detail: "hlavice topení" });
    }
    const e = entities[h.entity];
    if (!e || e.state === "off" || DEAD.includes(e.state)) continue;
    const cur = Number(e.attributes.current_temperature);
    const target = Number(e.attributes.temperature);
    if (Number.isFinite(cur) && Number.isFinite(target) && target - cur >= 3) {
      out.push({
        id: `heat:${h.entity}:cold`,
        severity: "info",
        icon: "flame",
        title: `${h.name}: nedotápí`,
        detail: `${formatNumber(cur)} °C, nastaveno ${formatNumber(target)} °C`,
        delayMin: 60,
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- 15. NAS

const OK_STATES = ["normal", "ok", "safe", "off", "healthy", "good", "online"];
const NAS_WORDS: Record<string, string> = {
  attention: "vyžaduje pozornost",
  degraded: "degradovaný",
  crashed: "havarovaný",
  risk: "riziko",
  danger: "nebezpečí",
  outOfDate: "zastaralé",
  warning: "varování",
};
const SECURITY_PARTS: Record<string, string> = { malware: "malware", network: "síť", systemCheck: "kontrola systému", update: "aktualizace", userInfo: "uživatelé" };

export function nasAlerts(cfg: AlertsConfig, entities: HassEntities): Alert[] {
  const out: Alert[] = [];
  const limit = cfg.nas?.volumeThreshold ?? ALERT_DEFAULTS.volumeThreshold;
  for (const id of cfg.nas?.volumes ?? []) {
    const e = entities[id];
    const v = num(e?.state);
    if (v === null || v < limit) continue;
    out.push({ id: `nas:vol:${id}`, severity: v >= 98 ? "danger" : "warn", icon: "server", title: "Málo místa na NAS", detail: `${entityName(e, id)}: ${formatNumber(v)} %` });
  }
  for (const id of cfg.nas?.problems ?? []) {
    const e = entities[id];
    if (!e || DEAD.includes(e.state)) continue;
    const problem = id.startsWith("binary_sensor.") ? e.state === "on" : !OK_STATES.includes(e.state.toLowerCase());
    if (!problem) continue;
    // stav zabezpečení Synology: atributy s jinou hodnotou než "safe"
    const parts = Object.entries(e.attributes)
      .filter(([k, v]) => k in SECURITY_PARTS && v !== "safe")
      .map(([k, v]) => `${SECURITY_PARTS[k]}: ${NAS_WORDS[String(v)] ?? String(v)}`);
    const detail = parts.length ? parts.join(", ") : id.startsWith("binary_sensor.") ? "problém" : (NAS_WORDS[e.state] ?? e.state);
    out.push({ id: `nas:${id}`, severity: "warn", icon: "server", title: entityName(e, id), detail });
  }
  return out;
}

// ---------------------------------------------------------------- 16. internet

export function internetAlerts(cfg: AlertsConfig, entities: HassEntities, now: number): Alert[] {
  const e = cfg.internet ? entities[cfg.internet] : undefined;
  if (!e || e.state !== "off") return [];
  const since = Date.parse(e.last_changed);
  return [
    {
      id: "internet",
      severity: "danger",
      icon: "wifiOff",
      title: "Výpadek internetu",
      detail: Number.isFinite(since) ? `od ${hhmm(new Date(since))} (${formatSince(minutesSince(e.last_changed, now))})` : undefined,
    },
  ];
}

// ---------------------------------------------------------------- 19. počasí

const WET = ["rainy", "pouring", "snowy", "snowy-rainy", "hail", "lightning-rainy"];
const SNOW = ["snowy", "snowy-rainy"];

/** Rychlost větru z předpovědi na km/h podle jednotky weather entity. */
function toKmh(v: number, unit: string): number {
  if (unit === "m/s") return v * 3.6;
  if (unit === "mph") return v * 1.609;
  if (unit === "kn") return v * 1.852;
  return v;
}

export function weatherAlerts(
  config: Pick<DashboardConfig, "alerts" | "weather">,
  entities: HassEntities,
  hourly: ForecastItem[],
  now: number,
): Alert[] {
  const out: Alert[] = [];
  const a = config.alerts ?? {};
  const warn = a.weatherWarning ? entities[a.weatherWarning] : undefined;
  if (warn?.state === "on") {
    const attrs = warn.attributes;
    const level = String(attrs.awareness_level ?? attrs.severity ?? "").toLowerCase();
    out.push({
      id: "wx:warning",
      severity: level.includes("red") || level.includes("extreme") ? "danger" : "warn",
      icon: "storm",
      title: String(attrs.headline ?? attrs.event ?? entityName(warn, a.weatherWarning!)),
      detail: attrs.expires ? `platí do ${hhmm(new Date(String(attrs.expires)))}` : attrs.event ? String(attrs.event) : undefined,
    });
  }
  if (a.forecast === false || !config.weather) return out;
  const we = entities[config.weather.entity];
  const unit = String(we?.attributes.wind_speed_unit ?? "km/h");
  const ahead = (hours: number) =>
    hourly.filter((f) => {
      const t = Date.parse(f.datetime);
      return t > now - 3_600_000 && t <= now + hours * 3_600_000;
    });

  // déšť / sníh do 3 h (jen když zrovna neprší)
  if (!WET.includes(we?.state ?? "")) {
    const wet = ahead(3).find(
      (f) => (f.precipitation_probability ?? 0) >= ALERT_DEFAULTS.rainProbability || (f.precipitation ?? 0) >= 0.5 || WET.includes(f.condition ?? ""),
    );
    if (wet) {
      const snow = SNOW.includes(wet.condition ?? "");
      const t = new Date(Date.parse(wet.datetime));
      out.push({
        id: "wx:rain",
        severity: "info",
        icon: snow ? "snow" : "rain",
        title: `${snow ? "Sněžení" : "Déšť"} kolem ${Date.parse(wet.datetime) <= now ? "teď" : hhmm(t)}`,
        detail: [wet.precipitation_probability !== undefined ? `${formatNumber(wet.precipitation_probability, 0)} %` : "", wet.precipitation ? `${formatNumber(wet.precipitation)} mm` : ""]
          .filter(Boolean)
          .join(" · ") || undefined,
      });
    }
  }

  // silný vítr do 12 h
  const windy = ahead(12)
    .filter((f) => typeof f.wind_speed === "number")
    .map((f) => ({ f, kmh: toKmh(f.wind_speed!, unit) }))
    .sort((x, y) => y.kmh - x.kmh)[0];
  const windLimit = a.windKmh ?? ALERT_DEFAULTS.windKmh;
  if (windy && windy.kmh >= windLimit) {
    out.push({ id: "wx:wind", severity: "warn", icon: "wind", title: `Silný vítr kolem ${hhmm(new Date(Date.parse(windy.f.datetime)))}`, detail: `až ${formatNumber(windy.kmh, 0)} km/h` });
  }

  // mráz do 18 h
  const cold = ahead(18)
    .filter((f) => typeof f.temperature === "number")
    .sort((x, y) => x.temperature! - y.temperature!)[0];
  const frost = a.frostBelow ?? ALERT_DEFAULTS.frostBelow;
  if (cold && cold.temperature! <= frost) {
    out.push({ id: "wx:frost", severity: "info", icon: "thermo", title: `Mráz až ${formatNumber(cold.temperature!, 0)} °C`, detail: `kolem ${hhmm(new Date(Date.parse(cold.datetime)))}` });
  }
  return out;
}

// ---------------------------------------------------------------- 20. připomínky

/** "2026-12-18 07:00:00" (místní čas z kalendáře HA) nebo ISO → Date. */
function parseCalendarTime(s: unknown): Date | null {
  if (typeof s !== "string" || !s) return null;
  const d = new Date(s.includes("T") ? s : s.replace(" ", "T"));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function reminderAlerts(cfg: AlertsConfig, entities: HassEntities, now: number): Alert[] {
  const out: Alert[] = [];
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const dayOf = (d: Date) => Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - today.getTime()) / 86_400_000);
  for (const id of cfg.calendars ?? []) {
    const e = entities[id];
    if (!e || DEAD.includes(e.state)) continue;
    const msg = String(e.attributes.message ?? "").trim();
    const start = parseCalendarTime(e.attributes.start_time);
    if (!msg || !start) continue;
    const allDay = e.attributes.all_day === true;
    if (e.state === "on") {
      out.push({ id: `cal:${id}`, severity: "info", icon: "bell", title: msg, detail: allDay ? "dnes" : "právě probíhá" });
      continue;
    }
    const day = dayOf(start);
    if (day !== 0 && day !== 1) continue;
    const when = `${day === 0 ? "Dnes" : "Zítra"}${allDay ? "" : ` v ${hhmm(start)}`}`;
    out.push({ id: `cal:${id}`, severity: "info", icon: "bell", title: msg, detail: when });
  }
  for (const id of cfg.todos ?? []) {
    const e = entities[id];
    const n = num(e?.state);
    if (!n || n <= 0) continue;
    out.push({ id: `todo:${id}`, severity: "info", icon: "bell", title: entityName(e, id), detail: `${n} ${czPlural(n, "položka", "položky", "položek")}` });
  }
  for (const r of cfg.reminders ?? []) {
    const e = entities[r.entity];
    if (e?.state !== "on") continue;
    out.push({ id: `rem:${r.entity}`, severity: "info", icon: "bell", title: r.text?.trim() || entityName(e, r.entity) });
  }
  return out;
}

// ---------------------------------------------------------------- vše dohromady

/** Všechna aktuální upozornění seřazená podle závažnosti (bez ohledu na `delayMin`). */
export function collectAlerts(cfg: DashboardConfig, entities: HassEntities, hourly: ForecastItem[], now: number): Alert[] {
  const a = cfg.alerts ?? {};
  const list = [
    ...criticalAlerts(a.critical, entities),
    ...internetAlerts(a, entities, now),
    ...openingAlerts(cfg.header.alerts, entities, now),
    ...applianceAlerts(a, entities, now),
    ...vacuumAlerts(cfg, entities),
    ...heatingAlerts(cfg, entities),
    ...batteryAlerts(cfg, entities),
    ...unavailableAlerts(cfg, entities, now),
    ...nasAlerts(a, entities),
    ...weatherAlerts(cfg, entities, hourly, now),
    ...reminderAlerts(a, entities, now),
  ];
  return list.map((x, i) => ({ x, i })).sort((p, q) => SEVERITY_ORDER[p.x.severity] - SEVERITY_ORDER[q.x.severity] || p.i - q.i).map((p) => p.x);
}

/**
 * Odfiltruje upozornění, která ještě netrvají `delayMin` minut. `firstSeen` (id → čas prvního výskytu)
 * se průběžně doplňuje a čistí od zmizelých upozornění.
 */
export function applyDelays(alerts: Alert[], firstSeen: Map<string, number>, now: number): Alert[] {
  const ids = new Set(alerts.map((a) => a.id));
  for (const id of [...firstSeen.keys()]) if (!ids.has(id)) firstSeen.delete(id);
  return alerts.filter((a) => {
    if (!a.delayMin) return true;
    if (!firstSeen.has(a.id)) firstSeen.set(a.id, now);
    return now - firstSeen.get(a.id)! >= a.delayMin * 60_000;
  });
}

/** Nejvyšší závažnost v seznamu (pro barvu čipu), prázdný → null. */
export function topSeverity(alerts: Alert[]): AlertSeverity | null {
  return alerts[0]?.severity ?? null;
}

// ---------------------------------------------------------------- zavřená upozornění

/**
 * Zavřená upozornění, sdílená mezi zařízeními (uložená v HA): klíč (`alertKey`) → kdy je někdo zavřel (ms).
 * Ukládá se jen při zavření a při zapomenutí, ne každou minutu.
 */
export type DismissedAlerts = Record<string, number>;

/**
 * Jak dlouho si pamatovat zavřené upozornění, které už není aktivní. Krátký výpadek
 * (načítání po startu, přechodný stav entity) ho tedy znovu neukáže, skutečný nový výskyt ano.
 */
export const DISMISS_FORGET_MS = 30 * 60_000;

/** Klíč pro zavření: id + nadpis, takže změněné upozornění (např. jiný počet baterií) se ukáže znovu. */
export function alertKey(a: Pick<Alert, "id" | "title">): string {
  return `${a.id}|${a.title}`;
}

/** Odfiltruje zavřená upozornění. */
export function visibleAlerts(alerts: Alert[], dismissed: DismissedAlerts): Alert[] {
  return alerts.filter((a) => !(alertKey(a) in dismissed));
}

/**
 * Zapomene zavřená upozornění, která nejsou aktivní déle než `DISMISS_FORGET_MS`.
 * `lastSeen` (klíč → kdy bylo naposledy aktivní na tomto zařízení) se tu aktualizuje;
 * `since` = od kdy zařízení sleduje (po startu se tedy 30 min nic nezapomíná).
 * Vrací nový seznam, nebo null, když se nic nemění (není co ukládat).
 * Klíče, pro které platí `forgetNow`, se zapomenou hned, jak přestanou být aktivní.
 */
export function pruneDismissed(
  dismissed: DismissedAlerts,
  activeKeys: ReadonlySet<string>,
  lastSeen: Map<string, number>,
  since: number,
  now: number,
  forgetNow: (key: string) => boolean = () => false,
): DismissedAlerts | null {
  for (const k of [...lastSeen.keys()]) if (!(k in dismissed)) lastSeen.delete(k);
  const next: DismissedAlerts = {};
  let changed = false;
  for (const [k, t] of Object.entries(dismissed)) {
    if (activeKeys.has(k)) lastSeen.set(k, now);
    const last = Math.max(t, lastSeen.get(k) ?? since);
    if (now - last >= DISMISS_FORGET_MS || (!activeKeys.has(k) && forgetNow(k))) changed = true;
    else next[k] = t;
  }
  return changed ? next : null;
}

/** Zavřená upozornění z uložených dat (poškozená data → prázdné). */
export function parseDismissed(v: unknown): DismissedAlerts {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v).filter(([, t]) => typeof t === "number" && Number.isFinite(t))) as DismissedAlerts;
}

// ---------------------------------------------------------------- vyskakovací okno

/** Může upozornění vyskočit na celou obrazovku? Kritické vždy, ostatní podle nastavení (výchozí varování a chyby). */
export function popupEligible(a: Alert, popup: NonNullable<AlertsConfig["popup"]> | undefined): boolean {
  if (a.critical) return true;
  if (popup?.enabled === false) return false;
  return SEVERITY_ORDER[a.severity] <= SEVERITY_ORDER[popup?.minSeverity ?? "warn"];
}

/**
 * Přidá k otevřenému oknu nová upozornění. Už zobrazená zůstanou (i když mezitím pominula),
 * dokud je uživatel nepotvrdí. Pořadí: kritická, pak podle závažnosti. Nic nového → vrací stejné pole.
 */
export function mergePopup(open: Alert[], incoming: Alert[]): Alert[] {
  const have = new Set(open.map(alertKey));
  const fresh = incoming.filter((a) => !have.has(alertKey(a)));
  if (!fresh.length) return open;
  const rank = (a: Alert) => (a.critical ? -1 : SEVERITY_ORDER[a.severity]);
  return [...open, ...fresh].map((x, i) => ({ x, i })).sort((p, q) => rank(p.x) - rank(q.x) || p.i - q.i).map((p) => p.x);
}
