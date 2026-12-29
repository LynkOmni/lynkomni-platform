import { test } from "node:test";
import assert from "node:assert/strict";
import { MakerKit, mkMark, mkReadLine, mkSettings, mkSelfTest } from "../src/makerkit.js";
import type { MkProfile, MkRead } from "../src/makerkit.js";
import { readFileSync } from "node:fs";
import { hwAbilities, hwLane, hwMayAllowAgain, hwMayChange, hwMorning, hwOffers, hwPrintAs, hwWarnings, type HwProfile } from "../src/hwrules.js";
import { LiveHardware, PRACTICE_HARDWARE, PracticeBus, type HwFound } from "../src/hwlive.js";
import { DRIVERS } from "../src/drivers.generated.js";

const vec = JSON.parse(readFileSync(`${process.cwd()}/../contract/vectors/hardware.v1.json`, "utf8")) as { now: number; warnings: { readings: Record<string, number>; last_seen: number; expect: string[] }[]; morning: { devices: { id: string; broken: boolean; readings: Record<string, number>; last_seen: number }[]; expect: unknown }[];
  abilities: { profile: HwProfile | null; expect: unknown; scripts: Record<string, string>; cut: boolean }[]; lane: { restarts: number[]; expect: string }[]; may: Record<string, [boolean, boolean]> };
const DAY = 86400;
function shop(): { h: LiveHardware; bus: PracticeBus; clock: { t: number } } { const clock = { t: vec.now }, bus = new PracticeBus([...PRACTICE_HARDWARE]); return { h: new LiveHardware(bus, "main", () => clock.t), bus, clock }; }

test("device profiles: the self-test and the weight a scale means are the same here and in the cloud", () => {
  const v = vec as unknown as { makers: { profile: MkProfile; expect: Record<string, boolean>; taken: { maker: string; model: string }[]; mark: string }[]; reads: { rule: MkRead; line: string; grams: number | null }[] };
  assert.ok(v.makers.length > 40 && v.reads.length === 120); for (const m of v.makers) { assert.deepEqual(mkSelfTest(m.profile, m.taken), m.expect, JSON.stringify(m.profile)); assert.equal(mkMark(m.profile), m.mark); } for (const r of v.reads) assert.equal(mkReadLine(r.rule, r.line), r.grams, JSON.stringify(r));
});
test("a profile is sent only as it passed the self-test; a change starts again", () => {
  const k = new MakerKit(), p: MkProfile = { maker: "Acme", model: "P", kind: "receipt_printer", ways: ["usb"], standard: "esc_pos", width_mm: 80 }, x = k.save(p)!; assert.ok(!k.send(x.id)); assert.ok(k.test(x.id)); k.save({ ...p, width_mm: 58 }, x.id); assert.ok(!k.send(x.id)); assert.ok(k.test(x.id) && k.send(x.id)); assert.equal(x.state, "sent"); assert.ok(!k.remove(x.id));
  const y = k.save({ ...p, model: " p " })!; assert.ok(!k.test(y.id)); assert.equal(y.result!.free, false); assert.equal(hwAbilities(mkSettings(p))["width_mm"], 80);
});
test("the hardware rules answer as the Python reference does", () => {
  for (const c of vec.warnings) assert.deepEqual(hwWarnings(c.readings, c.last_seen, vec.now), c.expect);
  for (const c of vec.morning) assert.deepEqual(hwMorning(c.devices, vec.now), c.expect);
  for (const c of vec.abilities) { const can = hwAbilities(c.profile); assert.deepEqual(can, c.expect); assert.equal(hwOffers(can, "cut"), c.cut); for (const [s, how] of Object.entries(c.scripts)) assert.equal(hwPrintAs(can, s), how); }
  for (const c of vec.lane) assert.equal(hwLane(c.restarts, vec.now), c.expect);
  for (const [r, [a, b]] of Object.entries(vec.may)) assert.deepEqual([hwMayChange(r), hwMayAllowAgain(r)], [a, b]);
});

test("plug in and it works: found, recognised, tested; the next of the same model needs no setup; an unknown one works in plain mode", () => {
  const { h } = shop();
  assert.equal(h.find().length, 7);
  const a = h.add("P-0001", "front", "manager"); assert.ok(a.ok && a.device.role === "receipt_printer" && !a.device.broken && !h.can(a.device).plain);
  assert.equal(h.find().length, 6); assert.equal(h.profiles.size, 1);
  const b = h.add("P-0002", "kitchen", "owner", "kitchen_printer"); assert.ok(b.ok && b.device.role === "kitchen_printer"); assert.equal(h.profiles.size, 1);
  const c = h.add("P-0005", "stock", "owner"); assert.ok(c.ok && h.can(c.device).plain && hwPrintAs(h.can(c.device), "Arab") === "picture");
  assert.deepEqual(h.add("P-0003", "front", "cashier"), { ok: false, why: "not_allowed" });
  assert.deepEqual(h.add("P-0003", "front", "owner", "scale"), { ok: false, why: "wrong_role" });
  assert.deepEqual(h.byPlace().map((g) => g.place), ["front", "kitchen", "stock"]);
});

test("a replacement keeps the role, the place, the rules and the history; lost hardware never comes back without the owner", () => {
  const { h, clock } = shop();
  const a = h.add("P-0001", "kitchen", "owner", "kitchen_printer"); if (!a.ok) throw new Error(a.why); a.device.rules["drinks"] = "yes";
  clock.t += DAY; const r = h.replace("P-0001", "P-0007", "manager"); if (!r.ok) throw new Error(r.why);
  assert.deepEqual([r.device.role, r.device.place, r.device.rules["drinks"], h.devices.length], ["kitchen_printer", "kitchen", "yes", 1]);
  assert.deepEqual(r.device.history.map((x) => x.what), ["added", "tested", "replaced", "added", "tested"]);
  assert.ok(h.remove("P-0007", "stolen", "manager").ok); assert.ok(!h.find().some((f) => f.serial === "P-0007"));
  assert.deepEqual(h.add("P-0007", "front", "owner"), { ok: false, why: "blocked" });
  assert.equal(h.allowAgain("P-0007", "manager"), false); assert.equal(h.allowAgain("P-0007", "owner"), true); assert.ok(h.add("P-0007", "front", "owner").ok);
});

test("the morning check, the warnings, moving the whole site, and one hanging device never touching another", () => {
  const { h, bus, clock } = shop();
  h.add("P-0001", "front", "owner"); h.add("P-0003", "front", "owner"); assert.deepEqual(h.morning(), { ready: true, fix: [] });
  assert.deepEqual(h.reading("P-0001", { paper_percent: 8 }), ["paper_low"]); assert.deepEqual(h.morning().fix, [{ id: "P-0001", fix: "paper_low" }]);
  assert.equal(h.moveSite("new shop", "cashier"), 0); assert.equal(h.moveSite("new shop", "owner"), 2); assert.equal(h.byPlace()[0]!.devices.length, 2);
  const other = JSON.stringify(h.get("P-0003")); for (let i = 0; i < 3; i++) assert.equal(h.hung("P-0001", clock.t + i), "restart"); assert.equal(h.hung("P-0001", clock.t + 4), "stand_in");
  assert.equal(JSON.stringify(h.get("P-0003")), other); assert.ok(h.get("P-0001")!.broken);
  bus.fails.add("P-0003"); assert.equal(h.test("P-0003", "cashier"), false); assert.ok(h.get("P-0003")!.broken);
});

test("the speed targets are met on practice hardware, with a crowded site (D41)", () => {
  const many: HwFound[] = Array.from({ length: 500 }, (_, i) => ({ ...PRACTICE_HARDWARE[i % 7]!, serial: `S-${i}` })), h = new LiveHardware(new PracticeBus(many), "big", () => vec.now), T = DRIVERS.speed_targets_ms!;
  const ms = (f: () => void): number => { const a = performance.now(); f(); return performance.now() - a; };
  for (let i = 0; i < 300; i++) h.add(`S-${i}`, "front", "owner");
  assert.ok(ms(() => h.find()) < T["find_first_device"]!); assert.ok(ms(() => h.add("S-300", "stock", "owner")) < T["pair"]!);
  assert.ok(ms(() => h.reading("S-3", { battery_percent: 40 })) < T["scan_to_screen"]!); assert.ok(ms(() => h.test("S-0", "owner")) < T["print_after_confirmed"]!); assert.ok(ms(() => { h.get("S-1")!.restarts = [vec.now, vec.now, vec.now]; h.hung("S-1"); }) < T["stand_in_switch"]!); assert.ok(ms(() => h.morning()) < T["app_ready"]!);
});
test("a checked model shows on Works with LynkOmni beside its kind, and nowhere else", async () => {
  const { worksWithHtml } = await import("../src/site.js"); type P = Parameters<typeof worksWithHtml>;
  const d = { products: [], hardware: [{ id: "scale", by: ["usb"], std: [], used: [] }, { id: "speaker", by: ["usb"], std: [], used: [] }] }, L = { t: (k: string) => k, lang: "en", icon: () => "", go: "" } as unknown as P[1];
  const none = worksWithHtml(d as unknown as P[0], L); assert.ok(!none.includes("ws_wo_model<"));
  const one = worksWithHtml({ ...d, models: [{ kind: "scale", name: "Acme S-2" }] } as unknown as P[0], L); assert.equal(one.split("ws_wo_model<").length, 2); assert.equal(one.split("Acme S-2").length, 2);
});
test("Printing under the Hardware page: my own private papers only, a yes from somebody else, and practice that adds up", async () => {
  const { dqSeen, practicePrinting, printingAct, printingHtml } = await import("../src/printview.js"), now = Math.floor(Date.now() / 1000), A = practicePrinting(() => now, "me");
  const L = { t: (k: string, v: Record<string, string | number> = {}) => `${k}${Object.values(v).join("/")}`, icon: () => "", when: () => "", role: "owner", primary: "", secondary: "", n: String, me: "me", day: () => "", money: String, decimals: 2, team: (x: string) => x };
  const s = printingHtml(A, L); for (const w of ["dq_w_owner", "dq_w_yes", "dq_w_look", "dq_u_going10/40"]) assert.ok(s.includes(w), w);                                                      // 25 % of 40
  assert.equal(A.F.report(new Date(now * 1000).toISOString().slice(0, 7)).teams.length > 0, true); assert.equal(dqSeen(A.F, "other", "staff").filter((j) => j.waits === "owner").length, 0); assert.ok(!printingHtml(A, { ...L, me: "other", role: "staff" }).includes("dq_month"));
  const pay = A.F.jobs.find((j) => j.doc === "payslip")!, over = A.F.jobs.find((j) => j.waits === "yes")!; printingAct(A, `dq:here:${pay.n}`, "other", "staff", L); assert.equal(pay.waits, "owner"); printingAct(A, `dq:here:${pay.n}`, "me", "staff", L); assert.equal(pay.state, "confirmed"); printingAct(A, `dq:yes:${over.n}`, "me", "staff", L); assert.equal(over.waits, "yes"); printingAct(A, `dq:yes:${over.n}`, "me", "owner", L); assert.equal(over.state, "confirmed");
});
test("Printing is set up on the page: my printers, a printer by its address, who has it, a limit, an app, a list and a site like another", async () => {
  const { practicePrinting, printingAct, printingHtml, printingInput } = await import("../src/printview.js"), now = Math.floor(Date.now() / 1000), A = practicePrinting(() => now, "ana");
  const L = { t: (k: string, v: Record<string, string | number> = {}) => `${k}${Object.values(v).join("/")}`, icon: () => "", when: () => "", role: "owner", primary: "", secondary: "", n: String, me: "ana", day: () => "", money: (n: number) => `$${n}`, decimals: 2, team: (x: string) => x };
  const go = (a: string, f: Record<string, string> = {}): string => { for (const [k, v] of Object.entries(f)) printingInput(A, `dq:${k}`, v); printingAct(A, `dq:${a}`, "ana", "owner", L); const s = A.W.said; return s ? `${s.ok ? "ok" : s.text}` : ""; }, F = A.F;
  assert.ok(!printingHtml(A, { ...L, role: "staff" }).includes("dq_limits")); assert.deepEqual(F.mine(A.me).map((x) => [x.p.id, x.first]), [["p2", true]]); assert.equal(go("add", { add: "p3" }), "ok"); assert.equal(go("first:p3"), "ok"); assert.deepEqual(F.mine(A.me).map((x) => x.p.id), ["p3", "p2"]); assert.equal(go("off:p3"), "ok");
  go("tab:printers"); assert.equal(go("put", { name: "Office 3", address: "192.168.1.999", kind: "office_printer", site: "", place: "office", pr_mono: "1.25" }), "dq_x_address"); go("tick:both"); assert.equal(go("put", { address: "192.168.1.20", pr_mono2: "0.8" }), "ok"); const p = F.printers.at(-1)!; assert.deepEqual([p.site, p.both, p.cost], ["main", true, { mono: 1250, color: 1250, both: { mono: 800, color: 800 } }]);   // 1.25 for 100 pages = 125 cents: 1.25 cents, or 1250 thousandths, a page
  go(`edit:${p.id}`); assert.equal(A.W.f["pr_mono"], "1.25"); assert.equal(go(`save:${p.id}`, { name: "" }), "dq_x_nothing"); assert.equal(go(`save:${p.id}`, { name: "Office 4", pr_mono: "x" }), "dq_x_number"); assert.equal(go(`save:${p.id}`, { pr_mono: "1.25" }), "ok"); assert.equal(F.get(p.id)!.name, "Office 4");
  go(`edit:${p.id}`); assert.equal(go(`give:${p.id}`, { gkind: "person", gperson: "@Ben.K" }), "ok"); assert.deepEqual(F.gives.at(-1), { printer: p.id, kind: "person", to: "ben.k", first: false }); assert.ok(printingHtml(A, L).includes("@ben.k\u2069")); assert.equal(go(`back:person:ben.k:${p.id}`), "ok"); assert.equal(go(`gone:${p.id}`), "ok"); assert.equal(F.get(p.id), undefined);
  go("tab:limits"); assert.equal(go("capset", { lkind: "person", lperson: "", lby: "money", lmost: "25.00" }), "dq_x_person"); assert.equal(go("capset", { lperson: "ana" }), "ok"); assert.ok(printingHtml(A, L).includes("dq_used$0/$2500")); assert.equal(go("capset", { lby: "pages", lmost: "ten" }), "dq_x_number"); assert.equal(go("capoff:person:money:ana"), "ok");
  go("tab:apps"); assert.ok(printingHtml(A, L).includes("dq:appon:app:Stock Labels")); assert.equal(go("appon:app:Stock Labels"), "ok"); assert.deepEqual(F.apps(), { may: ["lynkomni", "app:Stock Labels"], asked: [] });
  go("tab:moving"); assert.equal(go("movein", { list: "A,192.168.1.1,M,North,office_printer\nB,192.168.1.1,M,North,office_printer\nC,here,M,North,office_printer\nD,192.168.1.4,M,North,robot" }), "dq_x_other"); assert.deepEqual(A.W.rows.map((r) => `${r.row}${r.what}`), ["2twice", "3address", "4missing"]); assert.equal(F.printers.length, 3); assert.equal(go("movein", { list: "A;192.168.1.1;M;North;emk_hw_label_printer" }), "ok"); assert.equal(F.printers.length, 4);
  assert.equal(go("likeit", { from: "North", newsite: "South" }), "ok"); assert.equal(F.wanted.length, 1); assert.equal(go("arrive:0", { at0: "10.0.0.7" }), "ok"); assert.deepEqual([F.wanted.length, F.printers.at(-1)!.site, F.printers.at(-1)!.address], [0, "South", "10.0.0.7"]);
  go("tab:changes"); const s = printingHtml(A, L); assert.ok(s.includes("dq_moving: dv_h_added") && s.includes("dq_limits: dq_removed")); assert.ok(!s.includes("released"));
  const own = F.jobs.find((j) => j.doc === "contract")!, pay = F.jobs.find((j) => j.doc === "payslip")!; go(`ask:${own.n}`); assert.equal(go(`help:${own.n}`, { helper: "ana" }), "dq_x_person"); assert.equal(go(`help:${own.n}`, { helper: "ben.k" }), "ok"); assert.equal(go(`help:${pay.n}`, { helper: "ben.k" }), "dq_x_self_only"); assert.equal(go("chosen"), "dq_x_choose"); go(`tick:j${own.n}`); assert.equal(go("chosen", { at: "p3" }), "ok"); assert.deepEqual([own.state, own.printer], ["confirmed", "p3"]);
});
