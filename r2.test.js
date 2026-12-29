import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { Readable } from "node:stream";
import { buffer } from "node:stream/consumers";
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { restore, upload, settings } from "./r2.js";

test("R2 backup round trip, retry, size guard and integrity checks", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "rb-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = join(dir, "test.sqlite");
  const source = new DatabaseSync(db);
  source.exec(
    "CREATE TABLE players(id TEXT);INSERT INTO players VALUES('synthetic-guest')",
  );
  source.close();
  const day = "2026-12-28";
  let archive,
    stored,
    extra = 0,
    writes = 0;
  const config = {
    bucket: "local",
    secret: "test-only-".repeat(4),
    client: {
      async send(command) {
        const { input } = command;
        assert.equal(input.Bucket, "local");
        switch (command.constructor.name) {
          case "ListObjectsV2Command":
            return {
              Contents: [
                { Key: "another", Size: extra },
                ...(archive ? [{ Key: stored, Size: archive.length }] : []),
              ],
            };
          case "PutObjectCommand":
            assert.equal(input.IfNoneMatch, "*");
            stored = input.Key;
            archive = await buffer(input.Body);
            assert.equal(archive.length, input.ContentLength);
            writes++;
            return {};
          case "GetObjectCommand":
            return {
              Body: Readable.from(archive),
              ContentLength: archive.length,
            };
          default:
            throw Error("unexpected command");
        }
      },
    },
  };
  assert.throws(() => settings({}), /Incomplete/);
  assert.equal((await upload(config, db, day)).existing, false);
  assert.equal(stored, "daily/2026-12-28.sqlite.gz.enc");
  assert.equal(archive.includes("synthetic-guest"), false);
  assert.equal((await upload(config, db, day)).existing, true);
  const restored = new DatabaseSync(await restore(config, day, dir), {
    readOnly: true,
  });
  assert.equal(
    restored.prepare("SELECT id FROM players").get().id,
    "synthetic-guest",
  );
  restored.close();
  extra = 8_000_000_000;
  await assert.rejects(upload(config, db, "2026-12-29"), /safety limit/);
  assert.equal(writes, 1);
  const wrong = join(dir, "wrong");
  mkdirSync(wrong);
  await assert.rejects(restore(config, "2026-12-27", wrong), /authenticat/i);
  archive[23] ^= 1;
  await assert.rejects(upload(config, db, day), /authenticat/i);
});
