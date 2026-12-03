import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const source = await readFile(new URL("../src/features/admin-dashboard/aggregates.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 } }).outputText;
const timezoneSource = await readFile(new URL("../src/shared/utils/scheduleTimezone.ts", import.meta.url), "utf8");
const timezoneJavascript = ts.transpileModule(timezoneSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2017 } }).outputText;
const timezoneExports = {};
vm.runInNewContext(timezoneJavascript, { exports: timezoneExports, Date, Intl });

function dashboardWith(bookings, totalItems = bookings.length) {
  const exports = {};
  const page = (items, total = items.length) => async () => ({ items, totalItems: total });
  const modules = {
    "@/features/admin-booking/api": { listAdminBookings: page(bookings, totalItems) },
    "@/features/admin-space/api": { listAdminSpaces: page([]) },
    "@/features/admin-user/api": { listAdminUsers: page([]) },
    "@/shared/utils/scheduleTimezone": timezoneExports,
  };
  vm.runInNewContext(javascript, { exports, require: (name) => {
    if (!(name in modules)) throw new Error(`Unexpected dependency: ${name}`);
    return modules[name];
  }, Date });
  return exports.loadAdminDashboardCharts();
}

function localDate(offset) {
  const date = new Date(Date.now() + 7 * 60 * 60 * 1000);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() + offset);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}

test("booking value and 30-day trend use consistent eligible statuses and exclude future dates", async () => {
  const today = localDate(0);
  const bookings = [
    { bookingDate: today, startTime: "12:00", endTime: "13:00", status: "CONFIRMED", totalAmount: 10, providerName: "A" },
    { bookingDate: today, startTime: "12:00", endTime: "13:00", status: "IN_PROGRESS", totalAmount: 21, providerName: "B" },
    { bookingDate: today, startTime: "12:00", endTime: "13:00", status: "COMPLETED", totalAmount: 30, providerName: "B" },
    { bookingDate: today, startTime: "12:00", endTime: "13:00", status: "AWAITING_DEPOSIT", totalAmount: 100, providerName: "A" },
    { bookingDate: today, startTime: "12:00", endTime: "13:00", status: "CANCELLED", totalAmount: 100, providerName: "", spaceName: "Not a provider" },
    { bookingDate: localDate(10), startTime: "12:00", endTime: "13:00", status: "CONFIRMED", totalAmount: 40, providerName: "A" },
  ];
  const result = await dashboardWith(bookings);
  assert.equal(result.totalRevenue, 101);
  assert.equal(result.bookingTrend.length, 30);
  assert.equal(result.bookingTrend[0].date, localDate(-29));
  assert.equal(result.bookingTrend.at(-1).date, today);
  assert.equal(result.bookingTrend.at(-1).bookings, 5);
  assert.equal(result.bookingTrend.at(-1).revenue, 61);
  assert.equal(result.topProviders[0].name, "B");
  assert.equal(result.topProviders[0].revenue, 51);
  assert.equal(result.topProviders.length, 2);
});

test("marks aggregates as partial when the backend has more records than fetched", async () => {
  const result = await dashboardWith([], 1);
  assert.equal(result.partial, true);
});
