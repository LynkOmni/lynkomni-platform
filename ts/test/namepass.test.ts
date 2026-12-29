/** The legal name on an agreement or an enrolment, and the small steps beside LynkProperty's and LynkSchool's pages (section 9B). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveNamePass, NpDesk, npOwnHtml } from "../src/namepass.js";

const t = (k: string, x?: Record<string, string | number>): string => `${k}${x ? JSON.stringify(x) : ""}`;
test("a name is read only after the person's own yes, by the right role, for that record, and each reading is written down", () => {
  let asked = 0; const N = new LiveNamePass(() => "2026-12-29", (p) => { asked++; return p === "gone" ? null : `${p} Example`; }), own = { id: "olu", role: "owner" };
  assert.deepEqual(N.read("lease", "l1", "Rosa", own), { why: "not_given" }); assert.equal(asked, 0, "the account is not asked before the yes");
  N.give("lease", "l1", "Rosa"); N.give("lease", "l1", "Rosa");
  assert.deepEqual(N.read("lease", "l1", "Rosa", { id: "sam", role: "caretaker" }), { why: "not_allowed" }); assert.deepEqual(N.read("lease", "l2", "Rosa", own), { why: "not_given" }); assert.deepEqual(N.read("school_enrolment", "l1", "Rosa", { id: "h", role: "head" }), { why: "not_given" });
  assert.equal(asked, 0); assert.deepEqual(N.read("lease", "l1", "Rosa", own), { name: "Rosa Example" }); assert.equal(N.reads.length, 1);
  N.give("lease", "l1", "gone"); assert.deepEqual(N.read("lease", "l1", "gone", own), { why: "no_answer" }); assert.equal(N.reads.length, 1);
  N.stop("lease", "l1", "Rosa"); assert.deepEqual(N.read("lease", "l1", "Rosa", own), { why: "not_given" });
});
test("the person reads why before the yes, and can take it back only while that is allowed; the desk shows one name until it is closed", () => {
  const N = new LiveNamePass(() => "2026-12-29", (p) => `${p} <b>`), o = { day: (d: string): string => d, online: true, back: true };
  const before = npOwnHtml(t, N, "lease", "l1", "Rosa", o); assert.match(before, /np_why_lease/); assert.match(before, /npgive:l1/);
  N.give("lease", "l1", "Rosa"); assert.match(npOwnHtml(t, N, "lease", "l1", "Rosa", o), /npstop:l1/); assert.doesNotMatch(npOwnHtml(t, N, "lease", "l1", "Rosa", { ...o, back: false }), /npstop/); assert.match(npOwnHtml(t, N, "lease", "l1", "Rosa", { ...o, online: false }), /disabled/);
  const D = new NpDesk(N, t, "npread", (a, w) => `[${a}|${w}]`), html = (): string => D.html("lease", "l1", [{ id: "Rosa", name: "Rosa" }, { id: "Tom", name: "Tom" }]);
  assert.match(html(), /npread:l1:Rosa/); assert.doesNotMatch(html(), /npread:l1:Tom/); assert.equal(D.read("lease", "l1", "Rosa", { id: "olu", role: "owner" }).ok, true); assert.match(html(), /Rosa &lt;b&gt;/); D.close(); assert.doesNotMatch(html(), /&lt;b&gt;/);
});
