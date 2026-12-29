/** The Lines and timetables page (section 13): what a person types becomes a timetable, a second person publishes it, and a file comes in. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { TimetableView } from "../src/timetableview.js";
import { tfFiles } from "../src/linefeed.js";
import { zip } from "../src/outputs.js";

test("typed stops, lines and departures are published by somebody else and show at the stop", async () => {
  let who = "grace", note = ""; const now = Date.parse("2026-12-29T08:00:00Z") / 1000;
  const v = new TimetableView({ t: (k, x) => (x ? `${k} ${JSON.stringify(x)}` : k), who: () => who, boss: () => who !== "dee", people: () => [{ id: "grace", role: "owner" }, { id: "eric", role: "manager" }, { id: "dee", role: "driver" }], now: () => now, zone: () => "Africa/Douala", company: () => "City", handle: () => (who === "eric" ? "" : "citylines"), lang: () => "en", top: () => "", said: (r) => { note = r.ok ? "ok" : r.why!; return r.ok; }, tell: (_ok, x) => { note = x; } });
  v.draw("dv_lines"); const put = (g: string, r: number, x: Record<string, string>): void => { for (const [k, y] of Object.entries(x)) v.input(`grid:${g}:${r}:${k}`, y); };
  put("ls", 0, { name: "Harbour", lat: "4.05", lon: "9.7" }); put("ls", 1, { name: "Hill", lat: "4,07", lon: "9.71", free: "yes" }); v.act(["stops"]);
  assert.deepEqual(v.book.stops.map((s) => [s.id, s.place, s.step_free]), [["S1", [4_050_000, 9_700_000], null], ["S2", [4_070_000, 9_710_000], true]]);
  v.draw("dv_lines"); put("ls", 0, { name: "harbour", lat: "4", lon: "9" }); v.act(["stops"]); assert.equal(v.book.stops.length, 2);         // the same stop is not added twice
  put("ll", 0, { short: "4", name: "Harbour to Hill" }); v.act(["lines"]); for (const [k, x] of Object.entries({ rcalls: "Harbour 0, Hill 12", rfirst: "06:00", rlast: "22:00", revery: "30" })) v.input(`f:${k}`, x);
  v.act(["runs"]); assert.equal(v.book.runs.length, 33); v.act(["send"]); assert.equal(v.L.versions.length, 0); assert.equal(note, "dv_l_fix");       // the web address of the company is missing
  v.input("f:aurl", "https://lines.example.com"); v.act(["send"]); v.act(["publish", "1"]); assert.equal(note, "so_why_own"); who = "eric"; v.act(["publish", "1"]); assert.equal(note, "sd_ok_published"); assert.match(v.draw("dv_lines"), /dv_l_at_none/);
  who = "grace"; assert.match(v.draw("dv_lines"), /shop\.lynkomni\.com\/citylines\/timetable\/live/);
  who = "dee"; assert.match(v.draw("dv_lines"), /4 → Hill/); v.act(["stops"]); assert.equal(note, "not_allowed"); assert.match(v.draw("dv_lines"), /09:00/); assert.doesNotMatch(v.draw("dv_lines"), /08:30/);      // Douala is an hour ahead: 09:00 is the next one there
  who = "grace"; await v.file(zip(tfFiles({ ...v.book, lines: [{ id: "L9", short: "9", name: "9", kind: "tram" }], runs: v.book.runs.map((r) => ({ ...r, line: "L9" })), agency: { name: "A", url: "https://a.example", tz: "Africa/Douala", lang: "en" } }, "1")));
  assert.equal(v.book.lines[0]!.kind, "tram"); assert.equal(v.book.runs.length, 33); await v.file(new Uint8Array(40)); assert.equal(note, "dv_l_not_feed"); assert.equal(v.book.runs.length, 33);
});
