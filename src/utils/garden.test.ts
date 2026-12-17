import type { HassEntity } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import type { GardenZoneConfig } from "../config/types";
import { defaultZone, gardenLayout, minutesInState, newZoneId, triggerService, zoneLabel, zoneState } from "./garden";

const NOW = new Date(2026, 6, 1, 7, 0).getTime();
const ent = (state: string, minAgo = 0): HassEntity => {
  const t = new Date(NOW - minAgo * 60_000).toISOString();
  return { entity_id: "switch.x", state, attributes: {}, last_changed: t, last_updated: t, context: { id: "c", user_id: null, parent_id: null } };
};
const zones: GardenZoneConfig[] = [
  { id: "t1", name: "Truhlík 1", entity: "switch.t1" },
  { id: "z", name: "Záhon", entity: "switch.z", type: "bed" },
  { id: "t2", name: "Truhlík 2", entity: "switch.t2" },
];

describe("gardenLayout", () => {
  it("truhlíky v řadě na štěrku, záhon za nimi, stavba na konci", () => {
    const l = gardenLayout(zones, true);
    expect(l.zones.map((z) => z.zone.id)).toEqual(["t1", "t2", "z"]);
    const [a, b, bed] = l.zones;
    expect(b.x).toBeGreaterThan(a.x + a.w);
    expect(bed.x).toBeGreaterThan(b.x + b.w);
    expect(l.gravel!.x).toBeLessThanOrEqual(a.x);
    expect(l.gravel!.x + l.gravel!.w).toBeGreaterThanOrEqual(b.x + b.w);
    expect(l.shed!.x).toBeGreaterThanOrEqual(bed.x + bed.w);
    expect(l.width).toBeGreaterThan(l.shed!.x + l.shed!.w);
    for (const z of l.zones) expect(z.y + z.h).toBeLessThan(l.height);
  });
  it("bez truhlíků není štěrk, bez stavby není stavba", () => {
    const l = gardenLayout([zones[1]], false);
    expect(l.gravel).toBeNull();
    expect(l.shed).toBeNull();
    expect(l.width).toBeGreaterThanOrEqual(600);
  });
});

describe("stav zón", () => {
  it("zoneState a popisek", () => {
    expect(zoneState(undefined)).toBe("unavailable");
    expect(zoneState(ent("unavailable"))).toBe("unavailable");
    expect(zoneState(ent("on"))).toBe("on");
    expect(zoneState(ent("off"))).toBe("off");
    expect(zoneLabel(ent("on", 3), NOW)).toBe("zalévá · 3 min");
    expect(zoneLabel(ent("on", 0), NOW)).toBe("zalévá · teď");
    expect(zoneLabel(ent("off", 3), NOW)).toBe("nezalévá");
    expect(zoneLabel(undefined, NOW)).toBe("nedostupné");
    expect(minutesInState(ent("on", 90), NOW)).toBe(90);
  });
  it("výchozí zóna = ta, co zalévá, jinak první", () => {
    expect(defaultZone(zones, { "switch.t2": ent("on") })).toBe("t2");
    expect(defaultZone(zones, {})).toBe("t1");
    expect(defaultZone([], {})).toBeNull();
  });
});

describe("triggerService / newZoneId", () => {
  it("služba podle domény", () => {
    expect(triggerService("button.sekvence", "unknown")).toEqual({ domain: "button", service: "press" });
    expect(triggerService("script.zalit", "off")).toEqual({ domain: "script", service: "turn_on" });
    expect(triggerService("switch.sekvence", "off")).toEqual({ domain: "homeassistant", service: "turn_on" });
    expect(triggerService("switch.sekvence", "on")).toEqual({ domain: "homeassistant", service: "turn_off" });
  });
  it("unikátní id", () => {
    expect(newZoneId([])).toBe("zona_1");
    expect(newZoneId(["zona_2", "x"])).toBe("zona_3");
    expect(newZoneId(["zona_2", "zona_3"])).toBe("zona_4");
  });
});
