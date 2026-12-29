/** Johnny's tasks CHT-40 to CHT-49 (CHAT, locked 25 December 2026): shared chats, lost phones, outside assistants, stricter chats, a
 *  disagreement, a business that closes, a business's own look and a limit on the busiest day. LynkChat works alone in each. Every
 *  expected figure is worked out by hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveReach } from "../src/chatreach.js";
import { LiveShared } from "../src/chatgroup.js";
import { Agreements, RefundMirror, splitBill } from "../src/chatdeal.js";
import { Devices, Helpers, childMay, closeBusiness, picture, place, strict, takeBack, tidy } from "../src/chattrust.js";
import { ChatUse, READY_COLOURS, checkLook, nameMay, nearestLook, readable, readablePair } from "../src/chatlook.js";
import { contrastX100, parseColour } from "../src/branding.js";
import { ChatPaths, week } from "../src/chatteam.js";
import { CHAT_WORLD } from "../src/chatworld.generated.js";
const D = Date.parse("2026-12-14T09:00:00Z") / 60_000;
test("CHT-40: twenty people order together, three change their mind, two pay their share late", () => {
    const S = new LiveShared("pro"), id = S.open({ about: "order", record: "order-1", by: "p0", name: "Ana", currency: "USD" }, D).id, code = S.invite(id, "p0", D).code;
    assert.equal(S.join(code, { id: "p1", name: "B" }, false, D).why, "yes");
    for (let i = 1; i < 20; i++)
        assert.ok(S.join(code, { id: `p${i}`, name: `P${i}` }, true, D + i).ok);
    assert.equal(S.join(code, { id: "p20", name: "P20" }, true, D + 30).why, "full");
    for (let i = 0; i < 20; i++)
        S.order(id, `p${i}`, i % 2 ? "rice" : "stew", 1, i % 2 ? 850 : 1_200); // ten of each
    S.order(id, "p1", "rice", 0, 850);
    S.order(id, "p1", "stew", 1, 1_200);
    S.order(id, "p2", "stew", 2, 1_200);
    S.order(id, "p3", "rice", 0, 850); // rice 10 - 2 = 8, stew 10 + 1 + 1 = 12
    assert.deepEqual(S.basket(id), [{ sku: "rice", quantity: 8, total: 6_800 }, { sku: "stew", quantity: 12, total: 14_400 }]);
    assert.ok(S.agree(id, "p0", 1_010).ok);
    const owed = S.owe(id), by = (p) => owed.find((x) => x.person === p).owes;
    assert.equal(owed.reduce((s, x) => s + x.owes, 0), 6_800 + 14_400 + 1_010);
    assert.deepEqual([by("p0"), by("p1"), by("p2"), by("p3"), by("p19")], [1_251, 1_251, 2_451, 51, 900]); // delivery 1,010 / 20 = 50 and 10 over: the first ten pay 51
    assert.equal(S.order(id, "p5", "stew", 9, 1).why, "agreed");
    for (let i = 0; i < 18; i++) {
        S.paid(id, `p${i}`, by(`p${i}`), `ref${i}`);
        S.paid(id, `p${i}`, by(`p${i}`), `ref${i}`);
    }
    assert.deepEqual(S.stillOwed(id), [{ person: "p18", owes: 1_250 }, { person: "p19", owes: 900 }]);
    assert.equal(S.end(id, "p0", D + 60).why, "money");
    S.paid(id, "p18", 1_250, "late1");
    S.paid(id, "p19", 900, "late2");
    const e = S.end(id, "p0", D + 90);
    assert.ok(e.ok);
    assert.deepEqual([e.summary.people, e.summary.owed.length], [20, 0]);
    assert.deepEqual(splitBill(1_000, ["a", "b", "c"]), [{ person: "a", part: 334 }, { person: "b", part: 333 }, { person: "c", part: 333 }]);
});
test("CHT-41: a stranger gets a shared chat's link after it was closed, and sees nothing", () => {
    const S = new LiveShared("free"), id = S.open({ about: "bill", record: "b1", by: "ana", name: "Ana" }, D).id, code = S.invite(id, "ana", D).code;
    S.write(id, "ana", "Our table number is 7 (sample)", D);
    assert.deepEqual(S.peek(code, D), { about: "bill", from: "Ana" });
    const two = S.invite(id, "ana", D + 1).code;
    assert.equal(S.peek(code, D + 1), null);
    assert.equal(S.peek(two, D + 1 + 7 * 1_440), null);
    assert.ok(S.end(id, "ana", D + 5).ok); // a new link ended the old one; a link lasts a week
    for (const c of [code, two, "guess"]) {
        assert.equal(S.peek(c, D + 6), null);
        assert.deepEqual(S.join(c, { id: "eve", name: "Eve" }, true, D + 6), { ok: false, why: "link" });
    }
    assert.deepEqual(S.view(id, "eve", D + 6), []);
    assert.deepEqual(S.view("never", "eve", D + 6), []);
    assert.equal(S.write(id, "ana", "more", D + 6).why, "ended");
    assert.equal(S.view(id, "ana", D + 6).length, 3);
});
test("CHT-42: someone leaves a shared trip: they see nothing new, and the others lose nothing", () => {
    const S = new LiveShared("plus"), id = S.open({ about: "trip", record: "t1", by: "ana", name: "Ana" }, D).id, code = S.invite(id, "ana", D).code;
    for (const p of ["ben", "cleo"])
        S.join(code, { id: p, name: p }, true, D);
    S.write(id, "ben", "I bring water (sample)", D + 1);
    S.bring(id, "water", "ben");
    const v = S.ask(id, "ana", "When do we go?", ["07:00", "08:00"], D + 2).id;
    S.vote(id, v, "ben", 0);
    S.vote(id, v, "cleo", 1);
    assert.equal(S.result(id, v).winner, null);
    const before = S.view(id, "ben", D + 3).length;
    assert.ok(S.leave(id, "ben", D + 3).ok);
    S.write(id, "cleo", "Meet at the lake (sample)", D + 4);
    assert.equal(S.view(id, "ben", D + 5).length, before + 1);
    assert.ok(!JSON.stringify(S.view(id, "ben", D + 5)).includes("lake"));
    assert.ok(JSON.stringify(S.view(id, "cleo", D + 5)).includes("water") && JSON.stringify(S.view(id, "ana", D + 5)).includes("lake"));
    assert.equal(S.write(id, "ben", "hello", D + 6).why, "chat");
    assert.deepEqual(S.result(id, v), { counts: [0, 1], winner: 1 });
    assert.deepEqual(S.summary(id).missing, ["water"]); // nobody brings the water now, and the others see it
    const t = new LiveShared("free"), one = t.open({ about: "repair", record: "r", by: "s1", name: "S", staff: true }, D).id;
    assert.equal(t.join(t.invite(one, "s1", D).code, { id: "s2", name: "T", staff: true }, true, D).why, "staff_only");
    assert.equal(t.open({ about: "order", record: "", by: "a", name: "A" }, D).why, "record");
});
test("CHT-43: a phone is stolen in the middle of a sale: its chats close at once, and the sale goes on from another device", () => {
    const V = new Devices();
    V.signIn("ana", "phone", D);
    V.signIn("ana", "tablet", D);
    V.signIn("ben", "ben-phone", D);
    V.owner.set("cv-1", "ana");
    assert.ok(V.step("phone", "cv-1", "offer 3 x 2,350 accepted", D + 5).ok);
    assert.equal(V.lostPhone("ben-phone", "phone").why, "device");
    assert.ok(V.lostPhone("tablet", "phone").ok);
    assert.equal(V.may("phone"), false);
    assert.equal(V.step("phone", "cv-1", "price 1", D + 6).why, "lost");
    assert.equal(V.signIn("ana", "phone", D + 6).why, "lost");
    assert.equal(V.goOn("phone", "cv-1"), null);
    assert.equal(V.goOn("tablet", "cv-1"), "offer 3 x 2,350 accepted");
    assert.equal(V.goOn("ben-phone", "cv-1"), null);
    V.hire("s1", "market", "Ama");
    assert.equal(V.isStaff("s1", "market"), true);
    assert.equal(V.isStaff("s1", "phones"), false);
    V.staff.get("s1").ended = D;
    assert.equal(V.isStaff("s1", "market"), false);
});
test("CHT-44: 500 outside assistants write for real people: marked, limited, and none agrees to a price alone", () => {
    const H = new Helpers(), A = new Agreements();
    let marked = 0, stopped = 0, asked = 0;
    for (let i = 0; i < 500; i++) {
        H.allow(`h${i}`, `p${i}`, `Helper ${i}`);
        const card = A.propose("shop", `p${i}`, { what: "Lamp (sample)", price: 5_000, currency: "USD", quantity: 1, date: null, notes: "" }, { day: "2026-12-20", zone: "UTC" }, D).id;
        for (let k = 0; k < 103; k++) {
            const w = H.may(`h${i}`, "write", D);
            if (w.ok && w.mark === `Helper ${i}`)
                marked++;
            else
                stopped++;
        }
        for (const act of ["agree", "pay", "sign", "share_contact"]) {
            const r = H.may(`h${i}`, act, D);
            if (r.why === "person_only" && r.asks === `p${i}`)
                asked++;
        }
        assert.equal(A.sayYes(card, `h${i}`, 1, D).why, "missing");
        assert.equal(A.price(card, D), null);
    }
    assert.deepEqual([marked, stopped, asked], [50_000, 1_500, 2_000]);
    assert.ok(H.may("h1", "write", D + 1_440).ok);
    assert.equal(H.stop("h1", "p2").why, "missing");
    assert.ok(H.stop("h1", "p1").ok);
    assert.equal(H.may("h1", "write", D + 1_440).why, "missing");
    assert.equal(H.allow("c", "child", "Helper", true).why, "child");
});
test("CHT-45: a clinic, a bank and a school use the same chat, each with its own stricter rules, and nothing crosses over", () => {
    assert.deepEqual([strict("clinic", "care_team").ok, strict("clinic", "assigned").why, strict("bank", "care_team").why, strict("school", "assigned").why, strict("betting", "lead", "odds").why, strict("bank", "assigned", "offer").ok], [true, "reader", "reader", "reader", "never_here", true]);
    assert.equal(strict("clinic", "care_team", "diagnosis_by_assistant").why, "never_here");
    assert.equal(strict("school", "class_team", "learner_photo_without_yes").why, "never_here");
    assert.ok(Object.values(CHAT_WORLD.trust.strict).every((s) => s.keep_days === null), "the time is the country's law, never invented");
    const I = new LiveInbox(), orgs = ["clinic", "bank", "school"];
    for (const o of orgs) {
        I.addAgent({ id: `${o}-1`, name: o, groups: [o] });
        I.setStatus(`${o}-1`, "online", D);
    }
    for (let i = 0; i < 300; i++) {
        const o = orgs[i % 3], id = I.open("email", `same-person`, o, "en", "", D, { group: o }).id;
        I.fromCustomer(id, `Private to the ${o} (sample)`, D);
    }
    for (let r = 0; r < 60; r++) {
        I.route(D);
        for (const c of I.convs)
            if (c.assignee && c.state !== "solved") {
                assert.equal(c.assignee, `${c.org}-1`);
                I.setState(c.id, "solved", c.assignee, D);
            }
    }
    assert.ok(I.convs.every((c) => c.state === "solved" && I.of(c.id).every((m) => m.text.includes(c.org))));
});
test("CHT-46: a buyer and a shop disagree: the chat, the agreed card and the payment steps give one clear history", () => {
    const A = new Agreements(), M = new RefundMirror(), t = (price, notes) => ({ what: "Sofa (sample)", price, currency: "EUR", quantity: 1, date: "2026-12-18", notes }), id = A.propose("shop", "ana", t(80_000, ""), { day: "2026-12-16", zone: "Europe/Paris" }, D).id;
    A.counter(id, "ana", t(72_000, "delivered upstairs"), D + 10);
    A.sayYes(id, "shop", 2, D + 20);
    const a = A.history(id, "shop"), b = A.history(id, "ana");
    assert.deepEqual(a, b);
    a[1].terms.price = 1;
    assert.equal(A.price(id, D + 9_999), 72_000);
    assert.equal(A.counter(id, "shop", t(90_000, ""), D + 30).why, "agreed");
    M.ask("r", 72_000, "EUR", D + 100);
    M.partner("r", { ref: "1", step: "sent_to_partner", amount: 0, at: D + 101 });
    const msgs = [{ id: "1", by: "ana", kind: "text", text: "hello", at: D }, { id: "2", by: "shop", kind: "price", text: "720.00", at: D }, { id: "3", by: "shop", kind: "agreement", text: "", at: D }, { id: "4", by: "ana", kind: "payment", text: "", at: D }];
    for (const m of msgs.slice(1))
        assert.equal(takeBack(m, m.by, D + 1).why, "stays");
    assert.equal(takeBack(msgs[0], "shop", D + 1).why, "not_yours");
    assert.equal(takeBack({ ...msgs[0] }, "ana", D + 16).why, "too_late");
    assert.ok(takeBack(msgs[0], "ana", D + 15).ok);
    assert.deepEqual([msgs.length, msgs[0].removed, msgs[0].text], [4, true, ""]);
    const story = [...A.history(id, "ana").map((v) => [v.at, `${v.by} ${v.terms.price}`]), [A.all.get(id).agreedAt, "agreed"], ...M.all.get("r").steps.map((s) => [s.at, s.step])];
    assert.deepEqual(story, [[D, "shop 80000"], [D + 10, "ana 72000"], [D + 20, "agreed"], [D + 100, "asked"], [D + 101, "sent_to_partner"]]);
    assert.deepEqual([picture({ answeredBefore: false, flagged: false, opened: false }), picture({ answeredBefore: true, flagged: true, opened: false }), picture({ answeredBefore: true, flagged: false, opened: false }), picture({ answeredBefore: false, flagged: true, opened: true })], ["covered", "covered", "shown", "shown"]);
    assert.deepEqual([place("delivery", 60, D).ends, place("curious", 60, D).why, place("meeting", 7, D).why], [D + 60, "reason", "time"]);
    assert.equal(childMay("offer"), false);
    assert.deepEqual(tidy([{ id: "a", kind: "photo", at: D - 9, kb: 700 }, { id: "b", kind: "invoice", at: D - 9, kb: 40 }, { id: "c", kind: "video", at: D - 9, kb: 900, kept: true }], D), { ids: ["a"], kb: 700 });
});
test("CHT-47: a business closes for good with 3,000 open chats: every customer is told and nobody is left waiting", () => {
    // 3,400 chats: 400 are finished. Of the 3,000 open ones chat i belongs to person i mod 2,500 (500 people have two), every tenth has an order (300).
    const chats = Array.from({ length: 3_400 }, (_, i) => ({ id: `c${i}`, person: `p${i % 2_500}`, lang: ["en", "fr", "sw"][(i % 2_500) % 3], open: i < 3_000, order: i % 10 === 0 ? `o${i}` : null })), goes = Object.fromEntries(chats.filter((c) => c.open && c.order).map((c) => [c.order, "branch two"]));
    delete goes["o50"];
    assert.deepEqual(closeBusiness(chats, goes).stuck, ["c50"]);
    assert.equal(closeBusiness(chats, goes).told.length, 0);
    goes["o50"] = "payment partner";
    const r = closeBusiness(chats, goes);
    assert.ok(r.ok);
    assert.equal(r.told.length, 2_500);
    assert.equal(new Set(r.told.map((t) => t.person)).size, 2_500);
    assert.equal(r.told.filter((t) => t.chats.length === 2).length, 500);
    assert.equal(r.moved.length, 300);
    assert.equal(r.told.flatMap((t) => t.chats).length, 3_000);
});
const LOOK = { name: "Kivu Fresh Market", colours: { main: "#15803D" }, ready: 0, welcome: [{ when: "always", text: "Hello (sample)" }], footer: { kind: "contact", text: "Kivu Fresh Market" }, poweredBy: true, button: 0, before: ["name"], address: null };
test("CHT-48: unreadable colours, a copied bank's name and LynkSupport as its own: all stopped or corrected, each with its reason", () => {
    const known = [{ name: "Umoja Bank", business: "bank" }];
    for (const n of ["LynkSupport", "Lynk Support Team", "LynkSupp0rt", "LynkOmni Help"])
        assert.equal(nameMay(n, known, "me").why, "reserved", n);
    for (const n of ["Umoja Bank", "umoja.bank", "Um0ja Bank", "Umoja Bank Help"])
        assert.deepEqual([nameMay(n, known, "me").why, nameMay(n, known, "me").like], ["copies", "Umoja Bank"], n);
    assert.ok(nameMay("Umoja Bank", known, "bank").ok);
    assert.ok(nameMay("Kivu Fresh Market", known, "me").ok);
    assert.ok(contrastX100(parseColour("#FFE680"), parseColour("#FFF9E0")) < 450);
    const p = readablePair("#FFE680", "#FFF9E0");
    assert.ok(p.moved && contrastX100(parseColour(p.words), parseColour("#FFF9E0")) >= 450);
    for (let i = 0; i < 4_096; i++) {
        const h = `#${[i >> 8, (i >> 4) & 15, i & 15].map((x) => x.toString(16).repeat(2)).join("")}`, r = readable(h);
        assert.ok(contrastX100(parseColour(r.words), parseColour(r.fill)) >= 450, h);
    }
    for (const c of READY_COLOURS)
        assert.ok(contrastX100([255, 255, 255], parseColour(c)) >= 450, c);
    const bad = checkLook({ ...LOOK, name: "LynkSupport", colours: { main: "blue" }, poweredBy: false, address: "help.example.com" }, "free", known, "me");
    assert.deepEqual(bad.problems.map((x) => `${x.part}:${x.why}`), ["name:reserved", "colours:plan", "main:colour", "powered_by:plan", "address:plan"]);
    assert.equal(checkLook(LOOK, "free", known, "me").problems.length, 0);
    const rich = { ...LOOK, colours: { main: "#0B7A3E", second: "#112233" }, ready: 20, welcome: [1, 2, 3].map((n) => ({ when: `r${n}`, text: "x" })), footer: { kind: "columns", text: "y" }, poweredBy: false, before: ["name", "order", "size"], address: "help.example.com" };
    assert.equal(checkLook(rich, "pro", known, "me").problems.length, 0);
    const down = nearestLook(rich, "free");
    assert.equal(checkLook(down, "free", known, "me").problems.length, 0);
    assert.equal(down.colours.main, "#15803D");
    assert.equal(rich.welcome.length, 3); // the full look is still there
});
test("CHT-49: a shop on Free reaches its limit on its busiest day", () => {
    const I = new LiveInbox();
    I.addAgent({ id: "ana", name: "a", capacity: { chat: 5_000 } });
    I.setStatus("ana", "online", D);
    const R = new LiveReach(I, "kivu", "free"), l = R.addLink({ place: "window", name: "Window" }).id;
    assert.equal(R.addLink({ place: "menu", name: "Menu" }).why, "plan");
    const U = new ChatUse("free"), told = [];
    for (let i = 1; i <= 1_200; i++) {
        const g = R.scan(l, `d${i}`, "en", D).guest;
        assert.ok(R.guestWrite(g, `Hello ${i} (sample)`, D, "1").ok);
        const u = U.conversation();
        assert.equal(u.taken, true);
        if (u.tell)
            told.push([i, u.tell]);
        if (i === 1_200)
            assert.deepEqual([u.overBy, u.offer], [700, { add1000: null, next: "plus" }]);
    }
    assert.deepEqual(told, [[400, "near"], [500, "reached"]]);
    assert.equal(U.charged, 0);
    assert.equal(U.add(true, true).why, "plan");
    I.route(D);
    for (const c of I.convs) {
        I.accept(c.id, "ana", D);
        assert.ok(I.write(c.id, "ana", "public", "Yes, we are open (sample).", D).ok);
    }
    assert.equal(I.messages.filter((m) => m.fromCustomer && !m.answeredBy).length, 0);
    const P = new ChatUse("plus");
    P.used = 2_999;
    assert.equal(P.conversation().tell, "reached");
    assert.equal(P.add(true, false).why, "yes");
    assert.equal(P.add(false, true).why, "yes");
    assert.equal(P.charged, 0);
    assert.deepEqual(P.add(true, true), { ok: true, cents: 300 });
    assert.equal(P.limit(), 4_000);
    P.solved = 100;
    assert.equal(P.assistant(), "people");
});
test("A chat path without code, and what customers asked", () => {
    const P = new ChatPaths("plus"), ok = { name: "Opening (sample)", start: "a", steps: [{ id: "a", kind: "choose", text: "What do you need?", choices: [{ label: "hours", to: "b" }, { label: "help", to: "p" }] }, { id: "b", kind: "say", text: "We open at 8.", next: "e" }, { id: "e", kind: "end", text: "" }, { id: "p", kind: "person", text: "" }] }, id = P.save(ok, "ana").id;
    assert.equal(P.save(ok, "ana").why, "plan");
    assert.equal(P.switchOn(id, "max").why, "try_first");
    assert.ok(P.try(id).ok);
    assert.equal(P.switchOn(id, "ana").why, "own");
    assert.ok(P.switchOn(id, "max").ok);
    const p = P.all[0];
    assert.deepEqual(ChatPaths.walk(p, ["hours"]), { steps: ["a", "b", "e"], ends: "end" });
    assert.equal(ChatPaths.walk(p, ["person"]).ends, "person");
    assert.equal(ChatPaths.walk(p, []).ends, "waiting");
    const bad = { ...p, steps: [{ id: "a", kind: "say", text: "x", next: "b" }, { id: "b", kind: "say", text: "y", next: "a" }, { id: "z", kind: "end", text: "" }] };
    assert.deepEqual(ChatPaths.problems(bad).map((x) => `${x.step}:${x.why}`), ["z:unreached", "a:circle", "b:circle", ":no_person"]);
    const rows = Array.from({ length: 12 }, (_, i) => ({ person: `p${i}`, topic: i < 8 ? "delivery" : "size", lost: i < 6, missing: i < 5 ? "blue bag" : null, waited: i, promised: 9 }));
    assert.deepEqual(week(rows), { top: [{ topic: "delivery", people: 8 }], lost: [{ topic: "delivery", people: 6 }], missing: [{ what: "blue bag", people: 5 }], late: 2 });
});
