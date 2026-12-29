import { settings, restore, upload } from "../r2.js";
import { mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";

try {
  const config = settings();
  const [, , action, day, folder] = process.argv;
  if (action === "restore" && day && folder) {
    const dir = resolve(folder);
    await mkdir(dir, { mode: 0o700 }); // Never overwrite a live database or an existing directory.
    try {
      console.log(await restore(config, day, dir));
    } catch (error) {
      await rm(dir, { recursive: true, force: true });
      throw error;
    }
  } else if (action === "daily") {
    const saved = await upload(
      config,
      process.env.DB,
      new Date().toISOString().slice(0, 10),
    );
    console.log(JSON.stringify({ event: "r2_restore_verified", ...saved }));
  } else throw Error("Invalid action");
} catch (error) {
  // Do not print cloud request headers, paths, player data or API credentials.
  console.error(
    JSON.stringify({
      event: "r2_backup_failed",
      status: error.$metadata?.httpStatusCode,
      reason: [
        "Backup bucket safety limit",
        "Incomplete R2 configuration",
        "SQLite verification failed",
      ].includes(error.message)
        ? error.message
        : error.name,
    }),
  );
  process.exitCode = 1;
}
