// End-to-end check of the whole product in a real browser, against testnet.
//
//   pnpm --filter web e2e              (builds nothing; expects `pnpm dev` or `vite preview` running)
//   APP_URL=http://localhost:4173 node e2e/flow.mjs
//
// Plays both sides with the built-in demo accounts:
//   merchant publishes a 1-minute plan -> customer opens its checkout link and subscribes
//   -> "My tabs" shows it active with 1 of 3 payments made -> customer cancels -> it shows Cancelled.
import { chromium } from "playwright";

const URL = process.env.APP_URL ?? "http://localhost:5173";
const SHOTS = process.env.SHOTS ?? "e2e/screenshots";
const headless = process.env.HEADED ? false : true;
const channel = process.env.PW_CHANNEL ?? "chrome";

const browser = await chromium.launch({ headless, channel }).catch(() => chromium.launch({ headless }));
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
// Keep the failing URL with the message: "Failed to load resource" alone doesn't say which request it was.
page.on("console", (m) => m.type() === "error" && errors.push(`${m.text()} ${m.location()?.url ?? ""}`.trim()));

const step = (s) => console.log(`\n▶ ${s}`);
const shot = (name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });

async function role(r) {
  const side = r === "merchant" ? "sell" : "subscribe";
  await page.evaluate((s) => { localStorage.setItem("tab.side", s); localStorage.setItem("tab.account", "demo"); }, side);
  await page.reload();
}

/** Wait for the transaction toast titled `title` to confirm (or fail) and report it. */
async function tx(title) {
  const sel = `[data-tx][data-title=${JSON.stringify(title)}]`;
  await page.locator(sel).last().waitFor({ timeout: 20_000 });
  await page.waitForFunction((s) => [...document.querySelectorAll(s)].some((el) => ["done", "error"].includes(el.dataset.tx)), sel, { timeout: 90_000 });
  const el = page.locator(sel).last();
  const stage = await el.getAttribute("data-tx");
  const text = (await el.innerText()).replace(/\s+/g, " ");
  if (stage !== "done") throw new Error(`Transaction failed: ${text}`);
  console.log(`  ✓ ${title} · ${text.match(/[0-9a-f]{12}…[0-9a-f]{6}/)?.[0] ?? "confirmed"}`);
}

try {
  step("Landing loads and reads live stats from the contract");
  await page.goto(URL);
  // Skip the first-visit welcome and tour so they don't cover the app.
  await page.evaluate(() => localStorage.setItem("tab.tour", "done"));
  await page.getByRole("heading", { name: /overcharge/ }).first().waitFor();
  // The stats count up once they scroll into view.
  await page.getByText("Plans published").scrollIntoViewIfNeeded();
  await page.waitForFunction(() => /Plans published\s*\n(?:all time\s*\n)?\s*[1-9]/i.test(document.body.innerText), null, { timeout: 30_000 });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await page.waitForTimeout(1500); // let the hero animations settle
  await page.screenshot({ path: `${SHOTS}/1-home.png` });
  await shot("1-home-full");

  step("App navigation: every screen opens from the dashboard");
  await page.goto(`${URL}/#/app`);
  const aside = page.locator("aside");
  const visit = async (link, heading) => {
    await aside.getByRole("link", { name: link, exact: true }).click();
    if (heading) await page.locator("main h1", { hasText: heading }).waitFor({ timeout: 10_000 });
    else await page.waitForTimeout(800);
  };
  await aside.getByRole("tab", { name: "Subscribe" }).click();
  for (const [link, heading] of [["Plans", "Plans"], ["Dashboard", null], ["My tabs", "My tabs"], ["Dashboard", null]]) await visit(link, heading);
  // The menu follows the side: Merchant desk appears once you switch to Sell.
  if (await aside.getByRole("link", { name: "Merchant desk" }).count()) throw new Error("Merchant desk shown on the Subscribe side");
  await aside.getByRole("tab", { name: "Sell" }).click();
  await page.locator("main h1", { hasText: "Your business" }).waitFor({ timeout: 10_000 });
  await visit("Merchant desk", "Merchant desk");
  // Switching back to Subscribe leaves the merchant page for the dashboard.
  await aside.getByRole("tab", { name: "Subscribe" }).click();
  await page.locator("main h1", { hasText: "Your subscriptions" }).waitFor({ timeout: 10_000 });

  step("Merchant publishes a 1-minute plan");
  await page.goto(`${URL}/#/merchant`);
  await role("merchant");
  const name = `E2E plan ${Date.now() % 100000}`;
  const form = page.locator("[data-composer]");
  await form.locator("input").first().fill(name);
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Publish plan") && !b.disabled), null, { timeout: 60_000 });
  await form.getByRole("button", { name: /Publish plan/ }).click();
  await tx(`Publish "${name}"`);
  const card = page.locator("a", { hasText: name });
  await card.waitFor({ timeout: 30_000 });
  const planId = (await card.innerText()).match(/#(\d+) ·/)[1];
  console.log(`  plan #${planId}`);
  await page.waitForTimeout(1200);
  await shot("2-merchant");

  step("Customer subscribes from the checkout link");
  await page.goto(`${URL}/#/pay/${planId}`);
  await role("customer");
  await page.getByText("Guaranteed by the contract").waitFor({ timeout: 30_000 });
  await page.getByRole("button", { name: "3", exact: true }).click();
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Subscribe · pay") && !b.disabled), null, { timeout: 60_000 });
  await shot("3-checkout");
  await page.getByRole("button", { name: /Subscribe · pay/ }).click();
  await tx(`Subscribe to ${name}`);
  await page.getByText("You're subscribed.").waitFor({ timeout: 15_000 });
  await shot("3b-subscribed");

  step("My tabs shows the new subscription");
  await page.getByRole("link", { name: /View my tabs/ }).click();
  const mine = page.locator("[data-tab]", { hasText: name }).filter({ hasText: "1/3" }).first();
  await mine.waitFor({ timeout: 30_000 });
  await mine.getByText("Active", { exact: true }).waitFor();
  await shot("4-my-tabs");

  step("Customer cancels");
  await mine.getByRole("button", { name: "Cancel", exact: true }).click();
  await mine.getByRole("button", { name: /Confirm cancel/ }).click();
  await tx(`Cancel ${name}`);
  await page.locator("[data-tab]", { hasText: name }).getByText("Cancelled", { exact: true }).first().waitFor({ timeout: 30_000 });
  await shot("5-cancelled");

  step("Mobile layout");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL);
  await page.getByRole("heading", { name: /overcharge/ }).first().waitFor();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SHOTS}/6-mobile-home.png` });
  await page.goto(`${URL}/#/pay/${planId}`);
  await page.getByText("Guaranteed by the contract").waitFor({ timeout: 30_000 });
  await page.waitForTimeout(800);
  await shot("7-mobile-checkout");

  const real = errors.filter((e) => !/favicon|DevTools|Failed to load resource.*friendbot/i.test(e));
  if (real.length) {
    console.log("\nConsole errors:\n" + real.map((e) => "  " + e).join("\n"));
    process.exitCode = 1;
  } else console.log("\n✅ Full flow passed in the browser, no console errors.");
} catch (e) {
  await shot("failure").catch(() => {});
  console.error("\n❌", e.message);
  if (errors.length) console.error("Console errors:\n" + errors.join("\n"));
  process.exitCode = 1;
} finally {
  await browser.close();
}
