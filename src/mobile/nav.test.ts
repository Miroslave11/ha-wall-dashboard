import { describe, expect, it } from "vitest";
import { HOME, parseNav, tabStep } from "./nav";

describe("parseNav", () => {
  it("bez uloženého stavu začíná na Domů", () => {
    expect(parseNav(null)).toEqual(HOME);
    expect(parseNav("x")).toEqual(HOME);
    expect(parseNav({ tab: "neznama" })).toEqual(HOME);
  });
  it("obnoví obrazovku i otevřené okno", () => {
    expect(parseNav({ tab: "garden" })).toEqual({ tab: "garden" });
    expect(parseNav({ tab: "home", sheet: { kind: "lights", roomId: "obyvak" } })).toEqual({ tab: "home", sheet: { kind: "lights", roomId: "obyvak" } });
  });
  it("poškozené okno zahodí, obrazovku nechá", () => {
    expect(parseNav({ tab: "heating", sheet: 5 })).toEqual({ tab: "heating" });
  });
});

describe("tabStep", () => {
  it("Zpět vede vždy na Domů", () => {
    expect(tabStep("home", "garden")).toBe("push");
    expect(tabStep("garden", "devices")).toBe("replace");
    expect(tabStep("devices", "home")).toBe("back");
    expect(tabStep("home", "home")).toBe("none");
  });
});
