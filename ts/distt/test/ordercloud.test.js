/** One order with several sellers, on the page and against the real door (ts/src/ordercloud.ts, planget.ts): the steps of contract/vectors/layout-door.v1.json "order". */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { OrderCloud } from "../src/ordercloud.js";
import { plPut, plStart } from "../src/placekinds.js";
import { PlacePlan } from "../src/placeplan.js";
import { PlanView } from "../src/planview.js";
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/layout-door.v1.json", import.meta.url).pathname, "utf8")), T = 1769817600;
const rest = async () => { for (let i = 0; i < 6; i++)
    await new Promise((r) => setTimeout(r, 0)); };
function page() {
    let i = 0, net = true;
    const t = (k, v = {}) => `${k}(${Object.values(v).join()})`, asked = [];
    const call = async (op, a) => {
        if (!net)
            throw new Error("no connection");
        asked.push(op);
        if (op === "list")
            return structuredClone(V.say[0].r);
        const x = V.order[i++];
        assert.ok(!!x, `asked too much: ${op}`);
        assert.equal(op, x.op);
        const got = JSON.parse(JSON.stringify(a));
        if (op === "offers") {
            assert.equal(got["day"], x.a["day"]);
            assert.ok(got["needs"].some((y) => y.item === "chair"));
        }
        else if (op === "make") {
            assert.deepEqual(got["parts"], x.a["parts"]);
            assert.equal(got["area"], "Lakeside");
            assert.ok(/^[0-9a-f]{24}$/.test(String(got["key"])));
        }
        else
            assert.deepEqual(got, x.a);
        return structuredClone(x.r);
    };
    const P = new PlacePlan(() => T, (n) => `Table ${n}`);
    plPut(P, "wedding", plStart("wedding", { n: 32 }), "Our Wedding", t);
    P.confirm("me");
    const v = new PlanView({ t, esc: (s) => s, num: String, lang: () => "en", money: (n) => `$${n / 100}`, minor: () => null, by: () => "me", now: () => T, act: "x", online: () => net, cloud: { call, who: "me" }, currency: () => "USD" }, P);
    return { v, G: v.G, asked, at: () => i, off: (x) => { net = !x; } };
}
test("a real page asks the cloud who can do it, sends one order, pays what stood there, and books only what the partner confirmed", async () => {
    const { v, G, at, off } = page();
    await rest();
    assert.ok(!G.html().includes("$"));
    v.act("getopen:1");
    assert.ok(G.html().includes("data-wait-area"));
    await rest();
    let h = G.html();
    assert.ok(h.includes("Lakeside Hall") && h.includes("Bright Party Hire") && h.includes("$1000") && !h.includes("Old Town Room") && !h.includes("pp_o_ad()"));
    assert.equal(at(), 1);
    G.html();
    await rest();
    assert.equal(at(), 1);
    G.set("getpick_hall", "hall|a");
    G.set("getpick_hire", "hire");
    G.set("getarea", "Lakeside");
    h = G.html();
    assert.ok(h.includes("getcash_hire"));
    G.set("getcash_hire", "cash");
    assert.ok(G.html().includes("$1136"));
    v.act("getsend");
    v.act("getsend");
    await rest();
    assert.equal(at(), 3);
    h = G.html();
    assert.ok(h.includes("pp_o_s_asked") && !h.includes("getyes") && !h.includes("getfail"));
    await v.O.see();
    assert.ok(G.html().includes("pp_o_s_asked"));
    await v.O.see();
    G.html();
    await rest();
    h = G.html();
    assert.ok(h.includes("$100") && h.includes("$900")); // a tenth now by card, the rest in person: the way that keeps the host safe
    assert.ok(h.includes("getpay:113600") && !h.includes("gettryf") && !h.includes("pp_o_test"));
    v.act("getpay:99");
    await rest();
    assert.equal(at(), 8);
    assert.equal(v.note.level, "warning");
    v.act("getpay:113600");
    await rest();
    h = G.html();
    assert.ok(h.includes("pp_o_s_wait") && h.includes("bo_s_confirmed"));
    assert.equal(G.o.parts[0].state, "waiting");
    await v.O.see();
    G.html();
    assert.equal(G.o.parts[0].state, "booked");
    off(true);
    v.act("getdrop:hire");
    v.act("getsure:hire");
    await rest();
    assert.equal(G.o.parts[1].state, "booked");
    assert.ok(v.note.text.includes("pp_o_offline"));
    off(false);
    v.act("getsure:hire");
    await rest();
    G.html();
    assert.equal(G.o.parts[1].state, "cancelled");
    await v.O.see();
    assert.equal(at(), V.order.length);
});
test("the seller sees counts, date, area and its own figures, and says yes to exactly the share that stands there", async () => {
    let i = 0;
    const X = new OrderCloud(async (op, a) => { const x = V.seller[i++]; assert.deepEqual([op, a], [x.op, x.a]); return structuredClone(x.r); }, { cur: () => "USD", after: () => { }, refused: (w) => { throw new Error(w); } });
    X.first();
    X.first();
    await rest();
    assert.equal(i, 1);
    const x = X.inbox[0];
    assert.deepEqual([x.people, x.area, x.state, x.terms.price], [32, "Lakeside", "asked", 13600]);
    assert.deepEqual(x.things.map((y) => [y.item, y.n]), [["chair", 32], ["round_table", 4]]);
    assert.ok(!JSON.stringify(V.seller).includes("ama"));
    await X.reply(x.ref, true);
    assert.equal(X.inbox[0].state, "agreed");
    assert.equal(i, 3);
});
test("the family opens a link: the layouts and votes come from the cloud, one vote for each phone, and an ended link says so", async () => {
    const { mpOpen } = await import("../src/bookhub.js"), look = { t: (k, v = {}) => `${k}(${Object.values(v).join()})`, esc: (s) => s, icon: () => "", lang: "en", locale: "en", money: String, num: String };
    let gone = false, votes = [2, 1];
    const asked = [], book = (V.say[1].a["book"]);
    const H = mpOpen({ look: () => look, me: "me", by: "op", online: () => true, now: () => T, zone: () => "UTC", currency: () => "USD", unit: () => 100, code: () => "C", family: { code: "abc", who: "w".repeat(20), after: () => { }, ask: async (op, a) => { asked.push(`${op}:${String(a["code"])}:${String(a["n"] ?? "")}`); if (gone)
                return { ok: false, why: "none" }; if (op === "vote")
                votes = [2, 2]; return { ok: true, layouts: [book, book], votes, until: T + 86400, made_with: false }; } } });
    H.start("layout");
    assert.ok(H.html().includes("data-wait-area"));
    await rest();
    let h = H.html();
    assert.ok(h.includes("bc_m_votes(2)") && h.includes("bc_m_votes(1)") && !h.includes("bc_y_made"));
    H.act("like:1");
    await rest();
    h = H.html();
    assert.ok(h.includes("bc_y_mine") && !h.includes("bc_m_votes(1)") && !h.includes("bc_m_votes(3)"));
    assert.deepEqual(asked, ["look:abc:", "vote:abc:1"]);
    gone = true;
    H.start("layout");
    await rest();
    assert.ok(H.html().includes("bc_y_over"));
});
