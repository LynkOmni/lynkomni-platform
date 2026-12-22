/** LynkStatus engine: every figure below is worked by hand beside it. Times are whole minutes; day 20000 starts at minute 28,800,000. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveStatus, stPercent, stWorst } from "../src/statuslive.js";
import { STATUS, STATUS_SERVICES } from "../src/status.generated.js";

const D = 20000 * 1440;                     // 28,800,000
const staff = { lead: "status_lead", eng: "engineer_on_call", sup: "support_lead", probe: "signal" } as const;
const fresh = (): LiveStatus => new LiveStatus(staff, D - 10 * 1440);

test("a health signal only suggests; nothing shows until a person confirms", () => {
  const s = fresh();
  const r = s.suggest("probe", { kind: "payments_waiting", services: ["pos", "inv"], countries: ["RW"], partner: "payments", state: "partly_down", at: D + 60 });
  assert.equal(r.ok, true);
  assert.equal(s.stateOf("pos", "RW", D + 90), "normal");                       // suggested only: not public
  assert.deepEqual(s.confirm("probe", r.id!, D + 70), { ok: false, why: "role" });   // a signal never confirms
  assert.deepEqual(s.confirm("sup", r.id!, D + 70), { ok: false, why: "role" });     // support may only suggest
  assert.equal(s.confirm("eng", r.id!, D + 70).ok, true);
  assert.equal(s.stateOf("pos", "RW", D + 61), "partly_down");                  // public from the minute the trouble began
  assert.equal(s.stateOf("pos", "KE", D + 90), "normal");                       // another country is untouched
  assert.equal(s.stateOf("acc", "RW", D + 90), "normal");                       // another service is untouched
  assert.equal(s.overall("RW", D + 90), "partly_down");
  assert.equal(s.open("KE", D + 90).length, 0);
  assert.equal(s.suggest("stranger", { kind: "search", services: ["pos"], countries: [], partner: "", state: "slow", at: D }).why, "role");
  assert.equal(s.suggest("lead", { kind: "search", services: ["nope"], countries: [], partner: "", state: "slow", at: D }).why, "services");
  assert.equal(s.suggest("lead", { kind: "search", services: ["pos"], countries: [], partner: "", state: "normal", at: D }).why, "state");
  assert.equal(s.suggest("lead", { kind: "search", services: ["pos"], countries: [], partner: "bank", state: "slow", at: D }).why, "partner");
});

test("the four steps in order, each dated; a resolved incident never moves again", () => {
  const s = fresh();
  const id = s.suggest("lead", { kind: "sign_in", services: ["pos"], countries: [], partner: "", state: "down", at: D }).id!;
  assert.equal(s.update("lead", id, "identified", D + 5).why, "move");          // not confirmed yet
  s.confirm("lead", id, D + 4);
  assert.equal(s.update("eng", id, "identified", D + 3).why, "time");           // never before the last update
  assert.equal(s.update("eng", id, "identified", D + 20).ok, true);
  assert.equal(s.update("eng", id, "monitoring", D + 45, "slow").ok, true);     // fixed, still watched: down becomes slow
  assert.equal(s.stateOf("pos", "", D + 44), "down");
  assert.equal(s.stateOf("pos", "", D + 45), "slow");
  assert.equal(s.update("eng", id, "resolved", D + 75).ok, true);
  assert.equal(s.stateOf("pos", "", D + 75), "normal");
  assert.equal(s.update("eng", id, "monitoring", D + 80).why, "move");
  assert.deepEqual(s.incidents[0]!.updates.map((u) => u.step), ["suggested", "investigating", "identified", "monitoring", "resolved"]);
  assert.equal(stWorst("slow", "planned_work"), "slow");
});

test("the share of minutes, by hand", () => {
  // Record begins 10 days before day 20000. One service, counted up to the last minute of day 20000: 11 days less a minute = 15,839 minutes.
  // Incident A on day 20000: down 00:30 to 01:15 (45 minutes, 45 x 10000 = 450,000), then slow to 01:45 (0 lost).
  // Incident B on day 19998: partly down for 120 minutes (120 x 5000 = 600,000).
  // Planned work on day 19999 for 90 minutes: counted apart, nothing lost.
  // Lost = 1,050,000 basis-point minutes. Share = floor((15,839 x 10000 - 1,050,000) / 15,839) = floor(157,340,000 / 15,839) = 9933 (9933.7...).
  const s = fresh(), end = D + 1440;
  const a = s.suggest("lead", { kind: "sign_in", services: ["pos"], countries: [], partner: "", state: "down", at: D + 30 }).id!;
  s.confirm("lead", a, D + 31); s.update("lead", a, "monitoring", D + 75, "slow"); s.update("lead", a, "resolved", D + 105);
  const b = s.suggest("lead", { kind: "sync_late", services: ["pos", "acc"], countries: [], partner: "", state: "partly_down", at: D - 2 * 1440 + 600 }).id!;
  s.confirm("lead", b, D - 2 * 1440 + 601); s.update("lead", b, "resolved", D - 2 * 1440 + 720);
  const p = s.plan("lead", { services: ["pos"], countries: [], from: D - 1440 + 120, to: D - 1440 + 210 }, D - 4 * 1440).id!;
  s.begin("eng", p, D - 1440 + 120); s.finish("eng", p, D - 1440 + 210);
  const h = s.history("pos", "", end - 1);                                       // the last minute of day 20000
  assert.equal(h.days.length, 90);
  assert.equal(h.days.filter((d) => d.known).length, 11);
  assert.equal(h.days[0]!.known, false);                                         // before the record began: no data, never normal
  const m = 11 * 1440 - 1;                                                       // counted up to, not including, the last minute: 15,839
  assert.equal(h.minutes, m);
  assert.equal(h.lost, 1_050_000);
  assert.equal(h.shareBp, Math.floor((m * 10000 - 1_050_000) / m));
  assert.equal(h.shareBp, 9933);                                                 // 157,340,000 / 15,839 = 9933.7...
  assert.equal(stPercent(9933), "99.33");
  assert.equal(stPercent(10000), "100.00");
  assert.equal(stPercent(9905), "99.05");
  const day = (n: number) => h.days.find((d) => d.day === n)!;
  assert.equal(day(20000).state, "down"); assert.equal(day(20000).lost, 450_000);
  assert.equal(day(19999).state, "planned_work"); assert.equal(day(19999).lost, 0);
  assert.equal(day(19998).state, "partly_down"); assert.equal(day(19998).lost, 600_000);
  assert.equal(day(19997).state, "normal");
  // LynkAcc shared incident B only: lost 600,000 over 15,839 minutes = floor(157,790,000 / 15,839) = 9962
  assert.equal(s.history("acc", "", end - 1).shareBp, 9962);
});

test("two incidents over the same minutes count once, by the worst", () => {
  // Down 100 to 160 and partly down 130 to 220 on one service: 60 minutes down (600,000) and 60 partly down (300,000) = 900,000, not 1,050,000.
  const s = fresh();
  const a = s.suggest("lead", { kind: "pages_slow", services: ["crm"], countries: [], partner: "", state: "down", at: D + 100 }).id!;
  s.confirm("lead", a, D + 100); s.update("lead", a, "resolved", D + 160);
  const b = s.suggest("lead", { kind: "search", services: ["crm"], countries: [], partner: "", state: "partly_down", at: D + 130 }).id!;
  s.confirm("lead", b, D + 130); s.update("lead", b, "resolved", D + 220);
  assert.equal(s.day("crm", "", 20000, D + 1440).lost, 900_000);
});

test("planned work: notice, length, urgent only with its reason, start and end by a person", () => {
  const s = fresh(), now = D;
  assert.equal(s.plan("lead", { services: ["pos"], countries: [], from: now + 2879, to: now + 2900 }, now).why, "notice");     // one minute short of 48 hours
  assert.equal(s.plan("lead", { services: ["pos"], countries: [], from: now + 2880, to: now + 2880 + 481 }, now).why, "length"); // one minute over 8 hours
  assert.equal(s.plan("sup", { services: ["pos"], countries: [], from: now + 2880, to: now + 2900 }, now).why, "role");
  const ok = s.plan("lead", { services: ["pos"], countries: ["RW"], from: now + 2880, to: now + 2880 + 480 }, now);
  assert.equal(ok.ok, true);
  const urgent = s.plan("eng", { services: ["acc"], countries: [], from: now + 60, to: now + 90, urgent: "security fix" }, now);
  assert.equal(urgent.ok, true);
  assert.equal(s.planned[1]!.urgent, "security fix");
  assert.equal(s.stateOf("pos", "RW", now + 2890), "normal");                    // the clock alone starts nothing
  assert.equal(s.remindDue(now + 2880 - 1440).length, 1);                        // 24 hours before
  assert.equal(s.remindDue(now + 2880 - 1441).filter((p) => p.id === ok.id).length, 0);
  s.begin("eng", ok.id!, now + 2885);
  assert.equal(s.stateOf("pos", "RW", now + 2890), "planned_work");
  assert.equal(s.stateOf("pos", "KE", now + 2890), "normal");
  assert.equal(s.plannedState(s.planned[0]!, now + 2880 + 481), "running_late");
  s.finish("eng", ok.id!, now + 2880 + 490);
  assert.equal(s.plannedState(s.planned[0]!, now + 2880 + 490), "done");
  assert.equal(s.finish("eng", ok.id!, now + 3500).why, "move");
});

test("followers: free ways only, each account told once, nobody for an unconfirmed incident", () => {
  const s = fresh();
  assert.equal(s.follow("u1", "service", "pos", "text").why, "channel");
  assert.equal(s.follow("u1", "service", "pos", "call").why, "channel");
  assert.equal(s.follow("u1", "service", "pos", "email").ok, true);
  assert.equal(s.follow("u1", "service", "pos", "bell").why, "twice");
  assert.equal(s.follow("u1", "country", "RW", "push").ok, true);
  assert.equal(s.follow("u2", "country", "KE", "bell").ok, true);
  assert.equal(s.follow("u3", "service", "ghost", "bell").why, "missing");
  const id = s.suggest("probe", { kind: "messages_late", services: ["pos", "chat"], countries: ["RW"], partner: "messages", state: "slow", at: D }).id!;
  assert.deepEqual(s.toldOf(id), []);
  assert.equal(s.follow("u4", "incident", id, "bell").why, "missing");           // not public yet
  s.confirm("lead", id, D + 2);
  assert.equal(s.follow("u4", "incident", id, "bell").ok, true);
  assert.deepEqual(s.toldOf(id), [{ account: "u1", channel: "email" }, { account: "u4", channel: "bell" }]);   // u1 once; u2 follows another country
  assert.equal(s.unfollow("u1", "service", "pos"), true);
  assert.deepEqual(s.toldOf(id).map((x) => x.account), ["u1", "u4"]);            // still told through the country
  assert.equal(STATUS.follow.never.includes("text"), true);
});

test("What happened: only major incidents, all four parts, due in 5 days", () => {
  const s = fresh();
  const big = s.suggest("lead", { kind: "sign_in", services: ["pos"], countries: [], partner: "", state: "down", at: D }).id!;
  s.confirm("lead", big, D); s.update("lead", big, "resolved", D + 60);          // exactly 60 minutes down: major
  const small = s.suggest("lead", { kind: "sign_in", services: ["pos"], countries: [], partner: "", state: "down", at: D + 100 }).id!;
  s.confirm("lead", small, D + 100); s.update("lead", small, "resolved", D + 159);   // 59 minutes: not major
  assert.deepEqual(s.reviewDue(D + 200), [{ id: big, due: D + 60 + 5 * 1440, overdue: false }]);
  assert.equal(s.reviewDue(D + 60 + 5 * 1440 + 1)[0]!.overdue, true);
  const parts = { cause: "A certificate ran out.", effect: "Sign-in failed.", done: "Renewed it.", changes: "Renewal is now checked daily." };
  assert.equal(s.review("eng", big, parts, D + 300).why, "role");
  assert.equal(s.review("lead", big, { ...parts, changes: " " }, D + 300).why, "parts");
  assert.equal(s.review("lead", big, parts, D + 300).ok, true);
  assert.deepEqual(s.reviewDue(D + 400), []);
});

test("the status line: only what touches this person, silent when all is normal", () => {
  const s = fresh();
  assert.deepEqual(s.line(["pos", "acc"], "RW", D), []);
  const id = s.suggest("lead", { kind: "partner_down", services: ["pos"], countries: ["RW"], partner: "payments", state: "partly_down", at: D }).id!;
  s.confirm("lead", id, D);
  assert.deepEqual(s.line(["acc"], "RW", D + 5), []);
  assert.deepEqual(s.line(["pos"], "KE", D + 5), []);
  assert.deepEqual(s.line(["pos", "acc"], "RW", D + 5), [{ service: "pos", state: "partly_down", kind: "partner_down", works: ["offline", "cash", "other_ways"] }]);
});

test("every service of billing is on the page once, and selling offline and cash always still work", () => {
  assert.equal(new Set(STATUS_SERVICES.map((x) => x.id)).size, STATUS_SERVICES.length);
  assert.deepEqual(STATUS_SERVICES.find((x) => x.id === "motion")!.families, ["lynkmotion_land", "lynkmotion_sea", "lynkmotion_air"]);
  for (const k of STATUS.kinds) { assert.ok(STATUS.works[k].includes("offline")); assert.ok(STATUS.works[k].includes("cash")); }
});
