// Copies the players' replays from the replay Worker (multiplayer/replays/worker.mjs) to a folder on this PC, then lets
// the Worker delete the copied ones older than its KEEP_DAYS, so the paid storage stops growing (user, 2026-12-29).
// Flagged replays are copied too, but stay on the Worker.
//
//   node tools/replay_archive.mjs copy <folder>            copies what is new since the last copy (resumes if stopped)
//   node tools/replay_archive.mjs delete <folder>          only counts the replays a deletion would remove
//   node tools/replay_archive.mjs delete <folder> --yes    deletes them from the Worker; the copies in <folder> stay
//
// The maintainer's token is read from multiplayer/replays/.admin-token (not in git).
// <folder>/<bucket>/<number>.zst holds the unpacked texts of about 1,000 replays, compressed together: replays share most of
// their duel script, so this takes about a tenth of the space they take one by one. <number>.json lists them in order
// ({sha256, replays:[{id, received, flagged, bytes}]}, bytes = the text's length); readArchived gives them back.
// state.json says how far the bucket's copy and deletion got.
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  constants as zlib,
  gunzipSync,
  zstdCompress,
  zstdDecompress,
} from "node:zlib";
import {
  EXPORT_BUCKETS,
  KEEP_DAYS,
  MAX_DELETE_IDS,
} from "../multiplayer/replays/worker.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DAY_MS = 86400000;
const PARALLEL_BUCKETS = 4;
const ATTEMPTS = 4;
const RETRY_WAIT_MS = 2000;
// A copy starts this long before the previous one began, in case this PC's clock and the Worker's differ. Replays copied
// twice do no harm.
const CLOCK_MARGIN_MS = 600000;
const FRAME_LENGTH_BYTES = 4;
// The window (2^27 bytes) covers a whole file, so every replay can refer to all the ones before it.
const COMPRESSION = {
  params: {
    [zlib.ZSTD_c_compressionLevel]: 9,
    [zlib.ZSTD_c_windowLog]: 27,
    [zlib.ZSTD_c_enableLongDistanceMatching]: 1,
  },
};
const compress = promisify(zstdCompress);
const decompress = promisify(zstdDecompress);

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const readJSON = async (file, fallback) => {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return fallback;
    throw error;
  }
};
// Writes a file so that a stop half-way never leaves a broken one under its real name.
async function writeWhole(file, data) {
  await writeFile(`${file}.part`, data);
  await rename(`${file}.part`, file);
}

// The export frames in a downloaded page: {header, body} each (layout in worker.mjs). Throws when the last one is missing.
export function readFrames(page) {
  const frames = [];
  for (let at = 0; at < page.length;) {
    const start = at + FRAME_LENGTH_BYTES,
      end = start + page.readUInt32BE(at),
      header = JSON.parse(page.toString("utf8", start, end));
    at = end + (header.bytes || 0);
    if (at > page.length) throw Error("The page is cut off.");
    frames.push({ header, body: page.subarray(end, at) });
  }
  if (!frames.at(-1)?.header.end) throw Error("The page is cut off.");
  return frames;
}
// Replays flagged before the Worker marked them carry the player's report only inside the file.
const isFlagged = (header, text) =>
  !!header.flagged || !!JSON.parse(text.toString("utf8")).behaviourReport;
// Checks a page (a replay's id is the hash of its bytes) and returns its list of replays, their unpacked
// texts joined together, and the next page's cursor.
export function indexPage(page) {
  const frames = readFrames(page),
    { count, cursor } = frames.pop().header;
  if (count !== frames.length) throw Error("The page misses replays.");
  // Just after a deploy an old Worker version may still answer; it ignores the bucket and sends no cursor, which must not
  // pass for "the bucket is done" (that is null).
  if (cursor === undefined) throw Error("The Worker is not up to date yet.");
  const texts = [];
  const replays = frames.map(({ header, body }) => {
    const { id, received } = header;
    if (sha256(body) !== id) throw Error(`Replay ${id} is damaged.`);
    const text = gunzipSync(body);
    texts.push(text);
    const flagged = isFlagged(header, text);
    return { id, received, flagged, bytes: text.length };
  });
  return { cursor, replays, texts: Buffer.concat(texts) };
}

// The Worker's maintainer routes. fetchImpl can be replaced for tests.
export function replayServer({ url, token, fetchImpl = fetch }) {
  // Repeats a request that failed on the way or on the server; a refusal (4xx) is final.
  async function ask(route, options, read) {
    for (let attempt = 1; ; attempt++) {
      try {
        const response = await fetchImpl(url + route, {
          ...options,
          headers: { Authorization: "Bearer " + token },
        });
        if (response.ok) return await read(response);
        const refused = response.status < 500;
        throw Object.assign(
          Error(`${response.status} ${await response.text()}`),
          { refused },
        );
      } catch (error) {
        if (error.refused || attempt === ATTEMPTS) throw error;
        await new Promise((done) => setTimeout(done, RETRY_WAIT_MS * attempt));
      }
    }
  }
  return {
    page: (bucket, after, cursor) =>
      ask(
        `/v1/replays/export?bucket=${bucket}&after=${after}&cursor=${cursor || ""}`,
        {},
        async (response) =>
          indexPage(Buffer.from(await response.arrayBuffer())),
      ),
    remove: (bucket, ids) =>
      ask(
        `/v1/replays/delete?bucket=${bucket}`,
        { method: "POST", body: JSON.stringify({ ids }) },
        (response) => response.json(),
      ),
  };
}

const stateFile = (folder) => path.join(folder, "state.json");
// after: copied up to this time. files: pages written. run: the copy being made ({started, cursor}), or null.
// deletedBefore: every unflagged replay received before this was deleted from the Worker.
const readState = (folder) =>
  readJSON(stateFile(folder), {
    after: 0,
    files: 0,
    run: null,
    deletedBefore: 0,
  });
const writeState = (folder, state) =>
  writeWhole(stateFile(folder), JSON.stringify(state));

// Copies one bucket's new replays; returns how many were copied.
export async function copyBucket(server, root, bucket, now = Date.now) {
  const folder = path.join(root, bucket);
  await mkdir(folder, { recursive: true });
  const state = await readState(folder);
  state.run ??= { started: now(), cursor: null };
  let copied = 0;
  do {
    const { cursor, replays, texts } = await server.page(
      bucket,
      state.after,
      state.run.cursor,
    );
    if (replays.length) {
      const file = path.join(folder, String(++state.files).padStart(5, "0"));
      await writeWhole(`${file}.zst`, await compress(texts, COMPRESSION));
      // Only what can be read back from the disk counts as copied.
      const packed = await readFile(`${file}.zst`),
        hash = sha256(packed);
      if (!texts.equals(await decompress(packed)))
        throw Error(`${file} was not written whole.`);
      await writeWhole(
        `${file}.json`,
        JSON.stringify({ sha256: hash, replays }),
      );
      copied += replays.length;
    }
    state.run.cursor = cursor;
    await writeState(folder, state);
  } while (state.run.cursor);
  state.after = Math.max(0, state.run.started - CLOCK_MARGIN_MS);
  state.run = null;
  await writeState(folder, state);
  return copied;
}

// The replays of one archive file (its path without the extension): [{id, received, flagged, text}].
export async function readArchived(file) {
  const { replays } = await readJSON(`${file}.json`),
    texts = await decompress(await readFile(`${file}.zst`));
  let at = 0;
  return replays.map(({ bytes, ...replay }) => {
    const text = texts.toString("utf8", at, at + bytes);
    at += bytes;
    return { ...replay, text };
  });
}

// Deletes one bucket's copied replays older than KEEP_DAYS from the Worker (confirmed), or only counts them. Each copy is
// checked against its list first, so a damaged file deletes nothing.
export async function deleteBucket(
  server,
  root,
  bucket,
  { confirmed = false, now = Date.now } = {},
) {
  const folder = path.join(root, bucket),
    state = await readState(folder),
    before = now() - KEEP_DAYS * DAY_MS,
    lists = (await readdir(folder)).filter((name) => /^\d+\.json$/.test(name)),
    ids = new Set();
  for (const name of lists) {
    const list = await readJSON(path.join(folder, name)),
      old = list.replays.filter(
        ({ received, flagged }) =>
          !flagged && received >= state.deletedBefore && received < before,
      );
    if (!old.length) continue;
    const file = path.join(folder, name.replace(".json", ".zst"));
    if (sha256(await readFile(file)) !== list.sha256)
      throw Error(`${file} is damaged; nothing was deleted from its bucket.`);
    for (const { id } of old) ids.add(id);
  }
  if (!confirmed) return ids.size;
  let deleted = 0;
  const all = [...ids];
  for (let at = 0; at < all.length; at += MAX_DELETE_IDS)
    deleted += (await server.remove(bucket, all.slice(at, at + MAX_DELETE_IDS)))
      .deleted;
  // Replays not copied yet were received after state.after, so they are never skipped by this mark.
  state.deletedBefore = Math.min(before, state.after);
  await writeState(folder, state);
  return deleted;
}

// Runs work(bucket) for all buckets, a few at a time, and returns the sum; one bucket's failure does not stop the others.
async function everyBucket(work) {
  let next = 0,
    total = 0,
    failed = 0;
  const runner = async () => {
    while (next < EXPORT_BUCKETS) {
      const bucket = (next++).toString(16).padStart(2, "0");
      try {
        // Two steps: "total += await" would lose what the other runners added meanwhile.
        const done = await work(bucket);
        total += done;
      } catch (error) {
        failed++;
        console.error(`Bucket ${bucket}: ${error.message}`);
      }
      if (next % 16 === 0) console.log(`${next}/${EXPORT_BUCKETS}: ${total}`);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_BUCKETS }, runner));
  if (failed) {
    console.error(`${failed} buckets failed. Run the same command again.`);
    process.exitCode = 1;
  }
  return total;
}

async function main([action, folder, flag]) {
  if (!["copy", "delete"].includes(action) || !folder)
    throw Error("Use: replay_archive.mjs copy|delete <folder> [--yes]");
  const config = await readJSON(
      path.join(ROOT, "android/web/public/multiplayer-config.json"),
    ),
    token = await readFile(
      path.join(ROOT, "multiplayer/replays/.admin-token"),
      "utf8",
    ),
    server = replayServer({ url: config.replaysUrl, token: token.trim() });
  if (action === "copy") {
    const copied = await everyBucket((b) => copyBucket(server, folder, b));
    console.log(`Copied ${copied} replays to ${folder}`);
    return;
  }
  const confirmed = flag === "--yes",
    count = await everyBucket((b) =>
      deleteBucket(server, folder, b, { confirmed }),
    );
  console.log(
    confirmed
      ? `Deleted ${count} replays older than ${KEEP_DAYS} days from the Worker.`
      : `${count} copied replays are older than ${KEEP_DAYS} days. Add --yes to delete them from the Worker.`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  await main(process.argv.slice(2));
