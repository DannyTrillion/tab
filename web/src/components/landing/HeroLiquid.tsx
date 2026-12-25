import { AnimatePresence, motion } from "motion/react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, Loader2, Lock, X } from "lucide-react";
import { Mark, Tube } from "../kit";

/**
 * The hero: Tab explained in 30 seconds with the app's own screens.
 *
 * Two layers driven by one clock:
 *  - the product (HTML): the Checkout "Your terms" card, the My tabs card, a merchant chip and the
 *    tx toast, with the same classes, sizes and copy as the app, so the text stays sharp;
 *  - the liquid (WebGL2, on top): only for movement. Screens melt into each other, every payment
 *    travels as a lime drop, and refused charges bounce off as coral drops.
 *
 * The story (one plan throughout: Darkroom Pro, 12 XLM a month, at most 6 payments = 72 XLM):
 *   1 you choose the cap · 2 you subscribe, the money stays with you · 3 the merchant collects
 *   monthly · 4 an early charge is refused · 5 at the cap it stops · 6 want to sell? the merchant
 *   publishes a plan · close: a padlock.
 * The clock starts at the padlock, so the story opens and closes on it.
 *
 * Desktop only (Home mounts it from 1024px). Without WebGL2 the screens still play, only the
 * liquid is skipped. Reduced motion shows one still frame. Pauses when off screen.
 */

const W = 540;
const H = 654;
const LOOP = 39.5;

// ── the script ───────────────────────────────────────────────────────────────
const PLAN = "Darkroom Pro";
const MERCHANT = "GDRKRMSTUDIO7TABDEMOMERCHANT4XLMCAPPEDSUBSCRIPTIONS2Q";
const TAB_ID = 42;
const PRICE = 12;
const MAX = 6;

const T = {
  checkoutIn: 1.0,
  capTo6: 2.8,
  press: 5.0,
  subToast: 5.3, // simulate → sign → submit → confirmed
  subscribed: 6.75,
  morph1: 8.3, // checkout card melts back into a blob, which forms up into the my tab card
  tabIn: 9.8,
  charges: [11.4, 13.8], // the merchant collects (with the toast)
  early: 16.6, // collect again too early: refused
  fast: [20.8, 21.4, 22.0], // the remaining months, quicker
  completed: 22.5,
  late: 23.0, // collect after the cap: refused
  sell: 25.1, // the tab card melts back; the blob asks "Want to sell?", then forms the New plan form
  ask: 26.5, // the question forms out of the blob…
  unask: 28.4, // …and melts back into it
  sellForm: 29.3, // the New plan form grows out of the blob
  sellIn: 30.4,
  type: 30.5, // the plan name types itself in
  publish: 32.2,
  melt: 34.6, // everything melts into a padlock
  headline: 36.5,
  outro: 38.7,
};
const START = 36.9; // first frame on load: the padlock, already formed
const HIT = 0.75; // a refused drop meets the card this long after the attempt starts

type Stage = "simulate" | "sign" | "submit" | "done" | "error";
const STEPS: { key: Stage; label: string }[] = [
  { key: "simulate", label: "Simulate" },
  { key: "sign", label: "Sign" },
  { key: "submit", label: "Submit" },
  { key: "done", label: "Confirmed" },
];
const stageAt = (u: number): Stage => (u < 0.35 ? "simulate" : u < 0.7 ? "sign" : u < 1.05 ? "submit" : "done");

const CAPTIONS: { at: number; n: number; title: string; sub: string }[] = [
  { at: 1.3, n: 1, title: "You set the limit.", sub: "Choose the most this subscription can ever take." },
  { at: 6.0, n: 2, title: "Your XLM stays in your wallet.", sub: "The merchant only gets permission for 72 XLM." },
  { at: 10.9, n: 3, title: "The merchant collects once a month.", sub: "Automatically, with nothing for you to do." },
  { at: 16.6, n: 4, title: "Too early? Refused.", sub: "The contract itself rejects early and extra charges." },
  { at: 20.6, n: 5, title: "72 XLM, then it stops.", sub: "No surprise renewals, no extra charges." },
  { at: 29.5, n: 6, title: "Want to sell?", sub: "Publish a plan with one signature, then collect each month." },
];

type Snap = {
  cap: number;
  checkout: boolean;
  done: boolean;
  pressed: boolean;
  signing: boolean;
  tab: boolean;
  paid: number;
  received: number;
  due: boolean;
  next: string;
  completed: boolean;
  flag: boolean;
  caption: number;
  toast: { key: string; title: string; stage: Stage; detail?: string } | null;
  sell: boolean;
  name: string;
  price: string;
  monthly: boolean;
  sellPressed: boolean;
  publishing: boolean;
  headline: boolean;
};

function snap(t: number): Snap {
  const allCharges = [...T.charges.map((c) => c + 0.75), ...T.fast];
  const paid = 1 + allCharges.filter((c) => t >= c).length;
  const arrived = [...T.charges.map((c) => c + 1.25), ...T.fast.map((f) => f + 0.5)];
  const received = PRICE * (1 + arrived.filter((c) => t >= c).length);

  let toast: Snap["toast"] = null;
  if (t >= T.subToast && t < T.morph1) toast = { key: "sub", title: `Subscribe to ${PLAN}`, stage: stageAt(t - T.subToast) };
  T.charges.forEach((c, i) => {
    if (t >= c && t < c + 2) toast = { key: `c${i}`, title: `Collect tab #${TAB_ID} · ${PRICE} XLM`, stage: stageAt(t - c) };
  });
  if (t >= T.early && t < 20.3)
    toast = t < T.early + HIT
      ? { key: "early", title: `Collect tab #${TAB_ID} · ${PRICE} XLM`, stage: "simulate" }
      : { key: "early", title: `Collect tab #${TAB_ID} · ${PRICE} XLM`, stage: "error", detail: "Not due yet: Tab allows one charge per period." };
  if (t >= T.late && t < 25.0)
    toast = t < T.late + HIT
      ? { key: "late", title: `Collect tab #${TAB_ID} · ${PRICE} XLM`, stage: "simulate" }
      : { key: "late", title: `Collect tab #${TAB_ID} · ${PRICE} XLM`, stage: "error", detail: "This subscription is no longer active." };
  if (t >= T.publish + 0.1 && t < T.melt) toast = { key: "pub", title: `Publish "${PLAN}"`, stage: stageAt(t - T.publish - 0.1) };

  const due = T.charges.some((c) => t >= c - 0.7 && t < c + 0.75);
  let caption = -1;
  CAPTIONS.forEach((c, i) => {
    if (t >= c.at) caption = i;
  });
  if (t >= T.melt + 0.3 || (t >= T.sell + 0.5 && t < 29.5)) caption = -1; // the liquid asks beat 6 itself

  return {
    cap: t < T.capTo6 ? 3 : 6,
    checkout: t >= T.checkoutIn + 0.15 && t < T.morph1,
    done: t >= T.subscribed && t < T.tabIn,
    pressed: t >= T.press && t < T.press + 0.22,
    signing: t >= T.press + 0.2 && t < T.subscribed,
    tab: t >= 11.1 && t < T.sell,
    paid,
    received,
    due,
    next: due ? "due now" : t >= T.charges[1] + 2.4 ? "29d 23h" : "30d 0h",
    completed: t >= T.completed,
    flag: t >= T.early + HIT && t < 19.8,
    caption,
    toast,
    sell: t >= T.sellIn && t < T.melt,
    name: PLAN.slice(0, Math.max(0, Math.min(PLAN.length, Math.floor((t - T.type) / 0.07)))),
    price: t >= T.type + 1.0 ? String(PRICE) : "",
    monthly: t >= T.type + 1.3,
    sellPressed: t >= T.publish && t < T.publish + 0.22,
    publishing: t >= T.publish + 0.2 && t < T.publish + 1.25,
    headline: t >= T.headline && t < T.outro + 0.2,
  };
}

// ── timeline helpers ─────────────────────────────────────────────────────────
const cl = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const seg = (t: number, a: number, b: number) => cl((t - a) / (b - a));
const ease = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
function kf(t: number, k: [number, number][]) {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++)
    if (t <= k[i][0]) return lerp(k[i - 1][1], k[i][1], ease((t - k[i - 1][0]) / (k[i][0] - k[i - 1][0])));
  return k[k.length - 1][1];
}
// How "molten" the metal looks: high while screens change shape, still while they're readable.
const MELT: [number, number][] = [
  [0, 1], [0.8, 0.6], [1.4, 0], [8.3, 0], [8.8, 0.6], [9.2, 1], [10.4, 1], [11.0, 0.3], [11.4, 0], [25.1, 0], [25.6, 0.6], [26.0, 1], [26.8, 1], [27.6, 0], [28.4, 0], [28.8, 1], [29.7, 1], [30.3, 0.3], [30.7, 0], [34.6, 0], [35.1, 0.6], [35.9, 1], [36.8, 0.3], [37.4, 0], [38.7, 0], [39.2, 0.9], [39.5, 1],
];

// How far the metal has settled into the app's dark glass: 0 is chrome, then it darkens to the
// card's graphite and turns transparent while the real card fades in underneath (and back).
const SETTLE: [number, number][] = [
  [0, 0], [1.0, 0], [1.9, 1], [8.3, 1], [8.8, 0], [11.0, 0], [11.7, 1], [25.1, 1], [25.6, 0], [30.25, 0], [30.9, 1], [34.6, 1], [35.1, 0], [39.5, 0],
];

// ── the liquid scene (stage coordinates, 540 × 654) ──────────────────────────
type Rect = { x: number; y: number; w: number; h: number; r: number };
type Geo = { check: Rect; tab: Rect; chip: Rect; tube: Rect; btn: Rect; sell: Rect };
const POOL = { x: 270, y: 284 };
const poolRect = (s = 1): Rect => ({ x: POOL.x - 60 * s, y: POOL.y - 60 * s, w: 120 * s, h: 120 * s, r: 60 * s });
function mixRect(a: Rect, b: Rect, u: number): Rect {
  // Mid-way the shape pinches and rounds off, so it reads as liquid rather than a resize.
  const p = Math.sin(Math.PI * u);
  const w = lerp(a.w, b.w, u) * (1 - 0.1 * p);
  const h = lerp(a.h, b.h, u) * (1 - 0.06 * p);
  const cx = lerp(a.x + a.w / 2, b.x + b.w / 2, u);
  const cy = lerp(a.y + a.h / 2, b.y + b.h / 2, u);
  return { x: cx - w / 2, y: cy - h / 2, w, h, r: Math.min(lerp(a.r, b.r, u) + 70 * p, w / 2, h / 2) };
}

const RGB = { S: "255,0,0", L: "0,255,0", X: "0,0,255" } as const;
type Tone = keyof typeof RGB;

function scene(ctx: CanvasRenderingContext2D, K: number, t: number, g: Geo) {
  ctx.setTransform(K, 0, 0, K, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = "lighter";
  const TAU = Math.PI * 2;

  /** A soft metaball: its field is 0.5 at radius r. */
  const ball = (x: number, y: number, r: number, c: Tone, sy = 0) => {
    if (r < 0.6) return;
    const R = r * 1.7;
    ctx.save();
    ctx.translate(x, y);
    if (sy) ctx.scale(1 / Math.sqrt(sy), sy);
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    gr.addColorStop(0, `rgba(${RGB[c]},1)`);
    gr.addColorStop(0.42, `rgba(${RGB[c]},1)`);
    gr.addColorStop(0.588, `rgba(${RGB[c]},.5)`);
    gr.addColorStop(1, `rgba(${RGB[c]},0)`);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fill();
    ctx.restore();
  };
  /** A screen turned to metal. Strength 1 is the full shape; towards 0.5 it erodes to nothing. */
  const slab = (r: Rect, k: number) => {
    if (k <= 0.5) return;
    ctx.fillStyle = `rgba(${RGB.S},${k})`;
    ctx.beginPath();
    ctx.roundRect(r.x, r.y, r.w, r.h, Math.max(0, r.r));
    ctx.fill();
  };
  /**
   * A screen shape that grows out of the liquid (a: 0 → 1) or melts back into it (a: 1 → 0).
   * Below full strength it is drawn as faint offset copies a little smaller than the screen, so
   * after the blur and threshold it reads as a soft, swollen body that firms up into crisp edges.
   */
  const gooRect = (R: Rect, a: number) => {
    if (a <= 0.02) return;
    const sc = 0.7 + 0.3 * a, w = R.w * sc, h = R.h * sc;
    const x = R.x + (R.w - w) / 2, y = R.y + (R.h - h) / 2, r = Math.min(R.r, w / 2, h / 2);
    const at = (dx: number, dy: number) => {
      ctx.beginPath();
      ctx.roundRect(x + dx, y + dy, w, h, r);
      ctx.fill();
    };
    ctx.fillStyle = `rgb(${RGB.S})`;
    if (a >= 0.985) return at(0, 0);
    const spread = Math.min(13, 4.5 / a - 4.5);
    ctx.globalAlpha = (Math.pow(a, 0.45) * 1.75) / 16;
    at(0, 0);
    for (let i = 0; i < 5; i++) at(Math.cos(i * 1.2566 + 0.3) * spread * 0.5, Math.sin(i * 1.2566 + 0.3) * spread * 0.5);
    for (let i = 0; i < 10; i++) at(Math.cos(i * 0.6283) * spread, Math.sin(i * 0.6283) * spread);
    ctx.globalAlpha = 1;
  };
  /** Words in liquid metal, in the app's display face. They grow out of the liquid as a rises and melt back as it falls. */
  const gooText = (text: string, x: number, y: number, wt: number, px: number, a: number) => {
    if (a <= 0.02) return;
    ctx.font = `${wt} ${px}px Geist, ui-sans-serif, system-ui, sans-serif`;
    ctx.letterSpacing = `${-0.045 * px}px`;
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = `rgb(${RGB.S})`;
    if (a >= 0.985) {
      ctx.fillText(text, x, y);
      ctx.letterSpacing = "0px";
      return;
    }
    const spread = Math.min(13, 4.5 / a - 4.5);
    ctx.globalAlpha = (Math.pow(a, 0.45) * 1.75) / 16;
    ctx.fillText(text, x, y);
    for (let i = 0; i < 5; i++) ctx.fillText(text, x + Math.cos(i * 1.2566 + 0.3) * spread * 0.5, y + Math.sin(i * 1.2566 + 0.3) * spread * 0.5);
    for (let i = 0; i < 10; i++) ctx.fillText(text, x + Math.cos(i * 0.6283) * spread, y + Math.sin(i * 0.6283) * spread);
    ctx.globalAlpha = 1;
    ctx.letterSpacing = "0px";
  };
  /** Lumps swell on a melting shape and pour into one ball at c (the shape itself shrinks away). */
  const pour = (R: Rect, cols: number, rows: number, t0: number, c: { x: number; y: number }) => {
    const ob = seg(t, t0, t0 + 0.35) * (1 - seg(t, t0 + 1.05, t0 + 1.45));
    if (ob <= 0.01) return;
    const r0 = 0.55 * Math.min(R.w / cols, R.h / rows);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const sx = R.x + (R.w * (i + 0.5)) / cols, sy = R.y + (R.h * (j + 0.5)) / rows;
        const f = ease(seg(t, t0 + 0.2 + 0.08 * ((i + j) % 3), t0 + 1.1));
        ball(lerp(sx, c.x, f), lerp(sy, c.y, f), r0 * (1 - 0.45 * f) * ob, "S");
      }
  };
  /** The single gathered ball, breathing like the opening pool. */
  const blob = (c: { x: number; y: number }, k: number) => {
    if (k <= 0.01) return;
    ball(c.x, c.y, 58 * k, "S");
    const ks = [5, -4, 3, -6];
    for (let j = 0; j < 4; j++) {
      const an = (TAU * ks[j] * t) / LOOP + j * 1.7;
      ball(c.x + Math.cos(an) * 26, c.y + Math.sin(an + j) * 20, 34 * k, "S");
    }
  };
  const grow = (a: number, b: number) => 0.5 + 0.5 * ease(seg(t, a, b)); // 0.5 → 1
  const fade = (a: number, b: number) => 1 - 0.5 * ease(seg(t, a, b)); // 1 → 0.5

  // ── The pool, where the loop starts and ends, rising into the Checkout card.
  const poolK = cl(1 - seg(t, 0.1, 0.9)) + seg(t, 35.7, 36.2) * (1 - seg(t, 36.3, 36.9)) + seg(t, T.outro, T.outro + 0.6);
  if (poolK > 0.01) {
    const ks = [5, -4, 3, -6];
    for (let j = 0; j < 4; j++) {
      const an = (TAU * ks[j] * t) / LOOP + j * 1.7;
      ball(POOL.x + Math.cos(an) * 34, POOL.y + Math.sin(an + j) * 26, (44 + 7 * Math.sin((TAU * 3 * t) / LOOP + j * 2)) * Math.min(1, poolK), "S");
    }
    const al = (TAU * 7 * t) / LOOP;
    ball(POOL.x + Math.cos(al) * 28, POOL.y + Math.sin(al) * 20, 24 * Math.min(1, poolK), "L");
  }
  if (t < 1.9) slab(mixRect(poolRect(), g.check, ease(seg(t, 0.05, 1.0))), 1);

  // ── Subscribed: the button becomes a lime drop that lands as the check mark.
  {
    const u = seg(t, T.subscribed - 0.15, T.subscribed + 0.45);
    if (u > 0 && u < 1) {
      const sx = g.btn.x + g.btn.w / 2, sy = g.btn.y + g.btn.h / 2;
      const ex = g.check.x + 52, ey = g.check.y + 52;
      const f = ease(u);
      ball(lerp(sx, ex, f), lerp(sy, ey, f) - 40 * Math.sin(Math.PI * f), 14 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 4, "L", 1 + 0.3 * Math.sin(Math.PI * f));
    }
  }

  // ── Checkout card → melts back into one blob → the My tab card grows out of the blob.
  //    A drop then leaves the blob for the merchant, and the chip grows out of it the same way.
  if (t >= T.morph1 && t < 11.8) {
    const M0 = T.morph1 + 0.5; // the card starts to melt
    const F0 = 10.0; // the next card starts to grow
    const C = { x: W / 2, y: 294 };
    const to = { x: g.tab.x + g.tab.w / 2, y: g.tab.y + g.tab.h / 2 };
    if (t < M0) slab(g.check, 1);
    else gooRect(g.check, 1 - ease(seg(t, M0, M0 + 0.75)));
    pour(g.check, 3, 2, M0, C);
    const k = ease(seg(t, M0 + 0.55, M0 + 1.1)) * (1 - ease(seg(t, F0 + 0.15, F0 + 0.6)));
    blob({ x: lerp(C.x, to.x, ease(seg(t, F0, F0 + 0.5))), y: lerp(C.y, to.y, ease(seg(t, F0, F0 + 0.5))) }, k);
    if (t >= F0) gooRect(g.tab, ease(seg(t, F0 + 0.1, F0 + 0.95)));
    const cc = { x: g.chip.x + g.chip.w / 2, y: g.chip.y + g.chip.h / 2 };
    const d = seg(t, F0 + 0.3, F0 + 0.8);
    if (d > 0 && d < 1) ball(lerp(to.x, cc.x, ease(d)), lerp(to.y, cc.y, ease(d)), 22 * (1 - 0.5 * seg(d, 0.7, 1)), "S", 1 + 0.4 * Math.sin(Math.PI * d));
    if (t >= F0 + 0.55) gooRect(g.chip, ease(seg(t, F0 + 0.55, F0 + 1.05)));
  }

  // ── Every payment: a lime drop leaves the segment it just filled and runs to the merchant.
  const chipMark = { x: g.chip.x + 34, y: g.chip.y + g.chip.h / 2 };
  const pay = (start: number, n: number, dur: number) => {
    const u = (t - start) / dur;
    if (u <= 0 || u >= 1) return;
    const sx = g.tube.x + (g.tube.w * (n - 0.5)) / MAX, sy = g.tube.y + g.tube.h / 2;
    const f = ease(u);
    const x = lerp(sx, chipMark.x, f);
    const y = lerp(sy, chipMark.y, f) - 30 * Math.sin(Math.PI * f);
    ball(x, y, 9 * Math.min(1, u * 4) * (1 - 0.5 * seg(u, 0.8, 1)), "L", 1 + 0.4 * Math.sin(Math.PI * f));
    if (u < 0.3) ball(sx, sy, 7 * (1 - u / 0.3), "L"); // the neck it pulls away from
  };
  T.charges.forEach((c, i) => pay(c + 0.75, i + 2, 0.5));
  T.fast.forEach((f, i) => pay(f, i + 4, 0.5));

  // ── A refused charge: a coral drop flies up from the merchant, hits the card and splashes back.
  const refuse = (t0: number, dir: number) => {
    const u = t - t0 - 0.2;
    if (u < 0 || u > 1.5) return;
    const cx = chipMark.x + 30, start = g.chip.y + 4, hit = g.tab.y + g.tab.h + 4;
    const tt = HIT - 0.2;
    let x = cx, y: number, sy = 1, r = 13 * ease(seg(u, 0, 0.2));
    if (u < tt) {
      const f = ease(u / tt);
      y = lerp(start, hit, f);
      sy = 1 + 0.5 * f;
    } else if (u < tt + 0.12) {
      y = hit - 2;
      sy = 0.6;
      ball(cx - 12, hit, 5, "X");
      ball(cx + 12, hit, 5, "X");
    } else {
      const p = seg(u, tt + 0.12, 1.5);
      x = cx + dir * 70 * p;
      y = hit + 120 * p * p - 70 * p * (1 - p);
      r *= Math.pow(1 - p, 0.8);
    }
    ball(x, y, r, "X", sy);
  };
  refuse(T.early, 1);
  refuse(T.late, -1);

  // ── Beat 6: the tab card and the merchant melt back into one blob; the New plan form grows out of it.
  if (t >= T.sell && t < T.sellIn + 0.6) {
    const M = T.sell + 0.5, F = T.sellForm, C = { x: W / 2, y: 284 };
    const to = { x: g.sell.x + g.sell.w / 2, y: g.sell.y + g.sell.h / 2 };
    if (t < M) {
      slab(g.tab, 1);
      slab(g.chip, 1);
    } else {
      gooRect(g.tab, 1 - ease(seg(t, M, M + 0.75)));
      gooRect(g.chip, 1 - ease(seg(t, M, M + 0.6)));
    }
    pour(g.tab, 3, 2, M, C);
    pour(g.chip, 2, 1, M + 0.05, C);
    // The blob gathers, gives itself up to the question, takes it back, then becomes the form.
    const k1 = ease(seg(t, M + 0.55, M + 1.1)) * (1 - ease(seg(t, T.ask, T.ask + 0.6)));
    const k2 = ease(seg(t, T.unask + 0.15, T.unask + 0.6)) * (1 - ease(seg(t, F + 0.15, F + 0.6)));
    const k = Math.max(k1, k2);
    const q = ease(seg(t, T.ask, T.ask + 0.8)) * (1 - ease(seg(t, T.unask, T.unask + 0.6)));
    gooText("Want to", C.x, C.y - 6, 700, 88, q);
    gooText("sell?", C.x, C.y + 80, 700, 88, q);
    blob({ x: lerp(C.x, to.x, ease(seg(t, F, F + 0.5))), y: lerp(C.y, to.y, ease(seg(t, F, F + 0.5))) }, k);
    if (t >= F) gooRect(g.sell, ease(seg(t, F + 0.1, F + 0.95)));
  }

  // ── The close: the New plan form melts into the pool, which becomes a padlock.
  if (t >= T.melt && t < 36.7) {
    const M1 = T.melt + 0.5;
    if (t < M1) slab(g.sell, 1);
    else gooRect(g.sell, 1 - ease(seg(t, M1, M1 + 0.75)));
    pour(g.sell, 3, 2, M1, POOL);
    blob(POOL, ease(seg(t, M1 + 0.55, M1 + 1.1)) * (1 - seg(t, 36.1, 36.7)));
  }
  const lockK = t < 36.1 ? 0 : t < 36.8 ? grow(36.1, 36.8) : t < T.outro ? 1 : fade(T.outro, T.outro + 0.5);
  if (lockK > 0.5) {
    ctx.fillStyle = ctx.strokeStyle = `rgba(${RGB.S},${lockK})`;
    ctx.lineWidth = 17;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(POOL.x - 34, POOL.y - 32);
    ctx.lineTo(POOL.x - 34, POOL.y - 76);
    ctx.arc(POOL.x, POOL.y - 76, 34, Math.PI, 0);
    ctx.lineTo(POOL.x + 34, POOL.y - 32);
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(POOL.x - 64, POOL.y - 42, 128, 104, 22);
    ctx.fill();
    // The keyhole glows lime: the money stays where it is.
    const key = seg(t, 36.5, 37.1) * (1 - seg(t, T.outro - 0.1, T.outro + 0.3));
    if (key > 0.02) {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = key;
      ctx.fillStyle = "#000";
      ctx.beginPath();
      ctx.arc(POOL.x, POOL.y + 2, 15, 0, TAU);
      ctx.fill();
      ctx.fillRect(POOL.x - 7, POOL.y + 6, 14, 32);
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgb(${RGB.L})`;
      ctx.beginPath();
      ctx.arc(POOL.x, POOL.y + 2, 10, 0, TAU);
      ctx.fill();
      ctx.fillRect(POOL.x - 4, POOL.y + 6, 8, 26);
      ctx.globalAlpha = 1;
    }
  }
}

// ── WebGL: blur, threshold, chrome ───────────────────────────────────────────
const VS = `#version 300 es
in vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;
const BLUR = `#version 300 es
precision highp float;uniform sampler2D t;uniform vec2 d;in vec2 v;out vec4 o;
void main(){vec4 s=vec4(0.);float ws=0.;
for(int i=-6;i<=6;i++){float w=exp(-float(i*i)/18.);s+=texture(t,v+d*float(i))*w;ws+=w;}
o=s/ws;}`;
const SHADE = `#version 300 es
precision highp float;
uniform sampler2D uS,uW;uniform vec2 uE;uniform float uT,uMelt,uSettle;
in vec2 v;out vec4 o;
vec2 flow(vec2 p,float t){
  return vec2(sin(p.y*1.7+t+1.3*sin(p.x*1.3-t*.6)),sin(p.x*1.9-t*.8+1.3*sin(p.y*1.1+t*.7)))*.5;}
float sum3(vec3 c){return min(1.,c.r+c.g+c.b);}
float hgt(vec2 uv){return sum3(texture(uS,uv).rgb)*.3+sum3(texture(uW,uv).rgb)*.7;}
float bump(float x,float c,float w){float d=(x-c)/w;return exp(-d*d);}
void main(){
  vec2 warp=flow(v*vec2(6.,7.),uT*.8);
  vec2 uv=v+warp*(.0022+.035*uMelt);
  vec3 s=texture(uS,uv).rgb,w=texture(uW,uv).rgb;
  float fs=sum3(s),fw=sum3(w);
  float f=mix(fs,fw*1.3,uMelt);
  float aa=max(fwidth(f),.004);
  float mask=smoothstep(.5-aa,.5+aa,f);
  float hx=hgt(uv+vec2(uE.x,0.))-hgt(uv-vec2(uE.x,0.));
  float hy=hgt(uv+vec2(0.,uE.y))-hgt(uv-vec2(0.,uE.y));
  vec2 rip=flow(v*vec2(11.,12.5)+3.,uT*1.1);
  vec3 n=normalize(vec3(-vec2(hx,hy)*13.+rip*(.1+.22*uMelt),1.));
  float an=.4*sin(uT*.45);
  float m=dot(n.xy,vec2(sin(an),cos(an)))*.5+.5;
  float c=.05+.80*bump(m,.5,.15)+1.05*bump(m,.85,.075)+.42*bump(m,.16,.07)+.22*bump(m,.675,.028);
  vec3 wt=mix(s,w,uMelt)+1e-4;wt/=(wt.r+wt.g+wt.b);
  // The body is the cards' own graphite; chrome only where the surface bends (edges, ripples),
  // so the liquid reads as the same dark glass as the app and melts into it without a flash.
  float edge=smoothstep(.015,.11,length(vec2(hx,hy)));
  vec3 graphite=vec3(.085,.09,.10)+vec3(.05,.055,.06)*bump(m,.85,.12);
  vec3 silver=mix(graphite,vec3(.92,.95,1.)*c,edge*.9);
  vec3 lime=vec3(.78,1.,.24)*(.40+.78*c);
  vec3 red=vec3(1.,.44,.37)*(.42+.78*c);
  vec3 col=silver*wt.r+lime*wt.g+red*wt.b;
  vec3 gw=w+1e-4;gw/=(gw.r+gw.g+gw.b);
  vec3 glow=(vec3(.55,.58,.64)*gw.r+vec3(.78,1.,.24)*gw.g+vec3(1.,.44,.37)*gw.b)*fw*fw*.2;
  float sr=wt.r;
  col=mix(col,graphite,smoothstep(0.,.55,uSettle)*sr);
  o=vec4(col*mask+glow*(1.-mask),mask)*(1.-smoothstep(.35,1.,uSettle)*sr);
}`;

type Target = { f: WebGLFramebuffer; t: WebGLTexture; w: number; h: number };

/** Starts the liquid renderer on a canvas. Returns null when WebGL2 isn't available. */
function startLiquid(glc: HTMLCanvasElement, stage: HTMLElement, geo: () => Geo) {
  const gl = glc.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) return null;
  const compile = (type: number, code: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
    return s;
  };
  const program = (fs: string) => {
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, "p");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "link");
    const u: Record<string, WebGLUniformLocation | null> = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i)!.name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  };
  let pBlur: ReturnType<typeof program>, pShade: ReturnType<typeof program>;
  try {
    pBlur = program(BLUR);
    pShade = program(SHADE);
  } catch {
    return null;
  }

  const floatOK = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"));
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = () => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const target = (w: number, h: number): Target => {
    const t = tex();
    if (floatOK) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { f, t, w, h };
  };
  const free = (o?: Target) => {
    if (!o) return;
    gl.deleteFramebuffer(o.f);
    gl.deleteTexture(o.t);
  };

  const src = document.createElement("canvas");
  const ctx = src.getContext("2d")!;
  const srcTex = tex();
  let A: Target | undefined, B: Target | undefined, C: Target | undefined, D: Target | undefined;
  let K = 1;

  const resize = () => {
    const cssW = stage.clientWidth || W;
    // 1.5x is plenty for liquid edges and keeps the per-frame work small.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const pw = Math.max(64, Math.round(cssW * dpr));
    const ph = Math.round((pw * H) / W);
    if (pw === glc.width && A) return;
    glc.width = src.width = pw;
    glc.height = src.height = ph;
    K = pw / W;
    [A, B, C, D].forEach(free);
    A = target(pw, ph);
    B = target(pw, ph);
    C = target(pw >> 1, ph >> 1);
    D = target(pw >> 1, ph >> 1);
  };
  const blurPass = (from: WebGLTexture, to: Target, dx: number, dy: number) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, to.f);
    gl.viewport(0, 0, to.w, to.h);
    gl.bindTexture(gl.TEXTURE_2D, from);
    gl.uniform2f(pBlur.u.d, dx, dy);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const render = (t: number, flowT: number) => {
    if (!A || !B || !C || !D) return;
    scene(ctx, K, t, geo());
    const melt = kf(t, MELT);
    gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.useProgram(pBlur.p);
    gl.uniform1i(pBlur.u.t, 0);
    const s1 = (1.25 + 3 * melt) / 3, s2 = 3;
    blurPass(srcTex, A, s1 / W, 0);
    blurPass(A.t, B, 0, s1 / H);
    blurPass(B.t, C, s2 / W, 0);
    blurPass(C.t, D, 0, s2 / H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, glc.width, glc.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(pShade.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, B.t);
    gl.uniform1i(pShade.u.uS, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, D.t);
    gl.uniform1i(pShade.u.uW, 1);
    gl.uniform2f(pShade.u.uE, 1.5 / W, 1.5 / H);
    gl.uniform1f(pShade.u.uT, flowT);
    gl.uniform1f(pShade.u.uMelt, melt);
    gl.uniform1f(pShade.u.uSettle, kf(t, SETTLE));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const dispose = () => {
    [A, B, C, D].forEach(free);
    gl.deleteTexture(srcTex);
    gl.deleteBuffer(buf);
    gl.deleteProgram(pBlur.p);
    gl.deleteProgram(pShade.p);
  };
  return { resize, render, dispose };
}

// ── the component ────────────────────────────────────────────────────────────
const EMPTY: Rect = { x: 0, y: 0, w: 0, h: 0, r: 0 };

export function HeroLiquid({ className = "" }: { className?: string }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const refs = {
    check: useRef<HTMLDivElement>(null),
    tab: useRef<HTMLDivElement>(null),
    sell: useRef<HTMLDivElement>(null),
    chip: useRef<HTMLDivElement>(null),
    tube: useRef<HTMLDivElement>(null),
    btn: useRef<HTMLButtonElement>(null),
  };
  const geo = useRef<Geo>({ check: EMPTY, tab: EMPTY, chip: EMPTY, tube: EMPTY, btn: EMPTY, sell: EMPTY });
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [s, setS] = useState<Snap>(() => snap(reduced ? 15.2 : START));
  const [scale, setScale] = useState(1);

  // Where each screen sits, in stage coordinates, for the liquid to take its shape.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const box = stage.getBoundingClientRect();
    const k = box.width / W || 1;
    const read = (el: HTMLElement | null, r: number, prev: Rect): Rect => {
      if (!el) return prev;
      const b = el.getBoundingClientRect();
      if (!b.width) return prev;
      return { x: (b.left - box.left) / k, y: (b.top - box.top) / k, w: b.width / k, h: b.height / k, r };
    };
    const g = geo.current;
    g.check = read(refs.check.current, 32, g.check);
    g.tab = read(refs.tab.current, 28, g.tab);
    g.sell = read(refs.sell.current, 30, g.sell);
    g.chip = read(refs.chip.current, 999, g.chip);
    g.tube = read(refs.tube.current, 7, g.tube);
    if (!s.done) g.btn = read(refs.btn.current, 18, g.btn);
  });

  useEffect(() => {
    const stage = stageRef.current!;
    const liquid = startLiquid(canvasRef.current!, stage, () => geo.current);
    let t = reduced ? 15.2 : START;
    let flowT = 0;
    let key = "";
    const update = () => {
      const n = snap(t);
      const k = JSON.stringify(n);
      if (k !== key) {
        key = k;
        setS(n);
      }
      liquid?.render(t, flowT);
    };
    const ro = new ResizeObserver(() => {
      setScale(stage.clientWidth / W || 1);
      liquid?.resize();
      liquid?.render(t, flowT);
    });
    ro.observe(stage);
    let onScreen = true;
    const io = new IntersectionObserver((es) => (onScreen = es[0].isIntersecting));
    io.observe(stage);

    let last = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (onScreen && !document.hidden) {
        t = (t + dt) % LOOP;
        flowT += dt;
        update();
      }
      raf = requestAnimationFrame(frame);
    };
    // Give the screens one frame to lay out so the liquid knows their shapes.
    raf = requestAnimationFrame(() => {
      update();
      if (!reduced) raf = requestAnimationFrame(frame);
    });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      liquid?.dispose();
    };
  }, [reduced]);

  const cap = s.cap * PRICE;
  const left = s.completed ? 0 : (MAX - s.paid) * PRICE;
  const caption = s.caption >= 0 ? CAPTIONS[s.caption] : null;

  return (
    <div ref={stageRef} data-hero className={`relative aspect-[540/654] w-full select-none ${className}`}>
      <span className="sr-only">
        How Tab works: you choose the most a subscription can ever take, 72 XLM for Darkroom Pro. Your XLM stays in your wallet. The merchant collects 12 XLM once a month. An early charge is refused by the contract. After six payments it stops. Want to sell? Selling is just as simple: publish a plan with one signature, then collect each month.
      </span>

      {/* The product: the app's own screens, at the app's sizes. */}
      <div aria-hidden className="pointer-events-none absolute top-0 left-0 origin-top-left" style={{ width: W, height: H, transform: `scale(${scale})` }}>
        {/* Caption */}
        <div className="absolute inset-x-0 top-[14px] h-[72px]">
          <AnimatePresence mode="wait">
            {caption && (
              <motion.div
                key={caption.n}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}
                className="flex items-start gap-3.5"
              >
                <span className="num mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-lime/12 text-[14px] text-lime ring-1 ring-lime/30">{caption.n}</span>
                <div>
                  <div className="text-[22px] leading-[1.2] font-semibold tracking-[-0.02em] text-ink">{caption.title}</div>
                  <div className="mt-1.5 text-[16.5px] leading-snug text-ink-2">{caption.sub}</div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 1–2 · Checkout: "Your terms" */}
        <Show on={s.checkout} duration={0.7} className="absolute inset-x-0 top-[100px]">
          <div ref={refs.check} className="hero-metal rounded-[32px]">
            <div className="relative z-10 p-6">
              {s.done ? (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}>
                  <motion.div
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 260, damping: 18, delay: 0.35 }}
                    className="grid size-14 place-items-center rounded-full bg-lime text-paper shadow-[0_0_40px_rgb(200_255_61/0.35)]"
                  >
                    <Check className="size-7" strokeWidth={2.5} />
                  </motion.div>
                  <h2 className="display mt-6 text-[40px]">You're subscribed.</h2>
                  <p className="mt-2 text-[14px] text-ink-2">
                    {PLAN} is live as tab #{TAB_ID}, confirmed on chain. It can take at most {MAX} payments.
                  </p>
                  <div className="mt-6 rounded-[20px] bg-black/30 px-5 py-4 ring-1 ring-white/[0.07]">
                    <div className="text-[12.5px] text-mute">The next charge can't happen before</div>
                    <div className="num display mt-1 text-[40px] leading-none">30d 0h</div>
                  </div>
                  <div className="mt-6 flex gap-3">
                    <span className="btn-ink h-12 flex-1 px-5">
                      View my tabs <ArrowRight className="size-4" />
                    </span>
                    <span className="btn-line h-12 px-5">More plans</span>
                  </div>
                </motion.div>
              ) : (
                <>
                  <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Your terms</h2>
                  <p className="mt-1 text-[13px] text-mute">
                    {PLAN} · {PRICE} XLM every month
                  </p>
                  <div className="mt-5 flex items-end justify-between gap-4">
                    <div>
                      <div className="text-[12.5px] text-mute">Payments</div>
                      <div className="display mt-1 text-[52px] leading-none">{s.cap}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[12.5px] text-mute">Most it can ever take</div>
                      <motion.div key={s.cap} initial={{ opacity: 0.4, y: 4 }} animate={{ opacity: 1, y: 0 }} className="display mt-1 text-[32px] leading-none text-lime">
                        {cap} XLM
                      </motion.div>
                    </div>
                  </div>
                  <div className="mt-5 grid grid-cols-5 gap-1 rounded-full bg-black/30 p-1 ring-1 ring-white/[0.07]">
                    {[1, 3, 6, 12, 24].map((n) => (
                      <span key={n} className={`num relative grid h-9 place-items-center rounded-full text-[13.5px] ${s.cap === n ? "text-ink" : "text-mute"}`}>
                        {s.cap === n && (
                          <motion.span
                            layoutId="hero-cap-pill"
                            className="absolute inset-0 rounded-full bg-white/[0.12] shadow-[inset_0_1px_0_rgb(255_255_255/0.2)]"
                            transition={{ type: "spring", stiffness: 500, damping: 40 }}
                          />
                        )}
                        <span className="relative">{n}</span>
                      </span>
                    ))}
                  </div>
                  <div className="mt-5 rounded-[18px] bg-lime/[0.06] px-4 py-3.5 ring-1 ring-lime/20">
                    <div className="flex items-center gap-2 text-[13.5px] font-medium text-ink">
                      <Lock className="size-3.5 text-lime" /> Guaranteed by the contract
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-2">
                      The allowance is exactly {cap} XLM. Charges come at most once every month, and you can cancel any time.
                    </p>
                  </div>
                  <motion.button ref={refs.btn} tabIndex={-1} animate={{ scale: s.pressed ? 0.97 : 1 }} transition={{ duration: 0.12 }} className="btn-ink mt-5 h-[54px] w-full text-[15.5px]">
                    {s.signing ? "Signing…" : `Subscribe · pay ${PRICE} XLM`}
                  </motion.button>
                </>
              )}
            </div>
          </div>
        </Show>

        {/* 3–5 · My tabs card, and the merchant it pays */}
        <Show on={s.tab} duration={0.7} className="absolute inset-x-0 top-[100px]">
          <div ref={refs.tab} className={`hero-metal rounded-[28px] transition-opacity duration-500 ${s.completed ? "opacity-70" : ""}`}>
            <div className="relative z-10 p-6">
              <div className="flex items-start gap-3">
                <Mark seed={MERCHANT} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15.5px] font-medium">{PLAN}</div>
                  <div className="num truncate text-[11.5px] text-mute">
                    tab #{TAB_ID} · {PRICE} XLM / month
                  </div>
                </div>
                {s.completed ? <Pill tone="plain">Completed</Pill> : s.due ? <Pill tone="lime">Due</Pill> : <Pill tone="lime">Active</Pill>}
              </div>
              <div className="mt-6 flex items-baseline justify-between gap-3">
                <span className="display text-[44px] leading-none">
                  <span className="num">
                    {s.paid}/{MAX}
                  </span>
                </span>
                <span className="text-[12.5px] text-mute">payments made</span>
              </div>
              <div ref={refs.tube} className="mt-3">
                <Tube paid={s.paid} max={MAX} status={s.completed ? "completed" : "active"} />
              </div>
              <dl className="mt-5 grid grid-cols-3 gap-2 text-[12px]">
                <Stat k="Paid" v={`${s.paid * PRICE} XLM`} flag={s.flag} />
                <Stat k="Next charge" v={s.completed ? "none" : s.next} lime={s.due && !s.completed} flag={s.flag} />
                <Stat k="Can still take" v={s.completed ? "0" : `${left} XLM`} lime={!s.completed} flag={s.flag} />
              </dl>
            </div>
          </div>
          <div className="mt-6 flex justify-center">
            <div ref={refs.chip} className="hero-metal flex h-14 items-center gap-3 rounded-full pr-5 pl-2.5">
              <div className="relative z-10 flex items-center gap-3">
                <Mark seed={MERCHANT} size={36} />
                <div className="leading-tight">
                  <div className="text-[13.5px] font-medium">Darkroom Studio</div>
                  <div className="text-[11.5px] text-mute">merchant</div>
                </div>
                <div className="ml-4 border-l border-white/[0.08] pl-4 leading-tight">
                  <div className="text-[11.5px] text-mute">Received</div>
                  <motion.div key={s.received} initial={{ opacity: 0.3, y: 3 }} animate={{ opacity: 1, y: 0 }} className="num text-[13.5px] text-lime">
                    {s.received} XLM
                  </motion.div>
                </div>
              </div>
            </div>
          </div>
        </Show>

        {/* 6 · The Merchant desk's New plan form */}
        <Show on={s.sell} duration={0.7} className="absolute inset-x-0 top-[100px]">
          <div ref={refs.sell} className="hero-metal rounded-[30px]">
            <div className="relative z-10 p-6">
              <h2 className="mb-4 text-[16px] font-semibold tracking-[-0.01em]">New plan</h2>
              <div className="space-y-4">
                <FormField label="Name">
                  <div className="input flex h-[43px] items-center">
                    {s.name}
                    {s.sell && s.name.length < PLAN.length && <span className="ml-px h-4 w-px animate-pulse bg-ink" />}
                  </div>
                </FormField>
                <div className="grid grid-cols-2 gap-3">
                  <FormField label="Price (XLM)">
                    <div className="input num flex h-[43px] items-center">{s.price}</div>
                  </FormField>
                  <FormField label="Free trial (days)">
                    <div className="input num flex h-[43px] items-center">0</div>
                  </FormField>
                </div>
                <FormField label="Charge every">
                  <div className="grid grid-cols-3 gap-1 rounded-[16px] bg-black/30 p-1 ring-1 ring-white/[0.07]">
                    {["Daily", "Weekly", "Monthly"].map((p) => {
                      const on = s.monthly ? p === "Monthly" : p === "Weekly";
                      return (
                        <span key={p} className={`relative grid h-9 place-items-center rounded-[12px] text-[12.5px] ${on ? "text-ink" : "text-mute"}`}>
                          {on && (
                            <motion.span
                              layoutId="hero-period-pill"
                              className="absolute inset-0 rounded-[12px] bg-white/[0.11] shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]"
                              transition={{ type: "spring", stiffness: 500, damping: 40 }}
                            />
                          )}
                          <span className="relative">{p}</span>
                        </span>
                      );
                    })}
                  </div>
                </FormField>
                <motion.span animate={{ scale: s.sellPressed ? 0.97 : 1 }} transition={{ duration: 0.12 }} className="btn-ink h-12 w-full">
                  {s.publishing ? "Publishing…" : "Publish plan"}
                </motion.span>
                <div className="text-center text-[11.5px] text-mute">One signature · fee ≈ 0.20 XLM · Stellar testnet</div>
              </div>
            </div>
          </div>
        </Show>

        {/* The tx toast, as in the app */}
        <div className="absolute right-0 bottom-0 w-[380px]">
          <AnimatePresence>
            {s.toast && (
              <motion.div
                key={s.toast.key}
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.98 }}
                transition={{ duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }}
                className="hero-metal rounded-[22px] shadow-[0_20px_60px_-20px_rgb(0_0_0/0.8)]"
              >
                <Toast title={s.toast.title} stage={s.toast.stage} detail={s.toast.detail} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* The close */}
        <Show on={s.headline} className="absolute inset-x-0 top-[384px] text-center" duration={0.5}>
          <h3 className="display mx-auto max-w-[440px] text-[44px]">
            Approve 72 XLM.
            <br />
            It can never take more.
          </h3>
          <div className="mt-5 inline-flex h-8 items-center gap-2 rounded-full bg-white/[0.05] px-3.5 text-[12.5px] text-ink-2 ring-1 ring-white/10">
            <Lock className="size-3.5 text-lime" /> Enforced by a Soroban contract on Stellar
          </div>
        </Show>
      </div>

      {/* The liquid, above the screens. */}
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 block h-full w-full" />
    </div>
  );
}

// ── pieces, matching the app's ───────────────────────────────────────────────
function Show({ on, className, duration = 0.3, children }: { on: boolean; className: string; duration?: number; children: ReactNode }) {
  return (
    <motion.div initial={false} animate={{ opacity: on ? 1 : 0 }} transition={{ duration }} className={className}>
      {children}
    </motion.div>
  );
}

/** Same as Pill in components/app.tsx (kept local so the landing page doesn't load the app's data hooks). */
function Pill({ tone, children }: { tone: "lime" | "plain"; children: ReactNode }) {
  const c = tone === "lime" ? "bg-lime/12 text-lime ring-lime/30" : "bg-white/[0.06] text-ink-2 ring-white/10";
  return <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-[11.5px] font-medium ring-1 ${c}`}>{children}</span>;
}

/** Same as Field on the Merchant desk. */
function FormField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <span className="mb-1.5 block text-[12.5px] text-mute">{label}</span>
      {children}
    </div>
  );
}

/** Same as Stat on My tabs. `flag` outlines it in coral to show a refused charge changed nothing. */
function Stat({ k, v, lime = false, flag = false }: { k: string; v: ReactNode; lime?: boolean; flag?: boolean }) {
  return (
    <div className={`rounded-[14px] bg-black/25 px-3 py-2.5 ring-1 transition-shadow duration-300 ${flag ? "ring-coral/45" : "ring-white/[0.05]"}`}>
      <dt className="text-mute">{k}</dt>
      <dd className={`num mt-1 truncate text-[13px] ${lime ? "text-lime" : "text-ink"}`}>{v}</dd>
    </div>
  );
}

/** Same as the toast in components/tx.tsx. */
function Toast({ title, stage, detail }: { title: string; stage: Stage; detail?: string }) {
  const at = stage === "done" ? STEPS.length : STEPS.findIndex((x) => x.key === stage);
  return (
    <div className="relative z-10 px-4 py-3.5">
      <div className="flex items-start gap-3">
        {stage === "done" ? (
          <motion.span initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 400, damping: 18 }} className="grid size-7 shrink-0 place-items-center rounded-full bg-lime text-paper">
            <Check className="size-4" strokeWidth={3} />
          </motion.span>
        ) : stage === "error" ? (
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-coral/15 text-coral ring-1 ring-coral/30">
            <X className="size-4" strokeWidth={2.5} />
          </span>
        ) : (
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white/[0.06] ring-1 ring-white/10">
            <Loader2 className="size-4 animate-spin text-ink-2" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="text-[14px] leading-snug font-medium">{title}</div>
          <div className={`mt-0.5 text-[12.5px] ${stage === "error" ? "text-coral" : stage === "done" ? "text-lime" : "text-mute"}`}>
            {stage === "error" ? "Refused by the contract" : stage === "done" ? "Confirmed on Stellar" : `${STEPS.find((x) => x.key === stage)?.label}…`}
          </div>
        </div>
      </div>
      {stage === "error" ? (
        <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-3 rounded-[14px] bg-coral/[0.08] px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-2 ring-1 ring-coral/20">
          {detail}
        </motion.div>
      ) : (
        <div className="mt-3">
          <div className="grid grid-cols-4 gap-1">
            {STEPS.map((x, i) => (
              <div key={x.key} className="h-1 overflow-hidden rounded-full bg-white/[0.08]">
                <motion.div
                  className="h-full rounded-full bg-lime"
                  initial={false}
                  animate={{ width: i < at ? "100%" : i === at ? "55%" : "0%", opacity: i === at ? 0.6 : 1 }}
                  transition={{ duration: 0.3 }}
                />
              </div>
            ))}
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-1 text-[10.5px]">
            {STEPS.map((x, i) => (
              <span key={x.key} className={i <= at ? "text-ink-2" : "text-faint"}>
                {x.label}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
