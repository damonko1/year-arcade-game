import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { origin, page, pages, sitemap } from "./pages.js";

export const release = /^[\da-f]{7,64}$/.test(process.env.RENDER_GIT_COMMIT)
  ? process.env.RENDER_GIT_COMMIT.slice(0, 12)
  : "local";
const google =
  !(process.env.GOOGLE_CLIENT_ID || process.env.GOOGLE_TEST_CLIENT_ID) ||
  process.env.PLAYTEST === "true"
    ? ""
    : " https://accounts.google.com";
export function protect(res) {
  res.setHeader("X-Recall-Release", release);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader(
    "Referrer-Policy",
    google ? "strict-origin-when-cross-origin" : "same-origin",
  );
  if (google)
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin-allow-popups");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()",
  );
  if (process.env.NODE_ENV === "production")
    res.setHeader("Strict-Transport-Security", "max-age=31536000");
  res.setHeader(
    "Content-Security-Policy",
    `default-src 'self'; script-src 'self'${google}; style-src 'self' 'unsafe-inline'${google}; img-src 'self' blob: data:${google}; connect-src 'self'${google}; frame-src 'self'${google}; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`,
  );
}

const mime = {
  svg: "image/svg+xml",
  css: "text/css",
  html: "text/html",
  js: "text/javascript",
  woff2: "font/woff2",
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  txt: "text/plain",
  webmanifest: "application/manifest+json",
};
const assets = new Map();
function add(path, data, type) {
  const body = Buffer.from(data);
  const tag =
    '"' + createHash("sha256").update(body).digest("hex").slice(0, 24) + '"';
  assets.set("/" + path, {
    body,
    tag,
    type: type.startsWith("text/") ? type + "; charset=utf-8" : type,
  });
}
for (const dir of ["", "assets/"]) {
  for (const name of readdirSync("public/" + dir)) {
    const type = mime[name.split(".").at(-1)];
    if (!type) continue;
    const data = readFileSync("public/" + dir + name);
    add(
      dir + name,
      type === "text/html"
        ? data.toString().replaceAll("__ORIGIN__", origin)
        : data,
      type,
    );
  }
}
add(
  "pixel.woff2",
  readFileSync(
    "node_modules/@fontsource/jersey-15/files/jersey-15-latin-400-normal.woff2",
  ),
  mime.woff2,
);
for (const [name, html] of pages) add(name, html, mime.html);
add(
  "robots.txt",
  "User-agent: *\nAllow: /\nSitemap: " + origin + "/sitemap.xml\n",
  mime.txt,
);
add("sitemap.xml", sitemap, "application/xml");
const missing = page(
  "Page not found",
  "That link doesn’t lead to a game. Check the address or start from the lobby.",
);
const maintenance = page(
  "Studio break",
  "The game is offline for maintenance. Please try again in a few minutes.",
);

export function serve(req, res, path) {
  if (
    process.env.MAINTENANCE === "true" &&
    ["/", "/index.html", "/api"].includes(path)
  ) {
    res.writeHead(503, {
      "Retry-After": "60",
      "Content-Type":
        path === "/api" ? "application/json" : "text/html; charset=utf-8",
    });
    return res.end(path === "/api" ? '{"maintenance":true}' : maintenance);
  }
  if (!["GET", "HEAD"].includes(req.method)) {
    res.writeHead(405, { Allow: path === "/api" ? "POST" : "GET, HEAD" });
    return res.end();
  }
  const file = assets.get(path === "/" ? "/index.html" : path);
  if (!file) {
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(missing);
  }
  // Revalidate stable URLs on every visit. Cached bytes survive unchanged deployments.
  res.setHeader("ETag", file.tag);
  res.setHeader("Cache-Control", "public, no-cache");
  if (req.headers["if-none-match"] === file.tag) {
    res.writeHead(304);
    return res.end();
  }
  res.setHeader("Content-Type", file.type);
  res.setHeader("Content-Length", file.body.length);
  res.end(file.body);
}
