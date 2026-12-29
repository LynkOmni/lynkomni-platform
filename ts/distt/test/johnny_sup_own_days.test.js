/** The leaders' hard days once more, on the desk a business runs for its own customers (SUPPORT, 2026-12-26), with nothing else of LynkOmni.
 *  Every expected figure is worked by hand beside its line. SUP-22 is proven step by step in ownhelp_vectors.test.ts (the app and the cloud). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { OwnHelpDesk } from "../src/ownhelp.js";
const MON = Date.UTC(2027, 0, 4, 9) / 60_000, DAY = 1440, why = (r) => r.why ?? "", LANGS = ["en", "fr", "ar", "sw", "de", "es", "pt", "it", "nl", "tr", "zh", "ja", "hi", "am", "ha", "yo", "zu", "ur", "bn", "ko", "ru", "uk", "pl", "rw", "fa"];
const desk = () => { const D = new OwnHelpDesk("max", { id: "gm", name: "Grace", langs: ["en"] }, { team: "General", hours: "Day", offset: 0 }); D.setOnline("gm", false, MON); return D; };
const add = (D, id, teams, role = "helper", on = true) => { assert.equal(D.addPerson("gm", { id, name: id.toUpperCase(), role, teams, langs: ["en", "fr", "ar"] }, MON, true).ok, true); D.setOnline(id, on, MON); };
const ask = (D, customer, text, at, x = {}) => D.open({ customer, name: customer, way: "chat", text, lang: "en", at, ...x }).id;
test("SUP-21 on a business's desk: 10,000 tickets about 60 services in one day each reach the team worked out by hand", () => {
    const D = desk(), teams = ["t1", ...Array.from({ length: 11 }, (_, i) => D.addTeam("gm", { name: `T${i + 1}` }, MON).id)], kinds = Array.from({ length: 60 }, (_, i) => D.addKind("gm", { name: `Service ${i}`, team: teams[i % 12], words: [] }, MON).id);
    for (let i = 0; i < 120; i++)
        add(D, `h${i}`, [teams[i % 12]]);
    const t0 = Date.now();
    for (let i = 0; i < 10_000; i++)
        ask(D, `c${i}`, "Help", MON + (i % 500), { kind: kinds[i % 60], lang: LANGS[i % 25], country: `C${i % 40}` });
    // 10,000 is 166 rounds of 60 and 40 more: five of each round go to a team, and kinds 0 to 39 give the first four teams 4 more, the others 3
    assert.deepEqual(teams.map((m) => D.tickets.filter((x) => x.team === m).length), [834, 834, 834, 834, 833, 833, 833, 833, 833, 833, 833, 833]);
    assert.equal(D.assign(MON + 500).length, 600); // 120 people with five each
    const load = new Map();
    for (const x of D.tickets)
        if (x.helper) {
            load.set(x.helper, (load.get(x.helper) ?? 0) + 1);
            assert.ok(D.person(x.helper).teams.includes(x.team));
        }
    assert.deepEqual([load.size, Math.max(...load.values())], [120, 5]);
    assert.ok(Date.now() - t0 < 20_000, `${Date.now() - t0} ms`);
});
test("SUP-24 on a business's desk: twelve calendars and five holidays, 600 promises right to the minute", () => {
    const D = desk(), off = [-480, -300, -180, 0, 60, 120, 180, 210, 330, 420, 540, 600];
    let n = 0;
    off.forEach((offset, i) => {
        const h = D.addHours("gm", `Place ${i}`, { offset, days: [1, 2, 3, 4, 5], open: 540, close: 1020, holidays: i < 5 ? ["2027-01-05"] : [] }, MON).id, team = D.addTeam("gm", { name: `Shop ${i}`, hours: h, answer: 240, solve: 1440 }, MON).id, kind = D.addKind("gm", { name: `Place ${i}`, team, words: [] }, MON).id, midnight = MON - 540 - offset;
        // asked at 15:00 and j minutes local time on Monday: 120 - j minutes are left that day, so 120 + j on the next open day, from 09:00: 11:00 and j minutes on Tuesday, or on Wednesday where Tuesday is a holiday
        for (let j = 0; j < 50; j++) {
            const id = ask(D, `c${i}-${j}`, "Help", midnight + 900 + j, { kind });
            assert.equal(D.find(id).promise, midnight + (i < 5 ? 2 : 1) * DAY + 660 + j);
            n++;
        }
    });
    assert.equal(n, 600);
    const told = JSON.stringify(D.tickets.map((x) => x.promise));
    D.setHours("gm", D.hours[1].id, { offset: -480, days: [5], open: 540, close: 600, holidays: [] }, MON);
    assert.equal(JSON.stringify(D.tickets.map((x) => x.promise)), told);
});
test("SUP-25 on a business's desk: a connection dies for good after 14 messages, and a colleague goes on with the whole story", () => {
    const D = desk(), pay = D.addTeam("gm", { name: "Payroll" }, MON).id, k = D.addKind("gm", { name: "Payroll", team: pay, words: [] }, MON).id;
    add(D, "ben", [pay]);
    add(D, "eve", [pay], "helper", false);
    add(D, "max", ["t1"]);
    const id = ask(D, "jean", "Nobody was paid", MON, { kind: k });
    D.assign(MON);
    for (let i = 1; i < 14; i++)
        (i % 2 ? D.say("ben", id, `Answer ${i}`, MON + i, 99) : D.write("jean", id, `Fact ${i}`, MON + i));
    const t = D.find(id), promise = t.promise;
    assert.equal(t.messages.length, 14);
    assert.equal(D.dropped("ben", MON + 20).ok, true);
    D.setOnline("eve", true, MON + 20);
    D.tick(MON + 21);
    assert.equal(t.helper, "ben"); // one minute of grace
    D.tick(MON + 22);
    assert.equal(t.helper, null);
    assert.deepEqual(D.assign(MON + 22), [{ ticket: id, helper: "eve" }]); // max is free too, but not in that team
    assert.deepEqual([D.sees("eve", id).messages.length, t.promise, D.forCustomer("jean", id).helper], [14, promise, "EVE"]);
    assert.equal(D.say("ben", id, "Back", MON + 23, 14).why, "not_yours");
    assert.equal(D.say("eve", id, "I have read it all", MON + 23, 14).ok, true);
});
test("SUP-26 on a business's desk: 300 contract customers arrive before one small one, and every promise is kept", () => {
    const D = desk();
    for (let i = 0; i < 10; i++)
        add(D, `h${i}`, ["t1"]);
    for (let i = 0; i < 300; i++)
        D.setTime("gm", "", { what: "customer", who: `big${i}`, name: `Big ${i}`, answer: 30, solve: 600 }, MON);
    for (let i = 0; i < 300; i++)
        ask(D, `big${i}`, "Help", MON);
    const small = ask(D, "small", "Help", MON);
    let at = MON;
    const when = [];
    while (D.tickets.some((x) => x.step !== "solved")) {
        D.assign(at);
        at += 5;
        for (const x of D.tickets.filter((y) => y.step === "with_helper")) {
            D.say(x.helper, x.id, "Done", at, 1);
            D.solve(x.helper, x.id, at);
            when.push(at);
        }
    }
    // ten people with five each answer 50 in five minutes: the 300 are done in six rounds, at 30 minutes; the small one in the seventh, long before its four hours
    assert.deepEqual([when.filter((x) => x <= MON + 30).length, D.find(small).answered], [300, MON + 35]);
    assert.equal(D.tickets.filter((x) => x.answered > x.promise).length, 0);
});
test("SUP-27 on a business's desk: one fault behind 470 of 500 tickets is told once to each in their language, 30 others stay", () => {
    const D = desk();
    add(D, "lea", ["t1"], "lead");
    const all = Array.from({ length: 500 }, (_, i) => ask(D, `c${i}`, i % 50 < 47 ? "Receipts are broken" : "Something else", MON + (i % 40), { lang: ["en", "fr", "ar"][i % 3], country: ["RW", "CM", "KE", "UG", "TZ", "NG", "GH", "SN", "TD"][i % 9] }));
    const same = all.filter((x) => D.find(x).text === "Receipts are broken");
    assert.equal(same.length, 470);
    assert.equal(why(D.answerAll("lea", same[0], { en: "Fixed" }, false, MON + 60)), "not_approved");
    D.tie("lea", same[0], same.slice(1), MON + 60);
    assert.equal(D.answerAll("lea", same[0], { en: "Fixed", fr: "Réparé", ar: "تم الإصلاح", "fr@CM": "Réparé, mettez à jour" }, true, MON + 61).told, 470);
    assert.equal(D.answerAll("lea", same[0], { en: "Again" }, true, MON + 62).told, 0);
    for (const x of same.map((y) => D.find(y)))
        assert.deepEqual([x.step, x.messages.length, x.messages[1].text], ["solved", 2, x.lang === "en" ? "Fixed" : x.lang === "ar" ? "تم الإصلاح" : x.country === "CM" ? "Réparé, mettez à jour" : "Réparé"]);
    assert.equal(D.tickets.filter((x) => x.step === "waiting").length, 30);
});
test("SUP-28 on a business's desk: a complaint about a helper and that helper's lead stays out of reach of both", () => {
    const D = desk(), money = D.addTeam("gm", { name: "Money" }, MON).id;
    add(D, "ben", ["t1"]);
    add(D, "lea", ["t1", money], "lead");
    const id = ask(D, "clinic", "Ben was rude, Lea laughed, and we want our money back", MON);
    D.assign(MON);
    const t = D.find(id);
    D.askExpert("ben", id, "lea", "What now?", MON + 1);
    assert.equal(why(D.keepFrom("ben", id, ["lea"], MON + 2)), "rights");
    assert.equal(why(D.keepFrom("lea", id, ["gm"], MON + 2)), "rights");
    assert.equal(D.keepFrom("gm", id, ["ben", "lea"], MON + 2).ok, true);
    assert.equal(t.helper, null);
    for (const x of ["ben", "lea"]) {
        assert.deepEqual([D.sees(x, id), D.matches(x, {}, MON + 3).includes(id), why(D.note(x, id, "hm", MON + 3)), why(D.keepFrom(x, id, [], MON + 3))], [null, false, "not_found", "not_found"]);
        D.setOnline(x, true, MON + 3);
    }
    assert.deepEqual(D.assign(MON + 3), []);
    add(D, "zoe", ["t1"]);
    add(D, "pia", [money]);
    assert.equal(D.assign(MON + 4)[0].helper, "zoe");
    assert.equal(D.ask("zoe", id, money, "Can it be paid back?", MON + 5).ok, true);
    assert.deepEqual([D.askedOf("pia").length, D.askedOf("lea").length], [1, 0]);
    D.answerAsk("pia", id, t.asks.at(-1).id, "Yes", MON + 6);
    for (const a of t.asks.filter((x) => !x.answer))
        D.answerAsk("gm", id, a.id, "Leave it", MON + 6);
    D.say("zoe", id, "We are sorry", MON + 7, 99);
    assert.equal(D.solve("zoe", id, MON + 8).ok, true);
    assert.equal(D.toReview("lea").includes(t), false);
});
test("SUP-30 on a business's desk: 84 days, six times opened again, one pass, and one history in true order", () => {
    const D = desk(), other = D.addTeam("gm", { name: "Repairs" }, MON).id;
    add(D, "ben", ["t1"]);
    add(D, "eve", [other]);
    const id = ask(D, "jean", "It broke", MON), t = D.find(id);
    let at = MON;
    D.assign(at);
    D.pass("ben", id, other, "a repair", at);
    D.assign(at);
    for (let k = 0; k < 7; k++) {
        at = MON + k * 14 * DAY;
        if (k)
            assert.equal(D.write("jean", id, `Again ${k}`, at).id, id);
        assert.equal(D.say("eve", id, `Look ${k}`, at + 10, 99).ok, true);
        assert.equal(D.solve("eve", id, at + 30).ok, true);
    }
    const time = t.steps.map((s) => s.at);
    assert.deepEqual(time, [...time].sort((a, b) => a - b));
    assert.deepEqual([D.tickets.length, t.passed, t.steps.filter((s) => s.what === "opened_again").length, t.messages.length], [1, 1, 6, 14]);
    assert.equal(D.clock(id, at + 30, "solve").used, 210); // seven times 30 open minutes, and nothing of the weeks it was solved
});
test("SUP-32 on a business's desk: forty idle people without the skill get none of sixty card disputes", () => {
    const D = desk(), cards = D.addTeam("gm", { name: "Cards" }, MON).id, k = D.addKind("gm", { name: "Dispute", team: cards, words: [] }, MON).id;
    for (let i = 0; i < 40; i++)
        add(D, `idle${i}`, ["t1"]);
    add(D, "a", [cards]);
    add(D, "b", [cards]);
    for (let i = 0; i < 60; i++)
        ask(D, `c${i}`, "Not my payment", MON + i, { kind: k });
    assert.equal(D.assign(MON + 60).length, 10);
    let at = MON + 60, rounds = 1;
    while (D.tickets.some((x) => x.step !== "solved")) {
        at += 10;
        for (const x of D.tickets.filter((y) => y.step === "with_helper")) {
            assert.ok(["a", "b"].includes(x.helper));
            D.say(x.helper, x.id, "Done", at, 1);
            D.solve(x.helper, x.id, at);
        }
        if (D.assign(at).length)
            rounds++;
    }
    assert.equal(rounds, 6); // sixty by two people with five each
});
test("SUP-33 and SUP-34 on a business's desk: two wrong turns end with the lead, and three teams help while the customer meets one voice", () => {
    const D = desk(), T = ["Pay", "Law", "Tech"].map((name) => D.addTeam("gm", { name }, MON).id);
    add(D, "ben", ["t1"]);
    add(D, "eve", [T[0]]);
    add(D, "lea", ["t1"], "lead");
    D.setOnline("lea", false, MON);
    const id = ask(D, "jean", "Our claim", MON), t = D.find(id);
    D.assign(MON);
    D.pass("ben", id, T[0], "a payment", MON + 1);
    D.assign(MON + 1);
    assert.equal(D.pass("eve", id, T[1], "not ours", MON + 2).lead, true);
    assert.deepEqual(D.assign(MON + 2), []);
    D.setOnline("lea", true, MON + 3);
    D.assign(MON + 3);
    assert.deepEqual([t.helper, t.kept, why(D.pass("lea", id, T[2], "again", MON + 4))], ["lea", true, "step"]);
    const p = ask(D, "port", "Everything is down", MON + 5);
    D.assign(MON + 5);
    const me = D.find(p).helper;
    T.forEach((m, i) => { const a = D.ask(me, p, m, `Secret ${i}`, MON + 6).id; assert.equal(why(D.solve(me, p, MON + 7)), "step"); assert.equal(D.answerAsk("gm", p, a, `Inside ${i}`, MON + 8 + i).ok, true); });
    D.note(me, p, "Secret note", MON + 12);
    D.say(me, p, "It works again", MON + 13, 99);
    D.solve(me, p, MON + 14);
    const seen = JSON.stringify(D.forCustomer("port", p));
    assert.equal(/Secret|Inside/.test(seen), false);
    assert.deepEqual([...new Set(D.forCustomer("port", p).messages.filter((m) => m.from === "helper").map((m) => m.who))], [me]);
});
test("SUP-36 on a business's desk: 200 connections blink, 185 come back in time and only the other 15 lose their tickets, once", () => {
    const D = desk();
    for (let i = 0; i < 200; i++)
        add(D, `h${i}`, ["t1"]);
    for (let i = 0; i < 900; i++)
        ask(D, `c${i}`, "Help", MON);
    assert.equal(D.assign(MON).length, 900);
    const was = new Map(D.tickets.map((x) => [x.id, x.helper])), gone = new Set(Array.from({ length: 15 }, (_, i) => `h${i}`)), theirs = D.tickets.filter((x) => gone.has(x.helper)).length;
    assert.ok(theirs >= 60 && theirs <= 75);
    for (let i = 0; i < 200; i++)
        D.dropped(`h${i}`, MON + 10);
    ask(D, "new", "Help", MON + 10);
    assert.equal(D.assign(MON + 10).length, 0);
    for (let i = 15; i < 200; i++)
        assert.equal(D.back(`h${i}`).ok, true);
    D.tick(MON + 12);
    assert.equal(D.assign(MON + 12).length, theirs + 1);
    for (const x of D.tickets) {
        const h = was.get(x.id);
        if (h && !gone.has(h))
            assert.deepEqual([x.helper, x.steps.length], [h, 2]);
        else if (h)
            assert.deepEqual([gone.has(x.helper), x.steps.filter((s) => s.why === "helper_lost").length], [false, 1]);
        assert.equal(x.messages.length, 1);
    }
    assert.ok([...new Set(D.tickets.map((x) => x.helper))].every((h) => D.tickets.filter((x) => x.helper === h).length <= 5));
});
test("SUP-39 on a business's desk: five helpers fall ill with 23 promises of their own, and colleagues with the skill keep every one", () => {
    const D = desk(), teams = ["t1", D.addTeam("gm", { name: "Money" }, MON).id], kinds = teams.map((team, i) => D.addKind("gm", { name: `K${i}`, team, words: [] }, MON).id);
    add(D, "lea", teams, "lead", false);
    for (let i = 0; i < 5; i++)
        add(D, `ill${i}`, [teams[i % 2]]);
    // three of them in General hold 15 and two in Money 10; two of the 25 get no promise
    for (let i = 0; i < 25; i++)
        ask(D, `c${i}`, "Help", MON, { kind: kinds[i < 15 ? 0 : 1] });
    assert.equal(D.assign(MON).length, 25);
    const mine = D.tickets.slice(1, 24);
    mine.forEach((x, i) => assert.equal(D.giveWord(x.helper, x.id, MON + 360 + i, MON + 5).ok, true));
    assert.equal(mine.length, 23);
    assert.equal(why(D.giveWord(mine[0].helper, mine[0].id, MON + 400, MON + 6)), "step");
    assert.equal(why(D.away("ill0", "ill1", MON + 60)), "rights");
    for (let i = 0; i < 5; i++)
        assert.equal(D.away("lea", `ill${i}`, MON + 60).ok, true);
    for (let i = 0; i < 6; i++)
        add(D, `well${i}`, [teams[i % 2]]);
    assert.equal(D.assign(MON + 60).length, 25);
    for (const x of mine) {
        assert.ok(x.helper.startsWith("well") && D.person(x.helper).teams.includes(x.team));
        assert.equal(D.forCustomer(x.customer, x.id).word, x.word.until);
        const until = x.word.until;
        assert.equal(D.say(x.helper, x.id, "Here it is", MON + 300, 1).ok, true);
        assert.ok(x.answered < until);
        assert.equal(x.word, undefined);
    }
});
test("a promise nearly forgotten reaches a lead, and moves on when its helper is not there", () => {
    const D = desk();
    add(D, "ben", ["t1"]);
    const id = ask(D, "jean", "Help", MON), t = D.find(id);
    D.assign(MON);
    D.say("ben", id, "I will look", MON + 1, 1);
    assert.deepEqual([1, 0, 99_999].map((x) => why(D.giveWord("ben", id, MON + (x === 1 ? 0 : x === 0 ? 2.5 : 99_999), MON + 2))), ["time", "time", "time"]);
    D.giveWord("ben", id, MON + 120, MON + 2);
    assert.deepEqual(D.tick(MON + 89), []);
    D.setOnline("ben", false, MON + 89);
    assert.deepEqual(D.tick(MON + 90), [id]);
    assert.deepEqual(D.tick(MON + 91), []);
    assert.deepEqual([t.helper, t.step], [null, "waiting"]);
    add(D, "eve", ["t1"]);
    ask(D, "kofi", "Older", MON + 3);
    assert.equal(D.line("t1", MON + 92)[0].id, id);
});
test("a helper rated badly by a customer is not chosen for them again", () => {
    const D = desk();
    add(D, "ben", ["t1"]);
    add(D, "eve", ["t1"]);
    const one = ask(D, "jean", "Help", MON);
    D.assign(MON);
    const h = D.find(one).helper;
    D.say(h, one, "No", MON + 1, 1);
    D.solve(h, one, MON + 2);
    D.rate("jean", one, 1);
    for (let i = 0; i < 2; i++) {
        const id = ask(D, "jean", `More ${i}`, MON + 3 + i);
        assert.notEqual(D.assign(MON + 3 + i)[0].helper, h);
        D.solve(D.find(id).helper, id, MON);
    }
});
test("SUP-40 on a business's desk: sixty who ask about somebody else's ticket learn nothing, not even that it is there", () => {
    const D = desk();
    add(D, "ben", ["t1"]);
    const real = Array.from({ length: 30 }, (_, i) => ask(D, `c${i}`, "Private words", MON));
    for (let i = 0; i < 60; i++) {
        const id = i < 30 ? real[i] : `q9${i}`;
        assert.deepEqual([D.forCustomer("thief", id), D.write("thief", id, "It is mine", MON + 1), D.rate("thief", id, 5)], [null, { ok: false, why: "not_found" }, { ok: false, why: "not_found" }]);
    }
});
test("SUP-23 on a business's desk: the one person who may solve it in Arabic gets it, then a colleague with the skill, and never somebody without it", () => {
    const D = desk(), pay = D.addTeam("gm", { name: "Payouts" }, MON).id, k = D.addKind("gm", { name: "Payout", team: pay, words: [] }, MON).id, who = (id, teams, langs) => { assert.ok(D.addPerson("gm", { id, name: id, role: "helper", teams, langs }, MON, true).ok); D.setOnline(id, true, MON); };
    who("chad", ["t1"], ["ar"]);
    who("kigali", [pay], ["fr"]);
    who("amman", [pay], ["ar"]);
    const a = ask(D, "a", "Payout", MON, { kind: k, lang: "ar", country: "TD" });
    D.assign(MON);
    assert.equal(D.find(a).helper, "amman");
    D.setOnline("amman", false, MON);
    const b = ask(D, "b", "Payout", MON, { kind: k, lang: "ar" });
    D.assign(MON);
    assert.equal(D.find(b).helper, "kigali");
    D.setOnline("kigali", false, MON);
    const c = ask(D, "c", "Payout", MON, { kind: k, lang: "ar" });
    assert.deepEqual(D.assign(MON), []);
    assert.equal(D.take("chad", MON).ok, false);
    assert.equal(D.find(c).step, "waiting");
});
test("SUP-31 on a business's desk: 1,000 clear questions reach the team that solves them, and 200 unclear ones are never guessed", () => {
    const D = desk(), words = ["printer", "invoice", "parcel", "refund", "password", "menu", "booking", "voucher", "receipt", "warranty"], teams = words.slice(0, 5).map((x) => D.addTeam("gm", { name: `Team ${x}` }, MON).id);
    words.forEach((x, i) => D.addKind("gm", { name: `About ${x}`, team: teams[i % 5], words: [x] }, MON));
    for (let i = 0; i < 1000; i++)
        assert.equal(D.find(ask(D, `c${i}`, `Hello, the ${words[i % 10].toUpperCase()} is wrong`, MON + i)).team, teams[i % 5]);
    // 100 name nothing and 100 name two things equally: all 200 go to the first team, which reads them; none is guessed
    for (let i = 0; i < 200; i++) {
        const t = D.find(ask(D, `u${i}`, i % 2 ? "Haifanyi kazi, please aidez-moi" : "The printer and the invoice", MON + i));
        assert.deepEqual([t.team, t.kind], ["t1", ""]);
    }
    assert.deepEqual(D.advice("gm", MON + 1000).filter((x) => x.what === "general"), []); // 200 of 1,200 is 16.6 in 100, under the 20 of the rule
    for (let i = 200; i < 260; i++)
        ask(D, `u${i}`, "It does not work", MON + i);
    assert.deepEqual(D.advice("gm", MON + 1000).filter((x) => x.what === "general").map((x) => [x.n, x.of]), [[260, 1260]]); // 20.6 in 100
});
test("SUP-35 on a business's desk: 400 messages with two or three problems, each its own ticket, counted from the first asking", () => {
    const D = desk(), money = D.addTeam("gm", { name: "Money" }, MON).id, safe = D.addTeam("gm", { name: "Safety" }, MON).id;
    D.addKind("gm", { name: "Bill", team: money, words: ["bill"] }, MON);
    D.addKind("gm", { name: "Leak", team: safe, words: ["gas leak"] }, MON);
    assert.ok(D.addRule("gm", { when: "opened", words: ["gas leak"], then: "urgent", value: "" }, MON).ok);
    for (let i = 0; i < 80; i++)
        add(D, `h${i}`, ["t1", money]);
    add(D, "safe", [safe]);
    let same = 0, urgent = 0;
    const ids = Array.from({ length: 400 }, (_, k) => ask(D, `c${k}`, "The door does not close. My bill is wrong too.", MON, { kind: "none" }));
    for (const id of ids) {
        const t = D.find(id);
        t.kind = "";
        t.team = "t1";
    }
    assert.equal(D.assign(MON).length, 400);
    ids.forEach((id, k) => {
        const h = D.find(id).helper, a = D.split(h, id, "My bill is wrong", "", MON + 30);
        assert.ok(a.ok);
        const x = D.find(a.id);
        assert.deepEqual([x.split, x.customer, x.asked, x.promise, x.team], [id, `c${k}`, MON, D.find(id).promise, money]);
        if (x.helper === h)
            same++;
        if (k % 10 === 5) {
            const b = D.find(D.split(h, id, "There is a gas leak", "", MON + 31).id);
            assert.deepEqual([b.team, b.helper, b.urgent], [safe, null, true]);
            urgent++;
        }
    });
    assert.deepEqual([same, urgent, D.tickets.length], [400, 40, 840]); // 400 bills stay with their helper; k = 5, 15, ... 395 are 40 leaks
    assert.equal(D.line(safe, MON + 31).length, 40);
    const id = ids[0], h = D.find(id).helper;
    assert.equal(D.split("safe", id, "x", "", MON).why, "not_found");
    assert.equal(D.split(h, id, " ", "", MON).why, "empty");
    for (let i = 0; i < 4; i++)
        assert.ok(D.split(h, id, `More ${i}`, "", MON + 40).ok);
    assert.equal(why(D.split(h, id, "Six", "", MON + 40)), "limit");
    assert.equal(D.forCustomer("c0", D.tickets.find((x) => x.split === id).id).messages.length, 1);
});
test("SUP-41 on a business's desk: the one who solves this kind alone most often comes first, and the work stays shared", () => {
    const D = desk(), k = D.addKind("gm", { name: "Printer", team: "t1", words: [] }, MON).id;
    for (const id of ["ana", "ben", "cy"])
        add(D, id, ["t1"], "helper", false);
    let at = MON;
    const one = (who, good) => { D.setOnline(who, true, at); const id = ask(D, `p${D.tickets.length}`, "Help", at, { kind: k }); D.assign(at); assert.equal(D.find(id).helper, who); D.say(who, id, "Try this", at, 9); D.solve(who, id, at); if (!good) {
        D.write(D.find(id).customer, id, "Not solved", at);
        D.assign(at);
        D.say(who, id, "Now this", at, 99);
        D.solve(who, id, at);
    } D.setOnline(who, false, at); at++; };
    for (let i = 0; i < 20; i++) {
        one("ana", i >= 10);
        one("ben", true);
        one("cy", i >= 4);
    } // alone and first time: ana 10 of 20, ben 20, cy 16
    for (const x of ["ana", "ben", "cy"])
        D.setOnline(x, true, at);
    const got = new Map();
    at = MON + DAY;
    for (let i = 0; i < 90; i++) {
        const id = ask(D, `q${i}`, "Help", at + i, { kind: k });
        D.assign(at + i);
        const w = D.find(id).helper;
        got.set(w, (got.get(w) ?? 0) + 1);
        if (i === 0)
            assert.equal(w, "ben");
        D.say(w, id, "Done", at + i, 9);
        D.solve(w, id, at + i);
    }
    assert.equal([...got.values()].reduce((a, b) => a + b, 0), 90);
    assert.ok(Math.max(...got.values()) <= 37, JSON.stringify([...got]));
    assert.ok(got.get("ben") >= got.get("ana"));
    assert.ok(Math.min(...got.values()) >= 16); // 1.2 x (90 + 3) / 3 = 37.2 at most; 90 - 37 - 37 = 16 at least
});
test("SUP-42 on a business's desk: a change that leaves questions with nobody is tried on 5,000 past tickets and never goes live", () => {
    const D = desk(), pay = D.addTeam("gm", { name: "Pay" }, MON).id, k = D.addKind("gm", { name: "Card", team: pay, words: ["card"] }, MON).id, door = D.addTeam("gm", { name: "Door" }, MON).id;
    add(D, "ben", [pay]);
    add(D, "eve", ["t1"]);
    for (let i = 0; i < 5000; i++) {
        const id = ask(D, `c${i}`, i % 4 ? "Hello" : "My card", MON + i % 60), t = D.find(id);
        t.helper = i % 4 ? "eve" : "ben";
        t.step = "solved";
        t.answered = t.asked + 5;
        t.solved = t.asked + 9;
    }
    assert.ok(D.tryStart("gm", MON + 100).ok);
    assert.ok(D.tryStep("gm", "setKind", [k, { name: "Card", team: door, words: ["card"] }], MON + 100).ok);
    const r = D.tryRun("gm", MON + 100);
    assert.deepEqual([r.of, r.now.nobody, r.then.nobody, r.worse], [5000, 0, 1250, 1250]); // one in four of 5,000
    assert.equal(why(D.goLive("gm", MON + 101)), "nobody");
    assert.equal(D.kinds[0].team, pay);
    assert.ok(D.tryStep("gm", "setPerson", ["ben", { name: "BEN", teams: [pay, door], langs: ["en", "fr", "ar"] }], MON + 102).ok);
    assert.equal(why(D.goLive("gm", MON + 102)), "not_tried");
    D.tryRun("gm", MON + 103);
    assert.ok(D.goLive("gm", MON + 103).ok);
    assert.equal(D.kinds[0].team, door);
});
test("SUP-43 on a business's desk: a team that opens at 09:00 with its partner: asked at 07:00, the time counts from 09:00", () => {
    const D = desk(), h = D.addHours("gm", "Bank", { offset: 0, days: [1, 2, 3, 4, 5], open: 540, close: 1020, holidays: [] }, MON).id, bank = D.addTeam("gm", { name: "Bank", hours: h, answer: 480, solve: 960 }, MON).id, k = D.addKind("gm", { name: "Transfer", team: bank, words: [] }, MON).id;
    add(D, "ben", [bank], "helper", false);
    const id = ask(D, "jean", "Where is it?", MON - 120, { kind: k });
    assert.equal(D.find(id).promise, MON + 480);
    assert.deepEqual(D.assign(MON - 120), []);
    assert.equal(D.clock(id, MON - 1).used, 0);
    D.setOnline("ben", true, MON);
    assert.equal(D.assign(MON).length, 1);
    assert.equal(D.clock(id, MON + 30).used, 30);
    assert.equal(D.find(id).promise, MON + 480);
});
test("SUP-45 on a business's desk: first-time answers fall in one country, and the lead knows the same day and why", () => {
    const D = desk(), p = D.addKind("gm", { name: "Printer", team: "t1", words: [] }, MON).id, s = D.addKind("gm", { name: "Scanner", team: "t1", words: [] }, MON).id;
    add(D, "ana", ["t1"]);
    for (let i = 0; i < 60; i++) {
        const bad = i < 8, at = MON + i, id = ask(D, `p${i}`, "Help", at, { country: i < 25 ? "TD" : "GH", kind: bad && i < 6 ? p : s });
        D.assign(at);
        D.say("ana", id, "Try", at, 9);
        D.solve("ana", id, at);
        if (bad) {
            D.write(`p${i}`, id, "Not solved", at);
            D.assign(at);
            D.say("ana", id, "Again", at, 99);
            D.solve("ana", id, at);
        }
        if (i === 18)
            assert.deepEqual(D.advice("gm", at).filter((x) => x.what === "first"), []);
    }
    // Chad: 17 of 25 the first time is 6800, 1700 under 8500; Ghana 35 of 35; English 52 of 60 is 8666. Six of the eight were about printers
    assert.deepEqual(D.advice("gm", MON + 60).filter((x) => x.what === "first"), [{ key: `first:country:TD:${p}`, what: "first", n: 8, of: 25, id: "country:TD", team: p }]);
    assert.deepEqual(D.advice("gm", MON + 8 * DAY).filter((x) => x.what === "first"), []);
});
test("SUP-46 on a business's desk: the same 1,000 tickets through this desk and through a plain queue, both counted", () => {
    const D = desk(), teams = ["t1", ...["Pay", "Bills", "Sales"].map((name) => D.addTeam("gm", { name }, MON).id)], kinds = teams.slice(0, 3).map((team, i) => D.addKind("gm", { name: `K${i}`, team, words: [] }, MON).id), people = Array.from({ length: 12 }, (_, i) => `h${String(i).padStart(2, "0")}`);
    people.forEach((id, i) => add(D, id, [teams[i % 4]]));
    let ours = 0, plain = 0;
    for (let k = 0; k < 1000; k++) {
        const id = ask(D, `c${k}`, "Help", MON + k, { kind: kinds[k % 3] });
        D.assign(MON + k);
        const h = D.find(id).helper;
        if (D.person(h).teams.includes(teams[k % 3]))
            ours++;
        if (k % 12 % 4 === k % 3)
            plain++;
        D.say(h, id, "Done", MON + k, 9);
        D.solve(h, id, MON + k);
    }
    assert.deepEqual([ours, plain], [1000, 252]); // k mod 12 in 0, 1, 2: 83 full turns give 249, and 996, 997, 998 three more
});
