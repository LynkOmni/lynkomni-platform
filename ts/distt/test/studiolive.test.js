// Own apps and spaces (build section 11): a repair shop and a school trip, with every figure worked by hand beside it.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { LiveFlow } from "../src/flowlive.js";
import { stFlowDoor } from "../src/studioflow.js";
import { LiveStudio, stNames, stProblems, stShaped, stValueBad } from "../src/studiolive.js";
const all = { owner: "all", manager: "all", accountant: "all", staff: "all" }, R = ["owner", "manager", "staff"];
const T = (id, fields, x = {}) => ({ id, name: id, fields, steps: [], see: { ...all }, edit: [...R], ...x });
const repair = () => ({ tables: [
        T("jobs", [{ id: "what", name: "What", kind: "text", required: true }, { id: "who", name: "Customer", kind: "link", to: "customer" }, { id: "hours", name: "Hours", kind: "number", places: 1, min: 0, max: 400 }, { id: "rate", name: "Rate", kind: "money", hidden: ["staff"] },
            { id: "labour", name: "Labour", kind: "formula", expr: "{hours} * {rate}", money: true, hidden: ["staff"] }, { id: "parts", name: "Parts", kind: "rollup", from: "parts", via: "job", sum: "cost" }, { id: "total", name: "Total", kind: "formula", expr: "{labour} + {parts} * 1.18", money: true, hidden: ["staff"] },
            { id: "in", name: "In", kind: "date" }, { id: "out", name: "Out", kind: "date" }, { id: "days", name: "Days", kind: "formula", expr: "days({in}, {out})" }, { id: "fixed_by", name: "Fixed by", kind: "person" }], { steps: [{ id: "new", name: "New", to: ["check"], who: ["owner", "manager", "staff"], needs: ["hours"] }, { id: "check", name: "Check", to: ["done", "new"], who: ["owner", "manager"], approve: true }, { id: "done", name: "Done", to: [], who: [] }] }),
        T("parts", [{ id: "name", name: "Part", kind: "text", required: true }, { id: "job", name: "Job", kind: "link", to: "jobs", required: true }, { id: "cost", name: "Cost", kind: "money", min: 0 }]),
    ] });
function shop() {
    const X = new LiveStudio({ list: (k, who) => (k === "customer" ? [{ id: "c1", name: "Ama" }, ...(who === "lin" ? [] : [{ id: "c2", name: "Bo" }])] : []) });
    let clock = 0;
    X.now = () => ++clock;
    X.people = [{ id: "grace", name: "Grace", role: "owner", teams: [] }, { id: "ana", name: "Ana", role: "manager", teams: ["floor"] }, { id: "kofi", name: "Kofi", role: "accountant", teams: ["office"] }, { id: "lin", name: "Lin", role: "staff", teams: ["floor"] }, { id: "sam", name: "Sam", role: "staff", teams: [] }];
    const m = X.make("ana", "Repairs", "ui-tool", repair());
    assert.ok(m.ok);
    const app = m.ok ? m.app.id : "";
    go(X, app);
    return { X, app };
}
const go = (X, app) => { assert.deepEqual(X.tryOut(app, "ana").ok, true); assert.ok(X.send(app, "ana").ok); assert.ok(X.approve(app, "grace").ok); };
const why = (x) => (x.ok ? "ok" : x.why);
const add = (X, app, table, who, v) => { const r = X.add(app, table, who, v); assert.ok(r.ok, JSON.stringify(r)); return r.ok ? r.row.id : ""; };
test("nothing goes live untried, unsent or approved by its own maker", () => {
    const { X } = shop(), m = X.make("ana", "Trips", "", repair()), id = m.ok ? m.app.id : "";
    assert.equal(why(X.send(id, "ana")), "tried");
    assert.ok(X.tryOut(id, "ana").ok);
    const d = repair();
    d.tables[1].name = "Spare parts";
    assert.ok(X.edit(id, "ana", d).ok);
    assert.equal(why(X.send(id, "ana")), "tried");
    assert.ok(X.tryOut(id, "ana").ok);
    assert.ok(X.send(id, "ana").ok);
    assert.equal(why(X.edit(id, "ana", d)), "state");
    assert.equal(why(X.approve(id, "ana")), "own");
    assert.equal(why(X.approve(id, "kofi")), "role");
    assert.equal(why(X.add(id, "jobs", "ana", { what: "x" })), "live");
    assert.ok(X.approve(id, "grace").ok);
    assert.equal(why(X.make("lin", "Mine", "")), "role");
    assert.equal(why(X.make("ana", " trips ", "")), "double");
});
test("sums are exact: hours, money, linked parts and days, rounded once", () => {
    const { X, app } = shop(), j = add(X, app, "jobs", "ana", { what: "Pump", hours: 25, rate: 4333, in: "2026-02-27", out: "2026-03-02" });
    add(X, app, "parts", "lin", { name: "Seal", job: j, cost: 1250 });
    add(X, app, "parts", "lin", { name: "Bolt", job: j, cost: 335 });
    // 2.5 h x 4,333 = 10,832.5, rounded to 10,833. Parts 1,250 + 335 = 1,585. 1,585 x 1.18 = 1,870.3. Total 10,833 + 1,870.3 = 12,703.3, so 12,703. 27 Feb to 2 Mar 2026 is 3 days.
    const v = X.list(app, "jobs", "ana")[0].v;
    assert.deepEqual([v["labour"], v["parts"], v["total"], v["days"]], [10833, 1585, 12703, 3]);
    X.digits = 2;
    assert.deepEqual([X.list(app, "jobs", "ana")[0].v["labour"], X.list(app, "jobs", "ana")[0].v["total"]], [10833, 12703]); // 2.5 x 43.33 = 108.325 is 108.33: the same whole cents
    const e = add(X, app, "jobs", "ana", { what: "Empty" }), w = X.list(app, "jobs", "ana").find((x) => x.row.id === e).v;
    assert.deepEqual([w["labour"], w["total"], w["parts"], w["days"]], [null, null, 0, null]);
});
test("a formula is read whole or not at all", () => {
    assert.deepEqual(stNames("({a}+2.5)*-{b}/days({c},{d})"), ["a", "b", "c", "d"]);
    for (const x of ["", "{a}+", "2 3", "{a", "a+1", "days({a})", "({a}", "{a};1", "{a}**2", "1e9", "{A}"])
        assert.equal(stNames(x), null, x);
    const { X, app } = shop(), d = repair();
    d.tables[0].fields.push({ id: "split", name: "Split", kind: "formula", expr: "{rate} / ({hours} - {hours})", money: true, hidden: ["staff"] });
    X.edit(app, "ana", d);
    go(X, app);
    add(X, app, "jobs", "ana", { what: "Pump", hours: 10, rate: 100 });
    assert.equal(X.list(app, "jobs", "ana")[0].v["split"], null);
});
test("a wrong plan names every mistake at its place", () => {
    const bad = (f) => { const d = repair(); f(d); return stProblems(d).map((b) => `${b.table}.${b.field}:${b.why}`); }, F = (d, id) => d.tables[0].fields.find((f) => f.id === id);
    assert.deepEqual(bad(() => undefined), []);
    assert.deepEqual(bad((d) => { F(d, "labour").expr = "{total}"; }), ["jobs.labour:circle", "jobs.total:circle"]);
    assert.deepEqual(bad((d) => { F(d, "labour").expr = "{what}*2"; }), ["jobs.labour:formula"]);
    assert.deepEqual(bad((d) => { delete F(d, "total").hidden; }), ["jobs.total:roles"]); // the total would give the hidden rate away
    assert.deepEqual(bad((d) => { F(d, "rate").required = true; }), ["jobs.rate:roles"]);
    assert.deepEqual(bad((d) => { F(d, "parts").via = "name"; }), ["jobs.parts:link"]);
    assert.deepEqual(bad((d) => { F(d, "who").to = "moon"; }), ["jobs.who:link"]);
    assert.deepEqual(bad((d) => { d.tables[0].steps[1].to = ["new"]; }), ["jobs.:steps"]);
    assert.deepEqual(bad((d) => { d.tables[0].fields.push({ id: "c", name: "C", kind: "choice", choices: ["a", "a"] }); }), ["jobs.c:choices"]);
    assert.deepEqual(bad((d) => { d.tables = []; }), [".:empty"]);
});
test("each value fits its field, or says why", () => {
    const n = { id: "n", name: "N", kind: "number", min: 0, max: 10 };
    assert.deepEqual([stValueBad(n, 5), stValueBad(n, -1), stValueBad(n, 11), stValueBad(n, 1.5), stValueBad(n, "5"), stValueBad({ ...n, required: true }, null)], ["", "low", "high", "number", "number", "needed"]);
    const d = { id: "d", name: "D", kind: "date" };
    assert.deepEqual([stValueBad(d, "2026-02-28"), stValueBad(d, "2026-02-29"), stValueBad(d, "28/02/2026")], ["", "date", "date"]);
});
test("a role sees only what it may, and a hidden field is not in the answer, the search, the history or the totals", () => {
    const { X, app } = shop(), j = add(X, app, "jobs", "ana", { what: "Pump", hours: 10, rate: 500 });
    assert.ok(X.change(j, "ana", { rate: 600 }, 1).ok);
    const v = X.list(app, "jobs", "lin")[0].v;
    assert.ok(!("rate" in v) && !("labour" in v) && !("total" in v) && v["hours"] === 10);
    assert.equal(X.history(j, "lin").some((n) => n.field === "rate"), false);
    assert.equal(X.history(j, "ana").some((n) => n.field === "rate"), true);
    assert.deepEqual(X.totals(app, "jobs", "lin", "step", "rate").groups, []);
    assert.deepEqual(why(X.change(j, "lin", { rate: 1 }, 2)), "needs");
    assert.equal(why(X.add(app, "jobs", "kofi", { what: "x" })), "role");
    assert.equal(why(X.change(j, "kofi", { hours: 1 }, 2)), "role");
    const d = repair();
    d.tables[0].see.staff = "own";
    X.edit(app, "ana", d);
    go(X, app);
    assert.equal(X.list(app, "jobs", "lin").length, 0);
    assert.equal(why(X.change(j, "lin", { hours: 5 }, 2)), "unknown");
    assert.ok(X.change(j, "ana", { fixed_by: "lin" }, 2).ok);
    assert.equal(X.list(app, "jobs", "lin").length, 1);
    assert.equal(X.list(app, "jobs", "sam").length, 0);
});
test("a link goes only to a record the person may see", () => { const { X, app } = shop(); add(X, app, "jobs", "ana", { what: "a", who: "c2" }); assert.equal(why(X.add(app, "jobs", "lin", { what: "b", who: "c2" })), "needs"); add(X, app, "jobs", "lin", { what: "b", who: "c1" }); });
test("steps: what is needed first, another pair of eyes, and nothing changes once it is done", () => {
    const { X, app } = shop(), j = add(X, app, "jobs", "ana", { what: "Pump" });
    assert.equal(why(X.move(j, "ana", "done")), "step");
    assert.equal(why(X.move(j, "ana", "check")), "needs");
    assert.ok(X.change(j, "ana", { hours: 10 }, 1).ok);
    assert.ok(X.move(j, "ana", "check").ok);
    assert.equal(why(X.move(j, "ana", "done")), "own");
    assert.equal(why(X.move(j, "lin", "done")), "role");
    assert.deepEqual([X.waiting("ana").length, X.waiting("grace").length, X.waiting("lin").length], [0, 1, 0]);
    assert.ok(X.move(j, "grace", "done").ok);
    assert.equal(X.waiting("grace").length, 0);
    assert.equal(why(X.change(j, "grace", { hours: 1 }, 9)), "locked");
    assert.equal(why(X.remove(j, "grace")), "locked");
});
test("two people at once: different fields both stay, the same field is kept both and settled by a third", () => {
    const { X, app } = shop(), j = add(X, app, "jobs", "ana", { what: "Pump", hours: 10 });
    assert.ok(X.change(j, "ana", { hours: 20 }, 1).ok);
    const a = X.change(j, "lin", { what: "Water pump" }, 1);
    assert.ok(a.ok && a.clashes.length === 0);
    const b = X.change(j, "lin", { hours: 30 }, 1);
    assert.ok(b.ok && b.clashes.length === 1);
    const row = X.rows[0];
    assert.deepEqual([row.v["what"], row.v["hours"]], ["Water pump", 20]);
    const id = b.ok ? b.clashes[0].id : 0;
    assert.equal(why(X.settle(id, "ana", "mine")), "own");
    assert.equal(why(X.settle(id, "sam", "mine")), "role");
    assert.ok(X.settle(id, "grace", "mine").ok);
    assert.equal(row.v["hours"], 30);
    assert.equal(why(X.settle(id, "grace", "mine")), "unknown");
});
test("a new version leaves nobody behind: records that no longer fit are named before it can be sent", () => {
    const { X, app } = shop(), j = add(X, app, "jobs", "ana", { what: "Pump", hours: 390 });
    add(X, app, "jobs", "ana", { what: "Fan", hours: 20 });
    const d = repair();
    d.tables[0].fields.find((f) => f.id === "hours").max = 100;
    X.edit(app, "ana", d);
    const t = X.tryOut(app, "ana");
    assert.ok(!t.ok && t.why === "fits");
    assert.deepEqual(!t.ok && t.bad, [{ table: "jobs", field: "hours", why: "row:1" }]);
    add(X, app, "jobs", "ana", { what: "Still working on the old version" });
    assert.ok(X.change(j, "ana", { hours: 90 }, 1).ok);
    go(X, app);
    assert.equal(X.app(app).versions.filter((v) => v.state === "live").length, 1);
    assert.equal(why(X.change(j, "ana", { hours: 101 }, 2)), "needs");
    // a field taken away keeps what was written; put back, it is there again
    const less = repair();
    less.tables[0].fields = less.tables[0].fields.filter((f) => f.id !== "in" && f.id !== "days");
    const k = add(X, app, "jobs", "ana", { what: "Dated", in: "2026-01-05" });
    X.edit(app, "ana", less);
    go(X, app);
    assert.ok(!("in" in X.list(app, "jobs", "ana").find((x) => x.row.id === k).v));
    X.edit(app, "ana", repair());
    go(X, app);
    assert.equal(X.list(app, "jobs", "ana").find((x) => x.row.id === k).v["in"], "2026-01-05");
});
test("five hundred at once: good rows go in, the others come back with their reason", () => {
    const { X, app } = shop();
    const d = repair();
    d.tables[0].fields[0].unique = true;
    X.edit(app, "ana", d);
    go(X, app);
    const rows = Array.from({ length: 500 }, (_, i) => ({ what: `Job ${i % 10 === 9 ? i - 1 : i}`, hours: i % 25 === 0 ? 500 : 10 }));
    // 50 rows (9, 19 ... 499) repeat the name before them; 20 rows (0, 25 ... 475) have too many hours. None is both, and no repeated row follows a refused one (8, 18 ... are never 25 x n).
    const r = X.addMany(app, "jobs", "ana", rows);
    assert.deepEqual([r.added.length, r.left.length, r.left.filter((x) => x.bad[0].why === "double").length, r.left.filter((x) => x.bad[0].why === "high").length], [430, 70, 50, 20]);
    assert.deepEqual([r.added[0].no, r.added[429].no], [1, 430]);
});
test("nothing others point to is removed, and what is removed comes back unless its name was taken", () => {
    const { X, app } = shop(), j = add(X, app, "jobs", "ana", { what: "Pump" }), p = add(X, app, "parts", "lin", { name: "Seal", job: j, cost: 5 });
    assert.equal(why(X.remove(j, "ana")), "linked");
    assert.ok(X.remove(p, "lin").ok);
    assert.equal(X.list(app, "jobs", "ana")[0].v["parts"], 0);
    assert.ok(X.remove(j, "ana").ok);
    assert.equal(X.list(app, "jobs", "ana", "", true).length, 1);
    assert.ok(X.restore(j, "ana").ok);
    assert.ok(X.restore(p, "lin").ok);
    assert.equal(X.list(app, "jobs", "ana")[0].v["parts"], 5);
});
test("totals add up to the list, and say so when a person sees only a part", () => {
    const { X, app } = shop(), d = repair();
    d.tables[0].see.staff = "own";
    X.edit(app, "ana", d);
    go(X, app);
    for (const [w, h] of [["ana", 10], ["ana", 15], ["lin", 7]])
        add(X, app, "jobs", w, { what: `${w}${h}`, hours: h });
    assert.ok(X.move(X.rows[0].id, "ana", "check").ok);
    assert.deepEqual(X.totals(app, "jobs", "grace", "step", "hours"), { groups: [{ key: "new", count: 2, sum: 22 }, { key: "check", count: 1, sum: 10 }], count: 3, sum: 32, part: false });
    const l = X.totals(app, "jobs", "lin", "step", "hours");
    assert.deepEqual([l.count, l.sum, l.part], [1, 7, true]);
});
test("a plan moves to another business without a single record, and a broken one is refused", () => {
    const { X, app } = shop();
    add(X, app, "jobs", "ana", { what: "Secret pump" });
    const text = X.plan(app);
    assert.ok(!text.includes("Secret") && !text.includes("\"ana\"") && !text.includes("\"lin\""));
    const p = LiveStudio.readPlan(text);
    assert.deepEqual(p.def, repair());
    for (const x of ["", "[]", "{}", text.replace("{hours} * {rate}", "{hours} *")])
        assert.equal(LiveStudio.readPlan(x), null);
});
test("whoever listens is told what happened, never what was written", () => { const { X, app } = shop(), heard = []; X.on = (e) => { heard.push(e); }; const j = add(X, app, "jobs", "ana", { what: "Pump", hours: 10 }); X.change(j, "ana", { hours: 20 }, 1); X.move(j, "ana", "check"); assert.equal(heard.length, 3); assert.ok(!JSON.stringify(heard).includes("Pump")); });
test("a space gathers, it never gives: each person sees only what their role may open", () => {
    const { X, app } = shop();
    X.may = (role, s) => role !== "staff" || s !== "lynkacc";
    const base = { name: "Shop floor", items: [{ kind: "service", id: "lynkpos" }, { kind: "service", id: "lynkacc" }, { kind: "own", id: app }], roles: [], teams: ["floor"], people: ["kofi"], note: "" };
    assert.equal(why(X.saveSpace("lin", base)), "role");
    assert.equal(why(X.saveSpace("ana", { ...base, items: [] })), "empty");
    assert.equal(why(X.saveSpace("ana", { ...base, teams: [], people: [] })), "roles");
    const s = X.saveSpace("ana", base);
    assert.ok(s.ok);
    assert.equal(why(X.saveSpace("ana", base)), "double");
    assert.deepEqual([X.mySpaces("ana")[0]?.items.length, X.mySpaces("lin")[0]?.items.length, X.mySpaces("kofi")[0]?.items.length, X.mySpaces("sam").length], [3, 2, 3, 0]);
    const d = repair();
    for (const t of d.tables) {
        t.see.staff = "none";
        t.edit = ["owner", "manager"];
    }
    d.tables[0].steps[0].who = ["owner", "manager"];
    X.edit(app, "ana", d);
    go(X, app);
    assert.deepEqual(X.mySpaces("lin")[0].items, [{ kind: "service", id: "lynkpos" }]);
    assert.ok(X.saveSpace("ana", { ...base, id: s.ok ? s.space.id : "", items: [{ kind: "service", id: "lynkacc" }] }).ok);
    assert.equal(X.mySpaces("lin").length, 0);
    assert.equal(why(X.dropSpace("lin", "x")), "role");
});
test("a plan from outside is asked what it is before it is read", () => { assert.ok(stShaped(repair())); for (const f of [(d) => { d.tables[0]["run"] = 1; }, (d) => { d.tables[0].fields[0]["min"] = "1"; }, (d) => { delete d.tables[0].see.staff; }, (d) => { d.tables.push(null); }]) {
    const d = repair();
    f(d);
    assert.equal(stShaped(d), false);
    assert.equal(LiveStudio.readPlan(JSON.stringify({ name: "x", tables: d.tables })), null);
} });
test("LynkFlow: a job that reaches the check gets its fixer once, as the person, and no automation ever says the yes", () => {
    const { X, app } = shop(), F = new LiveFlow(), B = "shop";
    F.now = () => 0;
    for (const [id, role] of [["grace", "owner"], ["ana", "manager"], ["lin", "staff"]])
        F.addPerson({ id, name: id, role, business: B });
    F.addDoor(stFlowDoor(B, X, (e) => F.emit(e)));
    const live = (who, name, steps, runAs) => { const c = F.create(who, { name, trigger: "flow_event", steps, ...(runAs ? { runAs } : {}) }); assert.ok(c.ok, JSON.stringify(c)); F.simulate(who, c.id, [{ id: "t", kind: "flow_event", business: B, record: "none", data: { kind: "x" } }]); assert.ok(F.submit(who, c.id).ok); assert.ok(F.approve("grace", c.id).ok); assert.ok(F.publish("grace", c.id).ok); };
    live("ana", "Give it to Lin", [{ kind: "condition", field: "kind", op: "eq", value: `${app}.jobs.moved` }, { kind: "condition", field: "step", op: "eq", value: "check" }, { kind: "update_field", field: "fixed_by", value: "lin" }]);
    live("ana", "Say yes", [{ kind: "condition", field: "kind", op: "eq", value: `${app}.jobs.moved` }, { kind: "update_field", field: "step", value: "done" }]);
    const j = add(X, app, "jobs", "ana", { what: "Pump", hours: 10 });
    assert.equal(X.rows[0].v["fixed_by"] ?? null, null);
    assert.ok(X.move(j, "ana", "check").ok);
    assert.equal(X.rows[0].v["fixed_by"], "lin");
    assert.equal(X.rows[0].step, "check");
    assert.equal(F.dead.length, 1);
    assert.equal(F.dead[0].why, "rights");
    assert.equal(X.notes.filter((n) => n.field === "fixed_by").length, 1);
    assert.deepEqual(Object.keys(F.doors[0].read(j)).filter((k) => ["rate", "labour", "total"].includes(k)), []);
    assert.deepEqual(F.doors[0].list(`${app}/jobs/check`, ""), [j]);
});
