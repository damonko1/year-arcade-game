// Run only against an isolated, in-memory server. No public traffic or player records.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdirSync } from "node:fs";
import { chromium, firefox, webkit } from "playwright";
import axe from "axe-core";
process.env.DB = ":memory:";
process.env.PLAYTEST = "true";
process.env.NODE_ENV = "test";
process.env.PORT = "0";
const { server } = await import("../server.js");
if (!server.listening) await once(server, "listening");
const url = "http://127.0.0.1:" + server.address().port;
mkdirSync("output/playwright", { recursive: true });
const findings = new Set();
const sizes = [
  [320, 568],
  [375, 667],
  [390, 844],
  [430, 932],
  [844, 390],
  [768, 1024],
  [1366, 768],
];
const browsers = { chromium, webkit, firefox };
const button = (page, name) => page.getByRole("button", { name });
const errors = [];
async function check(page, stage, engine) {
  await page.evaluate(() => document.fonts.ready);
  const id = engine + "-" + stage;
  const clipped = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return Array.from(
      document.querySelectorAll(
        "body,main,button,input,summary,section,header,.current span,.current p,.timing,.actions,.result-row,.big,.review",
      ),
    )
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          (r.x < -2 ||
            r.right > width + 2 ||
            el.scrollWidth > el.clientWidth + 3)
        );
      })
      .map((el) => el.className || el.tagName);
  });
  if (clipped.length) findings.add(id + " overflows " + clipped.join(","));
  const splitLabels = await page
    .locator(".review span")
    .evaluateAll((labels) =>
      labels.some(
        (label) =>
          label.getBoundingClientRect().height >
          2 * parseFloat(getComputedStyle(label).fontSize),
      ),
    );
  if (splitLabels) findings.add(id + " split clue number");
  if (
    engine === "chromium" &&
    [
      "home",
      "profile",
      "clues",
      "results",
      "answer",
      "accuracy",
      "daily-record",
      "friend-record",
    ].includes(stage)
  ) {
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run({
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
        },
      });
      return result.violations.map(
        (v) =>
          v.id +
          " " +
          v.nodes
            .slice(0, 3)
            .map((n) => n.target.join(" "))
            .join(" "),
      );
    });
    for (const v of violations) findings.add(id + " " + v);
  }
  if (engine === "chromium") {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await check(page, stage, "screen-" + width);
      if ([320, 390, 1366].includes(width))
        await page.screenshot({
          path: "output/playwright/" + stage + "-" + width + ".png",
          fullPage: true,
        });
    }
    await page.setViewportSize({ width: 390, height: 844 });
  }
}
async function recovery(browser, page) {
  await button(page, /Practice Unlimited/).click();
  const input = page.locator("#year");
  await input.fill("1990");
  await page.context().setOffline(true);
  await button(page, "Lock in").click();
  await page.getByText(/Checking if your guess/).waitFor();
  await page.context().setOffline(false);
  await page.getByText(/Guess not received/).waitFor();
  assert.equal(await input.inputValue(), "1990");
  await page.route("**/api", async (route) => {
    if (route.request().postDataJSON().action === "guess") {
      await route.fetch();
      await route.abort();
    } else await route.continue();
  });
  await button(page, "Lock in").click();
  await button(page, /Next round/).waitFor();
  await page.unroute("**/api");
  await button(page, "Back to lobby").click();
  await button(page, "Leave").click();
  await button(page, /Play a Friend/).click();
  await button(page, "Create room").click();
  const code = await page.locator(".ticket h2").innerText();
  const rival = await browser.newPage({
    viewport: { width: 375, height: 667 },
  });
  rival.setDefaultTimeout(7500);
  await rival.goto(url + "/#room=" + code);
  await button(rival, "Join room").click();
  await input.waitFor();
  await page.locator("#year").fill("1900");
  await button(page, "Lock in").click();
  await rival.getByText(/Friend locked in/).waitFor();
  assert.equal(await page.locator(".reveal").count(), 0);
  await rival.locator("#year").fill("1901");
  await button(rival, "Lock in").click();
  for (const p of [rival, page]) await p.locator(".reveal").waitFor();
  await rival.close();
}
// A real pointer can stay on the last pixel while the button reacts to hover.
// Use the original coordinates throughout so Playwright cannot re-aim the click.
async function clickRevealEdge(page, target) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  const x = Math.floor(box.x + box.width / 2);
  const y = Math.ceil(box.y + box.height) - 1;
  await page.mouse.move(x, y);
  const stable = await target.evaluate(
    async (el, { x, y }) => {
      for (let frame = 0; frame < 6; frame++) {
        await new Promise(requestAnimationFrame);
        if (!el.contains(document.elementFromPoint(x, y))) return false;
      }
      return true;
    },
    { x, y },
  );
  assert.ok(stable, "Reveal button moved away from its lower edge on hover");
  await page.mouse.click(x, y);
}
async function run(name) {
  const browser = await browsers[name].launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(7000);
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 180));
    });
    if (name === "chromium") await page.addInitScript({ content: axe.source });
    await page.goto(url);
    await button(page, /Daily Challenge/).waitFor();
    await check(page, "home", name);
    await button(page, /How to play/).click();
    await page.keyboard.press("Escape");
    await button(page, /Your stats/).click();
    await check(page, "profile", name);
    await page.locator('main [data-act="home"]').click();
    await button(page, /Daily Challenge/).click();
    await button(page, /Next clue/).click();
    await button(page, /10s left/).click();
    await page.locator(".past").nth(1).waitFor();
    assert.match(
      await page.locator(".current span").innerText(),
      /^Clue 03 \/ 03$/i,
    );
    await check(page, "clues", name);
    for (let i = 0; i < 5; i++) {
      await page.locator("#year").fill("1995");
      await page.locator("#year").press("Enter");
      await page.locator(".reveal").waitFor();
      if (!i) await check(page, "answer", name);
      const advance = button(page, i < 4 ? /Next round/ : /See results/);
      if (name === "chromium" && (i === 0 || i === 4))
        await clickRevealEdge(page, advance);
      else await advance.click();
    }
    await check(page, "results", name);
    await button(page, "Accuracy").click();
    await page.locator("summary").first().click();
    await check(page, "accuracy", name);
    await button(page, "Share card").click();
    await page.locator(".card-preview").waitFor();
    await page.locator(".card-preview").evaluate((el) => el.decode());
    const download = page.waitForEvent("download");
    const card = await page
      .locator(".card-preview")
      .evaluate((el) => [el.naturalWidth, el.naturalHeight]);
    assert.deepEqual(card, [1080, 1350]);
    await page.getByText("Save image").click();
    assert.match((await download).suggestedFilename(), /\.png$/);
    await page.keyboard.press("Escape");
    await page.reload();
    await button(page, "Points").waitFor();
    await button(page, "Home").click();
    await button(page, /View results/).waitFor();
    await button(page, /Your stats/).click();
    await page.getByText("Last 28 days & scores", { exact: true }).click();
    assert.equal(await page.locator(".days .played").count(), 1);
    assert.equal(await page.locator(".past-games tbody tr").count(), 1);
    await check(page, "daily-record", name);
    await button(page, /^Practice$/).click();
    assert.equal(await page.locator(".metrics b").first().textContent(), "0");
    await button(page, /^Friends$/).click();
    await page.getByText("Head-to-head records").click();
    await check(page, "friend-record", name);
    await page.locator('main [data-act="home"]').click();
    await button(page, /View results/).waitFor();
    if (name === "chromium") {
      // Expected network errors are isolated from ordinary UI checks.
      page.removeAllListeners("console");
      await recovery(browser, page);
    }
    console.log(name, "completed");
  } finally {
    await browser.close();
  }
}
try {
  for (const name of process.argv.slice(2).length
    ? process.argv.slice(2)
    : Object.keys(browsers)) {
    try {
      await run(name);
    } catch (e) {
      errors.push(name + " " + e.stack);
    }
  }
  console.log([...findings], errors);
  assert.equal(errors.length + findings.size, 0);
} finally {
  server.close();
}
