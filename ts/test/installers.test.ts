/** The installer course, its badge and the list owners see (LynkCCTV and LynkGate). */
import test from "node:test";
import assert from "node:assert/strict";
import { LiveInstallers, insSample, type InsPerson } from "../src/installers.js";
import { IC_PASS, InstallerPage, icAcademy } from "../src/installercourse.js";

const DAY = "2027-01-04", me: InsPerson = { person: "p1", name: "Ama Fits", handle: "ama.fits", place: [0, 0], far_m: 30_000, does: ["cameras"] };
const page = (today = DAY): { P: InstallerPage; set: (d: string) => void } => { let d = today; const t = (k: string): string => k; return { P: new InstallerPage({ t, icon: () => "", today: () => d, lang: () => "en", prefix: "ai:", online: () => true, now: () => 0 }, { t, esc: (s) => s, icon: () => "", km: String, day: (x) => x }, () => me, DAY), set: (x) => { d = x; } }; };

test("the course is let through by somebody other than its maker, and five of six right answers pass", () => {
  const { A, course } = icAcademy(DAY), c = A.course(course)!; assert.equal(c.state, "published"); assert.equal(c.versions[0]!.by, "reader"); assert.equal(c.lessons.length, 7);
  assert.ok(Math.floor((5 * 10_000) / 6) >= IC_PASS); assert.ok(Math.floor((4 * 10_000) / 6) < IC_PASS);
});
test("no badge before the course is passed, one for two years after it, and none when it ends", () => {
  const { P, set } = page(); assert.equal(P.all.badge("p1"), null); assert.equal(P.all.join(me, "p1").why, "no_badge"); assert.doesNotMatch(P.html(), /ins_badge/);
  P.pass(DAY); assert.equal(P.all.badge("p1"), "2029-01-04"); assert.match(P.html(), /ins_badge/); assert.match(P.html(), /ai:join/); assert.equal(P.all.has("p1"), false);
  P.act("ai:join"); assert.equal(P.all.has("p1"), true); assert.equal(P.all.near([0, 0], "cameras").length, 1); P.act("ai:leave"); assert.equal(P.all.near([0, 0], "cameras").length, 0);
  P.act("ai:join"); set("2029-01-05"); assert.equal(P.all.badge("p1"), null); assert.equal(P.all.near([0, 0], "cameras").length, 0);
});
test("the list: nearest first, only who travels that far and does that work, never put there by somebody else", () => {
  const L = new LiveInstallers((p) => ({ state: p === "x" ? "withdrawn" : "valid", until: "2028-01-01" })), at = (lat: number, person: string, far = 50_000): InsPerson => ({ ...me, person, handle: person, place: [lat, 0], far_m: far });
  assert.equal(L.join(at(1, "a"), "boss").why, "not_allowed"); assert.equal(L.join(at(1, "x"), "x").why, "no_badge"); assert.equal(L.join(at(1, "a", 500_000), "a").why, "far");
  for (const [who, lat, far] of [["b", 200_000, 50_000], ["a", 100_000, 50_000], ["c", 100_000, 5_000]] as const) assert.ok(L.join(at(lat, who, far), who).ok);
  assert.deepEqual(L.near([0, 0], "cameras").map((x) => [x.handle, x.km]), [["a", 12], ["b", 23]]); assert.deepEqual(L.near([0, 0], "gates"), []);
  assert.deepEqual(insSample(DAY).near([-1_283_300, 36_823_500], "cameras").map((x) => x.handle), ["brightline", "wanjiru.electric"]);
});
