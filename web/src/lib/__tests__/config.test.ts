import { describe, expect, it } from "vitest";
import { TUSD_SAC, XLM_SAC, isListed } from "../config";

describe("isListed", () => {
  const plan = (id: number, name = "Darkroom Pro", token = XLM_SAC) => ({ id: BigInt(id), name, token });

  it("hides development plans #1-#9 on the shared contract", () => {
    expect(isListed(plan(9))).toBe(false);
    expect(isListed(plan(10))).toBe(true);
  });

  it("hides browser-test plans by name only when the whole name matches", () => {
    expect(isListed(plan(40, "E2E plan 12345"))).toBe(false);
    expect(isListed(plan(40, "My E2E plan 12345 for teams"))).toBe(true);
    expect(isListed(plan(40, "Agent demo: API access"))).toBe(false);
  });

  it("hides plans the XLM-only demo accounts couldn't pay", () => {
    expect(isListed(plan(40, "Stable Pro", TUSD_SAC))).toBe(false);
  });
});
