// Only the service entry point starts the remote scheduler. Tests import server.js directly.
import "./server.js";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
if (
  process.env.R2_BUCKET &&
  process.env.NODE_ENV === "production" &&
  process.env.PLAYTEST !== "true"
) {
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
  run();
}
