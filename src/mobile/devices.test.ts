import type { HassEntity } from "home-assistant-js-websocket";
import { describe, expect, it } from "vitest";
import { applianceLabel, isOpen } from "./devices";

const ent = (state: string) => ({ state, attributes: {} }) as unknown as HassEntity;

describe("applianceLabel", () => {
  it("přeloží známé stavy bez ohledu na zápis", () => {
    expect(applianceLabel(ent("run"))).toBe("Běží");
    expect(applianceLabel(ent("action_required"))).toBe("Vyžaduje zásah");
    expect(applianceLabel(ent("DelayedStart"))).toBe("Odložený start");
  });
  it("vlastní stav hotovo, neznámý stav a chybějící entita", () => {
    expect(applianceLabel(ent("end"), ["end"])).toBe("Hotovo");
    expect(applianceLabel(ent("rinse"))).toBe("rinse");
    expect(applianceLabel(undefined)).toBe("Nedostupné");
  });
});

describe("isOpen", () => {
  it("rozliší otevřeno, zavřeno a neznámý stav", () => {
    expect(isOpen(ent("on"))).toBe(true);
    expect(isOpen(ent("closed"))).toBe(false);
    expect(isOpen(ent("unavailable"))).toBeNull();
    expect(isOpen(undefined)).toBeNull();
  });
});
