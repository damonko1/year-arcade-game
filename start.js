// Only the service entry point starts the remote scheduler. Tests import server.js directly.
import "./server.js";
import { monitor, checkStorage } from "./monitor.js";
import { db } from "./storage.js";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
if (process.env.NODE_ENV === "production" && process.env.PLAYTEST !== "true") {
  function inspectStorage() {
    try {
      checkStorage(db, process.env.DB);
      monitor.storage(true);
    } catch (error) {
      monitor.storage(false);
      console.error(
        JSON.stringify({
          event:
            error.message === "disk_pressure"
              ? "disk_pressure"
              : "sqlite_check_failed",
        }),
      );
    }
  }
  inspectStorage();
  setInterval(inspectStorage, 3600000).unref();
  const run = () => {
    const day = new Date().toISOString().slice(0, 10);
    execFile(
      process.execPath,
      [
        fileURLToPath(new URL("./scripts/r2-backup.js", import.meta.url)),
        "daily",
      ],
      { timeout: 900000 },
      (err, stdout, stderr) => {
        let result;
        if (!err) {
          try {
            result = JSON.parse(stdout.trim());
          } catch {
            err = Error("Invalid backup report");
          }
        }
        monitor.backup(result);
        if (result?.bucketBytes >= 7_000_000_000)
          console.warn('{"event":"backup_storage_pressure"}');
        if (err) {
          const safe = stderr
            .split("\n")
            .find((line) => line.startsWith('{"event":"r2_backup_failed"'));
          console.error(safe || '{"event":"r2_backup_failed"}');
        } else console.log(stdout.trim());
        const midnight = Date.parse(day) + 86400000 + 5 * 60000;
        setTimeout(
          run,
          err ? 3600000 : Math.max(1000, midnight - Date.now()),
        ).unref();
      },
    );
  };
  if (process.env.R2_BUCKET) run();
  else monitor.backup(null);
}
