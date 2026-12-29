/** Johnny's tasks SUP-47 and SUP-48 again, on the working desk of a business (SUPPORT, 2026-12-25): the tickets, people, looks and plan are the
 *  engines a business really uses (ts/src/ownhelp.ts, ts/src/ownlook.ts), with no other LynkOmni service. Figures are worked by hand beside them. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { OwnHelpDesk } from "../src/ownhelp.js";
import { OwnLooks, newOlMore } from "../src/ownlook.js";
import { olvPreviewHtml } from "../src/ownlookview.js";
const MON = Date.UTC(2027, 0, 4, 9) / 60_000;
const t = (k, v = {}) => [k, ...Object.values(v)].join(" "), esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
test("SUP-47: twelve hotel brands on one desk: every customer, helper and page meets only their own brand", () => {
    const L = ["en", "fr", "ar", "sw", "de", "es", "pt", "it", "nl", "tr", "zh-Hans", "ja", "hi", "am"], brands = Array.from({ length: 12 }, (_, i) => `Hotel ${"ABCDEFGHIJKL"[i]}`);
    const first = { brand: "main", name: brands[0], colour: "#0F766E", welcome: Object.fromEntries(L.map((l) => [l, `Welcome ${l} A!`])), footer: [], address: "", powered: false, assistant: "Guide A!" }, looks = new OwnLooks("max", [{ look: first, more: newOlMore() }]);
    const ids = ["main", ...brands.slice(1).map((n) => looks.addBrand("main", n).id)];
    ids.forEach((id, i) => { const w = structuredClone(looks.now.get(id)), a = "ABCDEFGHIJKL"[i]; w.look.welcome = Object.fromEntries(L.map((l) => [l, `Welcome ${l} ${a}!`])); w.look.assistant = `Guide ${a}!`; w.more.footer = { preset: 1, contact: `help-${a}!`, links: [], social: [], legal: "" }; w.more.words = { waiting: Object.fromEntries(L.map((l) => [l, `One moment ${l} ${a}!`])) }; assert.deepEqual(looks.save(w), []); });
    for (const [i, id] of ids.entries())
        for (const lang of L) {
            const w = looks.now.get(id), h = olvPreviewHtml({ t, esc, lang, num: String }, w.look, w.more, "light", "The Group", "9 to 6"), a = "ABCDEFGHIJKL"[i];
            assert.ok(h.includes(`Welcome ${lang} ${a}!`) && h.includes("The Group") && h.includes("sow_np"));
            assert.equal(h.includes("sow_powered_by"), false);
            for (const o of "ABCDEFGHIJKL")
                if (o !== a)
                    assert.equal(h.includes(`${o}!`) || h.includes(`Hotel ${o}`), false);
        }
    // two helpers for each brand, 14 customers of each brand: 24 helpers hold five each = 120 of 168, ten for each brand, and four of each wait
    const D = new OwnHelpDesk("max", { id: "gm", name: "Grace", langs: ["en"] }, { team: "Front desk", hours: "Day", offset: 0 });
    D.setOnline("gm", false, MON);
    ids.forEach((b, i) => { for (const k of [1, 2]) {
        assert.equal(D.addPerson("gm", { id: `h${i}-${k}`, name: `H${i}${k}`, role: "helper", teams: ["t1"], langs: L, brands: [b] }, MON).ok, true);
        D.setOnline(`h${i}-${k}`, true, MON);
    } });
    ids.forEach((b) => L.forEach((lang, j) => assert.equal(D.open({ customer: `${b}-${lang}`, name: "Guest", way: "help_page", text: `Room ${j}`, lang, at: MON + j, brand: b }).ok, true)));
    assert.equal(D.assign(MON + 20).length, 120);
    for (const x of D.tickets) {
        const i = ids.indexOf(x.brand);
        if (x.helper)
            assert.ok(x.helper.startsWith(`h${i}-`));
        assert.equal(D.sees(`h${(i + 1) % 12}-1`, x.id), null);
        assert.ok(D.sees(`h${i}-1`, x.id));
    }
    for (const b of ids)
        assert.equal(D.tickets.filter((x) => x.brand === b && x.step === "waiting").length, 4);
    assert.equal(D.forCustomer(`${ids[1]}-fr`, D.tickets[0].id), null);
    assert.equal(D.say("h1-1", D.tickets[0].id, "Hello", MON + 21, 1).why, "not_found");
});
test("SUP-48: from Max to Plus with 80 helpers and 900 open tickets: nobody is dropped, and the old look comes back within a year", () => {
    const D = new OwnHelpDesk("max", { id: "gm", name: "Grace", langs: ["en"] }, { team: "T0", hours: "Day", offset: 0 });
    const teams = ["t1", ...Array.from({ length: 11 }, (_, i) => D.addTeam("gm", { name: `T${i + 1}` }, MON).id)], kinds = teams.map((team, i) => D.addKind("gm", { name: `Kind ${i}`, team, words: [] }, MON).id);
    D.setOnline("gm", false, MON);
    let asked = 0;
    for (let i = 1; i < 80; i++) {
        const x = { id: `h${i}`, name: `H${i}`, role: "helper", teams: [teams[i % 12]], langs: ["en"] };
        if (!D.addPerson("gm", x, MON).ok) {
            asked++;
            assert.equal(D.addPerson("gm", x, MON, true).ok, true);
        }
        D.setOnline(x.id, true, MON);
    }
    assert.equal(asked, 5); // the owner and 74 helpers fill the 75 of Max; five more only with a yes to pay
    D.setPerson("gm", "gm", { name: "Grace", teams: ["t1"], langs: ["en"] }, MON);
    D.setOnline("gm", true, MON);
    for (let i = 0; i < 900; i++)
        D.open({ customer: `c${i}`, name: "Guest", way: "chat", text: "Help", lang: "en", at: MON, kind: kinds[i % 12] });
    assert.equal(D.assign(MON).length, 400); // 75 tickets for each team, more than its 6 or 7 people can hold: 80 people with five each
    const look = { brand: "main", name: "The Group", colour: "#6B21A8", welcome: { en: "Hello" }, footer: [], address: "help.group.example", powered: false, assistant: "Guide" }, more = newOlMore();
    more.second = "#1D4ED8";
    more.welcomes = { open: { en: "Open" }, new: { en: "New here" } };
    const looks = new OwnLooks("max", [{ look, more }]);
    const seen = () => JSON.stringify(D.tickets.map((x) => [x.id, x.ref, x.helper, x.step, x.promise])), before = seen(), data = D.takeData("gm", MON);
    D.tier = "plus";
    looks.move("plus", MON);
    assert.equal(seen(), before);
    assert.equal(data.tickets.length, 900);
    assert.equal(D.takeData("gm", MON).tickets.length, 900);
    assert.deepEqual(D.used(MON, MON), { ...D.used(MON, MON), helpers: 80, teams: 12, tickets_a_month: 900 });
    const now = looks.now.get("main");
    assert.deepEqual([now.look.address, now.more.second, now.more.welcomes], ["", "", { open: { en: "Open" } }]);
    assert.equal(now.look.name, "The Group"); // what Pro and Max gave rests, the words of Plus stay
    // adding stops, helping does not: every one of the 900 is answered and solved in time by the people who are already there
    assert.deepEqual([D.addTeam("gm", { name: "T99" }, MON).why, D.addPerson("gm", { id: "new", name: "New", role: "helper", teams: ["t1"], langs: ["en"] }, MON).why], ["limit", "limit"]);
    assert.equal(D.open({ customer: "late", name: "Guest", way: "chat", text: "Me too", lang: "en", at: MON, kind: kinds[0] }).ok, true);
    let at = MON, rounds = 0;
    while (D.tickets.some((x) => x.step !== "solved")) {
        at += 5;
        rounds++;
        for (const x of D.tickets.filter((y) => y.step === "with_helper")) {
            assert.equal(D.say(x.helper, x.id, "Done", at, 1).ok, true);
            assert.equal(D.solve(x.helper, x.id, at).ok, true);
        }
        D.assign(at);
        assert.ok(rounds < 9);
    }
    assert.equal(rounds, 3); // the longest line: 76 with 7 people is 35 + 35 + 6, 75 with 6 people is 30 + 30 + 15
    const r = D.report("gm", MON, MON + 60);
    assert.deepEqual([r.tickets, r.solved, r.inTime, r.firstPerson], [901, 901, 901, 901]);
    D.tier = "max";
    looks.move("max", MON + 200 * 1440);
    assert.deepEqual([looks.now.get("main").look, looks.now.get("main").more.second], [look, "#1D4ED8"]);
});
