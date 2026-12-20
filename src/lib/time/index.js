/**
 * @typedef {Date|string|number|null|undefined} InstantInput
 * @typedef {{ timeZone: string, source: "store"|"fallback"|"invalid-fallback", valid: boolean }} ResolvedTimeZone
 */

import { format as tempoFormat, tzDate } from "@formkit/tempo";

export const DEFAULT_STORE_TIME_ZONE = "America/Havana";

export function isValidTimeZone(timeZone) {
  if (typeof timeZone !== "string" || !timeZone.trim()) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date(0));
    return true;
  } catch {
    return false;
  }
}

export function resolveStoreTimeZone(timeZone, fallback = DEFAULT_STORE_TIME_ZONE) {
  if (isValidTimeZone(timeZone)) {
    return { timeZone: String(timeZone).trim(), source: "store", valid: true };
  }
  return {
    timeZone: isValidTimeZone(fallback) ? fallback : "UTC",
    source: "fallback",
    valid: false,
  };
}

export function nowUTC() {
  return new Date();
}

export function toUTC(value) {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : new Date(value.getTime());
  }
  if (typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof value === "string") {
    const s = value.trim();
    if (!s) return null;
    // Date-only is ambiguous (JS parses as UTC). Force callers to be explicit.
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function compareInstants(a, b) {
  const da = toUTC(a);
  const db = toUTC(b);
  if (!da || !db) return null;
  const ta = da.getTime();
  const tb = db.getTime();
  if (ta === tb) return 0;
  return ta < tb ? -1 : 1;
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

export function getStoreDateKey(value, timeZone = DEFAULT_STORE_TIME_ZONE) {
  const d = toUTC(value);
  if (!d) return null;
  const tz = resolveStoreTimeZone(timeZone).timeZone;
  return tempoFormat({
    date: d,
    format: "YYYY-MM-DD",
    tz,
    locale: "en-US",
  });
}

export function getStoreParts(value, timeZone = DEFAULT_STORE_TIME_ZONE) {
  const d = toUTC(value);
  if (!d) return null;
  const tz = resolveStoreTimeZone(timeZone).timeZone;
  // Tempo format tokens give store-local parts.
  const iso = tempoFormat({ date: d, format: "YYYY-MM-DDTHH:mm:ss", tz, locale: "en-US" });
  const [datePart, timePart] = iso.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute, second] = timePart.split(":").map(Number);
  const weekdayShort = tempoFormat({ date: d, format: "ddd", tz, locale: "en-US" });
  const weekdayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    weekday: weekdayMap[weekdayShort] ?? new Date(tempoFormat({ date: d, format: "YYYY-MM-DD", tz, locale: "en-US" }) + "T00:00:00Z").getUTCDay(),
    dateKey: datePart,
    timeKey: `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
    timeZone: tz,
  };
}

export function formatStoreDate(value, timeZone = DEFAULT_STORE_TIME_ZONE, opts = {}) {
  const d = toUTC(value);
  if (!d) return opts.fallback ?? "—";
  const tz = resolveStoreTimeZone(timeZone).timeZone;
  const locale = opts.locale ?? "es-CU";
  const format = opts.format ?? "medium";
  return tempoFormat({ date: d, format, tz, locale });
}

export function formatStoreDateTime(value, timeZone = DEFAULT_STORE_TIME_ZONE, opts = {}) {
  return formatStoreDate(value, timeZone, {
    locale: opts.locale ?? "es-CU",
    format: opts.format ?? { date: "medium", time: "short" },
    fallback: opts.fallback ?? "—",
  });
}

export function formatStoreTime(value, timeZone = DEFAULT_STORE_TIME_ZONE, opts = {}) {
  return formatStoreDate(value, timeZone, {
    locale: opts.locale ?? "es-CU",
    format: opts.format ?? { time: "short" },
    fallback: opts.fallback ?? "—",
  });
}

/**
 * Interpreta una fecha civil YYYY-MM-DD como día de la tienda y devuelve
 * inicio/fin (instantes UTC) de ese día comercial en la TZ dada.
 */
function shiftStoreDateKey(dateKey, days) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return [
    shifted.getUTCFullYear(),
    String(shifted.getUTCMonth() + 1).padStart(2, "0"),
    String(shifted.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

export function getStoreDayRange(anchor, timeZone = DEFAULT_STORE_TIME_ZONE) {
  const tz = resolveStoreTimeZone(timeZone).timeZone;
  let dateKey;
  if (typeof anchor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(anchor.trim())) {
    dateKey = anchor.trim();
    if (shiftStoreDateKey(dateKey, 0) !== dateKey) return null;
  } else {
    dateKey = getStoreDateKey(anchor, tz);
  }
  if (!dateKey) return null;
  const start = tzDate(`${dateKey}T00:00:00`, tz);
  const nextDayKey = shiftStoreDateKey(dateKey, 1);
  const nextStart = tzDate(`${nextDayKey}T00:00:00`, tz);
  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(nextStart.getTime()) ||
    nextStart.getTime() <= start.getTime()
  ) return null;
  return {
    startUtc: start.toISOString(),
    endUtc: nextStart.toISOString(),
    start,
    end: nextStart,
    dateKey,
    timeZone: tz,
  };
}

export function getStoreWeekRange(anchor, timeZone = DEFAULT_STORE_TIME_ZONE, weekStartsOn = 1) {
  const tz = resolveStoreTimeZone(timeZone).timeZone;
  const d = typeof anchor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(anchor.trim())
    ? tzDate(`${anchor.trim()}T12:00:00`, tz)
    : toUTC(anchor);
  if (!d) return null;
  const parts = getStoreParts(d, tz);
  if (!parts) return null;
  const diff = (parts.weekday - weekStartsOn + 7) % 7;
  const startDateKey = shiftStoreDateKey(parts.dateKey, -diff);
  const start = getStoreDayRange(startDateKey, tz);
  if (!start) return null;
  const endDateKey = shiftStoreDateKey(start.dateKey, 6);
  const endDay = getStoreDayRange(endDateKey, tz);
  if (!endDay) return null;
  return {
    startUtc: start.startUtc,
    endUtc: endDay.endUtc,
    start: start.start,
    end: endDay.end,
    startDateKey: start.dateKey,
    endDateKey: endDay.dateKey,
    timeZone: tz,
  };
}

/**
 * Interpreta un datetime-local (wall clock) como hora de la tienda y devuelve
 * el instante UTC correspondiente. NO usa getTimezoneOffset() del navegador.
 */
export function parseStoreWallDateTime(value, timeZone = DEFAULT_STORE_TIME_ZONE) {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value.trim());
  if (!match) return null;

  const [, yearText, monthText, dayText, hourText, minuteText, secondText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText ?? "0");
  if (
    month < 1 || month > 12 || day < 1 || day > 31 ||
    hour > 23 || minute > 59 || second > 59
  ) return null;

  const tz = resolveStoreTimeZone(timeZone).timeZone;
  const targetUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const readWallParts = (instantMs) => {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(instantMs))
        .filter((part) => part.type !== "literal")
        .map((part) => [part.type, Number(part.value)]),
    );
    return {
      year: parts.year,
      month: parts.month,
      day: parts.day,
      hour: parts.hour,
      minute: parts.minute,
      second: parts.second,
    };
  };

  // Discover offsets on both sides of a nearby DST transition.
  const offsets = new Set();
  for (let hours = -36; hours <= 36; hours += 6) {
    const sampleMs = targetUtcMs + hours * 60 * 60 * 1000;
    const local = readWallParts(sampleMs);
    const localAsUtcMs = Date.UTC(
      local.year, local.month - 1, local.day,
      local.hour, local.minute, local.second,
    );
    offsets.add(localAsUtcMs - sampleMs);
  }

  const candidates = [...offsets]
    .map((offsetMs) => new Date(targetUtcMs - offsetMs))
    .filter((candidate) => {
      const actual = readWallParts(candidate.getTime());
      return (
        actual.year === year &&
        actual.month === month &&
        actual.day === day &&
        actual.hour === hour &&
        actual.minute === minute &&
        actual.second === second
      );
    })
    .sort((a, b) => a.getTime() - b.getTime());

  // DST gaps have no matching instant; repeated fall-back hours choose first.
  return candidates[0] ?? null;
}

export function validateDateTime(value, kind = "instant") {
  if (kind === "instant") {
    const d = toUTC(value);
    return d ? { ok: true, value: d } : { ok: false, error: "INVALID_INSTANT" };
  }
  if (kind === "date-only") {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
      return { ok: false, error: "INVALID_DATE_ONLY" };
    }
    return { ok: true, value: value.trim() };
  }
  if (kind === "time-only") {
    if (typeof value !== "string" || !/^\d{2}:\d{2}(?::\d{2})?$/.test(value.trim())) {
      return { ok: false, error: "INVALID_TIME_ONLY" };
    }
    return { ok: true, value: value.trim() };
  }
  if (kind === "store-wall") {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value.trim())) {
      return { ok: false, error: "INVALID_STORE_WALL_DATETIME" };
    }
    return { ok: true, value: value.trim() };
  }
  return { ok: false, error: "UNKNOWN_KIND" };
}

function toSecondsFromTime(value) {
  if (!value) return null;
  const parts = String(value).split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return null;
  const [h = 0, m = 0, s = 0] = parts;
  if (h < 0 || h > 23 || m < 0 || m > 59 || s < 0 || s > 59) return null;
  return h * 3600 + m * 60 + s;
}

function normalizeTurns(scheduleEntry) {
  // Supports RouMenu shape: { turnos:[{apertura,cierre,open,es_24h,cruza_medianoche}] }
  // and admin row shape normalized before call.
  const turnos = Array.isArray(scheduleEntry?.turnos) ? scheduleEntry.turnos : [];
  return turnos
    .filter((t) => t && (t.open === true || t.es_24h === true))
    .map((t) => ({
      open: t.open !== false,
      es_24h: Boolean(t.es_24h) || (t.apertura === "00:00:00" && t.cierre === "23:59:59"),
      apertura: t.apertura ?? "00:00:00",
      cierre: t.cierre ?? "23:59:59",
      cruza_medianoche: Boolean(t.cruza_medianoche),
    }));
}

function getDaySchedule(schedule, weekday, dayName) {
  if (!Array.isArray(schedule)) return null;
  return schedule.find((s) => Number(s?.dia) === weekday || (dayName && String(s?.nombre ?? "").toLowerCase() === dayName)) ?? null;
}

const DAY_NAMES_ES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function buildIntervalsForDay(dateKey, scheduleEntry, tz) {
  const intervals = [];
  const turns = normalizeTurns(scheduleEntry);
  for (const turn of turns) {
    if (!turn.open) continue;
    const start = tzDate(`${dateKey}T${String(turn.apertura).slice(0, 8).padEnd(8, ":00".slice(String(turn.apertura).slice(0,8).length))}`, tz);
    // simpler: build from hh:mm:ss
    const openStr = String(turn.apertura).length === 5 ? `${turn.apertura}:00` : String(turn.apertura).slice(0, 8);
    const closeStr = String(turn.cierre).length === 5 ? `${turn.cierre}:00` : String(turn.cierre).slice(0, 8);
    const startAt = tzDate(`${dateKey}T${openStr}`, tz);
    let endAt = tzDate(`${dateKey}T${closeStr}`, tz);
    if (turn.es_24h) {
      const next = getStoreDayRange(dateKey, tz);
      endAt = next.end;
      intervals.push({ start: startAt, end: endAt, es_24h: true, turn });
      continue;
    }
    const openSec = toSecondsFromTime(openStr);
    const closeSec = toSecondsFromTime(closeStr);
    if (openSec == null || closeSec == null || openSec === closeSec) continue;
    if (turn.cruza_medianoche || closeSec < openSec) {
      // Fin en el día calendario siguiente de la tienda (DST-safe).
      const nextRange = getStoreDayRange(dateKey, tz);
      const nextDateKey = getStoreDateKey(new Date(nextRange.end.getTime() + 60 * 60 * 1000), tz);
      endAt = tzDate(`${nextDateKey}T${closeStr}`, tz);
    }
    if (endAt > startAt) intervals.push({ start: startAt, end: endAt, es_24h: false, turn });
  }
  return intervals.sort((a, b) => a.start - b.start);
}

function collectIntervals(schedule, anchorDateKey, tz, dayOffsets) {
  const intervals = [];
  const base = tzDate(`${anchorDateKey}T12:00:00`, tz);
  for (const offsetDays of dayOffsets) {
    const d = new Date(base.getTime() + offsetDays * 86400000);
    const dateKey = getStoreDateKey(d, tz);
    const parts = getStoreParts(d, tz);
    const entry = getDaySchedule(schedule, parts.weekday, DAY_NAMES_ES[parts.weekday]);
    if (!entry) continue;
    intervals.push(...buildIntervalsForDay(dateKey, entry, tz));
  }
  return intervals.sort((a, b) => a.start - b.start);
}

/**
 * Estado de horario en la TZ de la tienda.
 * schedule: array de días (forma RouMenu o adaptada).
 */
export function getScheduleState(schedule, at = nowUTC(), timeZone = DEFAULT_STORE_TIME_ZONE) {
  const tz = resolveStoreTimeZone(timeZone).timeZone;
  const atDate = toUTC(at) ?? nowUTC();
  const parts = getStoreParts(atDate, tz);
  if (!parts || !Array.isArray(schedule) || schedule.length === 0) {
    return { isOpen: false, is24h: false, nowUtc: atDate.toISOString(), timeZone: tz, reason: "NO_SCHEDULE" };
  }

  const intervals = collectIntervals(schedule, parts.dateKey, tz, [-1, 0, 1, 2, 3, 4, 5, 6, 7]);
  const active = intervals.filter(({ start, end }) => atDate >= start && atDate < end);
  if (active.length > 0) {
    const latestClose = active.reduce((max, it) => (it.end > max ? it.end : max), active[0].end);
    const is24h = active.some((it) => it.es_24h || it.end.getTime() - it.start.getTime() >= 24 * 60 * 60 * 1000);
    return {
      isOpen: true,
      is24h,
      nowUtc: atDate.toISOString(),
      timeZone: tz,
      storeDateKey: parts.dateKey,
      closesAtUtc: is24h ? null : latestClose.toISOString(),
      minutesToClose: is24h ? null : Math.ceil((latestClose.getTime() - atDate.getTime()) / 60000),
      currentTurn: active[0].turn ?? null,
    };
  }

  const next = intervals.find(({ start }) => start > atDate);
  return {
    isOpen: false,
    is24h: false,
    nowUtc: atDate.toISOString(),
    timeZone: tz,
    storeDateKey: parts.dateKey,
    opensAtUtc: next ? next.start.toISOString() : null,
    minutesToOpen: next ? Math.ceil((next.start.getTime() - atDate.getTime()) / 60000) : null,
  };
}

export function isOpenAt(schedule, at = nowUTC(), timeZone = DEFAULT_STORE_TIME_ZONE) {
  return getScheduleState(schedule, at, timeZone).isOpen;
}
