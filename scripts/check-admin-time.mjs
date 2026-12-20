import assert from "node:assert/strict";
import {
  getStoreDayRange,
  getStoreWeekRange,
  parseStoreWallDateTime,
} from "../src/lib/time/index.js";

const zone = "America/New_York";

assert.equal(
  parseStoreWallDateTime("2026-03-08T02:30", zone),
  null,
  "A civil time skipped by the spring DST transition must be rejected.",
);
assert.equal(
  parseStoreWallDateTime("2026-03-08T03:30", zone)?.toISOString(),
  "2026-03-08T07:30:00.000Z",
  "A valid time after the spring DST transition must map to the correct UTC instant.",
);
assert.equal(
  parseStoreWallDateTime("2026-02-31T12:00", zone),
  null,
  "An impossible calendar date must be rejected.",
);
assert.equal(
  parseStoreWallDateTime("2026-11-01T01:30", zone)?.toISOString(),
  "2026-11-01T05:30:00.000Z",
  "An ambiguous fall-back time must resolve to its first occurrence deterministically.",
);

const springDay = getStoreDayRange("2026-03-08", zone);
assert.ok(springDay);
assert.equal(
  (Date.parse(springDay.endUtc) - Date.parse(springDay.startUtc)) / 3_600_000,
  23,
);
const fallDay = getStoreDayRange("2026-11-01", zone);
assert.ok(fallDay);
assert.equal(
  (Date.parse(fallDay.endUtc) - Date.parse(fallDay.startUtc)) / 3_600_000,
  25,
);
const springWeek = getStoreWeekRange("2026-03-08", zone, 1);
assert.ok(springWeek);
assert.equal(
  (Date.parse(springWeek.endUtc) - Date.parse(springWeek.startUtc)) / 3_600_000,
  167,
);

console.log("RouAdmin store timezone/DST regression checks passed.");
