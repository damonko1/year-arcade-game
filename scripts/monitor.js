// No cookies, credentials, profile creation or player actions. A scheduled
// failure appears in GitHub Actions without publishing provider logs.
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const origin = "https://playrecallbuzzer.com";
const short = process.argv.includes("--quick");
const expected = process.argv
  .find((arg) => /^[a-f0-9]{12,40}$/.test(arg))
  ?.slice(0, 12);
async function read(path, type, release) {
  const res = await fetch(origin + path, {
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    cache: "no-store",
  });
  assert.equal(res.status, 200, path + " unavailable (" + res.status + ")");
  assert(
    !res.headers.has("set-cookie"),
    "Unexpected session cookie on " + path,
  );
  const version = res.headers.get("x-recall-release");
  assert.match(version, /^[a-f0-9]{12}$/);
  if (release) assert.equal(version, release, "Release changed during check");
  if (type)
    assert(
      res.headers.get("content-type")?.includes(type),
      "Unexpected content type on " + path,
    );
  return { res, version };
}
async function inspect() {
  const { res, version } = await read("/healthz", null, expected);
  assert.equal(await res.text(), "ok");
  const monitor = await read("/monitorz", null, version);
  assert.equal(await monitor.res.text(), "ok");
  const home = await read("/", "text/html", version);
  const html = await home.res.text();
  assert(
    html.includes('rel="canonical" href="' + origin + '/"') &&
      html.includes('src="/app.js"'),
    "Lobby markup missing",
  );
  assert(
    home.res.headers
      .get("content-security-policy")
      ?.includes("frame-ancestors 'none'"),
    "Missing frame policy",
  );
  const app = await read("/app.js", "javascript", version);
  assert(
    (await app.res.text()).includes("function request("),
    "Game script missing",
  );
  if (!short) {
    const text = async (path, type) =>
      (await read(path, type, version)).res.text();
    const robots = await text("/robots.txt", "text/plain");
    assert(robots.includes("Sitemap: " + origin + "/sitemap.xml"));
    const sitemap = await text("/sitemap.xml", "xml");
    const urls = Array.from(
      sitemap.matchAll(/<loc>([^<]+)<\/loc>/g),
      (m) => new URL(m[1]),
    );
    assert(urls.length >= 7 && urls.every((url) => url.origin === origin));
    for (const url of urls) {
      const page =
        url.pathname === "/" ? html : await text(url.pathname, "text/html");
      assert(
        page.includes('rel="canonical" href="' + url.href + '"'),
        url.pathname + " canonical",
      );
      assert(
        page.includes(
          'property="og:image" content="' + origin + '/assets/preview.jpg"',
        ),
      );
      if (["/data", "/feedback"].includes(url.pathname))
        assert(
          page.includes("mailto:recallbuzzer-support@googlegroups.com") &&
            !page.includes("@gmail.com"),
        );
    }
    const manifest = JSON.parse(
      await text("/game.webmanifest", "manifest+json"),
    );
    const resources = new Set(
      [...html.matchAll(/(?:href|src)="(\/[^"]+)"/g)].map((m) => m[1]),
    );
    for (const icon of manifest.icons) resources.add(icon.src);
    resources.add("/assets/preview.jpg");
    resources.add("/feedback.js");
    for (const path of resources) {
      const { res } = await read(path, null, version);
      const bytes = await res.arrayBuffer();
      assert(bytes.byteLength > 0, path);
      if (path.endsWith(".jpg"))
        assert.equal(res.headers.get("content-type"), "image/jpeg");
    }
    const www = await fetch("https://www.playrecallbuzzer.com/faq", {
      redirect: "manual",
      signal: AbortSignal.timeout(12000),
    });
    assert(
      [301, 302, 307, 308].includes(www.status) &&
        www.headers.get("location") === origin + "/faq",
      "www redirect",
    );
  }
  console.log(
    "Healthy RecallBuzzer release",
    version,
    short ? "(scheduled checks)" : "(full public checks)",
  );
}
for (let attempt = 1; attempt <= 3; attempt++) {
  try {
    await inspect();
    break;
  } catch (error) {
    console.error("Attempt", attempt, error.message.slice(0, 150));
    if (attempt === 3) {
      process.exitCode = 1;
      break;
    }
    await wait(20000);
  }
}
