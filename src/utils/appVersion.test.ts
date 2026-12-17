import { describe, expect, it } from "vitest";
import { APP_VERSION, compareVersions, isNewVersion, parseRelease, parseVersion, updateState } from "./appVersion";

describe("APP_VERSION", () => {
  it("je verze z package.json", () => {
    expect(compareVersions(APP_VERSION, APP_VERSION)).toBe(0);
  });
});

describe("compareVersions", () => {
  it("porovná čísla, ne text", () => {
    expect(compareVersions("1.10.0", "1.9.3")).toBeGreaterThan(0);
    expect(compareVersions("v1.3.0", "1.3.0")).toBe(0);
    expect(compareVersions("1.2.9", "1.3.0")).toBeLessThan(0);
    expect(compareVersions("dev-abc1234", "1.3.0")).toBeNull();
    expect(compareVersions(null, "1.3.0")).toBeNull();
  });
});

describe("parseRelease", () => {
  it("vezme verzi bez v, datum a popis", () => {
    expect(parseRelease({ tag_name: "v1.4.0", published_at: "2026-12-20T10:00:00Z", body: "Novinky\r\n- radar" })).toEqual({
      version: "1.4.0",
      date: "2026-12-20T10:00:00Z",
      notes: "Novinky\n- radar",
    });
  });
  it("datum chybí → null", () => {
    expect(parseRelease({ tag_name: "1.4.0" })).toEqual({ version: "1.4.0", date: null, notes: "" });
  });
  it("popis zbaví markdownu a řádku Full Changelog", () => {
    const body = "## Novinky\r\n- **Okno Slunce** ([#3](https://x/3))\r\n\r\n\r\n**Full Changelog**: https://github.com/a/b/compare/v1.2.2...v1.3.0";
    expect(parseRelease({ tag_name: "v1.4.0", body })?.notes).toBe("Novinky\n- Okno Slunce (#3)");
    expect(parseRelease({ tag_name: "v1.3.0", body: "**Full Changelog**: https://x" })?.notes).toBe("");
  });
  it("nečekaný tvar → null", () => {
    expect(parseRelease(null)).toBeNull();
    expect(parseRelease({ message: "Not Found" })).toBeNull();
    expect(parseRelease({ tag_name: "<html>" })).toBeNull();
  });
});

describe("updateState", () => {
  it("na NASu jiná verze než v tabletu → obnovit", () => {
    expect(updateState("1.3.0", "1.3.1", "1.3.1")).toEqual({ kind: "reload", version: "1.3.1" });
  });
  it("na GitHubu novější než na NASu → stáhnout na NAS", () => {
    expect(updateState("1.3.0", "1.3.0", "1.4.0")).toEqual({ kind: "release", version: "1.4.0" });
    // vývoj bez version.txt: porovná se běžící verze
    expect(updateState("1.3.0", null, "1.4.0")).toEqual({ kind: "release", version: "1.4.0" });
  });
  it("vše aktuální", () => {
    expect(updateState("1.3.0", "1.3.0", "1.3.0")).toEqual({ kind: "current" });
    expect(updateState("1.3.0", "1.3.0", null)).toEqual({ kind: "current" });
  });
  it("sestavení bez čísla verze se neobnovuje dokola", () => {
    expect(updateState("1.3.0", "dev", "1.3.0")).toEqual({ kind: "current" });
    expect(updateState("1.3.0", null, null)).toEqual({ kind: "unknown" });
  });
});

describe("parseVersion", () => {
  it("přečte číslo verze včetně konce řádku", () => {
    expect(parseVersion("1.2.0\n")).toBe("1.2.0");
    expect(parseVersion("v1.0.0-rc.1")).toBe("v1.0.0-rc.1");
  });

  it("index.html, prázdný nebo chybějící soubor není verze", () => {
    expect(parseVersion("<!doctype html>\n<html lang=\"cs\">")).toBeNull();
    expect(parseVersion("")).toBeNull();
    expect(parseVersion(null)).toBeNull();
  });
});

describe("isNewVersion", () => {
  it("obnoví jen při změně známé verze", () => {
    expect(isNewVersion("1.0.0", "1.1.0")).toBe(true);
    expect(isNewVersion("1.0.0", "1.0.0")).toBe(false);
    expect(isNewVersion(null, "1.1.0")).toBe(false);
    expect(isNewVersion("1.0.0", null)).toBe(false);
  });
});
