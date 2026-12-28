import { describe, expect, it } from "vitest";
import { stepValue } from "./windowGuard";

describe("stepValue", () => {
  it("posune o krok bez chyb zaokrouhlení", () => {
    expect(stepValue(2, 1, 0.5, 10, 0.5)).toBe(2.5);
    expect(stepValue(0.2, 1, 0, 1, 0.1)).toBe(0.3);
    expect(stepValue(0, -1, -10, 25, 1)).toBe(-1);
  });
  it("nepřekročí meze", () => {
    expect(stepValue(10, 1, 0.5, 10, 0.5)).toBe(10);
    expect(stepValue(5, -1, 5, 120, 5)).toBe(5);
  });
});
