// Retakes the README screenshots from the running app, against testnet.
//
//   pnpm dev                                  (in another terminal)
//   node e2e/screenshots.mjs                  → ../docs/screenshots/*.png (1440×900)
//
// Demo-account keys live in the browser, so a fresh run starts empty. The script first gives
// the screens something real to show: the demo merchant publishes a 1-minute plan and the
// demo customer subscribes with a cap of 6 (two testnet transactions).
import { chromium } from "playwright";

const URL = process.env.APP_URL ?? "http://localhost:5173";
const OUT = process.env.OUT ?? "../docs/screenshots";
const channel = process.env.PW_CHANNEL ?? "chrome";

const browser = await chromium.launch({ channel }).catch(() => chromium.launch());
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name) => {
  await page.screenshot({ path: `${OUT}/${name}.png` });
  console.log(`  ✓ ${name}.png`);
};
async function as(r) {
  await page.evaluate((s) => {
    localStorage.setItem("tab.side", s);
    localStorage.setItem("tab.account", "demo");
    localStorage.setItem("tab.tour", "done");
  }, r === "merchant" ? "sell" : "subscribe");
  await page.reload();
}
async function tx(title) {
  const sel = `[data-tx][data-title=${JSON.stringify(title)}]`;
  await page.locator(sel).last().waitFor({ timeout: 90_000 });
  await page.waitForFunction((s) => [...document.querySelectorAll(s)].some((el) => ["done", "error"].includes(el.dataset.tx)), sel, { timeout: 90_000 });
  if ((await page.locator(sel).last().getAttribute("data-tx")) !== "done") throw new Error(`${title} failed`);
  console.log(`  ✓ ${title}`);
}
/** Scroll a landing section to the top of the viewport (below the sticky nav). */
async function section(id) {
  await page.evaluate((i) => {
    const el = document.getElementById(i);
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 24);
  }, id);
}

try {
  await page.goto(URL);
  await as("customer");
  await page.getByRole("heading", { name: /overcharge/ }).first().waitFor();

  // Landing: the hero opens on the padlock, then the checkout card forms. Catch it with the card up.
  await page.evaluate(() => window.scrollTo(0, 0));
  await wait(7500);
  await shot("overview");

  await page.getByText("Plans published").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => /Plans published\s*\n(?:all time\s*\n)?\s*[1-9]/i.test(document.body.innerText), null, { timeout: 90_000 });

  await section("try");
  await wait(900);
  const sim = page.locator("#try");
  const collect = sim.getByRole("button", { name: "Collect payment" });
  await collect.click();
  await wait(700);
  await collect.click();
  await wait(700);
  await sim.getByRole("button", { name: "3 months" }).click();
  await wait(600);
  await collect.click();
  await wait(1500);
  await shot("simulator");

  await section("live");
  await wait(3500);
  await shot("live-feed");

  await section("developers");
  await wait(1800);
  await shot("developers");

  // Real data for the app screens.
  await page.goto(`${URL}/#/app/merchant`);
  await as("merchant");
  const form = page.locator("[data-composer]");
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Publish plan") && !b.disabled), null, { timeout: 90_000 });
  const name = `Darkroom Pro ${String(Date.now() % 1000).padStart(3, "0")}`;
  await form.locator("input").first().fill(name);
  await form.locator("input").nth(1).fill("1");
  await form.getByRole("button", { name: /Publish plan/ }).click();
  await tx(`Publish "${name}"`);
  const planCard = page.locator("a", { hasText: name });
  await planCard.waitFor({ timeout: 90_000 });
  const planId = (await planCard.innerText()).match(/#(\d+) ·/)[1];
  await page.goto(`${URL}/#/app/pay/${planId}`);
  await as("customer");
  await page.getByText("Guaranteed by the contract").waitFor({ timeout: 90_000 });
  await page.getByRole("button", { name: "6", exact: true }).click();
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Subscribe · pay") && !b.disabled), null, { timeout: 90_000 });
  await wait(1500);
  await shot("checkout");
  await page.getByRole("button", { name: /Subscribe · pay/ }).click();
  await tx(`Subscribe to ${name}`);
  await page.getByText("You're subscribed.").waitFor({ timeout: 15_000 });
  await wait(9000); // let the success toast clear

  // App, customer side.
  await page.goto(`${URL}/#/app/home`);
  await page.locator("main h1").first().waitFor();
  await wait(4500);
  await shot("dashboard");

  await page.goto(`${URL}/#/app/me`);
  await page.locator("[data-tab]").first().waitFor({ timeout: 90_000 });
  await wait(2500);
  await shot("my-tabs");

  await page.goto(`${URL}/#/app/plans`);
  const first = page.locator('main a[href^="#/app/pay/"]').first();
  await first.waitFor({ timeout: 90_000 });
  await wait(2500);
  await shot("plans");


  // Merchant side.
  await page.goto(`${URL}/#/app/merchant`);
  await as("merchant");
  await page.locator("main h1", { hasText: "Merchant desk" }).waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Publish plan") && !b.disabled), null, { timeout: 90_000 });
  await page.locator("li", { hasText: name }).first().waitFor({ timeout: 90_000 });
  await wait(2500);
  await shot("merchant");

  if (errors.length) {
    console.log("Page errors:\n" + errors.join("\n"));
    process.exitCode = 1;
  } else console.log(`\n✅ Screenshots written to ${OUT}`);
} catch (e) {
  console.error("\n❌", e.message);
  await page.screenshot({ path: "e2e/screenshots/failure.png" }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
