/** My layouts on the device (LL piece 1; ts/src/planmine.ts, planfile.ts): the day of each, keeping, Deleted layouts, No Deletion, next time, folders, and a layout from a file. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PL_KINDS, plKind, plPut } from "../src/placekinds.js";
import { PlacePlan } from "../src/placeplan.js";
import { plfRead } from "../src/planfile.js";
import { PlanMine } from "../src/planmine.js";
const T = 1769817600, D = 86400;
const make = (tier = "free") => {
    let now = T;
    const l = [], said = [], t = (k, v = {}) => `${k}(${Object.values(v).join()})`, P = new PlacePlan(() => now, (n) => `Table ${n}`), id = P.add("table", 0, 0, { chairs: 4 });
    P.rename(id, "One");
    P.invite([{ name: "Ama", group: "", need: "" }]);
    for (const name of ["Hall", "Garden"]) {
        P.b.name = name;
        l.push({ name, kind: "wedding", book: P.book, last: T });
    }
    const N = new PlanMine({ t, e: (s) => s, n: String, now: () => now, lang: () => "en", act: "x", btn: (a, w) => `<b data-act="${a}">${w}</b>`, raw: (a, w) => `<b data-act="${a}">${w}</b>`, field: (k) => `<i>${k}</i>`, select: (k, _w, x) => `<i>${k}:${x.map((y) => y[1]).join("|")}</i>`, mine: () => l, tier: () => tier, usd: (c) => `$${c / 100}`, sample: () => true, tell: (_l, x) => void said.push(x) });
    return { N, l, go: (d) => { now += d * D; }, said };
};
test("each layout shows its day; a used or kept one begins again; every tier has its own time and price", () => {
    const { N, l, go } = make();
    assert.ok(N.list().includes("pp_s_rule(30 days)") && N.list().includes("pp_s_date(Mar 2, 2026)"));
    go(25);
    assert.ok(N.list().includes("skeep:0"));
    N.act("skeep", "0");
    assert.ok(!N.list().includes("skeep:0") && N.list().includes("Mar 27, 2026"));
    assert.ok(N.html().includes("$4"));
    assert.ok(make("plus").N.list().includes("6 months"));
    assert.ok(make("pro").N.list().includes("1 year"));
    assert.ok(make("max").N.list().includes("2 years"));
    assert.ok(make("max").N.html().includes("$1"));
    assert.equal(l.length, 2);
});
test("time passes on a sample: told, deleted, put back, and gone for good after 30 days", () => {
    const { N, l } = make();
    N.act("stime", "");
    assert.equal(l.length, 2);
    N.act("stime", "");
    assert.deepEqual([l.length, N.gone.length], [0, 2]);
    assert.ok(N.html().includes("sback:0"));
    N.act("sback", "0");
    assert.equal(l.length, 1);
    assert.equal(l[0].gone, undefined);
    N.act("stime", "");
    N.act("stime", "");
    assert.ok(!N.html().includes("sback:1"));
});
test("a layout that is needed is not deleted, by hand or by time", () => { const { N, l, said } = make(); l[0].needed = ["sale"]; l[1].event_end = T + 900 * D; N.act("drop", "0"); assert.deepEqual([l.length, said[0]], [2, "pp_s_w_sale()"]); for (let i = 0; i < 6; i++)
    N.act("stime", ""); assert.equal(l.length, 2); });
test("No Deletion counts only from the confirmed payment, and switching it off deletes nothing at once", () => {
    const { N, l } = make("pro");
    N.act("spay", "year");
    assert.ok(N.html().includes("$20"));
    N.act("sgo", "");
    assert.ok(N.html().includes("pp_s_waits") && !N.org.forever);
    N.act("spaid", "");
    assert.ok(N.org.forever);
    assert.ok(N.list().includes("pp_s_nd()"));
    for (let i = 0; i < 30; i++)
        N.act("stime", "");
    assert.equal(l.length, 2);
    N.act("soff", "");
    assert.ok(N.list().includes("pp_s_date"));
    N.act("stime", "");
    assert.equal(l.length, 2);
});
test("next time has no guests, and folders and search find among many", () => {
    const { N, l } = make();
    N.act("snext", "0");
    assert.equal(l[0].name, "pp_s_copy(Hall)");
    assert.ok(!l[0].book.includes("Ama") && l[1].book.includes("Ama"));
    N.act("snext", "1");
    assert.equal(l[0].name, "pp_s_copy(Hall) 2");
    N.act("smore", "2");
    N.set("s_folder", " Weddings ");
    assert.equal(l[2].folder, "Weddings");
    N.set("s_in", "Weddings");
    assert.ok(N.list().includes("Hall<") || N.list().includes(l[2].name));
    assert.ok(!N.list().includes("Garden"));
    N.set("s_in", "");
    N.set("s_find", "GARD");
    assert.ok(N.list().includes("Garden") && !N.list().includes(">Hall<"));
});
test("a file: every kind comes back as it was, and nothing strange gets in", () => {
    for (const k of PL_KINDS) {
        const K = plKind(k);
        if (!K.templates.length)
            continue;
        const P = new PlacePlan(() => T, (n) => `Table ${n}`);
        plPut(P, k, K.templates[0].answers, "My layout", (w) => w);
        const b = plfRead(P.book);
        if (!b)
            throw new Error(k);
        assert.deepEqual(b.parts.length, P.parts.length);
        const Q = PlacePlan.from(JSON.stringify(b));
        assert.deepEqual([...Q.names()], [...P.names()], k);
        assert.equal(b.ok, false);
    }
    const { l } = make(), good = JSON.parse(l[0].book);
    for (const [k, v] of [["x", "0\" onload=\"alert(1)"], ["id", "p1\"><script>"], ["chairs", 1e9], ["kind", "script"], ["marks", { "1\"": "closed" }], ["section", "zz"]])
        assert.equal(plfRead(JSON.stringify({ ...good, parts: [{ ...good.parts[0], [k]: v }] })), null, k);
    for (const x of ["", "{}", "[]", "null", "not json"])
        assert.equal(plfRead(x), null);
});
