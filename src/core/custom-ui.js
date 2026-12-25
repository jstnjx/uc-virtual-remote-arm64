// Custom UI archives with a declared runtime (`release.json`:
// `requirements.runtime`, REST Core-API 0.61).
import zlib from "node:zlib";
import { apiError } from "./api-errors.js";

const MAX_UNPACKED = 512 * 1024 * 1024;

// `release.json` in the root of a tar.gz archive, or null if the archive can't
// be read or has none.
export function readReleaseMetadata(buffer) {
  let tar;
  try { tar = zlib.gunzipSync(buffer, { maxOutputLength: MAX_UNPACKED }); } catch { return null; }
  for (let offset = 0; offset + 512 <= tar.length;) {
    const header = tar.subarray(offset, offset + 512);
    const name = header.toString("utf8", 0, 100).split("\0")[0].replace(/^\.\//, "");
    if (!name) return null;
    const size = Number.parseInt(header.toString("latin1", 124, 136).replace(/[\0 ]+$/, "").trim(), 8) || 0;
    if (name === "release.json") {
      try { return JSON.parse(tar.toString("utf8", offset + 512, offset + 512 + size)); }
      catch { throw apiError("release.json can't be read"); }
    }
    offset += 512 + Math.ceil(size / 512) * 512;
  }
  return null;
}

export function requireSupportedUiRuntime(buffer) {
  const runtime = readReleaseMetadata(buffer)?.requirements?.runtime;
  if (runtime === undefined || runtime === null) return;
  throw apiError(`built for the UI runtime ${runtime.name || "unknown"} ${runtime.version || ""}`.trim() + ", this Virtual Remote has no UI runtime", {
    status: 409, code: "RUNTIME_NOT_SUPPORTED"
  });
}
