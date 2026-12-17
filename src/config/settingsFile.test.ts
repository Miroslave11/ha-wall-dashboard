import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG, deepMerge } from "./loadConfig";
import { parseSettingsFile, serializeSettingsFile, settingsFileName } from "./settingsFile";
import { extractUserSettings } from "./userSettings";

const settings = () =>
  extractUserSettings(
    deepMerge(DEFAULT_CONFIG, {
      floorplan: { rooms: [{ id: "a", name: "A", x: 0, y: 0, w: 100, h: 100, lights: ["light.a"] }] },
      garden: { zones: [{ id: "t1", name: "Truhlík 1", entity: "switch.t1" }] },
    }),
  );

describe("záloha nastavení do souboru", () => {
  const now = new Date(2026, 11, 7, 9, 5);

  it("uložení a načtení vrátí stejné nastavení", () => {
    const s = settings();
    const text = serializeSettingsFile(s, "1.5.0", now);
    const out = parseSettingsFile(text);
    expect(out).toEqual({ ok: true, settings: s, exported: now.toISOString() });
    expect(JSON.parse(text).appVersion).toBe("1.5.0");
  });

  it("název souboru obsahuje místní datum", () => {
    expect(settingsFileName(now)).toBe("ha-wall-dashboard-nastaveni-2026-12-07.json");
  });

  it("přijme i holé nastavení (obsah klíče z HA)", () => {
    const s = settings();
    expect(parseSettingsFile(JSON.stringify(s))).toEqual({ ok: true, settings: s, exported: null });
  });

  it("odmítne neplatný JSON, cizí soubor a poškozené nastavení", () => {
    expect(parseSettingsFile("{nic").ok).toBe(false);
    expect(parseSettingsFile(JSON.stringify({ hass: { url: "" } })).ok).toBe(false);
    expect(parseSettingsFile(JSON.stringify({ app: "jiná", settings: settings() })).ok).toBe(false);
    const bad = parseSettingsFile(JSON.stringify({ app: "ha-wall-dashboard", settings: { version: 2 } }));
    expect(bad).toEqual({ ok: false, error: "Záloha má neznámý nebo poškozený formát nastavení." });
  });
});
