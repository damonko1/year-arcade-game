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

test("an interrupted backup check retries the stored copy without overwriting it", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "rb-restore-check-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "original.sqlite");
  const db = new DatabaseSync(path);
  db.exec(
    "CREATE TABLE players(id TEXT); INSERT INTO players VALUES('before')",
  );
  t.after(() => db.close());
  let writes = 0,
    bytes,
    failure = "offline";
  const config = {
    bucket: "fake",
    secret: "local-only".repeat(5),
    client: {
      async send(command) {
        const { input } = command;
        switch (command.constructor.name) {
          case "ListObjectsV2Command":
            return {
              IsTruncated: failure === "partial",
              Contents: bytes
                ? [
                    {
                      Key: "daily/2026-12-28.sqlite.gz.enc",
                      Size: bytes.length,
                    },
                  ]
                : [],
            };
          case "PutObjectCommand":
            writes++;
            bytes = await buffer(input.Body);
            return {};
          case "GetObjectCommand":
            if (failure === "offline")
              throw new Error("test download interrupted");
            return {
              Body: Readable.from(
                failure === "short" ? bytes.subarray(0, 15) : bytes,
              ),
              ContentLength: bytes.length,
            };
          default:
            throw Error("unexpected request");
        }
      },
    },
  };
  const day = "2026-12-28";
  await assert.rejects(upload(config, path, day), /interrupted/);
  db.exec("UPDATE players SET id='after'");
  failure = "short";
  await assert.rejects(upload(config, path, day), /Truncated snapshot/);
  failure = "partial";
  await assert.rejects(upload(config, path, day), /inventory/);
  failure = null;
  const receipt = await upload(config, path, day);
  assert.equal(receipt.existing, true);
  assert.equal(writes, 1);
  const copy = await restore(config, day, dir);
  const restored = new DatabaseSync(copy, { readOnly: true });
  t.after(() => restored.close());
  const read = (database) =>
    database.prepare("SELECT id FROM players").get().id;
  assert.equal(read(restored), "before");
  assert.equal(read(db), "after");
  await assert.rejects(restore(config, day, dir), { code: "EEXIST" });
  assert.equal(read(restored), "before");
});
