/** Johnny's NOTICE tasks NTF-45 to NTF-60 (owner, 25 December 2026): sounds and their editing, ringing without internet, the browser and
 *  Ask in LynkFlow. NTF-01 to NTF-44 are in tests/test_johnny_ntf.py. Every expected figure is worked by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyRecipe, alike, joinSounds, loudnessDb, peakDb, soundMs, vibrationFrom, wavFile } from "../src/soundedit.js";
import { pickSound, recipeProblems, soundProblem } from "../src/sounds.js";
import type { SoundPrefsFor } from "../src/sounds.js";
import { ComingList } from "../src/noticekept.js";
import type { Due } from "../src/noticekept.js";
import { allowSteps } from "../src/noticecards.js";
import { browserKind, installWay, outsideLine, outsideOptions, showOutside } from "../src/noticeout.js";
import { bannerNow } from "../src/notice.js";
import { outsideHtml } from "../src/noticedevice.js";
import type { OutsideNote } from "../src/noticedevice.js";
import { LiveFlow, fwMemoryDoor } from "../src/flowlive.js";

const R = 44100, T0 = 1_800_230_400;
const tone = (hz: number, ms: number, vol = 0.5): Float32Array => Float32Array.from({ length: Math.round((R * ms) / 1000) }, (_, i) => vol * Math.sin((2 * Math.PI * hz * i) / R));
const near = (a: number, b: number, by: number): void => assert.ok(Math.abs(a - b) <= by, `${a} is not within ${by} of ${b}`);
const words = (k: string, v: Record<string, string | number> = {}): string => `${k}${Object.values(v).length ? `(${Object.values(v).join()})` : ""}`;

test("NTF-45 nine seconds out of a four-minute song", () => {
  // 240,000 ms; from 61,500 to 70,500 = 9,000 ms; 2,000 ms cut out of the middle = 7,000 ms. The original keeps its 240,000 ms.
  const song = tone(440, 240_000), out = applyRecipe(song, { start_ms: 61_500, end_ms: 70_500, cuts: [[65_000, 67_000]] }); near(soundMs(out), 7000, 15); assert.equal(soundMs(song), 240_000);
});
test("NTF-46 louder in a noisy kitchen without crackling", () => {
  // a tone at 0.5 has its peak at -6.0 dB; +12 dB would be +6.0 dB, 6 dB above what a speaker can play: the limiter holds it at or under 0.
  const out = applyRecipe(tone(600, 1500), { gain_db: 12 }); assert.ok(peakDb(out) <= 0.01); assert.ok(loudnessDb(out) > loudnessDb(tone(600, 1500)) + 4);
});
test("NTF-47 a spoken name after the chime", () => {
  const x = joinSounds([tone(880, 1200), tone(220, 1800)]); near(soundMs(x), 3000, 80);   // 1,200 + 1,800 = 3,000 ms, joined softly
});
test("NTF-48 the fire alarm that somebody tried to silence five ways", () => {
  // no sound, vibration only, 0.4 seconds, volume 10, and a file so soft that nobody hears it: 5 of 5 refused for danger; the same 5 for offers: 0 refused.
  const tries = [{ source: "silent" }, { source: "vibrate" }, { source: "file", id: "a", length_ms: 400, loudness_db: -10 }, { source: "file", id: "a", length_ms: 3000, loudness_db: -10, volume: 10 }, { source: "file", id: "a", length_ms: 3000, loudness_db: -60 }] as const;
  assert.deepEqual(tries.map((c) => soundProblem(c, "danger")), ["never_silent", "never_silent", "too_short", "too_quiet", "too_quiet"]); assert.ok(tries.every((c) => soundProblem(c, "other") === null));
});
test("NTF-49 a phone restored without its sound files", () => {
  // 4 groups with their own file, 0 files on the new phone: 4 of 4 fall back to the device's own sound, 0 are silent.
  const p: SoundPrefsFor = { group: Object.fromEntries(["orders", "money", "work", "danger"].map((g) => [g, { source: "file", id: g, length_ms: 2000, loudness_db: -10 }])) as SoundPrefsFor["group"] & object };
  const got = ["orders", "money", "work", "danger"].map((g) => pickSound(p, g, { have: [] })); assert.ok(got.every((x) => x.source === "device" && x.fallback === "gone")); assert.equal(got[3]!.id, "alarm");
});
test("NTF-50 the closest choice wins, five deep", () => {
  // person, kind, service, group, all: each removed in turn, the next one below plays.
  const c = (id: string) => ({ source: "file" as const, id }), p: SoundPrefsFor = { person: { jean: c("1") }, kind: { order_step: c("2") }, service: { lynkpos: c("3") }, group: { orders: c("4") }, all: c("5") };
  const o = { person: "jean", kind: "order_step", service: "lynkpos" }, seen: (string | null)[] = [];
  for (const k of ["person", "kind", "service", "group", "all"] as const) { seen.push(pickSound(p, "orders", o).id); delete p[k]; }
  assert.deepEqual([...seen, pickSound(p, "orders", o).id], ["1", "2", "3", "4", "5", "notification"]);
});
test("NTF-51 two groups with nearly the same sound", () => {
  assert.ok(alike(tone(660, 800), tone(660, 820)) > alike(tone(660, 800), tone(1900, 800)));
});
test("NTF-52 felt by somebody who cannot hear", () => {
  // three beeps of 200 ms with 300 ms of silence between them: 3 pulses and 2 rests.
  const gap = new Float32Array(Math.round(R * 0.3)), x = new Float32Array(3 * Math.round(R * 0.2) + 2 * gap.length); for (let i = 0; i < 3; i++) x.set(tone(500, 200), i * (Math.round(R * 0.2) + gap.length));
  const v = vibrationFrom(x); assert.equal(v.length, 5); near(v[0]!, 200, 60); near(v[1]!, 300, 60);
});
test("NTF-53 the finished file is what every place plays", () => {
  // 1 second, one channel, 44,100 samples of 2 bytes and 44 bytes in front = 88,244 bytes.
  assert.equal(wavFile(tone(440, 1000)).byteLength, 88_244);
});
test("NTF-54 an edit that makes no sense is refused by name", () => {
  assert.deepEqual(recipeProblems({ start_ms: 5000, end_ms: 1000 }, 10_000), ["crop"]); assert.ok(recipeProblems({ gain_db: 99 }, 10_000).includes("gain_db")); assert.ok(recipeProblems({ start_ms: 0, end_ms: 50 }, 10_000).includes("too_short"));
});
test("NTF-55 a week in the bush: 14 medicine times ring without internet", () => {
  // 2 a day for 7 days = 14, each rings once at its minute; the 15th, on day 16, is further than the 14 days kept and is not on the phone yet.
  let now = T0; const got: Due[] = [], l = new ComingList({ due: (d) => got.push(d), now: () => now });
  l.fromCloud([...Array.from({ length: 14 }, (_, i) => ({ id: `m${i}`, kind: "personal_reminder", record: `m${i}`, at: T0 + 43_200 * (i + 1) })), { id: "late", kind: "personal_reminder", record: "x", at: T0 + 16 * 86400 }]);
  assert.equal(l.coming.length, 14); for (let h = 0; h <= 7 * 24; h++) { now = T0 + h * 3600; l.look(); }
  assert.equal(got.reduce((n, d) => n + d.ring.length, 0), 14); assert.equal(l.coming.length, 0);
});
test("NTF-56 the phone was off for three days", () => {
  // Reminders of 1 hour and 80 hours ago: normal ones are worth ringing for 72 hours, so 1 rings and 1 only waits in the bell.
  let now = T0; const got: Due[] = [], l = new ComingList({ due: (d) => got.push(d), now: () => now });
  l.fromCloud([{ id: "a", kind: "booking_reminder", record: "a", at: T0 + 3600 }, { id: "b", kind: "booking_reminder", record: "b", at: T0 + 80 * 3600 }]); now = T0 + 81 * 3600; l.look();
  assert.deepEqual([got[0]!.ring.map((c) => c.id), got[0]!.bell.map((c) => c.id)], [["b"], ["a"]]);
});
test("NTF-57 ten browsers, each with its own way", () => {
  const ua: [string, number, string, string][] = [["iPhone Version/18 Safari", 5, "share", "nx_p_ios"], ["iPhone CriOS/1", 5, "share", "nx_p_ios"], ["Macintosh Version/18 Safari", 5, "share", "nx_p_ios"], ["Macintosh Version/18 Safari", 0, "dock", "nx_p_mac"], ["Android Chrome/1", 5, "menu", "nx_p_chrome"],
    ["Android Firefox/1", 5, "menu", "nx_p_firefox"], ["Android SamsungBrowser/1 Chrome/1", 5, "menu", "nx_p_other"], ["Windows Chrome/1 Safari Edg/1", 0, "menu", "nx_p_chrome"], ["Windows Chrome/1 Safari", 0, "menu", "nx_p_chrome"], ["Linux Firefox/1", 0, "qr", "nx_p_firefox"]];
  for (const [u, touch, way, steps] of ua) { const k = browserKind({ ua: u, touch, standalone: false }); assert.equal(installWay(k), way, u); assert.equal(allowSteps(k, words), steps, u); }
});
test("NTF-58 forty lines on one locked phone", () => {
  // 40 orders and 1 leak: the leak first with only its level, 3 lines in all, and "New: 38" for the rest (41 matters - 3); no order's words.
  const notes: OutsideNote[] = [...Array.from({ length: 40 }, (_, i) => ({ nid: `o${i}`, kind: "order_step", title: `Secret ${i}`, at: T0 + i, record: String(i) })), { nid: "leak", kind: "protection_alert", title: "Back door open", at: T0 }];
  assert.equal(bannerNow(notes)?.nid, "leak"); const h = outsideHtml("locked", notes, words, () => "", { shared: false, clock: () => "10:00", now: T0 });
  assert.equal(h.split('class="nx-note').length - 1, 3); assert.ok(h.includes("nx_new_n(38)")); assert.ok(!h.includes("Secret") && !h.includes("Back door")); assert.ok(h.indexOf("ntf_prio_critical") < h.indexOf("ntf_lock_neutral"));
});
test("NTF-59 a name that tries to be code, and an address that tries to leave", async () => {
  const bad = "<img src=x onerror=alert(1)>"; const h = outsideHtml("bar", [{ nid: bad, kind: "order_step", title: bad, at: T0, business: bad }], words, () => "", { shared: false, clock: () => "", now: T0 }); assert.ok(!h.includes("<img"));
  for (const a of ["https://evil.example", "//evil.example", "javascript:alert(1)"]) assert.throws(() => outsideOptions(outsideLine("order_step"), { title: "", body: "" }, { address: a, at: 1 })); assert.equal(await showOutside(null, outsideLine("order_step"), { title: "", body: "" }, { address: "/", at: 1 }), false);
});
test("NTF-60 ask the manager, then the owner, and never take silence for a yes", () => {
  // 3 won deals: A answered by the manager after 10 minutes, B by the owner after 40 (30 for the managers, then the owner's turn), C by nobody: 2 tasks made, 1 run stopped.
  const fw = new LiveFlow(), c = { t: 0 }; fw.now = () => c.t; for (const [id, role] of [["omar", "owner"], ["ana", "manager"]] as const) fw.addPerson({ id, name: id, role, business: "b" });
  const door = fwMemoryDoor("b", { A: {}, B: {}, C: {} }, {}); fw.addDoor(door); const f = fw.create("ana", { name: "Ask", trigger: "deal_won", steps: [{ kind: "ask", to: ["manager", "owner"], minutes: 30 }, { kind: "create_task", title: "call" }] }).id!;
  fw.simulate("ana", f, []); fw.submit("ana", f); fw.approve("omar", f); fw.publish("ana", f); for (const r of ["A", "B", "C"]) fw.emit({ id: r, kind: "deal_won", business: "b", record: r, data: {} });
  const run = (r: string) => fw.runs.find((x) => x.event.record === r)!; c.t = 10; assert.ok(fw.answer("ana", run("A").id, true).ok); c.t = 30; fw.tick(); c.t = 40; assert.ok(fw.answer("omar", run("B").id, true).ok); c.t = 60; fw.tick();
  assert.deepEqual([door.done.length, run("C").state, run("C").why], [2, "stopped", "unanswered"]);
});
