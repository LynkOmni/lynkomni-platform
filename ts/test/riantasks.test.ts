import { test } from "node:test"; import assert from "node:assert/strict"; import { readFileSync } from "node:fs"; import { fileURLToPath } from "node:url";
import * as R from "../src/riantasks.js";
const V = JSON.parse(readFileSync(fileURLToPath(new URL("../../../contract/vectors/rian-tasks.v1.json", import.meta.url)), "utf8"));
const DO: Record<string, (...a: never[]) => unknown> = { chase_late: R.rtChaseLate, tomorrow_stock: R.rtTomorrowStock, week_summary: R.rtWeekSummary, tomorrow_bookings: R.rtTomorrowBookings, rent_due: R.rtRentDue, price_change: R.rtPriceChange };
test("LynkRian's one-tap tasks work out the same drafts as the reference", () => { for (const [name, rows] of Object.entries(V) as [string, [never[], unknown][]][]) for (const [args, want] of rows) assert.deepEqual(DO[name]!(...args), want, name); });
