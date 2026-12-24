import { describe, expect, it } from "vitest";
import { explain } from "../chain";
import lib from "../../../../contracts/tab/src/lib.rs?raw";

// The contract's error enum, read from source so the app's messages can't drift from it.
const block = lib.match(/pub enum Error \{([\s\S]*?)\}/)?.[1] ?? "";
const codes = [...block.matchAll(/(\w+)\s*=\s*(\d+)/g)].map((m) => ({ name: m[1], code: Number(m[2]) }));

describe("explain", () => {
  it("found the contract's error enum", () => {
    expect(codes.length).toBeGreaterThan(5);
  });

  it.each(codes)("has a plain-English message for $name (#$code)", ({ code }) => {
    const msg = explain(new Error(`HostError: Error(Contract, #${code})`));
    expect(msg).not.toMatch(/^Contract error #/);
    expect(msg.length).toBeGreaterThan(10);
  });

  it("explains the common failures that aren't contract errors", () => {
    expect(explain(new Error("balance is not sufficient to spend"))).toMatch(/Not enough funds/);
    expect(explain(new Error("Account not found: GABC"))).toMatch(/isn't funded/);
    expect(explain(new Error("User declined the request"))).toMatch(/declined/);
  });

  it("keeps unknown errors to one short line", () => {
    const msg = explain(new Error("something odd\nwith a stack\ntrace"));
    expect(msg).toBe("something odd");
  });
});
