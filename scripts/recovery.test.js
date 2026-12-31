// Browser-only fault injection. No live traffic, mail or real accounts.
import { test, after } from "node:test";
import { once } from "node:events";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { chromium, firefox, webkit } from "playwright";
import axe from "axe-core";

Object.assign(process.env, {
  DB: ":memory:",
  PORT: "0",
  NODE_ENV: "test",
  PLAYTEST: "true",
  ANALYTICS: "false",
});
const { server } = await import("../server.js");
if (!server.listening) await once(server, "listening");
after(() => server.close());
const base = "http://127.0.0.1:" + server.address().port;
const button = (p, name) =>
  p.getByRole("button", { name, exact: typeof name === "string" });

async function open(t, engine) {
  const browser = await engine.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 375, height: 720 },
  });
  context.setDefaultTimeout(9000);
  const errors = [];
  context.on("page", (page) =>
    page.on("pageerror", (e) => errors.push(e.message)),
  );
  t.after(() => assert.deepEqual(errors, []));
  return context;
}

for (const engine of [chromium, webkit, firefox]) {
  test(
    engine.name() +
      ": slow or rejected writes reconcile without submitting twice",
    async (t) => {
      const context = await open(t, engine);
      const page = await context.newPage();
      await page.goto(base);
      await button(page, /Practice/).click();
      const year = page.getByLabel("Your guess");
      await year.fill("1986");
      const errors = [403, 429, 503];
      let writes = 0;
      await page.route("**/api", async (route) => {
        if (route.request().postDataJSON().action !== "guess")
          return route.continue();
        writes++;
        const status = errors.shift();
        if (status)
          return route.fulfill({
            status,
            headers: { "Retry-After": "1" },
            body: "",
          });
        const response = await route.fetch();
        await wait(600);
        await route.fulfill({ response });
      });
      for (const message of [
        /Action declined/,
        /Server busy/,
        /Maintenance break/,
      ]) {
        await year.press("Enter");
        await page.locator("#error").getByText(message).waitFor();
        await page.locator("#error").waitFor({ state: "hidden" });
        await page.getByText("Guess not received. Lock in again.").waitFor();
        assert.equal(await year.inputValue(), "1986");
        assert(await year.isEditable());
      }
      await year.press("Enter");
      await page.keyboard.press("Enter");
      await button(page, /Next round/).waitFor();
      assert.equal(writes, 4);
      await page.reload();
      await button(page, /Next round/).waitFor();
      await button(page, /Next round/).click();
      await page.getByText(/Round 2 \/ 5/i).waitFor();
      assert.equal(await year.inputValue(), "");
    },
  );
}

test("a stale tab cannot overwrite an answer or move to a new profile", async (t) => {
  const ctx = await open(t, chromium);
  const a = await ctx.newPage(),
    b = await ctx.newPage();
  await a.goto(base);
  await button(a, /Daily Challenge/).click();
  await a.locator("#year").fill("1912");
  await b.goto(base);
  await b.locator("#year").fill("1959");
  await button(a, "Lock in").click();
  await button(a, /Next round/).click();
  await a.getByText(/Round 2 \/ 5/i).waitFor();
  await button(b, "Lock in").click();
  await b.getByText(/Round 2 \/ 5/i).waitFor();
  assert.equal(await b.locator("#year").inputValue(), "");
  await ctx.clearCookies();
  await b.locator("#year").fill("1924");
  await button(b, "Lock in").click();
  await b.getByText("Session ended").waitFor();
  await b.getByRole("link", { name: "Reload game" }).click();
  await button(b, /Daily Challenge/).waitFor();
  await a.locator("#year").fill("1981");
  await button(a, "Lock in").click();
  await a.getByText("Session ended").waitFor();
});

test("clock skew does not repoll an idle lobby and invalid codes stay local", async (t) => {
  const ctx = await open(t, chromium);
  const page = await ctx.newPage();
  let requests = 0;
  page.on("request", (r) => {
    if (r.url() === base + "/api") requests++;
  });
  await page.clock.setFixedTime(new Date(Date.now() + 2 * 86400000));
  await page.goto(base);
  await button(page, /Play a Friend/).waitFor();
  await wait(1500);
  assert.equal(requests, 1);
  await button(page, /Play a Friend/).click();
  const code = page.getByLabel("Already have a code?");
  await code.fill("ABC123");
  await code.press("Enter");
  await page.getByText(/six-character code/).waitFor();
  assert.equal(requests, 1);
  assert(await code.evaluate((el) => el === document.activeElement));
  await page.evaluate(axe.source);
  const violations = await page.evaluate(async () =>
    (
      await window.axe.run({
        runOnly: {
          type: "tag",
          values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
        },
      })
    ).violations.map((v) => v.id),
  );
  assert.deepEqual(violations, []);
});

test("duel host recovers a lost room response and reconnects while locked", async (t) => {
  const hostCtx = await open(t, chromium);
  const host = await hostCtx.newPage();
  const peer = await hostCtx.browser().newPage();
  peer.setDefaultTimeout(10000);
  let creates = 0;
  await host.route("**/api", async (route) => {
    if (route.request().postDataJSON().mode === "host") {
      creates++;
      await route.fetch();
      return route.abort();
    }
    return route.continue();
  });
  await host.goto(base);
  await button(host, /Play a Friend/).click();
  await button(host, "Create room").click();
  const code = await host.locator(".ticket h2").innerText();
  assert.equal(creates, 1);
  await peer.goto(base + "/#room=" + code);
  await button(peer, "Join room").click();
  await host.locator("#year").fill("1920");
  await button(host, "Lock in").click();
  await host.getByText("1920 locked in").waitFor();
  await hostCtx.setOffline(true);
  await peer.getByText(/Friend reconnecting/).waitFor();
  await hostCtx.setOffline(false);
  await host.reload();
  await host.getByText("1920 locked in").waitFor();
  await peer.locator("#year").fill("1970");
  await button(peer, "Lock in").click();
  await host.getByText(/Friend · 1970/).waitFor();
  await peer.getByText(/Friend · 1920/).waitFor();
  await host.getByText(/Round 2 \/ 5/i).waitFor();
  await peer.getByText(/Round 2 \/ 5/i).waitFor();
});

test("feedback validates the report, resets stale confirmation and keeps notes out of URLs", async (t) => {
  const ctx = await open(t, chromium);
  const page = await ctx.newPage();
  const sent = [];
  page.on("request", (r) => sent.push(r.url()));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value) => {
          window.copied = value;
        },
      },
    });
  });
  for (const mode of ["daily", "practice", "friend"]) {
    await page.goto(base + "/feedback#" + mode + "/test-id/5");
    await page.reload();
    const field = page.getByLabel("Your feedback");
    const copy = button(page, "Copy feedback");
    await copy.click();
    await page.getByText(/Add a description/).waitFor();
    await field.fill((await field.inputValue()) + "PRIVATE_NOTE");
    await copy.click();
    await page.getByText(/Copied\. Paste/).waitFor();
    assert.match(await page.evaluate(() => window.copied), /PRIVATE_NOTE/);
    const link = new URL(
      await page.locator("a[href^='mailto:']").getAttribute("href"),
    );
    assert.equal(
      link.searchParams.get("subject"),
      "RecallBuzzer clue report · " + mode + " · test-id · round 5",
    );
    assert(!link.href.includes("PRIVATE_NOTE"));
    await field.fill("Updated draft");
    assert.equal(await page.getByRole("status").textContent(), "");
  }
  assert(!sent.some((url) => url.includes("PRIVATE_NOTE")));
});
