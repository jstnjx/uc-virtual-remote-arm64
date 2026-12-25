// `media_position_updated_at` of media players (Core-API
// doc/entities/entity_media_player.md "Media position"): drivers may send it
// on their own clock, the Core reports it on the Remote's clock and always
// together with `media_position`.
import net from "node:net";

const SAMPLES = 20;
// Smaller differences are the age of a position or network latency, not a
// clock difference.
const CLOCK_TOLERANCE_MS = 2000;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})?$/i;

export function parseTimestamp(value) {
  const match = typeof value === "string" ? value.trim().match(DATE_TIME) : null;
  if (!match) return null;
  // A value without a time zone is read as UTC.
  const time = Date.parse(`${value.trim().replace(" ", "T")}${match[2] ? "" : "Z"}`);
  return Number.isFinite(time) ? time : null;
}

// Clock difference of an external driver: every timestamp is as old as its
// arrival or older, so the smallest observed difference is the closest one.
export class DriverClock {
  #samples = [];

  learn(timestamp, arrival) {
    this.#samples.push(arrival - timestamp);
    if (this.#samples.length > SAMPLES) this.#samples.shift();
  }

  get offset() {
    if (!this.#samples.length) return 0;
    const offset = Math.min(...this.#samples);
    return offset > CLOCK_TOLERANCE_MS || offset < 0 ? offset : 0;
  }
}

export function isLocalDriverUrl(url) {
  try {
    const host = new URL(url).hostname.replace(/^\[|\]$/g, "");
    return host === "localhost" || host === "::1" || (net.isIPv4(host) && host.startsWith("127."));
  } catch { return false; }
}

// Attributes of a media player as reported by the Core. `snapshot` is an
// `entity_states` response, which may repeat a position already known.
export function withMediaPosition(previous = {}, incoming = {}, { clock = null, now = Date.now(), snapshot = false, learn = !snapshot } = {}) {
  const hasPosition = Object.hasOwn(incoming, "media_position");
  const hasTimestamp = Object.hasOwn(incoming, "media_position_updated_at");
  if (!hasPosition && !hasTimestamp) return incoming;
  const result = { ...incoming };
  delete result.media_position_updated_at;
  const position = hasPosition ? incoming.media_position : previous.media_position;
  if (position === null || position === undefined) {
    if (hasPosition) result.media_position_updated_at = null;
    return result;
  }
  const raw = hasTimestamp ? incoming.media_position_updated_at : undefined;
  const timestamp = parseTimestamp(raw);
  const unchanged = position === previous.media_position;
  if (timestamp === null) {
    result.media_position_updated_at = snapshot && unchanged && previous.media_position_updated_at
      ? previous.media_position_updated_at
      : new Date(now).toISOString();
    return result;
  }
  if (clock && learn) clock.learn(timestamp, now);
  const updatedAt = new Date(Math.min(timestamp + (clock?.offset || 0), now)).toISOString();
  // A new position with the previous timestamp is a position without one.
  const stale = !snapshot && !unchanged && updatedAt === previous.media_position_updated_at;
  result.media_position_updated_at = stale ? new Date(now).toISOString() : updatedAt;
  return result;
}
