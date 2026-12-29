import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveInbox } from "../src/inboxlive.js";
import { fiBefore, fiChoose, fiGive, fiPass, fiPasses, fiState } from "../src/chatfirst.js";
import { CwFirst } from "../src/cwfirst.js";
const T = 29_600_000, name = { person: (id) => id.toUpperCase(), group: (g) => `Team ${g}` };
const team = () => {
    const X = new LiveInbox();
    for (const [id, role, groups, langs, skills] of [["ana", "agent", ["en"], ["en", "fr"], ["cards"]], ["ben", "agent", ["en"], ["en"], []], ["eva", "agent", ["en"], ["en"], ["cards"]], ["max", "lead", ["fr"], ["fr", "en"], []], ["kim", "observer", ["en"], ["en"], ["cards"]]]) {
        X.addAgent({ id, name: id, role, groups: [...groups], langs: [...langs], skills: [...skills] });
        X.setStatus(id, "online", T);
    }
    return X;
};
const chat = (X, who = "Aline", lang = "en", at = T) => { const id = X.open("chat", who, "", lang, "Shoes", at).id; X.fromCustomer(id, "My card was charged twice", at); return id; };
test("being free is never enough: without the skill nobody is chosen, an observer never, and a lead must look", () => {
    const X = team();
    X.addQueue("max", { id: "q", name: "Cards", primary: ["en"], skills: ["cards"] });
    const c = chat(X);
    assert.ok(["ana", "eva"].includes(fiChoose(X, c, T).helper));
    X.setStatus("ana", "away", T);
    assert.equal(fiChoose(X, c, T).helper, "eva");
    X.setStatus("eva", "offline", T);
    assert.deepEqual(fiChoose(X, c, T), { helper: null, step: "lead" }, "ben is free and has no skill; kim only writes notes");
    const r = fiGive(X, c, T);
    assert.equal(r.step, "lead");
    assert.equal(X.conv(c).assignee, "max");
    X.setStatus("max", "offline", T);
    assert.equal(fiGive(X, chat(X, "Bob"), T).why, "lead");
});
test("the person who helped before comes first, then who speaks the language, then translation", () => {
    const X = team(), old = chat(X);
    X.assign(old, "ben", T);
    X.write(old, "ben", "public", "Paid back.", T + 1);
    X.setState(old, "solved", "ben", T + 2);
    const c = X.open("chat", "Aline", "", "en", "Again", T + 9).id;
    if (c !== old) {
        assert.equal(fiBefore(X, X.conv(c)), "ben");
        assert.deepEqual(fiChoose(X, c, T + 9), { helper: "ben", step: "same_helper" });
        X.setStatus("ben", "away", T + 9);
        assert.equal(fiChoose(X, c, T + 9).step, "any_country");
    }
    const f = chat(X, "Chantal", "fr-CM");
    assert.ok(["ana", "max"].includes(fiChoose(X, f, T).helper));
    assert.equal(fiChoose(X, f, T).step, "any_country");
    assert.equal(fiChoose(X, chat(X, "Yuki", "ja"), T).step, "translation");
});
test("a chat is passed on once with a note; the second time a lead takes it to the end", () => {
    const X = team(), c = chat(X);
    X.assign(c, "ana", T);
    assert.equal(fiPass(X, c, "ana", " ", T).why, "note");
    assert.equal(fiPass(X, c, "ben", "Mine", T).why, "state", "only who has it passes it on");
    const one = fiPass(X, c, "ana", "Needs a refund", T + 1);
    assert.ok(one.ok && !one.last && one.helper !== "ana");
    assert.equal(fiPasses(X.conv(c)), 1);
    assert.ok(X.staffView(c).some((m) => m.text === "Needs a refund" && m.kind === "note"));
    const holder = X.conv(c).assignee;
    if (holder !== "max") {
        const two = fiPass(X, c, holder, "Still open", T + 2);
        assert.ok(two.ok && two.last);
    }
    assert.equal(X.conv(c).assignee, "max");
    assert.equal(fiPass(X, c, "max", "Again", T + 3).why, "last");
});
test("the ring's words follow what is true: looking, reading, online, lost, closed and solved", () => {
    const X = team(), a = chat(X), b = chat(X, "Bob", "en", T + 1), st = (id, on = true) => fiState(X, id, T + 5, name, on).state;
    assert.equal(st(a), "next");
    assert.equal(st(b), "looking");
    assert.equal(st(a, false), "offline");
    X.assign(a, "ana", T);
    assert.deepEqual(fiState(X, a, T, name), { state: "reading", values: { name: "ANA" } });
    X.write(a, "ana", "note", "Checking", T + 1);
    assert.equal(st(a), "reading", "a note is not an answer");
    X.write(a, "ana", "public", "Hello, I am looking at it.", T + 2);
    assert.equal(st(a), "online");
    X.setStatus("ana", "offline", T + 3);
    assert.deepEqual(fiState(X, a, T + 5, name), { state: "lost", values: { name: "ANA" } });
    X.assign(a, "max", T + 4);
    X.write(a, "max", "public", "I take over.", T + 5);
    assert.equal(st(a), "supervisor");
    X.transfer(b, "fr", "ben", "French please", T + 5);
    assert.deepEqual(fiState(X, b, T + 5, name), { state: "team", values: { team: "Team fr" } });
    X.setState(a, "solved", "max", T + 6);
    assert.equal(st(a), "solved");
    assert.equal(fiState(X, "none", T, name), null);
});
const words = (place) => JSON.parse(readFileSync(new URL(`../../../web/${place}/strings.en.json`, import.meta.url).pathname, "utf8"));
const EN = { ...words("fields"), ...words("office"), ...words("chat") };
test("the page shows the ring, why it goes to someone, and passes it on with a note", () => {
    const X = team(), v = new CwFirst({ t: (k, o) => { const s = EN[k]; if (s === undefined)
            throw new Error(`no word ${k}`); return s.replace(/\{(\w+)\}/g, (_m, n) => String(o?.[n] ?? "")); }, icon: () => "", money: (n) => `$${n}`, today: "2026-12-22", lang: () => "en", inbox: () => X, now: () => T, business: () => "Kivu Fresh Market", currency: () => "USD", person: (id) => id.toUpperCase() });
    assert.ok(v.draw("cht_first").includes(EN["sd_none"]));
    const c = chat(X), h = () => v.draw("cht_first");
    assert.ok(h().includes("ring-turning") && h().includes(EN["ch_find_next"]));
    v.act(`of:cw:figive:${c}`);
    const who = X.conv(c).assignee.toUpperCase();
    assert.ok(h().includes(`${who} is reading your request`));
    v.act(`of:cw:fipass:${c}`);
    assert.equal(v.note?.text, EN["cc_why_note"]);
    v.input("of:cw:f:finote", "Needs a refund");
    v.act(`of:cw:fipass:${c}`);
    assert.equal(v.note?.text, EN["cw_fi_passed"]);
    v.input("of:cw:f:finote", "Still open");
    v.act(`of:cw:fipass:${c}`);
    assert.equal(X.conv(c).assignee, "max");
    assert.ok(v.note?.text.includes("MAX now takes it to the end"));
});
