import { statfsSync } from "node:fs";
import { dirname } from "node:path";

// Read-only service checks. No paths, profile identifiers or usage data are
// returned to clients. Alerts must not cause Render to restart a healthy game.
export function checkStorage(db, path) {
  const { bsize, bavail, blocks } = statfsSync(dirname(path));
  if (!blocks || bavail * bsize < 64 * 1024 * 1024 || bavail / blocks < 0.15)
    throw Error("disk_pressure");
  if (db.prepare("PRAGMA quick_check").get().quick_check !== "ok")
    throw Error("sqlite_check_failed");
}

export function createMonitor({ now = Date.now, backupRequired = true } = {}) {
  const started = now();
  let storageChecked = false,
    backupChecked = false,
    lastStorageCheck,
    verifiedDay,
    backupIssue = false;
  const storageOk = (time) =>
    lastStorageCheck != null && time - lastStorageCheck <= 80 * 60000;
  const backupOk = (time) =>
    !backupIssue &&
    verifiedDay <= time &&
    time - verifiedDay < 86400000 + 25 * 60000;
  return {
    storage(ok) {
      storageChecked = true;
      lastStorageCheck = ok ? now() : undefined;
    },
    backup(result) {
      backupChecked = true;
      backupIssue =
        !result ||
        result.event !== "r2_restore_verified" ||
        !(result.bytes > 0) ||
        !(result.bucketBytes >= result.bytes) ||
        result.bucketBytes >= 7_000_000_000;
      if (!backupIssue) verifiedDay = Date.parse(result.day);
    },
    status() {
      const time = now();
      return {
        database: storageChecked ? storageOk(time) : null,
        backup: backupChecked ? backupOk(time) : null,
        verifiedDay: Number.isFinite(verifiedDay)
          ? new Date(verifiedDay).toISOString().slice(0, 10)
          : null,
      };
    },
    healthy() {
      const time = now();
      if (!storageOk(time)) return false;
      if (!backupRequired) return true;
      if (backupIssue) return false;
      // Allow the initial download and the new day's 00:05 UTC job to finish.
      if (verifiedDay === undefined) return time - started < 20 * 60000;
      return backupOk(time);
    },
  };
}
export const monitor = createMonitor();
