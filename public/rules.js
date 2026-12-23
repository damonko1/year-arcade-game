export function available(ms) {
  return Math.max(
    0,
    1000 - Math.floor(ms / 100) - 150 * Math.floor(ms / 10000),
  );
}
export function score(year, guess, ms) {
  if (guess == null || ms >= 30000) return 0;
  const sigma = year < 1900 ? 10 : year < 2000 ? 5 : 3;
  return Math.max(
    5,
    Math.round(available(ms) * Math.exp(-0.5 * ((year - guess) / sigma) ** 2)),
  );
}
