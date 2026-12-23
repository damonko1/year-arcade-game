// Short, original game-show stings. Use the same audio context as the controls.
function playSting(audio, exact, close) {
  if (!audio) return;
  const notes = exact
    ? [523, 659, 784, 1047, 1319, 1568]
    : close
      ? [523, 659, 784]
      : [440, 523];
  notes.forEach((hz, i) => {
    const when = audio.currentTime + i * 0.085;
    const note = audio.createOscillator(),
      gain = audio.createGain();
    note.type = "triangle";
    note.frequency.value = hz;
    gain.gain.setValueAtTime(0.001, when);
    gain.gain.linearRampToValueAtTime(0.095, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      when + (i === notes.length - 1 ? 0.5 : 0.24),
    );
    note.connect(gain).connect(audio.destination);
    note.start(when);
    note.stop(when + 0.51);
  });
}

function shower(canvas) {
  const w = (canvas.width = window.innerWidth),
    h = (canvas.height = window.innerHeight);
  const ctx = canvas.getContext("2d");
  const colors = ["#ffce4b", "#ff6298", "#77f2db", "#fff5c2", "#a992ff"];
  const pieces = Array.from(
    { length: Math.min(160, Math.ceil(w / 6)) },
    (_, i) => {
      const side = i % 2 ? 1 : -1;
      return {
        x: w * (0.5 - side * 0.43),
        y: h * 0.76,
        vx: side * w * (0.05 + Math.random() * 0.62),
        vy: -h * (1.15 + Math.random() * 0.94),
        angle: Math.random() * 6,
        spin: Math.random() * 12 - 6,
        color: colors[i % colors.length],
        size: 4 + Math.random() * 5,
      };
    },
  );
  return (t) => {
    ctx.clearRect(0, 0, w, h);
    ctx.globalAlpha = Math.min(1, Math.max(0, (2.15 - t) * 2));
    for (const p of pieces) {
      const x = p.x + p.vx * t,
        y = p.y + p.vy * t + h * 1.08 * t * t;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(p.angle + p.spin * t);
      ctx.fillStyle = p.color;
      ctx.fillRect(
        0,
        0,
        p.size,
        p.size * (0.4 + Math.abs(Math.sin(t * 7 + p.angle))),
      );
      ctx.restore();
    }
  };
}

function celebrate(result, audio) {
  const exact = result.guess === result.year;
  if (result.guess != null)
    playSting(audio, exact, Math.abs(result.guess - result.year) <= 3);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const board = document.querySelector(".reveal"),
    value = board.querySelector(".earned");
  const canvas = board.querySelector("canvas");
  const confetti = canvas ? shower(canvas) : null;
  const start = performance.now();
  function frame(now) {
    if (!board.isConnected) return;
    const t = (now - start) / 1000;
    const progress = Math.min(1, Math.max(0, (t - 0.25) / 0.64));
    value.textContent = Math.round(
      result.points * (1 - (1 - progress) ** 3),
    ).toLocaleString("en-US");
    confetti?.(t);
    if (t < (confetti ? 2.15 : 0.91)) requestAnimationFrame(frame);
    else canvas?.remove();
  }
  frame(start);
}
