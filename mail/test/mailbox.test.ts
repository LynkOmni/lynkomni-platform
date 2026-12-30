import { test } from "node:test";
import assert from "node:assert/strict";
import { FileSql } from "../hosts/node/store.js";
import { Mailbox, subjectKey, DAY, type Arrival } from "../src/mailbox.js";
import { toParcel, NO_PROOF, type Parcel } from "../src/parcel.js";
import { dayStart } from "../src/search.js";
import type { Draft } from "../src/build.js";
import { mail, T0, who } from "./help.js";

const box = (): Mailbox => new Mailbox(new FileSql(":memory:"), "ama");
const how = (x: Partial<Arrival> = {}): Arrival => ({ wroteTo: "ama@x.example", steps: [], path: [], up: "", answered: false, bill: false, mine: ["ama@x.example"], now: T0, ...x });
const parcel = async (d: Partial<Draft> & { from: Draft["from"] }, at = T0, back = d.from.address): Promise<Parcel> => { const p = (await toParcel(mail({ to: [who("ama@x.example")], ...d }), back, NO_PROOF, at)).parcel; return { ...p, raw: `co/t/main/raw/${p.family}` }; };
const names = (b: Mailbox, place: string): string[] => b.list(place).rows.map((r) => r.subject);

test("conversations: answers stay together, also when they arrive in the wrong order", async () => {
  const b = box(), a = who("bob@y.example", "Bob");
  const p3 = await parcel({ from: a, subject: "Re: Rent", mid: "3@y", refs: ["1@y", "2@y"] }), p1 = await parcel({ from: a, subject: "Rent", mid: "1@y" }), p2 = await parcel({ from: a, subject: "Re: Rent", mid: "2@y", refs: ["1@y"] });
  b.deliver(p1, how({ now: T0 })); b.deliver(p3, how({ now: T0 + 1000 })); b.deliver(p2, how({ now: T0 + 2000 }));
  const l = b.list("inbox").rows; assert.equal(l.length, 1); assert.equal(l[0]!.count, 3); assert.equal(l[0]!.unread, 3); assert.deepEqual(l[0]!.people, ["Bob"]);
  // two halves that only the middle email joins
  const c = box(); c.deliver(await parcel({ from: a, subject: "X", mid: "a@y" }), how()); c.deliver(await parcel({ from: a, subject: "Re: X", mid: "c@y", refs: ["b@y"] }), how({ now: T0 + 1000 }));
  assert.equal(c.list("inbox").rows.length, 2); c.deliver(await parcel({ from: a, subject: "Re: X", mid: "b@y", refs: ["a@y"] }), how({ now: T0 + 2000 })); assert.equal(c.list("inbox").rows.length, 1); assert.equal(c.list("inbox").rows[0]!.count, 3);
  // a program that forgets what it answers, and a stranger with the same subject
  const d = box(); d.keepOwn(await parcel({ from: who("ama@x.example"), to: [who("bob@y.example")], subject: "Plan" }), T0); d.deliver(await parcel({ from: a, subject: "RE: Plan" }), how({ now: T0 + 5000 })); d.deliver(await parcel({ from: who("eve@z.example"), subject: "Re: Plan" }), how({ now: T0 + 6000 }));
  assert.deepEqual(d.list("inbox").rows.map((r) => r.count), [1, 2]);
  assert.equal(subjectKey("Re: [team] Fwd: AW:  Rent  "), subjectKey("[team] rent")); assert.equal(subjectKey("回复：租金"), "租金"); assert.equal(subjectKey("Ireland: news"), "ireland: news");
});

test("the same email twice is one email; another with the same Message-ID is not", async () => {
  const b = box(), p = await parcel({ from: who("bob@y.example"), mid: "same@y", text: "one" }), q = await parcel({ from: who("bob@y.example"), mid: "same@y", text: "two" });
  assert.equal(b.deliver(p, how()).fresh, true); const again = b.deliver(p, how({ wroteTo: "sales@x.example" })); assert.equal(again.fresh, false); assert.equal(again.jobs, 0); assert.equal(b.deliver(q, how()).fresh, true);
  assert.equal(b.counts().emails, 2); assert.deepEqual(b.message(p.family)!.wrote_to, ["ama@x.example", "sales@x.example"]);
});

test("every action can be undone, on one email, a conversation or a whole search", async () => {
  const b = box(); for (let i = 0; i < 30; i++) b.deliver(await parcel({ from: who(`p${i % 3}@y.example`), subject: `Note ${i}` }), how({ now: T0 + i * 1000 }));
  const now = T0 + 60_000, all = { search: "in:inbox from:p1" }, before = JSON.stringify(b.list("inbox", { limit: 200 })), l = b.addLabel("Clients", { colour: "teal" });
  for (const a of ["read", "star", "pin", "archive", "trash", "spam", "mute"] as const) { const r = b.act(all, a, { now }); assert.equal(r.count >= 10, true, a); assert.notEqual(JSON.stringify(b.list("inbox", { limit: 200 })), before, a); b.undo(r.undo, now + 1000); assert.equal(JSON.stringify(b.list("inbox", { limit: 200 })), before, a); }
  const s = b.act(all, "snooze", { now, until: now + DAY }); assert.equal(s.count, 10); assert.equal(b.list("snoozed").rows.length, 10); b.undo(s.undo, now); assert.equal(b.nextWake(), T0, "only the alerts wait");
  const t = b.act(all, "label", { now, label: l }); assert.equal(b.list(`l:${l}`).rows.length, 10); assert.deepEqual(b.list("inbox", { limit: 200 }).rows.filter((r) => r.labels.includes(l)).length, 10); b.undo(t.undo, now); assert.equal(b.list(`l:${l}`).rows.length, 0);
  assert.throws(() => b.undo(t.undo, now), /undo_late/); const u = b.act(all, "read", { now }); assert.throws(() => b.undo(u.undo, now + 31 * 60_000), /undo_late/);
  assert.throws(() => b.act({ search: "" }, "trash", { now }), /search_empty/, "an empty search never means everything"); assert.throws(() => b.act({ search: "label:nothing" }, "trash", { now }), /search_wrong/);
  assert.equal(b.act({ search: "in:inbox" }, "delete", { now }).count, 0, "only what is in the trash can be deleted for good");
});

test("lists: newest first, pinned on top, page after page with nothing missing or twice", async () => {
  const b = box(); for (let i = 0; i < 130; i++) b.deliver(await parcel({ from: who("bob@y.example"), subject: `N${i}` }), how({ now: T0 + Math.floor(i / 3) * 1000 }));
  b.act({ search: "subject:N5" }, "pin", { now: T0 + DAY }); const seen: string[] = []; let next = ""; do { const r = b.list("inbox", { limit: 7, next }); seen.push(...r.rows.map((x) => x.subject)); next = r.next; } while (next);
  assert.equal(seen[0], "N5"); assert.equal(seen[1], "N129"); assert.equal(new Set(seen).size, 130); assert.equal(seen.length, 130);
});

test("trash keeps 30 days, snoozed emails come back unread, and what is gone is let go of", async () => {
  const b = box(), p = await parcel({ from: who("bob@y.example"), subject: "Old" }), q = await parcel({ from: who("bob@y.example"), subject: "Later" }); b.pastTidy(0, [], T0);   // a plan without the time machine
  b.deliver(p, how()); b.deliver(q, how()); b.act({ ids: [p.family] }, "trash", { now: T0 }); b.act({ ids: [q.family] }, "read", { now: T0 }); b.act({ ids: [q.family] }, "snooze", { now: T0, until: T0 + DAY });
  assert.deepEqual(names(b, "inbox"), []); assert.deepEqual(b.tick(T0 + DAY), { woke: 1, gone: 0 }); assert.deepEqual(b.list("inbox").rows.map((r) => [r.subject, r.unread]), [["Later", 1]]);
  assert.deepEqual(b.tick(T0 + 30 * DAY - 1), { woke: 0, gone: 0 }); assert.deepEqual(b.tick(T0 + 30 * DAY), { woke: 0, gone: 1 }); assert.equal(b.message(p.family), null); assert.equal(b.search("in:anywhere subject:old", { now: T0 }).rows.length, 0);
  assert.ok(!b.jobs(T0 + 30 * DAY).some((j) => j.kind === "drop"), "until the night, when it is known whether a case holds it"); b.pastTidy(0, [], T0 + 30 * DAY);
  assert.ok(b.jobs(T0 + 31 * DAY).some((j) => j.kind === "drop" && j.data["raw"] === p.raw));
});

test("search: people, words, files, places, dates and sizes, in languages with and without spaces", async () => {
  const b = box(), at = Date.UTC(2026, 11, 1, 12), put = async (d: Partial<Draft> & { from: Draft["from"] }, t: number): Promise<string> => { const p = await parcel(d, t); b.deliver(p, how({ now: t })); return p.subject; };
  await put({ from: who("anna@shop.example", "Anna Weiß"), subject: "Invoice 2026-114", text: "The rent contract ends on 3 May.", files: [{ name: "Invoice-114.pdf", type: "application/pdf", bytes: new Uint8Array(3_000_000) }] }, at);
  await put({ from: who("li@cn.example", "李雷"), subject: "明天的会议", text: "我们明天下午在上海开会讨论合同" }, at + DAY); await put({ from: who("som@th.example"), subject: "นัดประชุม", text: "ที่ประชุมพรุ่งนี้" }, at + 2 * DAY);
  await put({ from: who("ravi@in.example"), subject: "बैठक", text: "हिन्दी में अनुबंध" }, at + 3 * DAY); await put({ from: who("omar@eg.example"), subject: "اجتماع", text: "العقد جاهز" }, at + 4 * DAY); await put({ from: who("bob@y.example"), subject: "Café résumé", text: "crème brûlée" }, at + 5 * DAY);
  const q = (s: string): string[] => { const r = b.search(s, { now: at + 6 * DAY }); return r.rows.map((x) => x.subject); };
  assert.deepEqual(q("from:anna rent"), ["Invoice 2026-114"]); assert.deepEqual(q("from:anna@shop.example"), ["Invoice 2026-114"]); assert.deepEqual(q("weiss OR weiß"), ["Invoice 2026-114"]);
  assert.deepEqual(q("会议"), ["明天的会议"]); assert.deepEqual(q("上海 合同"), ["明天的会议"]); assert.deepEqual(q("会上"), []); assert.deepEqual(q("ประชุม"), ["นัดประชุม"]); assert.deepEqual(q("हिन्दी"), ["बैठक"]); assert.deepEqual(q("हिन्दा"), [], "one letter different is another word"); assert.deepEqual(q("العقد"), ["اجتماع"]);
  assert.deepEqual(q("cafe creme"), ["Café résumé"]); assert.deepEqual(q('"rent contract"'), ["Invoice 2026-114"]); assert.deepEqual(q('"contract rent"'), []); assert.deepEqual(q("invo*"), ["Invoice 2026-114"]); assert.deepEqual(q("invo"), []);
  assert.deepEqual(q("has:pdf"), ["Invoice 2026-114"]); assert.deepEqual(q("has:file larger:2m"), ["Invoice 2026-114"]); assert.deepEqual(q("filename:114"), ["Invoice 2026-114"]); assert.equal(q("-has:file").length, 5); assert.equal(q("in:inbox -from:anna -会议").length, 4);
  assert.deepEqual(q("after:2026-12-05 before:2026-12-06"), ["اجتماع"]); assert.equal(q("newer_than:2d").length, 2); assert.equal(q("rent OR cafe").length, 2); assert.equal(q("(rent)").length, 1);
  assert.deepEqual(b.search("from: is:odd after:2026-13-01 label:none", { now: at }).wrong.length > 0, true); assert.equal(b.search("", { now: at }).rows.length, 0); for (const s of ['"', '""', "OR", "-", "a OR", '" OR "', "NEAR(a b)", "subject:\"x", "*", "words:x", "'; DROP TABLE messages; --"]) b.search(s, { now: at });
  assert.equal(dayStart("2026-03-29", "Europe/Berlin"), Date.UTC(2026, 2, 28, 23)); assert.equal(dayStart("2026-03-30", "Europe/Berlin"), Date.UTC(2026, 2, 29, 22)); assert.equal(dayStart("2026-07-01", "Africa/Douala"), Date.UTC(2026, 5, 30, 23)); assert.equal(dayStart("2026-02-30", "UTC"), null);
});

test("labels in folders, rules in their order, and limits", async () => {
  const b = box(), a = b.addLabel("Clients"), o = b.addLabel("Orders", { parent: a }); assert.equal(b.labelNamed("clients/orders"), o); assert.throws(() => b.addLabel("clients"), /label_taken/); assert.throws(() => b.changeLabel(a, { parent: o }), /label_circle/);
  b.addRule({ name: "Orders", when: [{ field: "subject", value: "order" }, { field: "from", value: "@shop.example" }], then: [{ do: "label", label: o }, { do: "star" }], stop: true }); b.addRule({ name: "Quiet", when: [{ field: "from", value: "shop" }], then: [{ do: "archive" }, { do: "read" }] }, 2);
  assert.throws(() => b.addRule({ name: "x", when: [{ field: "from", value: "a" }], then: [{ do: "star" }] }, 2), /rules_full/); assert.throws(() => b.addRule({ name: "x", when: [], then: [{ do: "trash" }] }), /rule_empty/, "a rule without a condition would take everything");
  b.deliver(await parcel({ from: who("a@shop.example"), subject: "Your ORDER 5" }), how()); b.deliver(await parcel({ from: who("a@shop.example"), subject: "News" }), how({ now: T0 + 1000 }));
  assert.deepEqual(b.list("inbox").rows.map((r) => [r.subject, r.star, r.labels]), [["Your ORDER 5", true, [o]]]); assert.deepEqual(b.list("all").rows.map((r) => r.unread), [0, 1]); assert.deepEqual(b.search("label:clients/orders", { now: T0 }).rows.map((r) => r.subject), ["Your ORDER 5"]);
  b.dropLabel(a, 1); assert.equal(b.labelNamed("orders"), o); b.setVip("x@y.example", true, 1); assert.throws(() => b.setVip("z@y.example", true, 1), /vips_full/);
});

test("the door: a stranger waits, someone you wrote to does not, and letting in counts for good", async () => {
  const b = box(); b.setDoor(true); const first = await parcel({ from: who("new@z.example"), subject: "Hello" }), d = b.deliver(first, how()); assert.equal(d.place, "door"); assert.equal(d.jobs, 0); assert.equal(b.search("hello", { now: T0 }).rows.length, 0);
  const own = await parcel({ from: who("ama@x.example"), to: [who("bob@y.example")], subject: "Question", mid: "q@x" }); b.keepOwn(own, T0); assert.equal(b.deliver(await parcel({ from: who("bob@y.example") }), how()).place, "inbox"); assert.equal(b.deliver(await parcel({ from: who("assistant@y.example"), refs: ["q@x"], subject: "Re: Question" }), how()).place, "inbox", "an answer to my email is no stranger");
  assert.equal(b.act({ ids: [first.family] }, "not_spam", { now: T0 + 1 }).count, 1); assert.equal(b.deliver(await parcel({ from: who("new@z.example"), subject: "Again" }), how({ now: T0 + 2000 })).place, "inbox");
  b.person("new@z.example", "blocked"); assert.equal(b.deliver(await parcel({ from: who("new@z.example"), subject: "Third" }), how({ now: T0 + 3000 })).place, "spam");
});

test("mute, a note to oneself, and unread numbers", async () => {
  const b = box(), a = who("list@y.example"); b.deliver(await parcel({ from: a, to: [who("all@x.example")], subject: "Party", mid: "p1@y" }), how()); b.act({ threads: [b.list("inbox").rows[0]!.thread] }, "mute", { now: T0 });
  b.deliver(await parcel({ from: a, to: [who("all@x.example")], subject: "Re: Party", refs: ["p1@y"] }), how({ now: T0 + 1000 })); assert.deepEqual(names(b, "inbox"), []); b.deliver(await parcel({ from: a, subject: "Re: Party", refs: ["p1@y"] }), how({ now: T0 + 2000 })); assert.deepEqual(names(b, "inbox"), ["Party"], "written to me alone, it comes in");
  const me = await parcel({ from: who("ama@x.example"), subject: "Milk" }); b.keepOwn(me, T0 + 3000); assert.deepEqual(names(b, "sent"), ["Milk"]); b.deliver(me, how({ now: T0 + 4000 })); assert.deepEqual(names(b, "inbox"), ["Milk", "Party"]); assert.equal(b.counts().emails, 4); assert.equal(b.counts().unread["inbox"], 1);
});

test("a stop in the middle leaves nothing half done", async () => {
  const sql = new FileSql(":memory:"), b = new Mailbox(sql, "ama"), p = await parcel({ from: who("bob@y.example"), subject: "Safe" }); const real = sql.run.bind(sql);
  const steps = [{ from: "ama", to: "up@x.example", when: "all" as const }]; let stop = 1;
  for (; ; stop++) {
    let n = 0; sql.run = (q, ...v) => { if (/^(INSERT|UPDATE|DELETE)/.test(q) && ++n === stop) throw new Error("power cut"); return real(q, ...v); };
    try { b.deliver(p, how({ steps })); break; } catch (e) { assert.match(String(e), /power cut/); } finally { sql.run = real; }
    assert.equal(b.counts().emails, 0); assert.equal(b.jobs(T0).length, 0); assert.equal(b.known("bob@y.example"), null);
  }
  assert.ok(stop > 8, `${stop - 1} places to stop were tried`); assert.equal(b.counts().emails, 1); assert.equal(b.jobs(T0).length, 2);
});

test("a sign-in code is shown while it may work, and its email clears itself a day later unless it was kept", async () => {
  const b = box(), from = who("no-reply@shop.example", "Shop"), code = (n: string): Promise<Parcel> => parcel({ from, subject: `Sign in ${n}`, text: `Your verification code is ${n}.` }), [p1, p2, p3] = [await code("482913"), await code("739204"), await code("118 204")]; for (const p of [p1, p2, p3]) b.deliver(p, how()); assert.deepEqual(b.list("inbox").rows.map((r) => r.code).sort(), ["118 204", "482913", "739204"]); assert.equal(b.message(p1.family)!.code, "482913");
  b.act({ ids: [p2.family] }, "star", { now: T0, who: "ama" }); assert.ok(b.nextWake()! <= T0 + DAY); b.tick(T0 + DAY); assert.deepEqual(names(b, "inbox"), ["Sign in 739204"]); assert.deepEqual(names(b, "trash").sort(), ["Sign in 118 204", "Sign in 482913"]); assert.equal(b.message(p2.family)!.code, "");
  const c = box(); c.setCodes(false); c.deliver(p1, how()); c.tick(T0 + DAY); assert.deepEqual(names(c, "inbox"), ["Sign in 482913"]);
  // somebody one writes with never has their words taken for a code, and a fake never shows one
  const d = box(), bob = who("bob@y.example", "Bob"); d.keepOwn(await parcel({ from: who("ama@x.example"), to: [bob], subject: "Hi" }), T0); const q = await parcel({ from: bob, subject: "Gate", text: "The access code is 482913" }); d.deliver(q, how()); assert.equal(d.message(q.family)!.code, ""); const f = box(); f.deliver(p1, how({ place: "spam", why: "fake_sender" })); assert.equal(f.message(p1.family)!.code, "");
});

test("one page for the day: promises, tasks and who waits, said once each morning and never for an empty day", async () => {
  const b = box(), bob = who("bob@y.example", "Bob"); b.setZone("Africa/Douala"); assert.deepEqual({ ...b.today(T0), day: 0 }, { day: 0, waiting: { count: 0, rows: [] }, quiet: [], promises: [], tasks: [], events: [], later: [], calm: 0, at: null, vows: true });
  b.setMorning(8 * 60, T0); assert.equal(b.nextWake(), T0 + 22 * 3_600_000, "it is ten o'clock in Douala, so it is said tomorrow at eight"); b.tick(T0 + 22 * 3_600_000); assert.equal(b.jobs(T0 + DAY).filter((j) => j.kind === "ring").length, 0, "nothing to say");
  b.deliver(await parcel({ from: bob, subject: "Plans", mid: "p@y", text: "Hello Ama, I will send you the drawings tomorrow." }), how()); const own = await parcel({ from: who("ama@x.example"), to: [bob], subject: "Re: Plans", mid: "o@x", refs: ["p@y"], text: "Thank you. I'll send you the price by Thursday.\n\nOn Mon, 28 Dec 2026, Bob wrote:\n> I will call you on Friday." }); b.keepOwn(own, T0 + 1000);
  const l = b.promises(T0 + 2000); assert.deepEqual(l.map((p) => [p.mine, p.words, p.name, p.subject]), [[false, "I will send you the drawings tomorrow", "Bob", "Plans"], [true, "I'll send you the price by Thursday", "Bob", "Plans"]]); assert.equal(b.promises(T0, l[0]!.thread).length, 2); assert.equal(b.unfinished(T0).promises.length, 2);
  b.todoSave({ title: "Call the bank", due: Math.floor(T0 / DAY) * DAY }, T0); assert.deepEqual(b.today(T0).tasks.map((t) => [t.title, t.late]), [["Call the bank", false]]); const next = T0 + DAY; assert.deepEqual(b.today(next).tasks.map((t) => t.late), [true]); assert.deepEqual(b.today(next).promises.map((p) => p.mine), [false]);
  b.tick(T0 + 46 * 3_600_000); const rings = b.jobs(T0 + 2 * DAY).filter((j) => j.kind === "ring"); assert.ok(rings.some((j) => j.data["today"] === true)); assert.ok(rings.some((j) => j.data["mail"]), "and Bob's drawings did not come");
  assert.throws(() => b.promiseSay("none", "kept", T0), { code: "promise_unknown" }); b.promiseSay(l[1]!.id, "kept", T0); assert.equal(b.promises(T0).length, 1); b.setVows(false); assert.equal(b.promises(T0).length, 0); b.deliver(await parcel({ from: bob, subject: "More", text: "I will call you tomorrow." }), how({ now: T0 + 5000 })); assert.equal(b.promises(T0).length, 0);
  const c = box(); c.deliver(await parcel({ from: bob, text: "I will call you tomorrow." }), how({ vows: false })); assert.equal(c.promises(T0).length, 0, "a plan without it keeps none"); c.deliver(await parcel({ from: who("shop@z.example"), subject: "Offer", text: "We will send you offers tomorrow.", more: [["List-Id", "<x.z.example>"]] }), how()); assert.equal(c.promises(T0).length, 0, "nor does a newsletter");
});
test("The numbers beside the lists are kept as emails come and go, and are always what a count would say", async () => {
  const sql = new FileSql(":memory:"), b = new Mailbox(sql, "ama"), label = b.addLabel("Customers"), extra = b.addLabel("Old"), acts = ["read", "unread", "archive", "inbox", "trash", "spam", "not_spam", "star", "unstar", "label", "unlabel", "snooze", "delete", "undo"] as const; let seed = 7, last = ""; const roll = (n: number): number => (seed = seed * 48_271 % 2_147_483_647) % n, a = who("z@y.example", "Zoe");
  const same = (step: string): void => {
    const c = b.counts(), t = sql.all<{ c: number; b: number | null }>("SELECT count(*) c, sum(size) b FROM messages")[0]!, l = Object.fromEntries(sql.all<{ place: string; c: number }>("SELECT place, count(*) c FROM lists WHERE unread > 0 GROUP BY place").map((r) => [r.place, r.c])); const { out: _o, ...unread } = c.unread;
    assert.deepEqual([c.emails, c.bytes], [t.c, t.b ?? 0], step); assert.deepEqual(Object.entries(unread).sort(), Object.entries(l).sort(), step); assert.equal(sql.all("SELECT 1 FROM news WHERE c < 0").length, 0, step);
  };
  for (let i = 0; i < 60; i++) b.deliver(await parcel({ from: a, subject: `Talk ${i % 25}`, mid: `t${i}@y`, refs: i >= 25 ? [`t${i - 25}@y`] : [] }), how({ now: T0 + i * 1000 })); same("came");
  for (let i = 0; i < 600; i++) {
    const x = acts[roll(acts.length)]!, now = T0 + 100_000 + i * 1000, thread = 1 + roll(25), pick = { threads: [thread, 1 + roll(25)] };
    try { if (x === "undo") { if (last) b.undo(last, now); last = ""; } else last = b.act(pick, x, { now, ...(x === "snooze" ? { until: now + 60_000 } : {}), ...(x === "label" || x === "unlabel" ? { label } : {}) }).undo; } catch (e) { if (!(e instanceof Error) || !("code" in e)) throw e; }
    if (i === 300) b.dropLabel(extra, now); if (i % 7 === 0) same(`${i} ${x}`);
  }
  b.dropLabel(label, T0 + 1_000_000); same("the label is gone"); assert.ok(b.counts().emails < 60, "some were deleted for good");
});
