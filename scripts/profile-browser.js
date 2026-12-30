// Isolated browser rehearsal. No real Google requests or credentials.
import { chromium } from "playwright";
import { test } from "node:test";
import { once } from "node:events";
import assert from "node:assert/strict";
import { OAuth2Client } from "google-auth-library";
import { mkdirSync } from "node:fs";
test("optional save prompt, returning account and private username", async (t) => {
  Object.assign(process.env, {
    DB: ":memory:",
    PORT: "0",
    NODE_ENV: "test",
    PLAYTEST: "false",
    GOOGLE_CLIENT_ID: "browser-fixture",
  });
  t.mock.method(
    OAuth2Client.prototype,
    "verifyIdToken",
    async ({ idToken, audience }) => {
      assert.equal(idToken, "browser-sample");
      assert.equal(audience, "browser-fixture");
      return { getPayload: () => ({ sub: "local-user" }) };
    },
  );
  const { server } = await import("../server.js");
  if (!server.listening) await once(server, "listening");
  t.after(() => server.close());
  const url = "http://localhost:" + server.address().port;
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const errors = [];
  let googleLoads = 0;
  const open = async () => {
    const page = await browser.newPage({
      viewport: { width: 375, height: 750 },
    });
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("https://accounts.google.com/**", (route) => {
      googleLoads++;
      return route.fulfill({
        contentType: "application/javascript",
        body: `
        window.google={accounts:{id:{
        initialize(options){this.options=options},
        renderButton(el){
          const b=document.createElement("button");
          b.textContent="Test Google account";
          b.onclick=()=>this.options.callback({credential:"browser-sample"});
          el.append(b);
        }}}};`,
      });
    });
    await page.goto(url);
    return page;
  };
  const p = await open();
  const click = (page, name) => page.getByRole("button", { name }).click();
  await click(p, /Daily Challenge/);
  for (let i = 0; i < 5; i++) {
    await p.locator("#year").fill("1995");
    await p.locator("#year").press("Enter");
    await click(p, i === 4 ? /See results/ : /Next round/);
  }
  await click(p, "Continue as guest");
  assert.equal(googleLoads, 0);
  await p.reload();
  await p.locator(".final").waitFor();
  assert.equal(await p.locator("dialog[open]").count(), 0);
  await click(p, "Home");
  await click(p, "Your stats");
  await click(p, "Sign in with Google");
  await click(p, "Test Google account");
  await p.locator("#nickname").fill("Buzzer 42");
  await click(p, /^Save$/);
  await p.getByRole("heading", { name: "Buzzer 42" }).waitFor();
  assert.equal(await p.locator(".metrics b").first().textContent(), "1");
  mkdirSync("output/playwright", { recursive: true });
  await p.screenshot({
    path: "output/playwright/synced-profile.png",
    fullPage: true,
  });
  const q = await open();
  await click(q, "Your stats");
  await click(q, "Sign in with Google");
  await click(q, "Test Google account");
  await q.getByRole("heading", { name: "Buzzer 42" }).waitFor();
  assert.equal(await q.locator(".metrics b").first().textContent(), "1");
  await click(q, "Sign out");
  await click(q, "Your stats");
  await q.getByText("Guest profile", { exact: true }).waitFor();
  assert.equal(await q.locator(".metrics b").first().textContent(), "0");
  assert.deepEqual(errors, []);
});
