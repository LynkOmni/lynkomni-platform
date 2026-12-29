/** Searching the cameras in a person's own words, in every language LynkCCTV speaks. Every expected answer was written by hand first. */
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { ckEmpty, ckFits, ckRead } from "../src/camask.js";
import { CAMERA_WORDS } from "../src/camwords.generated.js";
const van = { kind: "vehicle", sub: "van", colour: "white" };
test("a white van, not a taxi, after 20:00, in many languages", () => {
    const SAY = {
        en: "white van, not a taxi, after 20:00", fr: "camionnette blanche, pas un taxi, après 20h", de: "weißer Lieferwagen, kein Taxi, nach 20:00 Uhr", es: "furgoneta blanca, no un taxi, después de las 20:00", pt: "van branca, não um táxi, depois das 20:00", it: "furgone bianco, non un taxi, dopo le 20:00",
        nl: "wit busje, geen taxi, na 20:00", pl: "biała furgonetka, nie taksówka, po 20:00", ru: "белый фургон, не такси, после 20:00", tr: "beyaz minibüs, taksi değil, 20:00'den sonra", ar: "فان بيضاء، ليست تاكسي، بعد ٢٠:٠٠", he: "טנדר לבן, לא מונית, אחרי 20:00", fa: "وانت سفید، نه تاکسی، بعد از ۲۰:۰۰",
        hi: "सफ़ेद वैन, टैक्सी नहीं, 20:00 के बाद", bn: "সাদা ভ্যান, ট্যাক্সি নয়, ২০:০০ এর পরে", ta: "வெள்ளை வேன், டாக்சி அல்ல, 20:00 க்குப் பிறகு", ur: "سفید وین، ٹیکسی نہیں، 20:00 کے بعد", id: "van putih, bukan taksi, setelah 20.00", vi: "xe van trắng, không phải taxi, sau 20:00", sw: "vani nyeupe, si teksi, baada ya 20:00", rw: "vani yera, atari tagisi, nyuma ya 20:00",
        ja: "白いバン、タクシーではない、20時以降", ko: "흰색 밴, 택시 아닌, 20:00 이후", "zh-Hans": "白色面包车，不是出租车，20点之后", "zh-Hant": "白色廂型車，不是計程車，20點之後", th: "รถตู้สีขาว ไม่ใช่แท็กซี่ หลัง 20:00", am: "ነጭ ቫን፣ ታክሲ አይደለም፣ ከ20:00 በኋላ",
    };
    for (const [l, s] of Object.entries(SAY)) {
        const q = ckRead(s, l);
        assert.deepEqual([q.any, q.not, q.after, q.before, q.cannot], [[van], [], 1200, null, ["taxi"]], `${l}: ${s} ${JSON.stringify(q)}`);
    }
});
test("and, or, not, days and nights", () => {
    const a = ckRead("a red or blue car yesterday", "en");
    assert.deepEqual([a.any, a.day], [[{ kind: "vehicle", sub: "car", colour: "red" }, { kind: "vehicle", sub: "car", colour: "blue" }], "yesterday"]);
    const b = ckRead("somebody with a bag or a bicycle, not black, before 6 am", "en");
    assert.deepEqual([b.any.map((x) => x.kind), b.not, b.before], [["person", "bag", "bicycle"], [{ kind: null, sub: null, colour: "black" }], 360]);
    const c = ckRead("camion o autobus, non rosso, ieri notte", "it");
    assert.deepEqual([c.any.map((x) => x.sub), c.not[0].colour, c.day, c.night], [["truck", "bus"], "red", "yesterday", true]);
    const d = ckRead("a child in red", "en");
    assert.deepEqual([d.any, d.cannot], [[{ kind: "person", sub: null, colour: "red" }], ["child"]]); // shown as a person: LynkCCTV never sorts people
    const e = ckRead("from 22:00 until 5:30", "en");
    assert.deepEqual([e.after, e.before], [1320, 330]);
    assert.ok(ckEmpty(ckRead("hello there", "en")));
    assert.ok(ckEmpty(ckRead("", "ja")));
    const f = ckRead("car at 14:00", "en");
    assert.deepEqual([f.after, f.before], [810, 870]);
});
test("each language knows its own words, alone and with its small words around them", () => {
    for (const [l, W] of Object.entries(CAMERA_WORDS.words)) {
        for (const s of ["car", "van", "truck", "bus", "motorcycle"]) {
            const q = ckRead(W[s][0], l);
            assert.ok(q.any.some((x) => x.sub === s || (x.kind === "vehicle" && x.sub !== null)), `${l} ${s} ${W[s][0]} ${JSON.stringify(q.any)}`);
        }
        for (const c of ["white", "black", "grey", "red", "blue", "green", "yellow"])
            assert.equal(ckRead(W[c][0], l).any[0]?.colour, c, `${l} ${c}`);
        for (const k of ["person", "bicycle", "animal", "bag"])
            assert.equal(ckRead(W[k][0], l).any[0]?.kind, k, `${l} ${k}`);
        assert.equal(ckRead(W.yesterday[0], l).day, "yesterday", `${l} yesterday`);
        assert.equal(ckRead(W.today[0], l).day, "today", `${l} today`);
        assert.ok(ckRead(W.night[0], l).night, `${l} night`);
        assert.deepEqual(ckRead(W.taxi[0], l).cannot, ["taxi"], `${l} taxi`);
    }
});
test("what the camera was not sure of is never hidden by a not", () => {
    const D = 86_400, now = 20_000 * D + 21 * 3600, at = (h, x) => ({ kind: "vehicle", colour: null, from: 20_000 * D + h * 3600, to: 20_000 * D + h * 3600 + 5, ...x }), q = ckRead("vehicle, not a white truck, after 20:00", "en");
    assert.ok(!ckFits(q, at(19, {}), now, 0));
    assert.ok(ckFits(q, at(20, {}), now, 0));
    assert.ok(!ckFits(q, at(20, { sub: "truck", colour: "white" }), now, 0));
    assert.ok(ckFits(q, at(20, { sub: "truck" }), now, 0));
    assert.ok(ckFits(q, at(20, { colour: "white" }), now, 0));
    assert.ok(ckFits(ckRead("after 22:00 before 05:00", "en"), at(23, {}), now, 0));
    assert.ok(ckFits(q, at(17, {}), now, 3 * 3600));
    assert.ok(!ckFits(ckRead("yesterday", "en"), at(20, {}), now, 0));
});
test("CTV-26: a white van, not a taxi, after 20:00, over 64 cameras and 30 days", async () => {
    const { LiveCameras } = await import("../src/camlive.js"), { LiveCameraAlarms } = await import("../src/camalarmlive.js"), { LiveCameraWatch } = await import("../src/camwatchlive.js");
    const D = 86_400, now = 20_000 * D + 12 * 3600, C = new LiveCameras([{ id: "o", role: "owner" }], "k", () => now), site = C.addSite({ name: "Port" }, "o").id, W = new LiveCameraWatch(new LiveCameraAlarms(C), "k");
    const cams = Array.from({ length: 64 }, (_, i) => C.addCamera({ site, name: `c${i}`, place: "public", kbps: 1000 }, "o").id);
    let n = 0;
    // every camera, every day: a white van at 21:00, a white van at 19:00, a red van at 21:00 and a white truck at 22:00
    for (const cam of cams)
        for (let d = 1; d <= 30; d += 1)
            for (const [h, sub, colour] of [[21, "van", "white"], [19, "van", "white"], [21, "van", "red"], [22, "truck", "white"]]) {
                const t = 20_000 * D - d * D + h * 3600;
                assert.ok(W.add({ id: `s${n += 1}`, camera: cam, from: t, to: t + 5, kind: "vehicle", sub, colour, at: [5000, 5000] }).ok);
            }
    const looks = C.log.length, t0 = Date.now(), r = W.ask("white van, not a taxi, after 20:00", "en", "o"), ms = Date.now() - t0;
    assert.equal(n, 7680);
    assert.equal(r.found.length, 1920); // 64 cameras for 30 days, once a day
    assert.ok(r.found.every((s) => s.sub === "van" && s.colour === "white"));
    assert.ok(r.found[0].from > r.found.at(-1).from);
    assert.deepEqual(r.q.cannot, ["taxi"]);
    assert.ok(ms < 3000, `${ms} ms`);
    assert.equal(C.log.length, looks + 1);
    assert.deepEqual(W.ask("hello there", "en", "o").found, []);
});
test("the example under the search box is itself understood, in every language", async () => {
    const { readFileSync, readdirSync } = await import("node:fs"), dir = new URL("../../../web/cctv/i18n", import.meta.url).pathname;
    for (const f of readdirSync(dir)) {
        const l = f.slice(0, -5), s = JSON.parse(readFileSync(`${dir}/${f}`, "utf8")).texts.cv_q_hint, q = ckRead(s, l);
        assert.deepEqual([q.any, q.after, q.not], [[van], 1200, []], `${l}: ${s} ${JSON.stringify(q)}`);
    }
});
test("the words the screens themselves show are understood in every language", () => {
    const read = (f) => JSON.parse(readFileSync(new URL(`../../../web/${f}`, import.meta.url), "utf8")).texts, no = [];
    for (const f of readdirSync(new URL("../../../web/cctv/i18n/", import.meta.url))) {
        const l = f.slice(0, -5), V = read(`cctv/i18n/${f}`), G = read(`gate/i18n/${f}`);
        for (const c of ["black", "blue", "green", "grey", "red", "white", "yellow"])
            if (ckRead(V[`cv_c_${c}`], l).any[0]?.colour !== c)
                no.push(`${l} ${c}`);
        for (const k of ["car", "van", "truck", "bus", "motorbike"]) {
            const q = ckRead(G[`ga_c_${k}`], l).any;
            if (q.length !== 1 || q[0].kind !== "vehicle")
                no.push(`${l} ${k}`);
        } // some languages have one word for two of them: a wider answer, never none
    }
    assert.deepEqual(no, []);
});
