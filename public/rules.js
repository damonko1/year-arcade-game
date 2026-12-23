export function available(ms) {
  return ms >= 30000 ? 0 : 1000 - ms / 200 - 100 * Math.floor(ms / 10000);
}
export function score(
  year,
  guess,
  ms,
  currentYear = new Date().getUTCFullYear(),
) {
  if (guess == null || ms >= 30000) return 0;
  const width = 4 + (currentYear - year) / 12;
  const accuracy =
    guess === year ? 1 : 0.9 * Math.exp(-0.5 * ((guess - year) / width) ** 2);
  return Math.max(10, Math.round(available(ms) * accuracy));
}
