import type { HassEntity } from "home-assistant-js-websocket";
import type { GardenZoneConfig } from "../config/types";
import { formatSince } from "./alerts";

/**
 * Stránka Zahrádka bez DOM: rozložení nákresu shora (truhlíky v řadě na štěrku, záhony za nimi,
 * stavba na konci) a stav zón zalévání.
 */

/** Výška nákresu v jeho souřadnicích; šířka podle počtu zón (viz `gardenLayout`). */
export const GARDEN_H = 400;

const BOX = 150;
const BOX_GAP = 24;
const BED_W = 180;
const BED_H = 290;
const SHED = 84;
const PAD = 36;

export interface GardenRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GardenLayout {
  width: number;
  height: number;
  zones: Array<GardenRect & { zone: GardenZoneConfig }>;
  /** Štěrk pod truhlíky (jen když nějaký truhlík je). */
  gravel: GardenRect | null;
  /** Stavba na konci řady (budka, udírna). */
  shed: GardenRect | null;
}

/** Rozložení nákresu: truhlíky v pořadí z configu, pak záhony, pak stavba. */
export function gardenLayout(zones: GardenZoneConfig[], withShed: boolean): GardenLayout {
  const boxes = zones.filter((z) => z.type !== "bed");
  const beds = zones.filter((z) => z.type === "bed");
  const out: GardenLayout["zones"] = [];
  let x = PAD;
  const boxY = (GARDEN_H - BOX) / 2 - 10;
  let gravel: GardenRect | null = null;
  if (boxes.length) {
    const gx = x - 16;
    for (const z of boxes) {
      out.push({ zone: z, x, y: boxY, w: BOX, h: BOX });
      x += BOX + BOX_GAP;
    }
    x -= BOX_GAP;
    gravel = { x: gx, y: boxY - 40, w: x + 16 - gx, h: BOX + 80 };
    x += 40;
  }
  for (const z of beds) {
    out.push({ zone: z, x, y: (GARDEN_H - BED_H) / 2 - 10, w: BED_W, h: BED_H });
    x += BED_W + 28;
  }
  if (beds.length) x -= 28 - 24;
  let shed: GardenRect | null = null;
  if (withShed) {
    shed = { x, y: (GARDEN_H - SHED) / 2 - 10, w: SHED, h: SHED };
    x += SHED;
  }
  return { width: Math.max(600, x + PAD), height: GARDEN_H, zones: out, gravel, shed };
}

export type ZoneState = "on" | "off" | "unavailable";

/** Stav zóny ze spínače ventilu. */
export function zoneState(e: HassEntity | undefined): ZoneState {
  if (!e || e.state === "unavailable" || e.state === "unknown") return "unavailable";
  return e.state === "on" ? "on" : "off";
}

/** Kolik minut stav trvá (od `last_changed`), nezáporné celé číslo. */
export function minutesInState(e: HassEntity | undefined, now: number): number {
  const t = Date.parse(e?.last_changed ?? "");
  return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / 60_000)) : 0;
}

/** Krátký stav zóny pod jejím nákresem. */
export function zoneLabel(e: HassEntity | undefined, now: number): string {
  const st = zoneState(e);
  if (st === "unavailable") return "nedostupné";
  if (st === "on") {
    const min = minutesInState(e, now);
    return `zalévá · ${min < 1 ? "teď" : formatSince(min)}`;
  }
  return "nezalévá";
}

/** Zóna vybraná v panelu: ta, co právě zalévá, jinak první. */
export function defaultZone(zones: GardenZoneConfig[], entities: Record<string, HassEntity | undefined>): string | null {
  return (zones.find((z) => zoneState(entities[z.entity]) === "on") ?? zones[0])?.id ?? null;
}

/**
 * Služba pro „spustit“ entitu sekvence: button → press, script → turn_on, scene → turn_on,
 * jinak (switch, input_boolean) přepnout podle stavu.
 */
export function triggerService(entityId: string, state: string | undefined): { domain: string; service: string } {
  const domain = entityId.split(".")[0];
  if (domain === "button" || domain === "input_button") return { domain, service: "press" };
  if (domain === "script" || domain === "scene") return { domain, service: "turn_on" };
  return { domain: "homeassistant", service: state === "on" ? "turn_off" : "turn_on" };
}

/** ID nové zóny ("zona_3"), unikátní vůči existujícím. */
export function newZoneId(existing: string[]): string {
  let i = existing.length + 1;
  while (existing.includes(`zona_${i}`)) i++;
  return `zona_${i}`;
}
