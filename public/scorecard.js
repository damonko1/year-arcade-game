// Only export performance data. Friends can still play the same Daily unspoiled.
async function scorecard(s) {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  const stage = new Image();
  stage.src = "/assets/portrait.webp";
  const brand = new Image();
  brand.src = "/logo.svg";
  await Promise.all([
    stage.decode(),
    brand.decode(),
    ...["Pixel", "Mono", "Inter"].map((f) => document.fonts.load("48px " + f)),
  ]);
  const gold = "#ffce67",
    aqua = "#75efde",
    white = "#fff9ec",
    muted = "#c6bfe7";
  function text(str, x, y, font, color = white, align = "center") {
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.fillText(str, x, y);
  }
  ctx.drawImage(stage, 0, 0, 1080, 1350);
  ctx.fillStyle = "#0a062927";
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.drawImage(brand, 200, 90, 680, 109);
  const duel = s.mode === "friend";
  const title = duel
    ? "Duel · " + resultTitle(s)
    : s.dailyNumber
      ? "Daily " + dailyLabel(s)
      : names[s.mode];
  text(title.toUpperCase(), 540, 300, "38px Mono", aqua);
  text(fmt(s.points), 540, 526, "300px Pixel", "#b85e36");
  text(fmt(s.points), 540, 514, "300px Pixel", gold);
  text(
    duel ? "VS " + fmt(s.rival) : "OUT OF 5,000",
    540,
    589,
    "38px Mono",
    muted,
  );
  const { exact, close } = stats(s.history);
  const metrics = [
    [exact, exact === 1 ? "EXACT GUESS" : "EXACT GUESSES"],
    s.mode === "daily"
      ? [s.streak, "DAY STREAK"]
      : [close + "/" + s.history.length, "WITHIN 3 YRS"],
  ];
  metrics.forEach(([n, label], i) => {
    text(n, 325 + 430 * i, 725, "95px Pixel");
    text(label, 325 + 430 * i, 778, "29px Mono", muted);
  });
  const count = s.history.length;
  s.history.forEach((r, i) => {
    const x = 540 + 166 * (i - (count - 1) / 2);
    if (s.mode === "daily") {
      ctx.fillStyle = "#170e38";
      ctx.fillRect(x - 56, 852, 112, 112);
      ctx.fillStyle = resultTile(r).color;
      ctx.fillRect(x - 56, 844, 112, 112);
      const label =
        r.guess == null
          ? "PASS"
          : r.guess === r.year
            ? "EXACT"
            : Math.abs(r.year - r.guess) <= 3
              ? "CLOSE"
              : "FAR";
      text(label, x, 909, "bold 25px Mono", "#100b2c");
      return;
    }
    const color = r.guess === r.year ? gold : r.guess == null ? muted : aqua;
    text("0" + (i + 1), x, 861, "28px Mono", muted);
    text("+" + fmt(r.points), x, 930, "58px Pixel", color);
    for (let n = 0; n < 10; n++) {
      ctx.fillStyle = n < Math.ceil(r.points / 100) ? color : "#40355b";
      ctx.fillRect(x - 63 + n * 13, 955, 9, 23);
    }
  });
  text("Can you beat me?", 540, 1094, "74px Pixel");
  text(new URL(shareOrigin()).host, 540, 1235, "34px Mono");
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("PNG unavailable"))),
      "image/png",
    ),
  );
}

async function openScorecard(s) {
  const close = button("close", "Done", "purple");
  message("Your scorecard", "Preparing image…", close);
  const body = modal.querySelector("p");
  try {
    const blob = await scorecard(s);
    if (!modal.open || !body.isConnected) return;
    const url = URL.createObjectURL(blob);
    modal.addEventListener("close", () => URL.revokeObjectURL(url), {
      once: true,
    });
    const file = new File([blob], "RecallBuzzer-" + s.mode + ".png", {
      type: "image/png",
    });
    body.innerHTML = `<img class="card-preview" alt="${names[s.mode]} scorecard, ${fmt(s.points)} points" src="${url}">
    <a class="gold" download="${file.name}" href="${url}">${ico("download")}Save image</a>`;
    // Some embedded browsers expose Web Share but block the capability check.
    let shareable = false;
    try {
      shareable = !!navigator.share && navigator.canShare?.({ files: [file] });
    } catch {}
    if (shareable) {
      const share = document.createElement("button");
      share.className = "blue";
      share.innerHTML = ico("share") + "Share image";
      body.append(share);
      share.onclick = async () => {
        try {
          await navigator.share({ files: [file], title: "RecallBuzzer" });
        } catch (e) {
          if (e.name !== "AbortError")
            share.replaceWith("Use Save image to share this card.");
        }
      };
    }
  } catch {
    if (body.isConnected)
      body.textContent =
        "Couldn’t create the image. You can still copy your score from results.";
  }
}
