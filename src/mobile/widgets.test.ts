import type { HassEntity } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import { MAX_WIDGET_ITEMS, moveUp, toggleItem, WIDGET_FILTER, widgetItem } from "./widgets";

const entity = (attributes: Record<string, unknown>): HassEntity => ({ state: "on", attributes }) as unknown as HassEntity;

describe("widgetItem", () => {
  it("světlo přepíná, čidlo jen ukazuje", () => {
    expect(widgetItem("light.obyvak", entity({ friendly_name: "Obývák" }))).toMatchObject({ name: "Obývák", service: "light.toggle", icon: "bulb" });
    expect(widgetItem("sensor.venku", entity({ device_class: "temperature" }))).toEqual({ id: "sensor.venku", name: "sensor.venku", icon: "thermo" });
  });
  it("scéna a tlačítko mají pevný text a správnou službu", () => {
    expect(widgetItem("scene.vecer", undefined)).toMatchObject({ service: "scene.turn_on", text: "Spustit" });
    expect(widgetItem("input_button.zvonek", undefined)).toMatchObject({ service: "input_button.press" });
  });
  it("vrata z plochy otevřít nejdou, žaluzie ano", () => {
    expect(widgetItem("cover.garaz", entity({ device_class: "garage" })).service).toBeUndefined();
    expect(widgetItem("cover.zaluzie", entity({ device_class: "blind" })).service).toBe("cover.toggle");
  });
  it("okno má české stavy a hlavice ukáže teplotu v místnosti", () => {
    expect(widgetItem("binary_sensor.okno", entity({ device_class: "window" })).labels?.on).toBe("Otevřeno");
    expect(widgetItem("climate.loznice", entity({}))).toMatchObject({ attr: "current_temperature", unit: "°C" });
  });
  it("vlastní název má přednost, prázdný ne", () => {
    expect(widgetItem("light.a", entity({ friendly_name: "A" }), "Lampa").name).toBe("Lampa");
    expect(widgetItem("light.a", entity({ friendly_name: "A" }), " ").name).toBe("A");
  });
  it("vše, co jde vybrat k ovládání, má službu", () => {
    const readOnly = ["sensor", "binary_sensor", "climate", "input_number"];
    for (const d of WIDGET_FILTER.domains) expect(Boolean(widgetItem(`${d}.x`, undefined).service), d).toBe(!readOnly.includes(d));
  });
});

describe("úpravy seznamu", () => {
  const items = ["a", "b", "c"].map((n) => widgetItem(`light.${n}`, undefined));
  it("přidá, odebere a hlídá počet", () => {
    expect(toggleItem(items, "light.b", undefined).map((i) => i.id)).toEqual(["light.a", "light.c"]);
    expect(toggleItem(items, "light.d", undefined)).toHaveLength(4);
    const full = Array.from({ length: MAX_WIDGET_ITEMS }, (_, i) => widgetItem(`light.x${i}`, undefined));
    expect(toggleItem(full, "light.navic", undefined)).toBe(full);
  });
  it("posune dopředu, první nechá", () => {
    expect(moveUp(items, 2).map((i) => i.id)).toEqual(["light.a", "light.c", "light.b"]);
    expect(moveUp(items, 0)).toBe(items);
  });
});
