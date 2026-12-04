import { randomBytes } from "crypto";

export function slugify(input: string) {
  return (
    input
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\w\s-]/g, "")
      .trim()
      .replace(/[\s_-]+/g, "-")
      .slice(0, 48) || "event"
  );
}

export function shortId(bytes = 3) {
  return randomBytes(bytes).toString("hex");
}

export function token(bytes = 24) {
  return randomBytes(bytes).toString("base64url");
}

export function fmtDateTime(d: Date, tz = "Asia/Kolkata") {
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: tz,
  }).format(d);
}

export function appUrl() {
  return (process.env.APP_URL ?? process.env.RENDER_EXTERNAL_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** Offset (ms) of a time zone from UTC at a given instant. */
function tzOffsetMs(date: Date, tz: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return asUtc - date.getTime();
}

/** Parses a datetime-local value ("2026-12-10T10:00") as wall-clock time in `tz`. */
export function parseLocal(value: string, tz: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  const guess = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
  const first = new Date(guess.getTime() - tzOffsetMs(guess, tz));
  // Second pass handles DST boundaries.
  return new Date(guess.getTime() - tzOffsetMs(first, tz));
}

/** Formats a Date as a datetime-local value in `tz`. */
export function toLocalInput(d: Date, tz: string) {
  const shifted = new Date(d.getTime() + tzOffsetMs(d, tz));
  return shifted.toISOString().slice(0, 16);
}

export const TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Dubai",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "America/Los_Angeles",
  "Australia/Sydney",
  "UTC",
];

/** Short, unambiguous code for links people paste and read (no 0/O, 1/l/I). */
export function shortCode(length = 8) {
  const alphabet = "23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = randomBytes(length);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}
