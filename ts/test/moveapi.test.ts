/** The APIs and LynkAssist's skills of the location services (section 7B; catalog/apis.v1.json, catalog/assist.v1.json), on the real
 *  engines with invented things. Every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { LiveMoveApi, LiveMoveNotices, mvAddressOk, mvAirDoor, mvCheck, mvDigest, mvFind, mvGuardDoor, mvLandDoor, mvSeaDoor, mvSentryDoor, mvSign, mvTraceDoor } from "../src/moveapi.js";
import type { MvApiId, MvApp, MvAsk, MvDoor, MvTier } from "../src/moveapi.js";
import { MOVE_API } from "../src/moveapi.generated.js";
import { maAir, maGuard, maHandOver, maLand, maReview, maTrace } from "../src/moveassist.js";
import { LiveAir } from "../src/airlive.js";
import { LiveGuard } from "../src/guardlive.js";
import { LiveMotion } from "../src/motionlive.js";
import { LiveSea } from "../src/sealive.js";
import { LiveSentry } from "../src/sentrylive.js";
import { LiveTrace } from "../src/tracelive.js";
import type { LocKept } from "../src/location.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/move-api.v1.json", import.meta.url), "utf8"));
const T = Date.UTC(2026, 10, 9, 6) / 1000, H = 3_600, D = 86_400;
const PEOPLE = [{ id: "olga", role: "owner" }, { id: "mia", role: "manager" }, { id: "dan", role: "dispatcher" }, { id: "ops", role: "ops" }, { id: "pia", role: "pilot" }];
const AT = { lat: -1_950_000, lon: 30_060_000 }, KEPT = { ...AT, t: T, acc_m: 8, state: "good" } as unknown as LocKept;
const leg = (leave: number, arrive: number) => ({ mode: "road" as const, carrier: "Our own", from: "Shop", to: "Clinic", leave: T + leave * H, arrive: T + arrive * H, cost: 0, currency: "USD" });

function world(tier: MvTier = "max", app: Partial<MvApp> = {}) {
  let t = T; const now = () => t, log: { call: string; status: number; app: string | null }[] = [], yes = new Set<string>();
  const M = new LiveMotion(PEOPLE, now), S = new LiveSea(PEOPLE, now), A = new LiveAir(PEOPLE, now), R = new LiveTrace(PEOPLE, now), G = new LiveGuard(PEOPLE, now), Y = new LiveSentry(PEOPLE, now), quiet = new Set<string>();
  const van = M.addUnit({ name: "Van 1", kind: "vehicle", by: "olga" }).id!, walker = M.addUnit({ name: "Rose", kind: "person", by: "olga" });
  const doors: Record<MvApiId, () => MvDoor> = { "motion-land": () => mvLandDoor(M, () => KEPT), "motion-sea": () => mvSeaDoor(S, () => null), "motion-air": () => mvAirDoor(A, () => null), trace: () => mvTraceDoor(R, "olga"), guard: () => mvGuardDoor(G, (u) => u), sentry: () => mvSentryDoor(Y, (i) => quiet.has(i)) };
  const all = Object.values(MOVE_API.apis).flatMap((a) => [...a.scopes]);
  const a: MvApp = { id: "app1", digest: mvDigest("lk_one"), own: true, scopes: all, per_day: null, ...app };
  const api = new LiveMoveApi({ now, apps: (b) => (b === "biz" ? [a] : []), tier: () => tier, agreed: (_, i, s) => yes.has(`${i}|${s}`), door: (_, i) => doors[i](), log: (x) => log.push(x) });
  const call = (method: string, path: string, more: Partial<MvAsk> = {}) => api.call({ key: "lk_one", business: "biz", method, path, ...more });
  return { M, S, A, R, G, Y, van, walker, quiet, api, call, log, yes, at: (s: number) => { t = T + s; } };
}

test("the digests, signatures and paths agree with Python's", () => {
  for (const [k, d] of V.digests) assert.equal(mvDigest(k), d);
  for (const [k, t, b, s] of V.signatures) assert.equal(mvSign(k, t, b), s);
  for (const [api, m, p, path] of V.paths) { const f = mvFind(m, p)!; assert.equal(f.api, api); assert.equal(f.e.path, path); }
  assert.equal(mvDigest("x"), createHash("sha256").update("lynkomni app key\nx").digest("hex"));
});

test("the gate refuses in order: the key, the path, the scope, the plan, the limit; and writes every call down", () => {
  const w = world();
  assert.equal(w.call("GET", "/v1/motion/land/units", { key: "lk_two" }).status, 401);
  assert.equal(w.call("GET", "/v1/motion/land/units", { business: "other" }).status, 401, "a key opens its own business only");
  assert.equal(w.call("DELETE", "/v1/motion/land/units").status, 404);
  assert.equal(w.call("GET", "/v1/motion/land/units/../x").status, 404);
  assert.equal(world("max", { scopes: ["trips.read"] }).call("GET", "/v1/motion/land/units").why, "scope");
  assert.equal(world("plus").call("GET", "/v1/motion/land/units").why, "plan");
  const body = { ref: "CM-1", weights_g: [900], legs: [leg(0, 5)] };
  assert.equal(world("pro").call("POST", "/v1/tracking/shipments", { body, once: "abcdefgh" }).why, "plan", "Pro reads, Max also writes");
  const l = world("pro", { per_day: 2 });
  assert.deepEqual([1, 2, 3].map(() => l.call("GET", "/v1/guard/assets").status), [200, 200, 429]);
  l.at(D); assert.equal(l.call("GET", "/v1/guard/assets").status, 200, "a new day");
  assert.equal(w.log.length, 4); assert.equal(w.log[0]!.app, null); assert.equal(w.log[2]!.call, "DELETE unknown");
});

test("somebody else's app needs the business's yes for each scope, and never gets a place", () => {
  const w = world("free", { own: false });
  assert.equal(w.call("GET", "/v1/motion/land/units").why, "scope");
  w.yes.add("app1|units.read"); w.yes.add("app1|places.read");
  assert.equal(w.call("GET", "/v1/motion/land/units").status, 200);
  assert.equal(w.call("GET", `/v1/motion/land/units/${w.van}/place`).why, "own_only");
  w.yes.clear(); assert.equal(w.call("GET", "/v1/motion/land/units").why, "scope", "a yes taken back ends it at once");
});

test("a place is only of the business's own thing, never of a person", () => {
  const w = world(), got = w.call("GET", `/v1/motion/land/units/${w.van}/place`);
  assert.deepEqual(got.data, { id: w.van, lat: AT.lat, lon: AT.lon, at: T, accuracy_m: 8 });
  assert.equal((w.call("GET", "/v1/motion/land/units").data as unknown[]).length, 1);
  if (w.walker.ok) assert.equal(w.call("GET", `/v1/motion/land/units/${w.walker.id}/place`).status, 404);
});

test("a shipment sent twice with one key is one shipment; the same key with other words is refused", () => {
  const w = world(), body = { ref: "CM-1", weights_g: [900, 400], legs: [leg(0, 5)] }, send = (b: Record<string, unknown>, once = "key-00001") => w.call("POST", "/v1/tracking/shipments", { body: b, once });
  const a = send(body); assert.equal(a.status, 201); assert.deepEqual(send(body), a); assert.equal(w.R.shipments.length, 1);
  assert.equal(send({ ...body, ref: "CM-2" }).status, 409);
  assert.equal(send(body, "key-00002").why, "already_there");
  assert.equal(send({ ...body, driver: "Rose" }, "key-00003").why, "field");
  assert.equal(send({ ref: "CM-3", weights_g: "900", legs: [] }, "key-00004").why, "shape");
  assert.equal(send({ ref: "CM-3", weights_g: [1], legs: [{ ...leg(0, 5), leave: "now" }] }, "key-00005").why, "shape");
  assert.equal(w.call("POST", "/v1/tracking/shipments", { body }).why, "once");
  const id = (a.data as { id: string }).id, one = w.call("GET", `/v1/tracking/shipments/${id}`).data as Record<string, unknown>;
  assert.equal(one["pieces"], 2); assert.equal(one["step"], "waiting"); assert.ok(!("choices" in one), "only the listed fields leave");
  assert.deepEqual(w.call("GET", `/v1/tracking/shipments/${id}/proof`).data, { id, hand_overs: [], gaps: 0, sealed: true });
});

test("a long list comes in pages that never skip or repeat", () => {
  const w = world();
  for (let i = 0; i < 5; i++) w.R.send({ ref: `CM-${i}`, weights: [1], legs: [leg(0, 5)], by: "olga" });
  const seen: string[] = []; let after: string | undefined;
  do { const r = w.call("GET", "/v1/tracking/shipments", { limit: 2, ...(after ? { after } : {}) }); seen.push(...(r.data as { ref: string }[]).map((x) => x.ref)); after = r.next; } while (after);
  assert.deepEqual(seen, ["CM-0", "CM-1", "CM-2", "CM-3", "CM-4"]);
  assert.equal(w.call("GET", "/v1/tracking/shipments", { after: "gone" }).why, "after");
});

test("a quiet call for help is never given out, and a plain incident says no name", () => {
  const w = world();
  w.Y.raise({ id: "a1", about: "Van 1", alarm: "towed", level: "urgent", t: T });
  const sos = w.Y.raise({ id: "a2", about: "rose", alarm: "sos", level: "urgent", t: T }).id!; w.quiet.add(sos);
  const list = w.call("GET", "/v1/protection/incidents").data as Record<string, unknown>[];
  assert.equal(list.length, 1); assert.ok(!JSON.stringify(list).includes("Van 1"));
  assert.equal(w.call("GET", `/v1/protection/incidents/${sos}`).status, 404, "it reads as not there");
  assert.equal((w.call("GET", "/v1/protection/alerts").data as unknown[]).length, 1);
  assert.equal(w.call("POST", "/v1/guard/assets/x/stop").status, 404, "a safe stop is never an API");
});

test("notices go only to a safe address, are signed, wait longer each time and stop when the yes is gone", () => {
  for (const u of ["https://hooks.contoso.com/a", "https://a.b.co.uk"]) assert.ok(mvAddressOk(u), u);
  for (const u of ["http://contoso.com", "https://127.0.0.1/x", "https://localhost", "https://db.internal/x", "https://me@contoso.com", "https://contoso.com:8443/", "https://[::1]/", "https://0x7f.1/"]) assert.ok(!mvAddressOk(u), u);
  let t = T, may = true; const n = new LiveMoveNotices(() => t, () => may), hook = { app: "app1", api: "motion-land" as const, url: "https://hooks.contoso.com/a", events: ["TripEnded"], secret: "s".repeat(32) };
  assert.equal(n.add({ ...hook, url: "https://10.0.0.1/" }).why, "address"); assert.equal(n.add({ ...hook, events: ["TheftModeOn"] }).why, "event"); assert.equal(n.add({ ...hook, secret: "short" }).why, "secret");
  assert.ok(n.add(hook).ok);
  const e = { event_id: "e1", type: "TripEnded", payload: { trip_id: "t1", unit_id: "u1", came_in: "hardware" } };
  assert.equal(n.take(e), 1); assert.equal(n.take(e), 0, "one event, one notice"); assert.equal(n.take({ ...e, event_id: "e2" }, true), 0, "never a quiet call");
  const sent: { t: number; body: string; sig: string }[] = []; const no = (_: string, body: string, sig: string) => { sent.push({ t, body, sig }); return false; };
  for (let i = 0; i < 90_000; i += 30) { t = T + i; n.run(no); }
  assert.deepEqual(sent.map((x) => x.t - T), [0, 60, 360, 2_160, 9_360, 52_560]);       // 60, then 300, 1 800, 7 200 and 43 200 more
  assert.equal(n.notices[0]!.state, "failed"); assert.ok(!sent[0]!.body.includes("came_in"));
  assert.ok(mvCheck(hook.secret, sent[1]!.sig, sent[1]!.body, T + 360)); assert.ok(!mvCheck(hook.secret, sent[1]!.sig, sent[1]!.body, T + 361), "older than 300 s");
  assert.ok(!mvCheck(hook.secret, sent[1]!.sig, `${sent[1]!.body} `, T + 60));
  may = false; assert.equal(n.take({ ...e, event_id: "e3" }), 0);
});

// ---- LynkAssist -----------------------------------------------------------------------------------------------------------------
test("the fleet's needs come worst first, each with its record; a renewed paper is left out", () => {
  const w = world(), today = "2026-11-09";
  w.M.addDoc({ of: w.van, kind: "insurance", ends: "2026-11-19", by: "olga" });                       // 10 days
  w.M.addDoc({ of: w.van, kind: "permit", ends: "2026-11-01", by: "olga" });                          // 8 days over
  w.M.addDoc({ of: w.van, kind: "inspection", ends: "2026-11-02", by: "olga" }); w.M.addDoc({ of: w.van, kind: "inspection", ends: "2027-11-02", by: "olga" });
  w.M.check(w.van, "mia", [{ item: "brakes", fault: "unsafe", note: "Brakes feel soft" }]);
  const f = maLand(w.M, today);
  assert.deepEqual(f.map((x) => [x.what, x.detail, x.days]), [["unsafe", "Brakes feel soft", null], ["paper", "permit", -8], ["paper", "insurance", 10]]);
  assert.ok(f.every((x) => x.source && x.about === "Van 1"));
  w.A.addCertificate("pia", "medical", "2026-11-20", "ops");
  assert.deepEqual(maAir(w.A, today).map((x) => [x.about, x.detail, x.days]), [["pia", "medical", 11]]);
});

test("a late shipment says why and what fits; a delivered one says nothing", () => {
  const w = world(), id = w.R.send({ ref: "CM-1", weights: [900], legs: [leg(0, 5)], by: "olga" }).id!;
  assert.equal(maTrace(w.R, id), null, "nothing speaks for a delay");
  w.at(2 * H); w.R.leg(id, 0, "left", T + 2 * H, "olga");
  assert.ok(maTrace(w.R, id)!.why.includes("left_late"));
  const p = w.R.problem(id, "nobody_home", "olga");
  assert.deepEqual([...maTrace(w.R, id)!.next], ["new_time", "pickup_point", "return_to_sender"]);
  w.R.choose(id, p.id!, "new_time"); assert.deepEqual([...maTrace(w.R, id)!.next], [], "already chosen");
  w.R.handOver(id, { pieces: [1], from: "sender", to: "receiver", method: "code", proof_ok: true, t: T + 2 * H, by: "olga" } as never);
  assert.equal(maTrace(w.R, id), null);
});

test("an alarm leads to steps, never to a word like theft; the silent one is looked for first", () => {
  const w = world(); w.G.protect({ unit: "Van 1", kind: "vehicle", by: "olga" });
  assert.equal(maGuard(w.G, "Van 1"), null);
  w.G.alarms.push({ id: "g1", unit: "Van 1", alarm: "gone_silent", level: "warning", t: T, ended: null });
  assert.deepEqual(maGuard(w.G, "Van 1")!.steps, ["last_place", "was_you", "mark_stolen"]);
  w.G.theft("Van 1", true, "olga"); assert.deepEqual(maGuard(w.G, "Van 1")!.steps, ["police_is_yours"]);
  assert.equal(w.G.stops.length, 0);
});

test("a hand-over note holds the record's facts, and a review only the figures of a closed incident", () => {
  const w = world(), id = w.Y.raise({ id: "a1", about: "Van 1", alarm: "towed", level: "urgent", t: T }).id!;
  w.Y.raise({ id: "a2", about: "Van 1", alarm: "tamper", level: "urgent", t: T + 60 }); w.at(90); w.Y.tick(); w.Y.hasIt(id, "mia"); w.Y.note(id, "mia", "Called the driver");
  const d = maHandOver(w.Y, id)!;
  assert.deepEqual([d.alarms, d.count, d.has, d.last], [["towed", "tamper"], 2, "mia", "Called the driver"]);
  assert.equal(maReview(w.Y, id), null, "still open");
  w.at(600); w.Y.close(id, "mia", "found", "At the garage");
  assert.equal(maHandOver(w.Y, id), null);
  const r = maReview(w.Y, id)!; assert.equal(r.closed_s, 600); assert.equal(r.quick, r.had_s !== null && r.had_s <= 120);
  assert.ok(!JSON.stringify(r).includes("mia"));
});
