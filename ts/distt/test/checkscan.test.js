import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { CHECK_SAMPLES } from "../src/checksamples.generated.js";
import { KI_KINDS, LiveInspections } from "../src/inspectlive.js";
import { CkInspect } from "../src/inspectview.js";
import { CkScan } from "../src/scanview.js";
const w = (p) => JSON.parse(readFileSync(new URL(`../../../web/${p}/strings.en.json`, import.meta.url), "utf-8"));
const words = { ...w("pos"), ...w("fields"), ...w("work"), ...w("shell"), ...w("person"), ...w("permissions"), ...w("office"), ...w("check") }, missing = new Set();
const t = (k, v = {}) => { if (!(k in words))
    missing.add(k); return (words[k] ?? k).replace(/\{(\w+)\}/g, (m, x) => (x in v ? String(v[x]) : m)); };
const NOW = Date.UTC(2026, 11, 24, 9) / 1000, day = (s) => new Date(s * 1000).toISOString().slice(0, 10);
const scan = (net) => new CkScan({ t, icon: () => "", now: () => NOW, day, online: () => net.on, lang: () => "en", redraw: () => undefined });
const token = (id) => CHECK_SAMPLES.rows.find((r) => r.id === id).token, code = (id) => CHECK_SAMPLES.rows.find((r) => r.id === id).code;
test("the scanner tells every kind of answer in words, and never calls anything false", async () => {
    const S = scan({ on: true }), want = { real: "real", name: "real", cancelled: "cancelled", replaced: "replaced", expired: "expired", in: "first_use", used: "used", place: "wrong_place", day: "wrong_day", genuine: "genuine", often: "scanned_too_often", recalled: "recalled", new_key: "real", false: "not_real" };
    S.act("mode:gate");
    for (const [id, native] of Object.entries(want)) {
        await S.read(token(id));
        assert.equal(S.answer.native, native, id);
        const h = S.html();
        assert.ok(h.includes(t(`kc_r_${native}`)), id);
        assert.ok(!/\bfake\b|\bfraud|forged/i.test(h));
        assert.equal(S.answer.news_days, null);
    }
    assert.deepEqual(S.count, { yes: 5, no: 9 }); // by hand: let in are real, name, in, genuine and new_key; the other nine are not
});
test("a typed code is looked up online, and offline it says it needs the internet; a scanned one is checked with no internet and says how old its news is", async () => {
    const net = { on: false }, S = scan(net);
    await S.read(code("real"));
    assert.equal(S.answer.native, "needs_internet");
    await S.read(token("cancelled"));
    assert.deepEqual([S.answer.native, S.answer.news_days], ["real", 2]); // cancelled since: this device has not heard yet
    assert.ok(S.html().includes(t("kc_news", { n: 2 })));
    await S.read(token("new_key"));
    assert.equal(S.answer.native, "needs_internet");
    net.on = true;
    await S.read(code("cancelled"));
    assert.equal(S.answer.native, "cancelled");
    net.on = false;
    await S.read(token("cancelled"));
    assert.deepEqual([S.answer.native, S.answer.news_days], ["cancelled", 0]); // heard once, known from then on
    net.on = true;
    await S.read("ZZZZ-ZZZZ-ZZZZ");
    assert.equal(S.answer.native, "not_found");
});
test("the same ticket at two gates: the first use stands and the second says where it was used", async () => {
    const net = { on: false }, S = scan(net);
    S.act("mode:gate");
    await S.read(token("in"));
    S.input("place", "Gate 3");
    let at = NOW;
    S.l.now = () => (at += 60);
    await S.read(token("in"));
    assert.equal(S.answer.native, "used");
    assert.ok(S.html().includes("Gate 1"));
    assert.ok(S.html().includes(t("kc_wait", { n: 1 })));
    net.on = true;
    await S.read(token("genuine"));
    assert.ok(!S.html().includes(t("kc_wait", { n: 1 })));
});
test("a name is compared, never shown", async () => {
    const S = scan({ on: true });
    await S.read(token("name"));
    assert.ok(!S.html().includes("Uwase"));
    const go = async (n) => { S.input("name", n); S.act("compare"); await new Promise((r) => setTimeout(r, 60)); return S.html(); };
    assert.ok((await go("amina  UWASE")).includes(t("kc_same")));
    assert.ok((await go("Ana K.")).includes(t("kc_other")));
});
test("an inspection: not by who runs it, every line, the picture and the signature; the next day starts from the day it was done", () => {
    let d = 100, on = false;
    const L = new LiveInspections([{ id: "o", name: "O", role: "owner" }, { id: "r", name: "R", role: "staff" }, { id: "i", name: "I", role: "staff" }], () => d, () => on);
    assert.deepEqual(L.add("r", "X", "pump", ["a"], true, 30, "r"), { ok: false, why: "ki_err_role" });
    assert.deepEqual(L.add("o", "X", "pump", [" "], true, 30, "r"), { ok: false, why: "ki_err_item" });
    const a = L.add("o", "Pump", "pump", ["a", "", "b"], true, 30, "r");
    assert.ok(a.ok);
    const x = L.get(a.ok ? a.id : "");
    assert.equal(x.lines.length, 2);
    assert.equal(L.state(x), "waiting");
    d = 101;
    assert.equal(L.state(x), "overdue");
    assert.deepEqual(L.inspect("r", x.id, { l1: true, l2: true }, new Set(["l1"]), true), { ok: false, why: "ki_err_own" });
    for (const [ans, pic, sig] of [[{ l1: true }, ["l1"], true], [{ l1: true, l2: true }, [], true], [{ l1: true, l2: true }, ["l1"], false]])
        assert.deepEqual(L.inspect("i", x.id, ans, new Set(pic), sig), { ok: false, why: "ki_err_lines" });
    assert.ok(L.inspect("i", x.id, { l1: true, l2: false }, new Set(["l1"]), true).ok);
    assert.equal(L.state(x), "not_passed");
    assert.equal(x.due, 101);
    d = 103;
    assert.ok(L.inspect("i", x.id, { l1: true, l2: true }, new Set(["l1"]), true).ok);
    assert.equal(L.state(x), "passed");
    assert.equal(x.due, 133); // 103 + 30
    assert.equal(L.send(), 0);
    on = true;
    assert.equal(L.send(), 2);
    assert.equal(L.send(), 0);
});
test("the inspector's screen has its words in every state, takes only real pictures and escapes names", () => {
    const V = new CkInspect({ t, icon: () => "", now: () => NOW, day, online: () => false }, [{ id: "u-owner", name: "Marie", role: "owner" }, { id: "jean", name: "Jean", role: "manager" }, { id: "rita", name: "Rita", role: "reviewer" }, { id: "sam", name: "Sam", role: "reviewer" }, { id: "amina", name: "Amina", role: "staff" }]);
    V.html("rita");
    V.act("rita", "sample");
    V.act("rita", "open:i1");
    V.html("rita");
    V.act("rita", "save:i1");
    assert.ok(V.html("rita").includes(t("ki_err_lines")));
    V.file("l1", new Uint8Array([0x4d, 0x5a, 0, 0]));
    assert.ok(!V.html("rita").includes(t("ki_photo_there")));
    V.file("l1", new Uint8Array([0xff, 0xd8, 0xff, 0xe0]));
    assert.ok(V.html("rita").includes(t("ki_photo_there")));
    for (const l of ["l1", "l2", "l3"])
        V.act("rita", `say:${l}:1`);
    V.act("rita", "sign");
    V.act("rita", "save:i1");
    assert.ok(V.html("rita").includes("2027-01-23"));
    assert.ok(V.html("rita").includes(t("ki_waits"))); // 24 December + 30 days
    V.act("amina", "open:i2");
    assert.ok(V.html("amina").includes(t("ki_err_own")));
    for (const [k, v] of [["name", "<b>"], ["lines", "<i>\nok"], ["every", "7"]])
        V.input(k, v);
    for (const k of KI_KINDS) {
        V.input("kind", k);
        V.html("u-owner");
    }
    V.act("u-owner", "add");
    const h = V.html("u-owner");
    assert.ok(h.includes("&lt;b&gt;") && !h.includes("<b>"));
    assert.deepEqual([...missing], []);
});
