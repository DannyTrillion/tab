import { describe, expect, it } from "vitest";
import { amount, period, relative, short, span, toRaw } from "../format";
import { TUSD_SAC, XLM_SAC } from "../config";

describe("toRaw / amount", () => {
  it("parses human amounts into 7-decimal units", () => {
    expect(toRaw("1", XLM_SAC)).toBe(10_000_000n);
    expect(toRaw("12.5", XLM_SAC)).toBe(125_000_000n);
    expect(toRaw(".25", XLM_SAC)).toBe(2_500_000n);
    expect(toRaw("0.0000001", XLM_SAC)).toBe(1n);
  });

  it("drops digits beyond the token's precision instead of rounding up", () => {
    expect(toRaw("1.000000099", XLM_SAC)).toBe(10_000_000n);
  });

  it("rejects anything that isn't a plain number", () => {
    for (const bad of ["abc", "1,5", "-1", "1.2.3", "1e5", "", "."]) expect(() => toRaw(bad, XLM_SAC)).toThrow();
  });

  it("round-trips through amount() with the token's symbol", () => {
    expect(amount(toRaw("12", XLM_SAC), XLM_SAC)).toMatch(/^12 XLM$/);
    expect(amount(20_000_000n, TUSD_SAC)).toMatch(/^2 TUSD$/);
  });

  it("falls back to a shortened address for unknown tokens", () => {
    const unknown = "CABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVW";
    expect(amount(10_000_000n, unknown)).toBe(`1 ${short(unknown)}`);
  });
});

describe("period / span", () => {
  it("names whole periods", () => {
    expect(period(60)).toBe("minute");
    expect(period(86_400)).toBe("day");
    expect(period(7 * 86_400)).toBe("week");
    expect(period(30 * 86_400)).toBe("month");
    expect(period(365 * 86_400)).toBe("year");
    expect(period(14 * 86_400)).toBe("2 weeks");
    expect(period(90)).toBe("90 seconds");
  });

  it("always puts a number in a span", () => {
    expect(span(7 * 86_400)).toBe("1 week");
    expect(span(3 * 86_400)).toBe("3 days");
  });
});

describe("relative", () => {
  const now = 1_000_000;
  it("reads like a person would say it", () => {
    expect(relative(now + 2, now)).toBe("now");
    expect(relative(now + 30, now)).toBe("in 30s");
    expect(relative(now - 192, now)).toBe("3m 12s ago");
    expect(relative(now + 2 * 86_400 + 3_600, now)).toBe("in 2d 1h");
  });
});

describe("short", () => {
  it("keeps short strings and trims long addresses", () => {
    expect(short("GABC")).toBe("GABC");
    expect(short("GAXKK36HGKNEMZO3QDCQAAYTLJSMPOHAMLASULBTDQ5ZLEPWD2M45AV6")).toBe("GAXK…5AV6");
  });
});
