/** Johnny's tasks HLP-01 to HLP-20 (catalog/leaders.v1.json, LynkFAQ): a help centre for a worldwide company, with sample staff (Wren
 *  writes, Eda edits, Cal checks claims) and sample readers. Every expected figure is worked out beside it (TST-001). LynkFAQ is
 *  proven on its own. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveHelp, hlpTypedMoney } from "../src/helplive.js";
const D = "2027-01-04", N = { account: "", signedIn: false, businessStaff: false, partner: false, staff: false };
const who = (account, x = {}) => ({ ...N, account, signedIn: true, ...x });
const make = (facts = {}) => new LiveHelp({ wren: "writer", eda: "editor", ed2: "editor", cal: "claims_reviewer" }, facts);
const write = (h, id, x = {}, by = "wren") => h.write(by, { id, kind: "how_to", service: "pos", audience: "everyone", title: `About ${id}`, summary: `All of ${id}.`, body: ["Open it."], ...x });
const live = (h, id, x = {}, from = "", end = "") => { assert.ok(write(h, id, x).ok); assert.ok(h.submit("wren", id).ok); assert.ok(h.approve("eda", id).ok); if (x.kind === "money" || x.kind === "safety")
    h.approve("cal", id); const r = h.publish("eda", id, D, from, end); assert.ok(r.ok, r.why); };
test("HLP-01: a money article needs the editor and the claims reviewer, and its writer can be neither", () => {
    const h = make();
    write(h, "fees", { kind: "money" }, "eda");
    h.submit("eda", "fees");
    assert.equal(h.approve("eda", "fees").why, "own");
    h.approve("cal", "fees");
    assert.equal(h.get("fees").state, "in_review");
    assert.equal(h.publish("eda", "fees", D).why, "move");
    assert.equal(h.approve("cal", "fees").why, "twice");
    h.approve("ed2", "fees");
    assert.ok(h.publish("eda", "fees", D).ok);
});
test("HLP-02: while a correction is written and checked, readers keep the published article", () => {
    const h = make();
    live(h, "refunds", { title: "Refunds take 3 days" });
    write(h, "refunds", { title: "Refunds take 5 days" });
    assert.equal(h.read("refunds", N, D).title, "Refunds take 3 days");
    assert.equal(h.search(N, "refunds", D, "en").length, 1);
    h.submit("wren", "refunds");
    h.approve("eda", "refunds");
    assert.equal(h.read("refunds", N, D).version, 1);
    h.publish("eda", "refunds", D);
    assert.deepEqual([h.read("refunds", N, D).title, h.read("refunds", N, D).version], ["Refunds take 5 days", 2]);
});
test("HLP-03: a new version set for the first of next month appears that day, with no gap before it", () => {
    const h = make();
    live(h, "hours", { title: "Open to six" });
    write(h, "hours", { title: "Open to eight" });
    h.submit("wren", "hours");
    h.approve("eda", "hours");
    h.publish("eda", "hours", D, "2027-02-01");
    assert.equal(h.read("hours", N, "2027-01-31").title, "Open to six");
    assert.equal(h.read("hours", N, "2027-02-01").title, "Open to eight");
    assert.equal(h.pack("2027-01-31").articles[0].title, "Open to six");
});
test("HLP-04: an offer's article shows from its first day to its last, and never on the days around them", () => {
    const h = make();
    live(h, "sale", {}, "2027-01-10", "2027-01-20");
    assert.deepEqual(["2027-01-09", "2027-01-10", "2027-01-20", "2027-01-21"].map((d) => h.read("sale", N, d) !== null), [false, true, true, false]);
    write(h, "x");
    h.submit("wren", "x");
    h.approve("eda", "x");
    assert.equal(h.publish("eda", "x", D, "2027-02-30").why, "day");
    assert.equal(h.publish("eda", "x", D, "2027-02-02", "2027-02-01").why, "day");
});
test("HLP-05: a visitor cannot find, count or guess an article meant for staff, partners or signed-in people", () => {
    const h = make();
    for (const a of ["everyone", "signed_in", "business_staff", "partners", "lynkomni_staff"])
        live(h, `pin_${a}`, { audience: a, title: "Reset a PIN" });
    const see = (r) => h.search(r, "reset", D, "en").length;
    assert.deepEqual([see(N), see(who("a")), see(who("b", { businessStaff: true })), see(who("p", { partner: true })), see(who("s", { staff: true }))], [1, 2, 3, 3, 3]);
    assert.equal(h.read("pin_partners", N, D), null);
    assert.equal(h.helpful(N, "pin_partners", true, "", D).why, "missing");
    assert.equal(h.pack(D).articles.length, 1);
    assert.ok(!JSON.stringify(h.structured(D)).includes("staff"));
});
test("HLP-06: a price typed by hand stops publishing in any currency; the same price as a fact goes through", () => {
    for (const t of ["It costs $15.", "15 € a month", "RWF 5,000", "₦2000 each"]) {
        assert.equal(hlpTypedMoney(t), true, t);
        const h = make();
        write(h, "p", { summary: t });
        h.submit("wren", "p");
        h.approve("eda", "p");
        assert.equal(h.publish("eda", "p", D).why, "typed");
    }
    const h = make({ plus: "$15 a month" });
    live(h, "p", { summary: "It costs {fact:plus}." });
    assert.equal(h.read("p", N, D).summary, "It costs $15 a month.");
});
test("HLP-07: an unknown fact stops the article, so no reader meets a blank", () => { const h = make({ a: "1" }); write(h, "f", { body: ["Has {fact:a} and {fact:b}."] }); h.submit("wren", "f"); h.approve("eda", "f"); assert.equal(h.publish("eda", "f", D).why, "fact"); });
test("HLP-08: the answer is the article's own sentences, with its name, and there is none when nothing fits", () => {
    const h = make();
    live(h, "offline", { title: "Selling offline", summary: "Yes, you can sell offline.", body: ["Sales are saved on the device. The weather is nice.", "Cash is never blocked."] });
    const a = h.answer(N, "can I sell offline", D, "en");
    assert.equal(a.title, "Selling offline");
    assert.deepEqual(a.sentences, ["Yes, you can sell offline."]);
    assert.equal(h.answer(N, "zebra", D, "en"), null);
});
test("HLP-09: among a thousand articles the right one comes first and the list stays short", () => {
    const h = make();
    for (let k = 0; k < 1000; k++)
        live(h, `a${k}`, { title: `Topic number ${k}`, summary: "Nothing about it." });
    live(h, "drawer", { title: "The cash drawer will not open", summary: "Check the drawer cable." });
    const r = h.search(N, "cash drawer topic", D, "en");
    assert.equal(r[0].id, "drawer");
    assert.equal(r.length, 8); // drawer: title 3 x (3 + 3) = 18 at least; a topic: 3 x 3 = 9
});
test("HLP-10: people find help in their own writing: Swahili, Arabic, Hindi, Tamil, Thai and Chinese", () => {
    for (const [q, title] of [["kuuza bila intaneti", "Kuuza bila intaneti"], ["البيع دون إنترنت", "البيع دون إنترنت"], ["इंटरनेट के बिना बिक्री", "इंटरनेट के बिना बिक्री"], ["இணையமின்றி விற்பனை", "இணையமின்றி விற்பனை"], ["ขายโดยไม่มีอินเทอร์เน็ต", "ขายโดยไม่มีอินเทอร์เน็ต"], ["没有网络时销售", "没有网络时销售"]]) {
        const h = make();
        live(h, "x", { title });
        live(h, "y", { title: "Zzz" });
        assert.equal(h.search(N, q, D, "x")[0]?.id, "x", q);
    }
});
test("HLP-11: one person counts once for each version, and a new version starts a new count", () => {
    const h = make();
    live(h, "x");
    for (let k = 0; k < 6; k++)
        h.helpful(who(`p${k}`), "x", k < 2, k < 2 ? "" : "out_of_date", D);
    assert.equal(h.helpful(who("p0"), "x", false, "out_of_date", D).why, "twice");
    assert.deepEqual(h.totals("x"), { yes: 2, no: 4, reasons: { out_of_date: 4 } });
    live(h, "x");
    assert.equal(h.totals("x"), null);
    assert.ok(h.helpful(who("p0"), "x", true, "", D).ok);
});
test("HLP-12: a small number of answers is never shown", () => { const h = make(); live(h, "x"); for (let k = 0; k < 4; k++)
    h.helpful(who(`p${k}`), "x", true, "", D); assert.equal(h.totals("x"), null); h.helpful(who("p4"), "x", true, "", D); assert.equal(h.totals("x").yes, 5); assert.equal(h.helpful(N, "x", true, "", D).why, "account"); assert.equal(h.helpful(who("q"), "x", false, "rude", D).why, "reason"); });
test("HLP-13: what people could not find is counted by words and language, from five up, never by who asked", () => {
    const h = make();
    live(h, "x");
    for (let k = 0; k < 7; k++)
        h.search(who(`p${k}`), k % 2 ? "loyalty stamps" : "stamps loyalty", D, "en");
    for (let k = 0; k < 4; k++)
        h.search(who(`p${k}`), "loyalty stamps", D, "fr");
    assert.deepEqual(h.gaps("en"), [{ words: "loyalty stamps", n: 7 }]);
    assert.deepEqual(h.gaps("fr"), []);
    assert.ok(!JSON.stringify(h.gaps("en")).includes("p1"));
});
test("HLP-14: money and safety articles come back for review in 90 days, how-to articles in a year", () => {
    const h = make();
    live(h, "fee", { kind: "money" });
    live(h, "scam", { kind: "safety" });
    live(h, "how");
    assert.deepEqual(h.reviewDue("2027-04-04"), []);
    assert.deepEqual(h.reviewDue("2027-04-05").map((x) => [x.id, x.due]), [["fee", "2027-04-04"], ["scam", "2027-04-04"]]); // 4 January + 90 days: 27 + 28 + 31 + 4
    h.confirm("eda", "fee", "2027-04-05");
    assert.deepEqual(h.reviewDue("2027-04-06").map((x) => x.id), ["scam"]);
    assert.equal(h.reviewDue("2028-01-05").find((x) => x.id === "how").due, "2028-01-04");
});
test("HLP-15: a wrong article is taken away at once, even while its correction is being written", () => { const h = make(); live(h, "bad"); write(h, "bad", { title: "Corrected" }); assert.equal(h.retire("wren", "bad").why, "role"); assert.ok(h.retire("eda", "bad").ok); assert.equal(h.read("bad", N, D), null); assert.equal(h.get("bad").state, "draft"); h.submit("wren", "bad"); h.approve("eda", "bad"); h.publish("eda", "bad", D); assert.equal(h.read("bad", N, D).title, "Corrected"); });
test("HLP-16: the offline pack holds exactly what everyone may read that day, with facts filled and its day", () => { const h = make({ n: "51" }); live(h, "a", { summary: "In {fact:n} languages." }); live(h, "b", { audience: "signed_in" }); live(h, "c", {}, "2027-03-01"); const p = h.pack(D); assert.equal(p.made, D); assert.deepEqual(p.articles.map((x) => [x.id, x.summary]), [["a", "In 51 languages."]]); assert.equal(h.pack("2027-03-01").articles.length, 2); });
test("HLP-17: search engines get only public questions, each with its own answer", () => { const h = make(); live(h, "a", { title: "Is it free?", summary: "Yes." }); live(h, "b", { audience: "partners" }); assert.deepEqual(h.structured(D), { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [{ "@type": "Question", name: "Is it free?", acceptedAnswer: { "@type": "Answer", text: "Yes." } }] }); });
test("HLP-18: nobody skips a step, and people without the role change nothing", () => { const h = make(); write(h, "x"); assert.equal(h.publish("eda", "x", D).why, "move"); assert.equal(h.approve("eda", "x").why, "move"); assert.equal(h.submit("stranger", "x").why, "role"); assert.equal(write(h, "y", {}, "stranger").why, "role"); h.submit("wren", "x"); assert.equal(h.publish("wren", "x", D).why, "role"); assert.equal(h.approve("wren", "x").why, "role"); assert.equal(write(h, "Bad Id").why, "id"); assert.equal(write(h, "z", { body: [" "] }).why, "text"); });
test("HLP-19: a list for one service holds only that service, and only what the reader may see", () => { const h = make(); for (let k = 0; k < 30; k++)
    live(h, `a${k}`, { service: k % 3 ? "acc" : "pos", audience: k % 2 ? "business_staff" : "everyone" }); assert.equal(h.list(N, D, "pos").length, 5); assert.equal(h.list(who("b", { businessStaff: true }), D, "pos").length, 10); assert.equal(h.list(N, D).length, 15); }); // pos: 10 (0 3 .. 27), of them even: 0 6 12 18 24
test("HLP-20: an article changed two hundred times keeps one address, one live version and an honest number", () => { const h = make(); for (let k = 1; k <= 200; k++)
    live(h, "x", { title: `Edition ${k}` }); assert.equal(h.articles.length, 1); assert.deepEqual([h.read("x", N, D).version, h.read("x", N, D).title], [200, "Edition 200"]); assert.equal(h.search(N, "edition", D, "en").length, 1); });
