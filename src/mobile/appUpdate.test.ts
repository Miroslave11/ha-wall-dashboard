import { describe, expect, it } from "vitest";
import { describeUpdate, needsAttention, type UpdateStatus } from "./appUpdate";

const base: UpdateStatus = { version: "1.14.0", allowed: true, latest: "1.14.0", checkedAt: 1, ready: false, needsUser: false };

describe("describeUpdate", () => {
  it("bez povolení nabídne povolení i při stažené verzi", () => {
    const s = { ...base, allowed: false, ready: true };
    expect(describeUpdate(s).action).toBe("allow");
    expect(needsAttention(s)).toBe(true);
  });
  it("stažená verze se nainstaluje sama, na Domů se neukazuje", () => {
    const s = { ...base, ready: true, latest: "1.15.0" };
    expect(describeUpdate(s)).toEqual({ text: "Verze 1.15.0 je stažená. Nainstaluje se sama, až aplikaci opustíte.", action: "install" });
    expect(needsAttention(s)).toBe(false);
  });
  it("když telefon chce potvrzení, řekne o tom na Domů", () => {
    const s = { ...base, ready: true, needsUser: true };
    expect(describeUpdate(s).text).toContain("potvrďte");
    expect(describeUpdate({ ...s, error: "INSTALL_FAILED" }).text).toContain("INSTALL_FAILED");
    expect(needsAttention(s)).toBe(true);
  });
  it("chyba, první spuštění a aktuální verze", () => {
    expect(describeUpdate({ ...base, error: "GitHub odpověděl chybou 403." }).text).toContain("403");
    expect(describeUpdate({ ...base, checkedAt: 0 }).text).toContain("ještě nekontrolovaly");
    expect(describeUpdate(base).text).toBe("Používáte nejnovější verzi.");
  });
});
