// Encode the existing studio backgrounds, then render the link card with the game fonts.
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { chromium } from "playwright";

for (const name of ["portrait", "stage"]) {
  await sharp("studio/assets/" + name + ".png")
    .webp({ quality: 88, effort: 6 })
    .toFile("public/assets/" + name + ".webp");
}
for (const size of [32, 180, 192, 512]) {
  await sharp("public/favicon.svg", { density: 3072 })
    .resize(size, size)
    .png()
    .toFile("public/assets/icon-" + size + ".png");
}
const data = (path, mime) =>
  "data:" + mime + ";base64," + readFileSync(path).toString("base64");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
  });
  await page.setContent(`<!doctype html><style>
  @font-face{font-family:Inter;src:url(${data("public/assets/inter.woff2", "font/woff2")})}
  body{margin:0;background:#080523 url(${data("public/assets/stage.webp", "image/webp")}) center/100% 100%;
  height:100vh;display:grid;align-content:center;justify-items:center;gap:22px;}
  img{width:860px;filter:drop-shadow(0 6px 16px #150c45)}
  b{font:600 34px Inter;color:#fff9ec;text-shadow:0 3px 10px #080523}
  div{color:#ffd270;font-size:46px;letter-spacing:13px}
  </style><div>✦ ✦ ✦</div><img src="${data("public/logo.svg", "image/svg+xml")}">
  <b>Three clues. One year. How close can you get?</b>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "public/assets/preview.jpg", quality: 91 });
} finally {
  await browser.close();
}
