// Touch and share-sheet simulation. No external requests, accounts or messages.
import { test, after } from "node:test";
import { once } from "node:events";
import assert from "node:assert/strict";
import { chromium, webkit } from "playwright";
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

for (const engine of [chromium, webkit])
  test(
    engine.name() +
      ": touch, rotation, refresh, lost Next response, sharing and feedback",
    async (t) => {
      const browser = await engine.launch();
      t.after(() => browser.close());
      const page = await browser.newPage({
        hasTouch: true,
        isMobile: true,
        viewport: { width: 375, height: 667 },
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on("pageerror", (err) => errors.push(err.message));
      await page.addInitScript(() => {
        Object.defineProperty(navigator, "clipboard", {
          configurable: true,
          value: {
            writeText: async () => {
              throw Error("unavailable");
            },
          },
        });
        Object.defineProperty(navigator, "canShare", {
          configurable: true,
          value: ({ files }) =>
            files.length === 1 && files[0].type === "image/png",
        });
        Object.defineProperty(navigator, "share", {
          configurable: true,
          value: async () => {
            throw new DOMException("blocked", "NotAllowedError");
          },
        });
      });
      const btn = (name) =>
        page.getByRole("button", { name, exact: typeof name === "string" });
      await page.goto(base);
      await btn(/Daily Challenge/).tap();
      const year = page.locator("#year");
      await year.tap();
      assert.equal(await year.getAttribute("inputmode"), "numeric");
      await year.fill("1777");
      await btn("Lock in").tap();
      await page.getByText(/Enter a year/).waitFor();
      await year.fill("1985");
      await page.setViewportSize({ width: 667, height: 375 });
      assert.equal(await year.inputValue(), "1985");
      await btn(/Next clue/).tap();
      await page.getByText(/Clue 02/).waitFor();
      await page.setViewportSize({ width: 375, height: 420 });
      await year.tap();
      await year.fill("1985");
      await btn("Lock in").tap();
      await btn(/Next round/).waitFor();
      await page.reload();
      await btn(/Next round/).waitFor();
      let lost = false;
      await page.route("**/api", async (route) => {
        if (!lost && route.request().postDataJSON().action === "next") {
          lost = true;
          await route.fetch();
          await route.abort();
        } else await route.continue();
      });
      await btn(/Next round/).tap();
      await page.getByText(/Round 2 \/ 5/i).waitFor();
      assert.ok(lost);
      await page.unroute("**/api");
      await page.setViewportSize({ width: 375, height: 667 });
      for (let i = 1; i < 5; i++) {
        await year.fill("1985");
        await btn("Lock in").tap();
        await btn(i === 4 ? /See results/ : /Next round/).tap();
      }
      await btn("Copy score").tap();
      const copied = await page.getByLabel("Text to copy").inputValue();
      assert.match(copied, /RecallBuzzer Daily/);
      assert(!copied.includes("#room=") && !copied.includes("round 1"));
      await btn("Got it").tap();
      await btn("Share card").tap();
      await btn("Share image").tap();
      await page.getByText(/Use Save image/).waitFor();
      assert.equal(
        await page.getByRole("link", { name: "Save image" }).isVisible(),
        true,
      );
      await btn("Done").tap();
      await page.goto(base + "/feedback#daily/fixture-10/2");
      const note = page.getByLabel("Your feedback");
      assert.match(await note.inputValue(), /fixture-10.*round 2/);
      await note.fill("Private feedback example");
      await btn("Copy feedback").tap();
      await page.getByText(/Select Copy/).waitFor();
      const link = new URL(
        await page.locator("a[href^='mailto:']").getAttribute("href"),
      );
      assert.match(link.searchParams.get("subject"), /fixture-10/);
      assert(!link.href.includes("Private"));
      for (const path of [
        "feedback",
        "data",
        "about",
        "faq",
        "scoring",
        "credits",
      ]) {
        await page.goto(base + "/" + path);
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
          path + " overflow",
        );
        if (engine === chromium) {
          await page.evaluate(axe.source);
          const issues = await page.evaluate(async () =>
            (
              await window.axe.run({
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => v.id),
          );
          assert.deepEqual(issues, [], path + " " + issues.join(", "));
        }
      }
      assert.deepEqual(errors, []);
    },
  );
