/** Johnny's tasks for the four office services together (once LynkOps) (catalog/requirements.v1.json OPS-01 to OPS-12; the other eight are in tests/test_johnny_ops.py): one company, Fabrikam
 *  (sample), runs its office on the four services of the bundle together, with its own apps and spaces. TST-001: every expected figure is worked by hand
 *  beside it. Amounts are US cents. Each figure must be the same in every service that shows it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveBooks } from "../src/acclive.js";
import { LiveBoard, bdBooksDoor, bdCrmDoor, type BdFigure, type BdMetric } from "../src/boardlive.js";
import { LiveCRM } from "../src/crmlive.js";
import { LiveDeals } from "../src/deallive.js";
import { reportFigures } from "../src/glreport.js";
import { LiveInvoices } from "../src/invlive.js";
import { LiveFlow, type FwStep } from "../src/flowlive.js";
import { stFlowDoor } from "../src/studioflow.js";
import { LiveStudio, type StDef, type StField, type StRole, type StTable } from "../src/studiolive.js";

const TEAM = [{ id: "omar", role: "owner", team: "" }, { id: "ana", role: "manager", team: "sales" }, { id: "kofi", role: "accountant", team: "" }, { id: "johnny", role: "staff", team: "sales" }, { id: "lin", role: "staff", team: "desk" }];
const why = (r: { ok: boolean; why?: string }): string => (r.ok ? "ok" : r.why!), of = (f: readonly BdFigure[], m: BdMetric): BdFigure => f.find((x) => x.metric === m)!;
function office(day = "2026-12-01") {
  const clock = { day }, today = (): string => clock.day, B = new LiveBooks(TEAM); B.now = () => `${clock.day} 10:00`; const L = new LiveInvoices(TEAM, today); L.link(B); const C = new LiveCRM(TEAM, today), D = new LiveDeals(C, TEAM), S = new LiveBoard(TEAM, () => `${clock.day}T10:00:00Z`); S.join(bdBooksDoor(B, reportFigures)); S.join(bdCrmDoor(D, "omar"));
  D.savePipeline({ id: "P", name: "Direct", chances: { new: 1000, qualified: 2500, proposal: 6000 }, exit: {}, playbook: {} }, "ana");
  const buyer = (name: string, currency = "USD"): { account: string; customer: string } => ({ account: C.addAccount({ name, country: "US" }, "ana").id!, customer: L.addCustomer({ name, currency, terms: "net_30", channels: ["email"], owner: "johnny" }).id! });
  const bill = (customer: string, unit: number, qty = 1, tax = 1000): string => { const d = L.draft({ customer, lines: [{ text: "Work", qty: qty * 1000, unit, tax_bp: tax }] }, "johnny"); let r = L.issue(d.id!, "johnny"); if (!r.ok || !String(r.id).startsWith("INV-")) r = L.approve(d.id!, "ana"); assert.ok(r.ok, r.why); return r.id!; };
  const cash = (customer: string, amount: number, inv: string): void => { assert.ok(L.receive({ customer, currency: "USD", amount, way: "cash", ref: `R ${inv}`, invoices: [inv] }, "johnny").ok); };
  return { clock, B, L, C, D, S, buyer, bill, cash };
}
const every: StTable["see"] = { owner: "all", manager: "all", accountant: "all", staff: "all" }, hands: StRole[] = ["owner", "manager", "staff"];
const people = (): LiveStudio["people"] => [["omar", "owner", []], ["ana", "manager", ["sales"]], ["ben", "manager", []], ["kofi", "accountant", ["office"]], ["lin", "staff", ["desk"]], ["sam", "staff", ["desk"]]].map(([id, role, teams]) => ({ id: id as string, name: id as string, role: role as StRole, teams: teams as string[] }));
const table = (id: string, fields: StField[], x: Partial<StTable> = {}): StTable => ({ id, name: id, fields, steps: [], see: { ...every }, edit: [...hands], ...x });
const returns = (): StDef => ({ tables: [table("returns", [{ id: "no", name: "Number", kind: "text", required: true, unique: true }, { id: "price", name: "Price", kind: "money", min: 0 }, { id: "worn_bp", name: "Worn", kind: "number", min: 0, max: 100 }, { id: "back", name: "Back", kind: "formula", expr: "{price} * (100 - {worn_bp}) / 100", money: true }, { id: "agent", name: "Agent", kind: "person" }, { id: "cost", name: "Cost", kind: "money", hidden: ["staff"] }, { id: "lost", name: "Lost", kind: "formula", expr: "{back} - {cost}", money: true, hidden: ["staff"] }],
  { steps: [{ id: "new", name: "New", to: ["check"], who: [...hands], needs: ["price"] }, { id: "check", name: "Check", to: ["paid", "new"], who: ["owner", "manager"], approve: true }, { id: "paid", name: "Paid", to: [], who: [] }] })] });
const own = (def: StDef = returns(), digits = 2): { X: LiveStudio; app: string } => { const X = new LiveStudio(); X.people = people(); X.digits = digits; const m = X.make("ana", "Returns desk", "", def); assert.ok(m.ok); const app = m.ok ? m.app.id : ""; live(X, app); return { X, app }; };
const live = (X: LiveStudio, app: string): void => { assert.ok(X.tryOut(app, "ana").ok); assert.ok(X.send(app, "ana").ok); assert.ok(X.approve(app, "omar").ok); };

test("OPS-01 one sale, four services, one figure", () => {
  const o = office("2026-12-01"), con = o.buyer("Contoso"), nw = o.buyer("Northwind");
  const open = (name: string, account: string, amount: number): number => { const r = o.D.open({ name, account, pipeline: "P", amount, currency: "USD", close: "2026-12-20" }, "johnny"); assert.ok(r.ok); return Number(r.id); };
  const a = open("Contoso rollout", con.account, 1_200_000), b = open("Northwind desk", nw.account, 850_000), c = open("Contoso support", con.account, 400_000);
  for (const n of [a, b]) for (const to of ["qualified", "proposal", "won"]) assert.ok(o.D.move(n, to, "johnny", to === "won" ? { reason: "price" } : undefined).ok, `${n} ${to}`); assert.ok(o.D.move(c, "qualified", "johnny").ok);
  // 12,000.00 + 10 % = 13,200.00 and 8,500.00 + 10 % = 9,350.00: billed 22,550.00, earned 20,500.00. 10,000.00 comes in, so 12,550.00 is owed.
  const i1 = o.bill(con.customer, 1_200_000); o.bill(nw.customer, 850_000); o.cash(con.customer, 1_000_000, i1); const p = o.S.prepare({ period: "2026-12", compare: "previous_period", currency: "USD", sections: ["pipeline", "revenue", "cash"] }, "ana"); assert.ok(p.ok, p.why); const f = o.S.pack(p.id!)!.figures;
  assert.deepEqual([of(f, "revenue").value, of(f, "cash").value, of(f, "pipeline_open").value, of(f, "pipeline_weighted").value], [2_050_000, 1_000_000, 400_000, 100_000]);          // 25 % of the 4,000.00 still open
  assert.ok(f.every((x) => x.agrees && !x.missing)); assert.equal(o.B.balance("1100"), 1_255_000); assert.equal(o.L.owed(con.customer, "USD") + o.L.owed(nw.customer, "USD"), 1_255_000);
  assert.equal([con, nw].flatMap((x) => [...o.L.statusFor(x.customer)]).reduce((n, x) => n + x.open, 0), 1_255_000); assert.equal(o.D.deals.filter((d) => d.stage === "won").reduce((n, d) => n + d.amount, 0), 2_050_000);
});

test("OPS-02 three hundred customers and six thousand invoices agree to the cent", () => {
  const o = office(), who = Array.from({ length: 300 }, (_, i) => o.L.addCustomer({ name: `Buyer ${i}`, currency: "USD", terms: "net_30" }).id!), nos = who.flatMap((c, i) => Array.from({ length: 20 }, (_, j) => o.bill(c, ((i % 10) + 1) * 1000 + j * 10, 1, 0)));
  // Customer i owes 20 x (i mod 10 + 1) x 10.00 + 19.00 (0.10 x (0 + 1 + ... + 19 = 190)). 30 customers for each of 1 to 10: 30 x 20 x 1,000 x 55 = 33,000,000, and 300 x 1,900 = 570,000.
  assert.equal(o.B.balance("1100"), 33_570_000);
  // Every third pays all of it in cash: 100 customers, 10 for each of 1 to 10: 10 x 20 x 1,000 x 55 = 11,000,000, and 100 x 1,900 = 190,000.
  who.forEach((c, i) => { if (i % 3 === 0) assert.ok(o.L.receive({ customer: c, currency: "USD", amount: o.L.owed(c, "USD"), way: "cash", ref: `C${i}` }, "johnny").ok); });
  const owed = who.reduce((n, c) => n + o.L.owed(c, "USD"), 0), seen = who.reduce((n, c) => n + o.L.statusFor(c).reduce((m, x) => m + x.open, 0), 0); assert.deepEqual([owed, seen, o.B.balance("1100"), o.B.balance("1000")], [22_380_000, 22_380_000, 22_380_000, 11_190_000]); assert.equal(o.B.report().balanced, true); assert.equal(new Set(nos).size, 6000);
});

test("OPS-03 costs that come late: the issued pack never moves, and what changed since is named", () => {
  const o = office("2026-11-20"), con = o.buyer("Contoso"); o.bill(con.customer, 400_000, 1, 0); o.clock.day = "2026-12-02"; const pack = (m: string): string => { const p = o.S.prepare({ period: m, compare: "previous_period", currency: "USD", sections: ["revenue", "margin"] }, "ana"); assert.ok(p.ok); assert.ok(o.S.submit(p.id!, "ana").ok); assert.ok(o.S.approve(p.id!, "omar").ok); assert.ok(o.S.issue(p.id!, "omar").ok); return p.id!; };
  const nov = pack("2026-11"); assert.ok(o.B.closePeriod("2026-11", "soft_closed", "kofi").ok); assert.ok(o.S.reproduce(nov, "ana").same);
  // A taxi of 20.00 written down on its own goes to the first open day, 1 December. Late rent of 900.00 that a second person approves stays in November.
  assert.ok(o.B.expense({ date: "2026-11-30", account: "6100", net: 2_000, taxBp: 0, way: "cash", ref: "Taxi", by: "kofi" }).ok); assert.equal(o.B.entries.at(-1)!.date, "2026-12-01"); assert.ok(o.S.reproduce(nov, "ana").same);
  const e = o.B.sendJournal({ date: "2026-11-28", lines: [["6100", 90_000, 0], ["1000", 0, 90_000]], ref: "Late rent", by: "kofi" }); assert.ok(e.ok, String(e.why)); assert.equal(o.B.approvePending(e.id!, "kofi").ok, false); assert.ok(o.B.approvePending(e.id!, "omar").ok); assert.equal(o.B.entries.at(-1)!.date, "2026-11-28");
  const r = o.S.reproduce(nov, "ana"); assert.equal(r.same, false); assert.deepEqual(r.rows!.filter((x) => x.diff).map((x) => [x.metric, x.issued, x.now]), [["operating_expenses", 0, 90_000], ["net_profit", 400_000, 310_000]]); assert.equal(of(o.S.pack(nov)!.figures, "net_profit").value, 400_000, "what the board read stays as it was");
  const f = o.S.pack(pack("2026-12"))!.figures; assert.deepEqual([of(f, "operating_expenses").value, of(f, "operating_expenses").compare, of(f, "revenue").compare], [2_000, 90_000, 400_000]);
});

test("OPS-04 a figure that was changed behind the report is named, never smoothed over", () => {
  const o = office(), con = o.buyer("Contoso"); o.bill(con.customer, 300_000, 1, 0); const door = bdBooksDoor(o.B, (b, q) => { const r = reportFigures(b, q); return r && { ...r, rows: r.rows.map((x) => ({ ...x, amount: x.amount + (x.key.startsWith("4") ? 700 : 0) })) }; }); o.S.join(door);
  const f = o.S.pack(o.S.prepare({ period: "2026-12", compare: "previous_period", currency: "USD", sections: ["revenue"] }, "ana").id!)!.figures[0]!; assert.deepEqual([f.value, f.check, f.agrees, Math.abs(f.diff!)], [300_000, 300_700, false, 700]);          // the records say 3,000.00 and the report 3,007.00
});

test("OPS-05 four hundred returns through an own app, with the approval another person gives", () => {
  const { X, app } = own(); const rows = Array.from({ length: 400 }, (_, i) => ({ no: `R${i}`, price: 1000 + i, worn_bp: i % 4 === 0 ? 25 : 0 })), r = X.addMany(app, "returns", "lin", rows); assert.equal(r.added.length, 400);
  for (const x of r.added) assert.ok(X.move(x.id, "lin", "check").ok); assert.equal(why(X.move(r.added[0]!.id, "lin", "paid")), "role"); assert.equal(X.waiting("ana").length, 400); for (const x of X.waiting("ana")) assert.ok(X.move(x.row.id, "ana", "paid").ok);
  // Back: all prices 400 x 1,000 + (0 + ... + 399) = 400,000 + 79,800 = 479,800. The 100 worn ones (i = 4k) lose a quarter: 1,000 + 4k, a quarter is 250 + k, exact; 100 x 250 + 4,950 = 29,950. 479,800 - 29,950 = 449,850.
  assert.deepEqual(X.totals(app, "returns", "omar", "step", "back"), { groups: [{ key: "paid", count: 400, sum: 449_850 }], count: 400, sum: 449_850, part: false }); assert.equal(why(X.change(r.added[5]!.id, "omar", { price: 1 }, 9)), "locked");
});

test("OPS-06 the margin cannot be found out by staff, whichever way they ask", () => {
  const { X, app } = own(), i = X.add(app, "returns", "ana", { no: "R1", price: 10_000, worn_bp: 10, cost: 6_543 }); assert.ok(i.ok); const id = i.ok ? i.row.id : ""; assert.ok(X.change(id, "ana", { cost: 6_544 }, 1).ok);
  // Back is 100.00 less 10 % = 90.00; lost is 90.00 - 65.44 = 24.56
  assert.equal(X.list(app, "returns", "ana")[0]!.v["lost"], 2_456); const all = JSON.stringify([X.list(app, "returns", "lin").map((x) => x.v), X.history(id, "lin"), X.totals(app, "returns", "lin", "step", "lost"), X.totals(app, "returns", "lin", "cost"), X.list(app, "returns", "lin", "6544")]); for (const n of ["6543", "6544", "2456"]) assert.ok(!all.includes(n), n);
  const sneak = returns(); sneak.tables[0]!.fields.push({ id: "x", name: "X", kind: "formula", expr: "{lost} + 1", money: true }); const e = X.edit(app, "ana", sneak); assert.ok(e.ok && e.bad.some((b) => b.field === "x" && b.why === "roles")); assert.equal(why(X.tryOut(app, "ana")), "field"); assert.equal(X.live(X.app(app)!)!.n, 1);
});

test("OPS-07 a new rule over five thousand records names the thirty-seven that do not fit", () => {
  const { X, app } = own(); for (let i = 0; i < 10; i++) assert.equal(X.addMany(app, "returns", "lin", Array.from({ length: 500 }, (_, k) => ({ no: `R${i * 500 + k}`, price: i * 500 + k < 37 ? 90_001 : 100 }))).added.length, 500);
  const d = returns(); d.tables[0]!.fields[1]!.max = 90_000; X.edit(app, "ana", d); const t = X.tryOut(app, "ana"); assert.ok(!t.ok && t.why === "fits"); assert.equal(!t.ok && t.bad!.length, 37); assert.deepEqual(!t.ok && [t.bad![0]!.why, t.bad![36]!.why], ["row:1", "row:37"]);
  assert.equal(why(X.send(app, "ana")), "tried"); assert.ok(X.add(app, "returns", "lin", { no: "during", price: 95_000 }).ok, "work goes on under the old rule"); for (const r of X.rows.filter((x) => (x.v["price"] as number) > 90_000)) assert.ok(X.change(r.id, "ana", { price: 90_000 }, r.rev).ok); live(X, app); assert.equal(why(X.add(app, "returns", "lin", { no: "after", price: 95_000 })), "needs"); assert.equal(X.rows.length, 5001);
});

test("OPS-08 one app for three companies of the group, and not one record or name crosses", () => {
  const a = own(); a.X.add(a.app, "returns", "lin", { no: "Private-77", price: 4_321 }); const text = a.X.plan(a.app), others = [0, 1, 2].map(() => { const p = LiveStudio.readPlan(text)!; return own(p.def); });
  for (const s of ["Private-77", "4321", "lin", "ana", "omar"]) assert.ok(!text.includes(`"${s}"`) && !text.includes(`:${s}`), s); others.forEach((o, i) => { o.X.addMany(o.app, "returns", "sam", Array.from({ length: i + 1 }, (_, k) => ({ no: `N${k}`, price: 100 }))); }); assert.deepEqual(others.map((o) => o.X.rows.length), [1, 2, 3]); assert.equal(a.X.rows.length, 1); assert.deepEqual(others[2]!.X.list(others[2]!.app, "returns", "omar").map((x) => x.row.no), [1, 2, 3]);
});

test("OPS-09 two people offline on one record for a day: nothing is lost and a third person chooses", () => {
  const { X, app } = own(), r = X.add(app, "returns", "ana", { no: "R1", price: 10_000, worn_bp: 0 }), id = r.ok ? r.row.id : ""; assert.ok(X.change(id, "lin", { price: 9_000, agent: "lin" }, 1).ok); const s = X.change(id, "sam", { price: 8_000, worn_bp: 50 }, 1); assert.ok(s.ok && s.clashes.length === 1); const c = s.ok ? s.clashes[0]! : null!;
  assert.deepEqual([X.rows[0]!.v["price"], X.rows[0]!.v["worn_bp"], X.rows[0]!.v["agent"], c.mine, c.theirs], [9_000, 50, "lin", 8_000, 9_000]); assert.equal(why(X.settle(c.id, "sam", "mine")), "role"); assert.ok(X.settle(c.id, "ana", "mine").ok); assert.equal(X.list(app, "returns", "omar")[0]!.v["back"], 4_000);          // 80.00 half worn is 40.00
  assert.deepEqual(X.history(id, "omar").filter((n) => n.field === "price").map((n) => [n.who, n.from, n.to]), [["lin", 10_000, 9_000], ["ana", 9_000, 8_000]]);
});

test("OPS-10 an automation moves two hundred records on, as the person, and stops where a yes is needed", () => {
  const { X, app } = own(), F = new LiveFlow(), B = "fabrikam"; F.now = () => 0; for (const p of X.people) F.addPerson({ id: p.id, name: p.name, role: p.role, business: B }); F.addDoor(stFlowDoor(B, X, (e) => F.emit(e)));
  const add = (name: string, steps: FwStep[]): void => { const c = F.create("ana", { name, trigger: "flow_event", steps, limit: 1000 }); assert.ok(c.ok, c.why); F.simulate("ana", c.id!, [{ id: "t", kind: "flow_event", business: B, record: "none", data: { kind: "x" } }]); assert.ok(F.submit("ana", c.id!).ok); assert.ok(F.approve("omar", c.id!).ok); assert.ok(F.publish("omar", c.id!).ok); };
  add("Send big ones to the check", [{ kind: "condition", field: "kind", op: "eq", value: `${app}.returns.added` }, { kind: "condition", field: "price", op: "gte", value: 5_000 }, { kind: "update_field", field: "step", value: "check" }]); X.addMany(app, "returns", "lin", Array.from({ length: 200 }, (_, i) => ({ no: `R${i}`, price: i * 50 })));
  // 50 x i is 5,000 or more from i = 100 on: 100 of 200
  assert.deepEqual(X.totals(app, "returns", "omar", "step").groups.map((g) => [g.key, g.count]), [["new", 100], ["check", 100]]); assert.equal(X.notes.filter((n) => n.what === "moved" && n.who === "ana").length, 100); const n = X.notes.length; F.addDoor(stFlowDoor(B, X, () => undefined)); assert.deepEqual(F.doors[0]!.act("update_field", { record: X.waiting("ben")[0]!.row.id, field: "step", value: "paid" }, "k", "ben"), { ok: false, why: "rights" }); assert.equal(X.notes.length, n);
});

test("OPS-11 a dispute quiets the reminders and stands once in every service", () => {
  const o = office("2026-10-01"), con = o.buyer("Contoso"), a = o.bill(con.customer, 200_000, 1, 0), b = o.bill(con.customer, 100_000, 1, 0); o.clock.day = "2026-11-20"; assert.ok(o.L.dispute(a, true, "Wrong goods", "johnny").ok); const t = o.L.tick(); assert.equal(o.L.comms.filter((c) => c.inv === a && c.kind.startsWith("reminder")).length, 0); assert.ok(o.L.comms.some((c) => c.inv === b && c.kind.startsWith("reminder")), JSON.stringify(t));
  assert.deepEqual(o.B.disputes.map((d) => [d.state, d.amount]), [["open", 200_000]]); assert.equal(o.B.aged("customers", "2026-11-20").reduce((n, x) => n + x.disputed, 0), 200_000); assert.ok(o.L.dispute(a, false, "", "johnny").ok); assert.deepEqual(o.B.disputes.map((d) => d.state === "open"), [false]); assert.equal(o.B.balance("1100"), 300_000);
});

test("OPS-12 a space for each team never opens a door its people do not have", () => {
  const { X, app } = own(); X.may = (role, s) => ({ owner: true, manager: true, accountant: s === "lynkacc" || s === "lynkinv", staff: s === "lynkcrm" })[role]; const four = ["lynkacc", "lynkinv", "lynkcrm", "lynkstat"].map((id) => ({ kind: "service" as const, id })), s = X.saveSpace("omar", { name: "Month end", items: [...four, { kind: "own", id: app }], roles: ["owner", "manager", "accountant", "staff"], teams: [], people: [], note: "" }); assert.ok(s.ok);
  assert.deepEqual(["omar", "ana", "kofi", "lin"].map((w) => X.mySpaces(w)[0]!.items.map((i) => (i.kind === "own" ? "own" : i.id)).join(" ")), ["lynkacc lynkinv lynkcrm lynkstat own", "lynkacc lynkinv lynkcrm lynkstat own", "lynkacc lynkinv own", "lynkcrm own"]); X.person("ana")!.role = "staff"; assert.equal(X.mySpaces("ana")[0]!.items.length, 2); assert.equal(why(X.dropSpace("ana", s.ok ? s.space.id : "")), "role");
});
