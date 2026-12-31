// Exercise public delivery on a disposable server, even in CI without production access.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import sharp from "sharp";

Object.assign(process.env, {
  PORT: "0",
  NODE_ENV: "test",
  DB: ":memory:",
  PLAYTEST: "true",
  PUBLIC_ORIGIN: "https://playrecallbuzzer.com",
});
const { server } = await import("../server.js");
const { db } = await import("../storage.js");
if (!server.listening) await once(server, "listening");
after(() => server.close());
const origin = process.env.PUBLIC_ORIGIN;
const base = "http://127.0.0.1:" + server.address().port;
const resources = new Map();
async function get(path) {
  if (!resources.has(path)) {
    const url = new URL(path, origin);
    assert.equal(url.origin, origin);
    const res = await fetch(base + url.pathname, { redirect: "error" });
    assert.equal(res.status, 200, path);
    assert.equal(res.headers.get("set-cookie"), null);
    const body = Buffer.from(await res.arrayBuffer());
    assert(body.length > 0, path);
    resources.set(path, body);
  }
  return resources.get(path);
}

test("all public pages and previews resolve without sessions", async () => {
  const xml = (await get("/sitemap.xml")).toString();
  const urls = Array.from(
    xml.matchAll(/<loc>(.*?)<\/loc>/g),
    (m) => new URL(m[1]),
  );
  assert(urls.length >= 7);
  for (const url of urls) {
    assert.equal(url.origin, origin);
    const page = (await get(url.pathname)).toString();
    for (const tag of [
      'rel="canonical" href="' + url.href + '"',
      'property="og:url" content="' + url.href + '"',
      'property="og:image" content="' + origin + '/assets/preview.jpg"',
      'name="twitter:card" content="summary_large_image"',
    ])
      assert(page.includes(tag), url.pathname + " missing " + tag);
    assert.match(page, /property="og:image:alt" content="[^"]+"/);
    for (const [, href] of page.matchAll(/(?:src|href)="(\/[^"]+)"/g))
      await get(href);
  }
  const css = (await get("/style.css")).toString();
  for (const [, href] of css.matchAll(/url\(([^)]+)\)/g))
    await get(new URL(href, origin).pathname);
  const manifest = JSON.parse(await get("/game.webmanifest"));
  for (const icon of manifest.icons) {
    const meta = await sharp(await get(icon.src)).metadata();
    assert.equal(meta.width + "x" + meta.height, icon.sizes);
  }
  const preview = await sharp(await get("/assets/preview.jpg")).metadata();
  assert.deepEqual(
    [preview.width, preview.height, preview.format],
    [1200, 630, "jpeg"],
  );
  const home = (await get("/")).toString();
  assert(
    home.includes(
      'name="twitter:image" content="' + origin + '/assets/preview.jpg"',
    ),
  );
  assert.equal(db.prepare("SELECT COUNT(*) n FROM players").get().n, 0);
  console.log(resources.size, "public resources checked");
});

test("estimated lobby payload with one backdrop stays under 512 KiB before compression", async () => {
  const html = (await get("/")).toString();
  const common = new Set([
    "/",
    "/logo.svg",
    "/style.css",
    "/pixel.woff2",
    "/assets/inter.woff2",
    "/assets/space-mono.woff2",
    "/favicon.svg",
    "/game.webmanifest",
  ]);
  for (const [, src] of html.matchAll(/<script [^>]*src="(\/[^"]+)"/g))
    common.add(src);
  for (const art of ["stage", "portrait"]) {
    const paths = [...common, "/assets/" + art + ".webp"];
    const sizes = await Promise.all(
      paths.map(async (path) => (await get(path)).length),
    );
    const bytes = sizes.reduce((a, b) => a + b, 0);
    console.log(art, bytes, "bytes for lobby resources before compression");
    assert(bytes < 512 * 1024);
  }
});
