import type { HassEntities, HassEntity } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import type { DashboardConfig } from "../config/types";
import type { ForecastItem } from "../ha/types";
import {
  alarmHelper,
  applianceAlerts,
  alertKey,
  applyDelays,
  batteryAlerts,
  collectAlerts,
  criticalAlerts,
  mergePopup,
  popupEligible,
  dashboardEntityIds,
  formatSince,
  heatingAlerts,
  internetAlerts,
  nasAlerts,
  openingAlerts,
  parseDismissed,
  pruneDismissed,
  reminderAlerts,
  unavailableAlerts,
  vacuumAlerts,
  visibleAlerts,
  weatherAlerts,
} from "./alerts";
import { formatNumber } from "./format";

const NOW = new Date(2026, 11, 17, 15, 0).getTime();
const ago = (min: number) => new Date(NOW - min * 60_000).toISOString();

function ent(entity_id: string, state: string, attributes: Record<string, unknown> = {}, changedMinAgo = 0): HassEntity {
  const t = ago(changedMinAgo);
  return { entity_id, state, attributes, last_changed: t, last_updated: t, context: { id: "x", user_id: null, parent_id: null } };
}
function ents(...list: HassEntity[]): HassEntities {
  return Object.fromEntries(list.map((e) => [e.entity_id, e]));
}

describe("formatSince", () => {
  it("minuty, hodiny, dny", () => {
    expect(formatSince(25)).toBe("25 min");
    expect(formatSince(130)).toBe("2 h 10 min");
    expect(formatSince(400)).toBe("7 h");
    expect(formatSince(3 * 24 * 60)).toBe("3 dny");
  });
});

describe("okna a dveře", () => {
  it("otevřené s dobou otevření", () => {
    const e = ents(ent("binary_sensor.okno", "on", { friendly_name: "Okno ložnice" }, 25), ent("binary_sensor.dvere", "off"));
    expect(openingAlerts(["binary_sensor.okno", "binary_sensor.dvere"], e, NOW)).toEqual([
      { id: "open:binary_sensor.okno", severity: "warn", icon: "window", title: "Okno ložnice", detail: "otevřeno 25 min" },
    ]);
  });
});

describe("spotřebiče", () => {
  const cfg = { appliances: [{ name: "Myčka", entity: "sensor.mycka_stav", door: "sensor.mycka_dvere" }] };
  it("hotovo a otevřená dvířka až po 5 min", () => {
    const list = applianceAlerts(cfg, ents(ent("sensor.mycka_stav", "finished", {}, 12), ent("sensor.mycka_dvere", "open", {}, 6)), NOW);
    expect(list.map((a) => a.title)).toEqual(["Myčka: hotovo", "Myčka: otevřená dvířka"]);
    expect(list[0].detail).toBe("před 12 min");
    const fresh = applianceAlerts(cfg, ents(ent("sensor.mycka_stav", "ready"), ent("sensor.mycka_dvere", "open", {}, 2)), NOW);
    expect(fresh).toEqual([]);
  });
  it("chyba", () => {
    expect(applianceAlerts(cfg, ents(ent("sensor.mycka_stav", "actionrequired")), NOW)[0]).toMatchObject({ severity: "warn", title: "Myčka: vyžaduje zásah" });
  });
});

describe("vysavač", () => {
  const base = { vacuum: { entity: "vacuum.robot", name: "Robot" }, alerts: { vacuumConsumables: ["sensor.filtr", "sensor.senzory", "sensor.kartac"] } };
  it("chyba a spotřební díly podle jednotky", () => {
    const e = ents(
      ent("vacuum.robot", "error", { status: "Zaseknutý kartáč" }),
      ent("sensor.filtr", String(5 * 3600), { unit_of_measurement: "s", friendly_name: "Filtr" }),
      ent("sensor.senzory", "-125387", { unit_of_measurement: "s", friendly_name: "Senzory" }),
      ent("sensor.kartac", String(300 * 3600), { unit_of_measurement: "s", friendly_name: "Kartáč" }),
    );
    const list = vacuumAlerts(base, e);
    expect(list.map((a) => [a.title, a.detail])).toEqual([
      ["Robot: chyba", "Zaseknutý kartáč"],
      ["Filtr", "zbývá 5 h"],
      ["Senzory", "vyměnit nebo vyčistit (po termínu)"],
    ]);
  });
});

describe("baterie", () => {
  it("pod prahem, bez výjimek a baterií hlavic; přípona Baterie se zkrátí", () => {
    const e = ents(
      ent("sensor.pir_chodba_baterie", "8", { device_class: "battery", unit_of_measurement: "%", friendly_name: "pir_chodba Baterie" }),
      ent("sensor.teplomer_baterie", "64", { device_class: "battery", unit_of_measurement: "%" }),
      ent("sensor.telefon_baterie", "5", { device_class: "battery", unit_of_measurement: "%" }),
      ent("binary_sensor.hlavice_baterie", "on", { device_class: "battery" }),
      ent("binary_sensor.zamek_baterie", "on", { device_class: "battery", friendly_name: "Zámek Battery" }),
    );
    const list = batteryAlerts({ alerts: { batteryExclude: ["sensor.telefon_baterie"] }, heating: [{ name: "L", entity: "climate.l", battery: "binary_sensor.hlavice_baterie" }] }, e);
    expect(list.map((a) => [a.title, a.detail])).toEqual([
      ["Slabá baterie: Zámek", "slabá"],
      ["Slabá baterie: pir_chodba", "8 %"],
    ]);
    expect(list[0].severity).toBe("warn");
  });
  it("víc než 3 → jedno souhrnné upozornění", () => {
    const list = batteryAlerts(
      {},
      ents(...[1, 2, 3, 4].map((i) => ent(`sensor.b${i}`, String(10 + i), { device_class: "battery", unit_of_measurement: "%", friendly_name: `B${i}` }))),
    );
    expect(list).toHaveLength(1);
    expect(list[0].title).toBe("Slabá baterie: 4 zařízení");
    expect(list[0].detail).toBe("B1 (11 %), B2 (12 %), B3 (13 %), B4 (14 %)");
  });
});

describe("nedostupná zařízení", () => {
  const cfg = {
    floorplan: { rooms: [{ lights: ["light.a"], temperature: "sensor.t" }], background: "plan.png" },
    header: { sun: "sun.sun" },
    alerts: { batteryExclude: ["sensor.t"] },
  } as unknown as Partial<DashboardConfig>;
  it("dashboardEntityIds sbírá entity z konfigurace (ne obrázky, ne výjimky)", () => {
    expect(dashboardEntityIds(cfg).sort()).toEqual(["light.a", "sun.sun"]);
  });
  it("jen déle než limit", () => {
    const e = ents(ent("light.a", "unavailable", { friendly_name: "Lampa" }, 45), ent("sun.sun", "unavailable", {}, 5));
    expect(unavailableAlerts(cfg, e, NOW)).toEqual([{ id: "unavail:light.a", severity: "warn", icon: "power", title: "Nedostupné: Lampa", detail: "45 min" }]);
    expect(unavailableAlerts({ ...cfg, alerts: { unavailableMinutes: 0 } }, e, NOW)).toEqual([]);
  });
});

describe("topení", () => {
  it("baterie hlavice a nedotápění se zpožděním", () => {
    const e = ents(
      ent("climate.l", "auto", { current_temperature: 18.5, temperature: 22 }),
      ent("binary_sensor.l_bat", "on"),
      ent("climate.p", "off", { current_temperature: 15, temperature: 22 }),
    );
    const list = heatingAlerts({ heating: [{ name: "Ložnice", entity: "climate.l", battery: "binary_sensor.l_bat" }, { name: "Pracovna", entity: "climate.p" }] }, e);
    expect(list.map((a) => [a.title, a.detail, a.delayMin])).toEqual([
      ["Ložnice: vyměnit baterie", "hlavice topení", undefined],
      ["Ložnice: nedotápí", "18,5 °C, nastaveno 22,0 °C", 60],
    ]);
  });
});

describe("NAS", () => {
  it("svazek nad prahem, stav svazku a zabezpečení", () => {
    const e = ents(
      ent("sensor.vol1", "96.8", { friendly_name: "Volume 1" }),
      ent("sensor.vol1_stav", "attention", { friendly_name: "Stav svazku" }),
      ent("binary_sensor.zabezpeceni", "on", { friendly_name: "Zabezpečení", malware: "safe", network: "risk", update: "outOfDate" }),
      ent("binary_sensor.disk", "off"),
    );
    const list = nasAlerts({ nas: { volumes: ["sensor.vol1"], problems: ["sensor.vol1_stav", "binary_sensor.zabezpeceni", "binary_sensor.disk"] } }, e);
    expect(list.map((a) => [a.title, a.detail])).toEqual([
      ["Málo místa na NAS", "Volume 1: 96,8 %"],
      ["Stav svazku", "vyžaduje pozornost"],
      ["Zabezpečení", "síť: riziko, aktualizace: zastaralé"],
    ]);
  });
});

describe("internet", () => {
  it("výpadek s časem", () => {
    const list = internetAlerts({ internet: "binary_sensor.wan" }, ents(ent("binary_sensor.wan", "off", {}, 20)), NOW);
    expect(list[0]).toMatchObject({ severity: "danger", title: "Výpadek internetu", detail: "od 14:40 (20 min)" });
    expect(internetAlerts({ internet: "binary_sensor.wan" }, ents(ent("binary_sensor.wan", "on")), NOW)).toEqual([]);
  });
});

describe("počasí", () => {
  const h = (hours: number, f: Partial<ForecastItem>): ForecastItem => ({ datetime: new Date(NOW + hours * 3_600_000).toISOString(), ...f });
  const cfg = { weather: { entity: "weather.domov" }, alerts: {} };
  it("déšť do 3 h, vítr a mráz", () => {
    const hourly = [
      h(1, { precipitation_probability: 20, temperature: 2, wind_speed: 10 }),
      h(2, { precipitation_probability: 70, precipitation: 1.2, temperature: 1, wind_speed: 20 }),
      h(6, { temperature: -4, wind_speed: 14 }),
    ];
    const e = ents(ent("weather.domov", "cloudy", { wind_speed_unit: "m/s" }));
    const list = weatherAlerts(cfg, e, hourly, NOW);
    // znaménko minus podle ICU prostředí (formatNumber)
    expect(list.map((a) => a.title)).toEqual(["Déšť kolem 17:00", "Silný vítr kolem 17:00", `Mráz až ${formatNumber(-4, 0)} °C`]);
    expect(list[1].detail).toBe("až 72 km/h");
  });
  it("když už prší, déšť se nehlásí; výstraha z entity", () => {
    const e = ents(
      ent("weather.domov", "rainy"),
      ent("binary_sensor.vystraha", "on", { headline: "Silný vítr", awareness_level: "3; orange; Severe" }),
    );
    const list = weatherAlerts({ ...cfg, alerts: { weatherWarning: "binary_sensor.vystraha", forecast: true } }, e, [h(1, { precipitation_probability: 90 })], NOW);
    expect(list.map((a) => a.title)).toEqual(["Silný vítr"]);
  });
});

describe("připomínky", () => {
  it("kalendář dnes/zítra, úkoly a vlastní", () => {
    const e = ents(
      ent("calendar.odpad", "off", { message: "Odvoz plastu", start_time: "2026-12-18 00:00:00", all_day: true }),
      ent("calendar.navsteva", "off", { message: "Babička", start_time: "2026-12-17 18:30:00", all_day: false }),
      ent("calendar.daleko", "off", { message: "Dovolená", start_time: "2026-12-28 00:00:00", all_day: true }),
      ent("todo.nakup", "3", { friendly_name: "Nákupní seznam" }),
      ent("input_boolean.zalit", "on"),
    );
    const list = reminderAlerts(
      { calendars: ["calendar.odpad", "calendar.navsteva", "calendar.daleko"], todos: ["todo.nakup"], reminders: [{ entity: "input_boolean.zalit", text: "Zalít kytky" }] },
      e,
      NOW,
    );
    expect(list.map((a) => [a.title, a.detail])).toEqual([
      ["Odvoz plastu", "Zítra"],
      ["Babička", "Dnes v 18:30"],
      ["Nákupní seznam", "3 položky"],
      ["Zalít kytky", undefined],
    ]);
  });
});

describe("collectAlerts a zpoždění", () => {
  it("řadí podle závažnosti", () => {
    const cfg = { header: { alerts: ["binary_sensor.okno"] }, alerts: { internet: "binary_sensor.wan", todos: ["todo.n"] } } as unknown as DashboardConfig;
    const e = ents(ent("binary_sensor.okno", "on"), ent("binary_sensor.wan", "off"), ent("todo.n", "1"));
    expect(collectAlerts(cfg, e, [], NOW).map((a) => a.severity)).toEqual(["danger", "warn", "info"]);
  });
  it("applyDelays ukáže upozornění až po delayMin a zapomene zmizelá", () => {
    const seen = new Map<string, number>();
    const a = [{ id: "x", severity: "info" as const, icon: "flame" as const, title: "X", delayMin: 60 }];
    expect(applyDelays(a, seen, NOW)).toEqual([]);
    expect(applyDelays(a, seen, NOW + 61 * 60_000)).toHaveLength(1);
    applyDelays([], seen, NOW);
    expect(seen.size).toBe(0);
  });
});

describe("zavřená upozornění", () => {
  const a = (id: string, title = id) => ({ id, severity: "warn" as const, icon: "power" as const, title });
  const START = NOW - 120 * 60_000;
  it("skryje zavřené", () => {
    const d = { [alertKey(a("x"))]: NOW - 5 * 60_000 };
    expect(visibleAlerts([a("x"), a("y")], d).map((v) => v.id)).toEqual(["y"]);
  });
  it("změněný nadpis = nové upozornění", () => {
    expect(visibleAlerts([a("battery", "Slabé baterie: 5")], { [alertKey(a("battery", "Slabé baterie: 4"))]: NOW })).toHaveLength(1);
  });
  it("aktivní zavřené nezapomene, ani když bylo zavřené dávno", () => {
    const seen = new Map<string, number>();
    expect(pruneDismissed({ "x|x": NOW - 300 * 60_000 }, new Set(["x|x"]), seen, START, NOW)).toBeNull();
    expect(seen.get("x|x")).toBe(NOW);
  });
  it("neaktivní zavřené si pamatuje 30 min od posledního výskytu, pak zapomene", () => {
    const seen = new Map([["x|x", NOW - 10 * 60_000], ["z|z", NOW - 31 * 60_000]]);
    const d = { "x|x": NOW - 200 * 60_000, "z|z": NOW - 200 * 60_000 };
    expect(pruneDismissed(d, new Set(), seen, START, NOW)).toEqual({ "x|x": NOW - 200 * 60_000 });
  });
  it("po startu zařízení 30 min nic nezapomíná (entity se teprve načítají)", () => {
    const d = { "x|x": NOW - 200 * 60_000 };
    expect(pruneDismissed(d, new Set(), new Map(), NOW - 10 * 60_000, NOW)).toBeNull();
    expect(pruneDismissed(d, new Set(), new Map(), NOW - 31 * 60_000, NOW)).toEqual({});
  });
  it("čerstvě zavřené (jinde) nezapomene hned", () => {
    expect(pruneDismissed({ "x|x": NOW - 60_000 }, new Set(), new Map(), START, NOW)).toBeNull();
  });
  it("klíč s forgetNow zapomene hned, jak pomine, aktivní nechá", () => {
    const d = { "crit:input_boolean.a|A": NOW - 1000, "x|x": NOW - 1000 };
    const helper = (k: string) => alarmHelper({ id: k }) !== null;
    expect(pruneDismissed(d, new Set(["crit:input_boolean.a|A"]), new Map(), NOW - 1000, NOW, helper)).toBeNull();
    expect(pruneDismissed(d, new Set(), new Map(), NOW - 1000, NOW, helper)).toEqual({ "x|x": NOW - 1000 });
  });
  it("vypnout jde jen poplach z input_boolean", () => {
    expect(alarmHelper({ id: "crit:input_boolean.poplach" })).toBe("input_boolean.poplach");
    expect(alarmHelper({ id: "crit:binary_sensor.kour" })).toBeNull();
    expect(alarmHelper({ id: "open:input_boolean.x" })).toBeNull();
  });
  it("parseDismissed snese poškozená data", () => {
    expect(parseDismissed(null)).toEqual({});
    expect(parseDismissed("nesmysl")).toEqual({});
    expect(parseDismissed([1])).toEqual({});
    expect(parseDismissed({ "a|a": 5, b: "x" })).toEqual({ "a|a": 5 });
  });
});

describe("vyskakovací okno", () => {
  const ent = (state: string, attrs: Record<string, unknown> = {}) => ({ state, attributes: attrs, last_changed: "" }) as unknown as HassEntity;
  const al = (id: string, severity: "danger" | "warn" | "info", critical?: boolean) => ({ id, severity, icon: "bell" as const, title: id, critical });

  it("kritická čidla ve stavu zapnuto dají poplach s popisem podle druhu", () => {
    const out = criticalAlerts(["binary_sensor.kour", "binary_sensor.voda", "binary_sensor.klid"], {
      "binary_sensor.kour": ent("on", { device_class: "smoke", friendly_name: "Hlásič kouře" }),
      "binary_sensor.voda": ent("on", { device_class: "moisture" }),
      "binary_sensor.klid": ent("off", { device_class: "smoke" }),
    });
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ id: "crit:binary_sensor.kour", severity: "danger", critical: true, icon: "flame", title: "Hlásič kouře", detail: "poplach kouře" });
    expect(out[1]).toMatchObject({ icon: "drop", detail: "únik vody" });
  });

  it("popupEligible: výchozí chyby a varování, kritické vždy, vypnuté jen kritické", () => {
    expect(popupEligible(al("a", "danger"), undefined)).toBe(true);
    expect(popupEligible(al("a", "warn"), undefined)).toBe(true);
    expect(popupEligible(al("a", "info"), undefined)).toBe(false);
    expect(popupEligible(al("a", "warn"), { minSeverity: "danger" })).toBe(false);
    expect(popupEligible(al("a", "info"), { minSeverity: "info" })).toBe(true);
    expect(popupEligible(al("a", "warn"), { enabled: false })).toBe(false);
    expect(popupEligible(al("k", "danger", true), { enabled: false })).toBe(true);
  });

  it("mergePopup přidá nová, ponechá zobrazená a řadí kritická a závažnější dopředu", () => {
    const a = al("a", "warn");
    const merged = mergePopup([a], [al("b", "danger"), al("k", "danger", true), a]);
    expect(merged.map((x) => x.id)).toEqual(["k", "b", "a"]);
    const same = [a];
    expect(mergePopup(same, [a])).toBe(same);
  });
});
