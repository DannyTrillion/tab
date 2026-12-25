// Records the demo video from the real app, against testnet.
//
//   pnpm dev                                    (in another terminal)
//   node e2e/video.mjs                          → e2e/video/tab-demo.mp4 with background music (needs ffmpeg)
//
// Every on-chain step is real: the demo accounts publish a 1-minute plan, subscribe with a
// cap of 2, the merchant collects the second period, and the tab completes. The minute spent
// waiting for that period is cut from the video and marked with a caption. Captions and the
// title cards are overlays drawn in the page; nothing in the app itself is staged.
import { chromium } from "playwright";
import { mix } from "./music.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";

const LIME = "#c8ff3d";
const URL = process.env.APP_URL ?? "http://localhost:5173";
const OUT = process.env.OUT ?? "e2e/video";
const CLI = process.env.CLI_LOG; // optional: output of `pnpm demo` to replay as a terminal scene
const channel = process.env.PW_CHANNEL ?? "chrome";

const FRAMES = `${OUT}/frames`;
rmSync(FRAMES, { recursive: true, force: true });
mkdirSync(FRAMES, { recursive: true });

const browser = await chromium.launch({ channel, args: ["--use-angle=metal", "--enable-gpu"] }).catch(() => chromium.launch());
// 1440×810 CSS pixels at 4/3 scale = 1920×1080 frames, with the app at the size it was designed for.
const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 4 / 3 });
await context.addInitScript(OVERLAY);
const page = await context.newPage();
page.on("pageerror", (e) => console.error("pageerror:", String(e)));

// ── Recorder: Chrome's screencast, with pause/resume so waits can be cut. ──
const cdp = await context.newCDPSession(page);
const frames = [];
let recording = false;
let cut = 0; // seconds removed so far
let pausedAt = 0;
cdp.on("Page.screencastFrame", async ({ data, metadata, sessionId }) => {
  cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  if (recording) frames.push({ data, t: metadata.timestamp - cut });
});
await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
const now = () => performance.timeOrigin / 1000 + performance.now() / 1000;
const rec = () => {
  if (recording) return;
  if (pausedAt) cut += now() - pausedAt;
  recording = true;
};
const pause = () => {
  if (!recording) return;
  recording = false;
  pausedAt = now();
};

// ── Helpers ──
const wait = (ms) => page.waitForTimeout(ms);
let section = "";
const say = (title, sub = "") => page.evaluate(([a, b, k]) => window.__cap(a, b, k), [title, sub, section]);
const hush = () => page.evaluate(() => window.__cap(""));
const card = (html, ms) => page.evaluate(([h, d]) => window.__card(h, d), [html, ms]);
const uncard = () => page.evaluate(() => window.__card(""));
const step = (s) => console.log(`▶ ${s}`);

async function role(r) {
  const side = r === "merchant" ? "sell" : "subscribe";
  await page.evaluate((s) => {
    localStorage.setItem("tab.side", s);
    localStorage.setItem("tab.account", "demo");
  }, side);
  await page.reload();
}

/** Wait for the transaction toast titled `title` to confirm; returns its short hash. */
async function tx(title) {
  const sel = `[data-tx][data-title=${JSON.stringify(title)}]`;
  await page.locator(sel).last().waitFor({ timeout: 30_000 });
  await page.waitForFunction((s) => [...document.querySelectorAll(s)].some((el) => ["done", "error"].includes(el.dataset.tx)), sel, { timeout: 90_000 });
  const el = page.locator(sel).last();
  if ((await el.getAttribute("data-tx")) !== "done") throw new Error(`Transaction failed: ${(await el.innerText()).replace(/\s+/g, " ")}`);
  console.log(`  ✓ ${title}`);
}

/** Move the cursor to an element and click it, so viewers can follow. */
async function click(loc) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  if (b) {
    await page.evaluate(([x, y]) => window.__cursor(x, y), [b.x + b.width / 2, b.y + b.height / 2]);
    await wait(650);
  }
  await loc.click();
}

async function typeInto(loc, text) {
  await click(loc);
  await loc.fill("");
  await loc.pressSequentially(text, { delay: 55 });
}

async function smoothScroll(y, ms = 1200) {
  await page.evaluate(
    ([to, d]) =>
      new Promise((done) => {
        const from = window.scrollY;
        const t0 = performance.now();
        const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
        const tick = (t) => {
          const k = Math.min(1, (t - t0) / d);
          window.scrollTo(0, from + (to - from) * ease(k));
          k < 1 ? requestAnimationFrame(tick) : done();
        };
        requestAnimationFrame(tick);
      }),
    [y, ms],
  );
}
const scrollToEl = async (sel, offset = 90, ms) => {
  const y = await page.evaluate(([s, o]) => document.querySelector(s).getBoundingClientRect().top + window.scrollY - o, [sel, offset]);
  await smoothScroll(y, ms);
};

try {
  // Set up quietly: skip the tour and make sure both demo accounts exist and are funded.
  await page.goto(URL);
  await page.evaluate(() => localStorage.setItem("tab.tour", "done"));
  await page.goto(`${URL}/#/app/merchant`);
  await role("merchant");
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Publish plan") && !b.disabled), null, { timeout: 90_000 });
  await page.goto(`${URL}/#/`);
  await page.getByRole("heading", { name: /overcharge/ }).first().waitFor();
  await page.evaluate(() => window.scrollTo(0, 0));
  await card(TITLE_HTML(), 0);
  await wait(2500); // the hero canvas warms up behind the card

  step("Title");
  rec();
  await wait(3800);
  await uncard();

  step("Landing hero");
  await wait(1200);
  section = "Overview";
  await say("Tab: recurring payments with a ceiling, on Stellar.", "The customer picks the most a subscription can ever take. A Soroban contract enforces it.");
  await wait(9000);
  await hush();
  await wait(6000);

  step("Simulator");
  await scrollToEl("#try", 70, 1600);
  section = "The rules";
  await say("Try to overcharge it.", "This is the contract's rule set, running in the page. Play the merchant.");
  const sim = page.locator("#try");
  const collect = sim.getByRole("button", { name: "Collect payment" });
  await wait(1800);
  await click(collect);
  await wait(1400);
  await say("Charge again right away: refused.", "One charge per period. Early charges fail with `NotDue (#9)`.");
  await click(collect);
  await wait(1400);
  await click(collect);
  await wait(1600);
  await say("Skip three months, then collect.", "Missed periods are skipped, never back-billed. One charge, not three.");
  await click(sim.getByRole("button", { name: "3 months" }));
  await wait(1200);
  await click(collect);
  await wait(2400);
  await hush();

  step("Merchant publishes a plan on testnet");
  await card(CHAPTER("Now on testnet", "Two demo accounts, funded by friendbot. Every step below is a real transaction."));
  await wait(800);
  await wait(300);
  await page.goto(`${URL}/#/app/merchant`);
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Publish plan") && !b.disabled), null, { timeout: 90_000 });
  await wait(2600);
  await uncard();
  await wait(800);
  section = "Live on testnet";
  await say("The merchant publishes a plan.", "One signature. Here the period is one minute so we can watch charges arrive.");
  const form = page.locator("[data-composer]");
  const name = `Darkroom Pro ${String(Date.now() % 1000).padStart(3, "0")}`;
  await typeInto(form.locator("input").first(), name);
  await wait(500);
  // Price and period: set whatever the composer offers for "every minute" and a small price.
  await setComposer(form);
  await wait(800);
  await click(form.getByRole("button", { name: /Publish plan/ }));
  await tx(`Publish "${name}"`);
  const planCard = page.locator("a", { hasText: name });
  await planCard.waitFor({ timeout: 30_000 });
  const planId = (await planCard.innerText()).match(/#(\d+) ·/)[1];
  console.log(`  plan #${planId}`);
  await wait(2200);

  step("Customer subscribes with a cap of 2");
  await say("The customer opens the checkout link.", "They choose the cap: here, at most 2 payments.");
  await page.goto(`${URL}/#/app/pay/${planId}`);
  await role("customer");
  await say("The customer opens the checkout link.", "They choose the cap: here, at most 2 payments.");
  await page.getByText("Guaranteed by the contract").waitFor({ timeout: 30_000 });
  await wait(1500);
  await dragCap(2);
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Subscribe · pay") && !b.disabled), null, { timeout: 60_000 });
  await wait(1800);
  await say("Subscribe: the first payment goes now.", "The wallet approves Tab for exactly 2 payments. Funds never leave the wallet early.");
  await click(page.getByRole("button", { name: /Subscribe · pay/ }));
  await tx(`Subscribe to ${name}`);
  await page.getByText("You're subscribed.").waitFor({ timeout: 15_000 });
  await wait(2500);

  step("My tabs");
  await click(page.getByRole("link", { name: /View my tabs/ }));
  const mine = page.locator("[data-tab]", { hasText: name }).filter({ hasText: "1/2" }).first();
  await mine.waitFor({ timeout: 30_000 });
  await mine.scrollIntoViewIfNeeded();
  await say("1 of 2 paid.", "The tab shows what's been taken, the cap, and when the next charge can happen.");
  await wait(4500);
  await hush();

  step("Wait for period 2 (cut)");
  pause();
  await page.goto(`${URL}/#/app/merchant`);
  await role("merchant");
  const row = page.locator("li", { hasText: name }).first();
  const subId = (await row.locator(".num").first().innerText()).replace("#", "").trim();
  await row.getByRole("button", { name: /^Collect/ }).waitFor({ timeout: 150_000 });
  await card(CHAPTER("One minute later", "The next period is due."), 0);
  rec();
  await wait(400);
  await wait(2200);
  await uncard();
  await row.scrollIntoViewIfNeeded();
  await say("The merchant collects period 2.", "`collect()` is open to anyone: the merchant, a keeper bot, even the customer. The money can only go to the merchant.");
  await wait(2200);
  await click(row.getByRole("button", { name: /^Collect/ }));
  await txPrefix(`Collect tab #${subId}`);
  await row.getByText("Completed", { exact: true }).waitFor({ timeout: 30_000 });
  await say("2 of 2: the tab is complete.", "The allowance is used up and the contract marks it Completed. Nothing more can be charged.");
  await wait(5500);
  await hush();

  if (CLI && existsSync(CLI)) {
    step("CLI replay");
    await card(TERMINAL(readFileSync(CLI, "utf8")));
    await wait(800);
    await page.evaluate(() => window.__type());
    await wait(1500);
    await uncard();
  }

  step("Live feed");
  await page.goto(`${URL}/#/`);
  await page.locator("#live").waitFor();
  await scrollToEl("#live", 70, 10);
  section = "Live feed";
  await say("Every charge is a contract event.", "The landing page reads them straight from testnet. No backend.");
  await wait(5500);
  await hush();

  step("End card");
  await card(END(planId));
  await wait(6500);
  pause();
} catch (e) {
  console.error("\n❌", e.message);
  await page.screenshot({ path: `${OUT}/failure.png` }).catch(() => {});
  process.exitCode = 1;
} finally {
  await cdp.send("Page.stopScreencast").catch(() => {});
  await browser.close();
}

if (!process.exitCode) encode();

async function txPrefix(prefix) {
  const sel = `[data-tx][data-title^=${JSON.stringify(prefix)}]`;
  await page.locator(sel).last().waitFor({ timeout: 30_000 });
  await page.waitForFunction((s) => [...document.querySelectorAll(s)].some((el) => ["done", "error"].includes(el.dataset.tx)), sel, { timeout: 90_000 });
  if ((await page.locator(sel).last().getAttribute("data-tx")) !== "done") throw new Error(`${prefix} failed`);
  console.log(`  ✓ ${prefix}`);
}

/** Slide the checkout's cap slider down to `n`, one step at a time, the way a person would. */
async function dragCap(n) {
  const range = page.locator('input[type="range"][aria-label="Number of payments"]');
  await range.scrollIntoViewIfNeeded();
  const b = await range.boundingBox();
  await page.evaluate(([x, y]) => window.__cursor(x, y), [b.x + b.width * 0.18, b.y + b.height / 2]);
  await wait(700);
  await range.evaluate(async (el, to) => {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    for (let v = Number(el.value); v !== to; v += v > to ? -1 : 1) {
      set.call(el, String(v > to ? v - 1 : v + 1));
      el.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise((r) => setTimeout(r, 90));
    }
  }, n);
}

async function setComposer(form) {
  // Price: 1 XLM keeps the demo accounts funded for many runs.
  const price = form.locator("input").nth(1);
  await typeInto(price, "1");
  await wait(300);
  await click(form.getByRole("button", { name: "1 minute", exact: true }));
}

function encode() {
  if (frames.length < 2) throw new Error("No frames recorded");
  const lines = ["ffconcat version 1.0"];
  frames.forEach((f, i) => {
    const file = `f${String(i).padStart(6, "0")}.jpg`;
    writeFileSync(`${FRAMES}/${file}`, Buffer.from(f.data, "base64"));
    const next = frames[i + 1];
    const d = next ? Math.max(0.001, next.t - f.t) : 1;
    lines.push(`file ${file}`, `duration ${d.toFixed(4)}`);
  });
  lines.push(`file f${String(frames.length - 1).padStart(6, "0")}.jpg`);
  writeFileSync(`${FRAMES}/list.txt`, lines.join("\n"));
  const mp4 = `${OUT}/tab-demo.mp4`;
  execFileSync(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", `${FRAMES}/list.txt`, "-vf", "fps=30,scale=1920:1080:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-movflags", "+faststart", mp4],
    { stdio: "inherit" },
  );
  const secs = frames.at(-1).t - frames[0].t + 1;
  // Background music (music.mjs, or MUSIC=<file> for your own track).
  const silent = `${OUT}/tab-demo-silent.mp4`;
  execFileSync("mv", [mp4, silent]);
  mix(silent, mp4);
  console.log(`\n✅ ${mp4} · ${frames.length} frames · ${Math.round(secs)}s`);
}

// ── Scenes drawn over the app ──
function TITLE_HTML() {
  return `
  <div style="display:grid;place-items:center;height:100%;text-align:center">
    <div>
      <div style="font:500 15px var(--font-mono);letter-spacing:.18em;text-transform:uppercase;color:${LIME}">Stellar Hacks · Full Orbit</div>
      <div style="margin-top:22px;font:600 92px/1 var(--font-display);letter-spacing:-.045em">Tab</div>
      <div style="margin-top:18px;font:500 34px/1.2 var(--font-display);letter-spacing:-.02em;color:#e9ebee">Subscriptions that can't overcharge.</div>
      <div style="margin-top:26px;font:400 17px var(--font-sans);color:#8a8f98">Capped recurring payments, enforced by a Soroban contract.</div>
    </div>
  </div>`;
}
function CHAPTER(title, sub) {
  return `
  <div style="display:grid;place-items:center;height:100%;text-align:center">
    <div>
      <div style="font:600 54px/1.05 var(--font-display);letter-spacing:-.035em">${title}</div>
      <div style="margin-top:18px;font:400 19px var(--font-sans);color:#9aa0a8">${sub}</div>
    </div>
  </div>`;
}
function END(planId) {
  return `
  <div style="display:grid;place-items:center;height:100%;text-align:center">
    <div>
      <div style="font:600 64px/1.05 var(--font-display);letter-spacing:-.04em">Approve 2 payments.<br/><span style="color:${LIME}">It can never take more.</span></div>
      <div style="margin-top:34px;display:grid;gap:10px;font:400 18px var(--font-mono);color:#c9ccd1">
        <div>dannytrillion.github.io/tab</div>
        <div>github.com/DannyTrillion/tab</div>
        <div style="color:#8a8f98;font-size:15px">Contract CCHFTIUH…GQJU7 · Stellar testnet · plan #${planId} in this video</div>
      </div>
    </div>
  </div>`;
}
function TERMINAL(log) {
  const keep = log
    .split("\n")
    .filter((l) => l.trim() && !/^\s*(real|user|sys)\s/.test(l) && !/^>/.test(l) && !/^"?\d+"?$/.test(l.trim()) && !/ user .* system .* total/.test(l))
    .slice(0, 40)
    .map((l) => l.replace(/&/g, "&amp;").replace(/</g, "&lt;"))
    .map((l) => {
      const c = /❌|Error\(Contract/i.test(l) ? "#ff6f5e" : /^\d\)/.test(l) ? "#e9ebee" : /https?:\/\//.test(l) ? LIME : "#8a8f98";
      return `<div data-line style="opacity:0;color:${c}">${l}</div>`;
    })
    .join("");
  return `
  <div style="display:grid;place-items:center;height:100%">
    <div style="width:1180px;border-radius:22px;background:#0b0c0e;box-shadow:0 0 0 1px rgba(255,255,255,.08),0 40px 120px rgba(0,0,0,.6);overflow:hidden">
      <div style="display:flex;gap:8px;align-items:center;padding:14px 18px;border-bottom:1px solid rgba(255,255,255,.06);font:500 13px var(--font-mono);color:#8a8f98">
        <span style="width:11px;height:11px;border-radius:50%;background:#3a3d42"></span><span style="width:11px;height:11px;border-radius:50%;background:#3a3d42"></span><span style="width:11px;height:11px;border-radius:50%;background:#3a3d42"></span>
        <span style="margin-left:10px">pnpm demo · the same rules from the Stellar CLI</span>
      </div>
      <div style="padding:20px 24px;font:400 14.5px/1.6 var(--font-mono);white-space:pre-wrap;word-break:break-all;max-height:640px;overflow:hidden">${keep}</div>
    </div>
  </div>`;
}

// Injected into every page: caption bar, full-screen cards and a visible cursor.
function OVERLAY() {
  const css = `
    #__cap{position:fixed;left:36px;bottom:32px;z-index:2147483000;width:max-content;max-width:640px;padding:16px 26px 17px 22px;
      display:flex;gap:20px;align-items:stretch;border-radius:22px;
      background:linear-gradient(180deg,rgba(24,26,29,.86),rgba(12,13,15,.9));backdrop-filter:blur(22px) saturate(1.4);
      box-shadow:inset 0 1px 0 rgba(255,255,255,.07),0 0 0 1px rgba(255,255,255,.08),0 30px 80px rgba(0,0,0,.55);
      color:#f2f3f5;opacity:0;filter:blur(6px);transform:translateY(14px) scale(.985);transform-origin:left bottom;pointer-events:none;
      transition:opacity .5s ease,filter .5s ease,transform .6s cubic-bezier(.2,.8,.2,1)}
    #__cap.on{opacity:1;filter:none;transform:none}
    #__cap i{flex:none;width:3px;border-radius:3px;background:linear-gradient(180deg,#c8ff3d,rgba(200,255,61,.15));box-shadow:0 0 14px rgba(200,255,61,.45)}
    #__cap .k{display:block;margin-bottom:7px;font:500 11.5px/1 var(--font-mono, ui-monospace);letter-spacing:.2em;text-transform:uppercase;color:#c8ff3d}
    #__cap b{display:block;text-wrap:balance;font:600 25px/1.18 var(--font-display, system-ui);letter-spacing:-.025em}
    #__cap b w{display:inline-block;opacity:0;transform:translateY(6px);filter:blur(4px);animation:__w .55s cubic-bezier(.2,.8,.2,1) forwards}
    #__cap .s{display:block;margin-top:7px;text-wrap:balance;font:400 15.5px/1.5 var(--font-sans, system-ui);color:#a3a8b0;opacity:0;animation:__f .6s ease forwards}
    #__cap code{font:500 .86em var(--font-mono, ui-monospace);color:#e6ffb0;background:rgba(200,255,61,.1);box-shadow:0 0 0 1px rgba(200,255,61,.22);padding:1px 7px;border-radius:7px}
    @keyframes __w{to{opacity:1;transform:none;filter:none}}
    @keyframes __f{to{opacity:1}}
    #__card{position:fixed;inset:0;z-index:2147483001;background:radial-gradient(1200px 700px at 50% 40%,#16181b,#08090a);color:#f2f3f5;
      opacity:0;transition:opacity .7s ease;pointer-events:none}
    #__card.on{opacity:1}
    #__cursor{position:fixed;z-index:2147483002;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;
      background:rgba(200,255,61,.25);box-shadow:0 0 0 2px rgba(200,255,61,.9);pointer-events:none;opacity:0;
      transition:left .6s cubic-bezier(.3,.7,.2,1),top .6s cubic-bezier(.3,.7,.2,1),opacity .3s}`;
  const mount = () => {
    if (document.getElementById("__cap")) return;
    const s = document.createElement("style");
    s.textContent = css;
    document.head.appendChild(s);
    for (const id of ["__cap", "__card", "__cursor"]) {
      const d = document.createElement("div");
      d.id = id;
      document.body.appendChild(d);
    }
  };
  const md = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/`([^`]+)`/g, "<code>$1</code>");
  window.__cap = (title, sub, kicker) => {
    mount();
    const el = document.getElementById("__cap");
    if (!title) return el.classList.remove("on");
    const set = () => {
      // Title words rise in one after another; the line under it fades in once they have landed.
      const words = title.split(" ").map((w, i) => `<w style="animation-delay:${80 + i * 45}ms">${md(w)}</w>`).join(" ");
      const delay = 80 + title.split(" ").length * 45 + 120;
      el.innerHTML =
        `<i></i><div>${kicker ? `<span class="k">${md(kicker)}</span>` : ""}<b>${words}</b>` +
        `${sub ? `<span class="s" style="animation-delay:${delay}ms">${md(sub)}</span>` : ""}</div>`;
      el.classList.add("on");
    };
    if (el.classList.contains("on") && el.querySelector("b")?.textContent !== title.replace(/`/g, "")) {
      el.classList.remove("on");
      setTimeout(set, 380);
    } else set();
  };
  window.__card = (html, instant) => {
    mount();
    const el = document.getElementById("__card");
    if (!html) return el.classList.remove("on");
    document.getElementById("__cursor").style.opacity = "0";
    el.innerHTML = html;
    if (instant === 0) {
      el.style.transition = "none";
      el.classList.add("on");
      void el.offsetWidth;
      el.style.transition = "";
    } else el.classList.add("on");
  };
  window.__type = () =>
    new Promise((done) => {
      const lines = [...document.querySelectorAll("#__card [data-line]")];
      let i = 0;
      const next = () => {
        if (i >= lines.length) return setTimeout(done, 4500);
        lines[i].style.opacity = "1";
        const l = lines[i++].textContent;
        setTimeout(next, /^\d\)/.test(l) ? 900 : 380);
      };
      next();
    });
  window.__cursor = (x, y) => {
    mount();
    const el = document.getElementById("__cursor");
    el.style.opacity = "1";
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
}
