/** LynkJobs beside the other services (section 8B): what the hiring pages offer when, the way to a job, and an interview's calendar file. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { JOBS } from "../src/jobs.generated.js";
import { jlJob, jlPerson, jlSaid } from "../src/jobslinks.js";
import type { JlDoor, JlState } from "../src/jobslinks.js";
import type { JbApp, JbJob, JbOffer } from "../src/jobslive.js";
import type { JuLook } from "../src/jobsui.js";
import { jobCalendar, jobWay } from "../src/jobsway.js";
import { MpNet } from "../src/mapnet.js";

const L = { t: (k: string) => k, esc: (s: string) => s } as unknown as JuLook, door = (s: JlState): JlDoor => ({ state: () => s, go: () => ({ ok: true }) });
const app = (stage: string, more = {}): JbApp => ({ id: "a1", stage, end: null, gone: false, ...more }) as unknown as JbApp, offer = (state: string, share = false): JbOffer => ({ id: "o1", state, share }) as unknown as JbOffer;

test("nothing is offered before an offer, after the end, or without a service", () => {
  const all = { letter: door("none"), check: door("none"), hr: door("none") };
  for (const s of ["sent", "seen", "shortlisted", "interview"]) assert.equal(jlPerson(L, all, app(s), undefined), "");
  assert.equal(jlPerson(L, all, app("offer", { end: "withdrawn" }), offer("approved")), ""); assert.equal(jlPerson(L, {}, app("hired"), offer("accepted", true)), "");
});
test("a letter only when the offer is approved, LynkHR only with the person's yes, a check for anybody with an offer", () => {
  const all = { letter: door("none"), check: door("none"), hr: door("none") }, has = (h: string): string[] => ["letter", "check", "hr"].filter((k) => h.includes(`"jd:l:${k}:`));
  assert.deepEqual(has(jlPerson(L, all, app("offer"), offer("made"))), ["check"]); assert.deepEqual(has(jlPerson(L, all, app("offer"), offer("approved"))), ["letter", "check"]);
  assert.deepEqual(has(jlPerson(L, all, app("hired"), offer("accepted"))), ["letter", "check"]); assert.deepEqual(has(jlPerson(L, all, app("hired"), offer("accepted", true))), ["letter", "check", "hr"]);
  assert.deepEqual(has(jlPerson(L, { ...all, check: door("waits") }, app("hired"), offer("accepted", true))), ["letter", "hr"]); assert.equal(jlSaid({ check: door("look") }, "check", "a1"), "jd_l_look");
});
test("a job goes to other sites and to an ad only while it is open to everybody", () => {
  const d = { sites: door("none"), ad: door("none") }, j = (state: string, staffFirst: string | null = null): JbJob => ({ id: "j1", state, staffFirst }) as unknown as JbJob;
  assert.match(jlJob(L, d, j("open"), "2027-01-05"), /jd:l:sites:j1[\s\S]*jd:l:ad:j1/); assert.equal(jlJob(L, d, j("paused"), "2027-01-05"), ""); assert.equal(jlJob(L, d, j("open", "2027-01-05"), "2027-01-05"), ""); assert.notEqual(jlJob(L, d, j("open", "2027-01-04"), "2027-01-05"), "");
});
test("the way to a job: over real roads by each way, nothing where no road goes, never a straight line", () => {
  // one road of 6,000 m: 60 minutes on foot at the register's walking pace of 5 km/h would be 72; the engine's own pace decides, so the test compares with it
  const net = new MpNet([{ id: 1, at: [0, 30_000_000] }, { id: 2, at: [0, 30_054_000] }, { id: 3, at: [500_000, 30_000_000] }], [{ id: "r", a: 1, b: 2, m: 6_000, kind: "street" }]), home = { lat: 0, lon: 30_000_000 }, job = { lat: 0, lon: 30_054_000 };
  const l = jobWay(net, home, job, 0); assert.deepEqual(l.map((x) => x.way), [...JOBS.links.ways]);
  for (const x of l) { const r = net.route({ from: 1, to: 2, mode: x.way, at: 0 }); if (!r.ok) throw new Error(r.why); assert.equal(x.minutes, Math.ceil(r.s / 60)); } assert.ok(l[0]!.minutes > l[3]!.minutes); assert.deepEqual([l[0]!.line[0], l[0]!.line.at(-1)], [[0, 30_000_000], [0, 30_054_000]]);
  assert.deepEqual(jobWay(net, home, { lat: 500_000, lon: 30_000_000 }, 0), []); assert.deepEqual(jobWay(net, home, { lat: 0, lon: 30_100_000 }, 0), []); assert.deepEqual(jobWay(net, home, home, 0).map((x) => x.minutes), [1, 1, 1, 1]);
});
test("the calendar file holds the exact hour, folds long lines by bytes and escapes what the standard asks", () => {
  // 1 January 2027, 10:00 to 10:30 UTC
  const f = jobCalendar({ ref: "interview-m1", title: `Baker, Umber; ${"é".repeat(50)}`, from: 1_798_797_600, to: 1_798_799_400 }, 1_798_700_000); assert.match(f, /DTSTART:20270101T100000Z\r\nDTEND:20270101T103000Z\r\n/); assert.match(f, /SUMMARY:Baker\\, Umber\\; é/);
  for (const l of f.split("\r\n")) assert.ok(new TextEncoder().encode(l).length <= 75); assert.equal(f.replace(/\r\n /g, "").match(/é/g)!.length, 50);
});
