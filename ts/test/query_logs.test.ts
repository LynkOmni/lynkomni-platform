/** Server logs on the device: the same visits in every form give the same totals as in the cloud (tests/test_query_log_forms.py writes the examples). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { QyLogForm, QyLogReader, QyRanges } from "../src/queryrank.js";
import type { QyLogSum } from "../src/queryrank.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/query-logs.v1.json", import.meta.url), "utf8")) as { ranges: Record<string, string[]>; want: QyLogSum; forms: Record<string, string[]> };
test("every form of a server's log gives the same totals", () => {
  assert.ok(Object.keys(V.forms).length >= 18);
  for (const [name, lines] of Object.entries(V.forms)) { const r = new QyLogReader(Object.entries(V.ranges).map(([n, l]) => ({ name: n, ranges: new QyRanges(l) }))); for (const x of lines) r.line(x); assert.deepEqual(r.sum, V.want, name); }
});
test("each visit is read with its day, and strange lines break nothing", () => {
  for (const [name, lines] of Object.entries(V.forms)) { const f = new QyLogForm(), l = lines.map((x) => f.read(x)).filter((x) => x); assert.equal(l.length, 8, name); for (const x of l) assert.equal(x && x.day, "2026-12-28", name); }
  for (const x of ["", " ", "{", "{}", "[", "\"", "\" \"", "#", "#Fields:", "{\"agent\":1,\"path\":2,\"status\":3}", "{\"date\":99999999999999999999,\"uri\":\"/\",\"status\":\"200\",\"agent\":\"a\"}", "- \"GET / HTTP/1.1\" 200 1 \"-\" \"%zz%\"", "\"\\"]) new QyLogForm().read(x);
});
