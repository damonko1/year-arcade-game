import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm, stat, open, appendFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, isAbsolute } from "node:path";
import { pipeline } from "node:stream/promises";
import { createGzip, createGunzip } from "node:zlib";
import { snapshot, verifySnapshot } from "./snapshot.js";

export function settings(env = process.env) {
  const {
    R2_ACCOUNT_ID: account,
    R2_BUCKET: bucket,
    R2_ACCESS_KEY_ID: accessKeyId,
    R2_SECRET_ACCESS_KEY: secretAccessKey,
    BACKUP_ENCRYPTION_KEY: secret,
  } = env;
  if (
    !/^[a-f0-9]{32}$/.test(account || "") ||
    !bucket ||
    !accessKeyId ||
    !secretAccessKey ||
    !secret ||
    secret.length < 32
  )
    throw Error("Incomplete R2 configuration");
  const client = new S3Client({
    region: "auto",
    endpoint: "https://" + account + ".r2.cloudflarestorage.com",
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    maxAttempts: 3,
  });
  return { bucket, client, secret };
}
const keyFor = (day) => {
  if (!/^\d{4}-\d\d-\d\d$/.test(day)) throw Error("Expected YYYY-MM-DD");
  return "daily/" + day + ".sqlite.gz.enc";
};
const keyBytes = (secret) => createHash("sha256").update(secret).digest();
const output = (path) => createWriteStream(path, { mode: 0o600, flags: "wx" });
async function temporary(work) {
  const dir = await mkdtemp(join(tmpdir(), "recall-"));
  try {
    return await work(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// Binary layout: 12-byte random nonce, compressed ciphertext, 16-byte GCM tag.
// Authenticate the key name so that a different day's file cannot be substituted.
async function encrypt(source, file, secret, key) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(secret), iv);
  cipher.setAAD(Buffer.from(key));
  const dest = output(file);
  dest.write(iv);
  await pipeline(
    createReadStream(source),
    createGzip({ level: 3 }),
    cipher,
    dest,
  );
  await appendFile(file, cipher.getAuthTag());
}

export async function restore(config, day, dir) {
  const { bucket, client, secret } = config;
  const Key = keyFor(day);
  const copy = join(dir, "recall.sqlite");
  const archive = join(dir, "download.enc");
  const res = await client.send(new GetObjectCommand({ Bucket: bucket, Key }));
  await pipeline(res.Body, output(archive));
  const size = (await stat(archive)).size;
  if (size < 29 || size !== res.ContentLength)
    throw Error("Truncated snapshot");
  const handle = await open(archive);
  const iv = Buffer.alloc(12),
    tag = Buffer.alloc(16);
  try {
    await handle.read(iv, 0, 12, 0);
    await handle.read(tag, 0, 16, size - 16);
  } finally {
    await handle.close();
  }
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(secret), iv);
  decipher.setAAD(Buffer.from(Key));
  decipher.setAuthTag(tag);
  const compressed = join(dir, "verified.gz");
  await pipeline(
    createReadStream(archive, { start: 12, end: size - 17 }),
    decipher,
    output(compressed),
  );
  await unlink(archive);
  await pipeline(createReadStream(compressed), createGunzip(), output(copy));
  await unlink(compressed);
  verifySnapshot(copy);
  return copy;
}

export async function upload(config, source, day) {
  const { bucket: Bucket, client, secret } = config;
  if (!isAbsolute(source)) throw Error("Require an absolute SQLite path");
  const Key = keyFor(day);
  const inventory = await client.send(new ListObjectsV2Command({ Bucket }));
  if (inventory.IsTruncated) throw Error("Unexpected bucket inventory");
  const items = inventory.Contents || [];
  const used = items.reduce((n, item) => n + item.Size, 0);
  const existing = items.find((item) => item.Key === Key);
  return temporary(async (dir) => {
    let bytes = existing?.Size;
    if (!existing) {
      const copy = join(dir, "source.sqlite");
      const file = join(dir, "upload.enc");
      await snapshot(source, copy);
      await encrypt(copy, file, secret, Key);
      await unlink(copy);
      bytes = (await stat(file)).size;
      // Leave space for expiry delays. This is a per-bucket guard, not an account cap.
      if (!Number.isSafeInteger(used) || used + bytes > 8_000_000_000)
        throw Error("Backup bucket safety limit");
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key,
          ContentLength: bytes,
          Body: createReadStream(file),
          ContentType: "application/octet-stream",
          IfNoneMatch: "*",
        }),
      );
      await unlink(file);
    }
    // Never declare success until an actual download authenticates and opens.
    await restore(config, day, dir);
    return {
      day,
      bytes,
      bucketBytes: used + (existing ? 0 : bytes),
      existing: !!existing,
    };
  });
}
