import { KNOWN_TOKENS } from "./config";

export function short(addr: string, n = 4): string {
  return addr.length > 2 * n + 3 ? `${addr.slice(0, n)}…${addr.slice(-n)}` : addr;
}

export function tokenInfo(token: string) {
  return KNOWN_TOKENS[token] ?? { symbol: short(token), decimals: 7 };
}

/** Format a raw token amount (smallest unit) for display. */
export function amount(raw: bigint, token: string, maxFrac = 2): string {
  const { decimals, symbol } = tokenInfo(token);
  const n = Number(raw) / 10 ** decimals;
  return `${n.toLocaleString(undefined, { maximumFractionDigits: maxFrac })} ${symbol}`;
}

/** Parse a human amount ("12.5") into the token's smallest unit. */
export function toRaw(value: string, token: string): bigint {
  const { decimals } = tokenInfo(token);
  const v = value.trim();
  if (!/^\d*\.?\d*$/.test(v) || !/\d/.test(v)) throw new Error("Enter a number");
  const [whole, frac = ""] = v.split(".");
  return BigInt(whole || "0") * 10n ** BigInt(decimals) + BigInt((frac + "0".repeat(decimals)).slice(0, decimals) || "0");
}

export function period(seconds: number | bigint): string {
  const s = Number(seconds);
  const units: [number, string][] = [
    [365 * 86_400, "year"],
    [30 * 86_400, "month"],
    [7 * 86_400, "week"],
    [86_400, "day"],
    [3_600, "hour"],
    [60, "minute"],
  ];
  for (const [size, name] of units) {
    if (s % size === 0) {
      const k = s / size;
      return k === 1 ? name : `${k} ${name}s`;
    }
  }
  return `${s} seconds`;
}

/** A length of time, always with a number: "1 week", "14 days". */
export function span(seconds: number | bigint): string {
  const p = period(seconds);
  return /^\d/.test(p) ? p : `1 ${p}`;
}

/** "in 3m 12s", "2d ago", "now". */
export function relative(unixSeconds: number, now = Date.now() / 1000): string {
  const d = Math.round(unixSeconds - now);
  const a = Math.abs(d);
  let txt: string;
  if (a < 5) return "now";
  if (a < 60) txt = `${a}s`;
  else if (a < 3600) txt = `${Math.floor(a / 60)}m ${a % 60}s`;
  else if (a < 86_400) txt = `${Math.floor(a / 3600)}h ${Math.floor((a % 3600) / 60)}m`;
  else txt = `${Math.floor(a / 86_400)}d ${Math.floor((a % 86_400) / 3600)}h`;
  return d > 0 ? `in ${txt}` : `${txt} ago`;
}

export function date(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
