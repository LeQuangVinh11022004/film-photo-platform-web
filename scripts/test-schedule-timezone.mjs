import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/shared/utils/scheduleTimezone.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 },
}).outputText;
const exports = {};
vm.runInNewContext(javascript, { exports, Date, Intl });

test("converts Vietnam schedule slots to and from UTC independent of the host timezone", () => {
  assert.deepEqual(
    JSON.parse(JSON.stringify(exports.localSlotToUtc("2026-12-03", "02:00", "03:15"))),
    { date: "2026-12-02", startTime: "19:00", endTime: "20:15" },
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(exports.utcSlotToLocal("2026-12-02", "19:00", "20:15"))),
    { date: "2026-12-03", startTime: "02:00", endTime: "03:15" },
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(exports.utcIsoToLocalParts("2026-12-02T19:00:00Z"))),
    { date: "2026-12-03", time: "02:00", timeWithSeconds: "02:00:00" },
  );
});

test("uses Vietnam calendar dates for current date and query-range expansion", () => {
  assert.equal(exports.getVietnamDateString(new Date("2026-12-02T18:00:00Z")), "2026-12-03");
  assert.deepEqual(
    JSON.parse(JSON.stringify(exports.expandLocalDateRangeToUtcQuery("2026-12-03", "2026-12-03"))),
    { fromDate: "2026-12-02", toDate: "2026-12-03" },
  );
});

test("converts maintenance date-time inputs to UTC and back", () => {
  const utc = exports.vietnamDateTimeInputToUtcIso("2026-12-03T02:00");
  assert.equal(utc, "2026-12-02T19:00:00.000Z");
  assert.equal(exports.utcIsoToVietnamDateTimeInput(utc), "2026-12-03T02:00");
  assert.equal(
    exports.formatVietnamDateTime(utc, "en-GB", { hour: "2-digit", minute: "2-digit" }),
    "02:00",
  );
  assert.equal(
    exports.formatVietnamDateOnly("2026-12-03", "en-GB", { day: "2-digit", month: "2-digit", year: "numeric" }),
    "03/12/2026",
  );
});

test("keeps local schedule ranges crossing UTC midnight invalid", () => {
  assert.throws(() => exports.localSlotToUtc("2026-12-03", "06:00", "08:00"), /crosses UTC midnight/);
});
