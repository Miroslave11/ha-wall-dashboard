import { describe, expect, it } from "vitest";
import type { ProjectorConfig } from "../config/types";
import { glowPath, isProjectorOn, screenCenter, screenLength } from "./projector";

const p: ProjectorConfig = { entity: "switch.zapni_kino", x: 612, y: 70, screen: { x1: 630, y1: 25, x2: 630, y2: 115 } };

describe("domácí kino (televize)", () => {
  it("běží jen ve stavu on", () => {
    expect(isProjectorOn("on")).toBe(true);
    expect(isProjectorOn("off")).toBe(false);
    expect(isProjectorOn("unavailable")).toBe(false);
    expect(isProjectorOn(undefined)).toBe(false);
  });

  it("střed a délka obrazovky", () => {
    expect(screenCenter(p)).toEqual({ x: 630, y: 70 });
    expect(screenLength(p)).toBe(90);
  });

  it("záře vede podél obrazovky a míří na stranu tlačítka", () => {
    // obrazovka shora dolů, tlačítko vlevo → oblouk proti směru hodin (sweep 0)
    expect(glowPath(p, 45, 80)).toBe("M630 25A45 80 90 0 0 630 115Z");
    // tlačítko vpravo → opačný směr oblouku
    expect(glowPath({ ...p, x: 650 }, 45, 80)).toBe("M630 25A45 80 90 0 1 630 115Z");
  });

  it("širší záře přesahuje obrazovku na obě strany", () => {
    expect(glowPath(p, 70, 150)).toBe("M630 0A70 150 90 0 0 630 140Z");
  });
});
