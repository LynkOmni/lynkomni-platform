import { test } from "node:test";
import assert from "node:assert/strict";
import { house, mail, PASS, T0, text, who, bytes } from "./help.js";
import { readMail, headerOf } from "../src/mime.js";
import { NO_PROOF } from "../src/parcel.js";
import { DAY } from "../src/mailbox.js";
import type { House } from "../hosts/node/house.js";
import type { Reply } from "../src/post.js";
import type { Draft } from "../src/build.js";

const put = async (h: House, to: string | string[], d: Partial<Draft> & { from: Draft["from"] }, now = T0, proof = PASS): Promise<Reply> => { const r = await h.post.receive({ from: d.from.address, to: [to].flat(), raw: mail({ to: [to].flat().map((t) => who(t)), ...d }), proof, at: now }); await h.run(now); return r; };
/** Two products and the company above them, as in the email ladder, with other names. */
function group(h: House): void {
  const c = h.companyHere("group"); for (const [d, b] of [["top.example", "top"], ["one.example", "one"], ["two.example", "two"]] as const) { h.registryHere.take(d, "group"); c.addDomain(d, b); }
  c.addMailbox("one-billing", "billing@one.example", "One Billing", { kind: "shared" }); c.addMailbox("two-billing", "billing@two.example", "Two Billing", { kind: "shared" }); c.addMailbox("top-billing", "billing@top.example", "Billing", { kind: "shared" }); c.addMailbox("finance", "finance@top.example", "Finance", { kind: "shared" }); c.addMailbox("owner", "owner@top.example", "Owner");
  c.addStep("one-billing", "billing@top.example"); c.addStep("two-billing", "billing@top.example"); c.addStep("top-billing", "finance@top.example"); c.addStep("finance", "owner@top.example");
}

test("a bill climbs the whole ladder, every level keeps its copy, and its sender gets one answer", async () => {
  const { h, sent, blobs } = house(); group(h); for (const b of ["one-billing", "top-billing", "finance", "owner"]) h.mailboxHere("group", b).setAutoReply({ on: true, text: "We have your bill." });
  const r = await put(h, "billing@one.example", { from: who("cloud@host.example", "Cloud"), subject: "Your invoice" }); assert.ok(r.ok);
  for (const b of ["one-billing", "top-billing", "finance", "owner"]) assert.equal(h.mailboxHere("group", b).list("inbox").rows.length, 1, b); assert.equal(h.mailboxHere("group", "two-billing").counts().emails, 0);
  assert.equal(sent.length, 1); const a = readMail(sent[0]!.raw); assert.equal(a.from[0]!.address, "billing@one.example", "it answers as the address the sender wrote to"); assert.equal(headerOf(a.headers, "auto-submitted"), "auto-replied"); assert.equal(sent[0]!.from, "", "a failure notice of an automatic answer goes nowhere");
  assert.deepEqual(h.mailboxHere("group", "owner").message(r.ok ? r.family : "")!.info.path, ["one-billing", "top-billing", "finance", "owner"]); assert.deepEqual(h.mailboxHere("group", "owner").message(r.ok ? r.family : "")!.wrote_to, ["billing@one.example"]);
  assert.deepEqual([...new Set([...blobs.kept.keys()].filter((k) => k.includes("/raw/")).map((k) => k.split("/raw/")[0]))].sort(), ["co/group/one", "co/group/top"], "each part keeps its own original");
  await put(h, "billing@one.example", { from: who("cloud@host.example"), subject: "Another" }, T0 + DAY); assert.equal(sent.length, 1, "not again the next day"); await put(h, "billing@one.example", { from: who("cloud@host.example"), subject: "Later" }, T0 + 5 * DAY); assert.equal(sent.length, 2);
});

test("everyone on the ladder sees who opened, answered and closed it, whichever level it was", async () => {
  const { h } = house(); group(h); const r = await put(h, "billing@one.example", { from: who("cloud@host.example") }), f = r.ok ? r.family : "", at = (b: string): string[] => h.mailboxHere("group", b).handled(f).map((m) => `${m.who} ${m.what} ${m.mailbox}`);
  h.mailboxHere("group", "top-billing").act({ ids: [f] }, "read", { now: T0 + 1000, who: "Ama" }); await h.wake("group", "top-billing"); await h.run(T0 + 1000);
  h.mailboxHere("group", "finance").handle(f, "answered", "Kofi", T0 + 2000); h.mailboxHere("group", "finance").handle(f, "closed", "Kofi", T0 + 3000); await h.wake("group", "finance"); await h.run(T0 + 3000);
  for (const b of ["one-billing", "top-billing", "finance", "owner"]) { assert.deepEqual(at(b), ["Ama opened top-billing", "Kofi answered finance", "Kofi closed finance"], b); const m = h.mailboxHere("group", b).message(f)!; assert.ok(m.answered && m.closed, b); }
  h.mailboxHere("group", "owner").handle(f, "reopened", "Marta", T0 + 4000); await h.wake("group", "owner"); await h.run(T0 + 4000); for (const b of ["one-billing", "finance"]) assert.equal(h.mailboxHere("group", b).message(f)!.closed, false, b);
});

test("circles, teams inside teams, plus addresses, unknown addresses and catching every address", async () => {
  const { h, sent } = house(), c = h.companyHere("co"); h.registryHere.take("x.example", "co"); c.addDomain("x.example"); for (const n of ["a", "b", "c"]) c.addMailbox(`box-${n}`, `${n}@x.example`, n.toUpperCase());
  c.addStep("box-a", "b@x.example"); c.addStep("box-b", "c@x.example"); c.addStep("box-c", "a@x.example"); c.addTeam("all", "all@x.example", "All", ["a@x.example", "staff@x.example", "guest@else.example"]); c.addTeam("staff", "staff@x.example", "Staff", ["b@x.example", "all@x.example"]);
  await put(h, "a+shop@x.example", { from: who("z@z.example"), subject: "Ring" }); for (const n of ["a", "b", "c"]) assert.equal(h.mailboxHere("co", `box-${n}`).counts().emails, 1); assert.deepEqual(h.mailboxHere("co", "box-c").search("ring", { now: T0 }).rows[0]!.wrote_to, ["a+shop@x.example"]);
  await put(h, "all@x.example", { from: who("z@z.example"), subject: "Team" }); for (const n of ["a", "b", "c"]) assert.equal(h.mailboxHere("co", `box-${n}`).counts().emails, 2); assert.deepEqual(sent.map((s) => s.to), [["guest@else.example"]]); assert.match(text(sent[0]!.raw), /^X-Mail-Passed: box-a box-b\r\n/);
  const u = await put(h, "nobody@x.example", { from: who("z@z.example") }); assert.ok(!u.ok && !u.again && u.code === 550); assert.equal(await h.post.knows("nobody@x.example"), false); assert.ok(!(await put(h, "a@other.example", { from: who("z@z.example") })).ok);
  c.setCatchAll("x.example", "box-c"); assert.equal(await h.post.knows("nobody@x.example"), true); assert.ok((await put(h, "nobody@x.example", { from: who("z@z.example"), subject: "Typo" })).ok); c.setState("box-a", "closed"); const gone = await put(h, "a@x.example", { from: who("z@z.example") }); assert.ok(gone.ok, "a closed mailbox leaves its mail to the one that catches every address"); assert.equal(h.mailboxHere("co", "box-a").counts().emails, 3); assert.equal(h.mailboxHere("co", "box-c").search("hello", { now: T0 }).rows.filter((r) => r.wrote_to[0] === "a@x.example").length, 1, "and it is really there");
});

test("what comes back from outside after it passed here does not go round again", async () => {
  const { h, sent } = house(), c = h.companyHere("co"); h.registryHere.take("x.example", "co"); c.addDomain("x.example"); c.addMailbox("box-a", "a@x.example", "A"); c.addStep("box-a", "me@gmail.example");
  await put(h, "a@x.example", { from: who("z@z.example"), subject: "Out" }); assert.equal(sent.length, 1);
  const back = new Uint8Array([...bytes("Received: from outside\r\n"), ...sent[0]!.raw]); const r = await h.post.receive({ from: "z@z.example", to: ["a@x.example"], raw: back, proof: PASS, at: T0 + 1000 }); await h.run(T0 + 1000); assert.ok(r.ok); assert.equal(sent.length, 1); assert.equal(h.mailboxHere("co", "box-a").counts().emails, 1);
  const loop = await h.post.receive({ from: "z@z.example", to: ["a@x.example"], raw: new Uint8Array([...bytes("Received: x\r\n".repeat(60)), ...mail({ from: who("z@z.example") })]), proof: PASS, at: T0 }); assert.ok(!loop.ok && loop.code === 554);
});

test("machines never get an automatic answer, and neither do fakes, lists or ourselves", async () => {
  const { h, sent } = house(); group(h); h.mailboxHere("group", "one-billing").setAutoReply({ on: true, text: "Thanks" }); const to = "billing@one.example", z = who("z@z.example");
  for (const more of [["Auto-Submitted", "auto-generated"], ["Precedence", "bulk"], ["List-Id", "<news.z.example>"], ["List-Unsubscribe", "<mailto:x@z.example>"], ["X-Auto-Response-Suppress", "All"]] as [string, string][]) await put(h, to, { from: z, more: [more] });
  await put(h, to, { from: who("no-reply@z.example") }); await put(h, to, { from: who("mailer-daemon@z.example") }); await put(h, to, { from: who("finance@top.example"), subject: "ours" }, T0, NO_PROOF); await put(h, to, { from: z }, T0, { ...PASS, dmarc: "fail" }); await h.post.receive({ from: "", to: [to], raw: mail({ from: z, to: [who(to)] }), proof: PASS, at: T0 }); await h.run(T0);
  assert.equal(sent.length, 0); await put(h, to, { from: z }); assert.equal(sent.length, 1);
  assert.deepEqual(h.mailboxHere("group", "one-billing").search("in:spam", { now: T0 }).rows.map((r) => r.info.why).sort(), ["fake_ours", "fake_sender"]);
});

test("a held email climbs only once a person lets it in; a step for bills takes bills only; a person can send one up", async () => {
  const { h } = house(); group(h); const c = h.companyHere("group"), n = (b: string): number => h.mailboxHere("group", b).counts().emails; c.addStep("one-billing", "billing@top.example", "bills");
  const pdf = { name: "invoice-7.pdf", type: "application/pdf", bytes: bytes("%PDF") }; await put(h, "billing@one.example", { from: who("cloud@host.example"), subject: "Invoice 7", files: [pdf] }); assert.equal(n("top-billing"), 1);
  await put(h, "billing@one.example", { from: who("no-reply@host.example"), subject: "Votre facture de décembre" }); assert.equal(n("top-billing"), 2); const q = await put(h, "billing@one.example", { from: who("customer@z.example"), subject: "A question about my invoice" }); assert.equal(n("top-billing"), 2, "a customer's question stays with the product");
  const box = h.mailboxHere("group", "one-billing"); box.sendUp(q.ok ? q.family : "", "billing@top.example", T0); await h.wake("group", "one-billing"); await h.run(T0); assert.equal(n("top-billing"), 3); assert.equal(n("owner"), 3);
  const held = await put(h, "billing@one.example", { from: who("no-reply@host.example"), subject: "Invoice 8", files: [{ ...pdf, name: "invoice-8.pdf.exe" }] }), f = held.ok ? held.family : ""; assert.equal(box.message(f)!.place, "held"); assert.equal(n("top-billing"), 3);
  box.act({ ids: [f] }, "not_spam", { now: T0 + 1000, steps: c.stepsFrom("one-billing"), mine: c.addressesOf("one-billing") }); await h.wake("group", "one-billing"); await h.run(T0 + 1000); assert.equal(box.message(f)!.place, "inbox"); assert.equal(n("top-billing"), 4);
});

test("companies never touch each other, and only the right people open a mailbox", async () => {
  const { h } = house(); for (const id of ["red", "blue"]) { h.registryHere.take(`${id}.example`, id); const c = h.companyHere(id); c.addDomain(`${id}.example`); c.addMailbox("boss", `boss@${id}.example`, "Boss"); c.addPerson("p1", "Ama"); }
  assert.throws(() => h.registryHere.take("red.example", "blue"), /domain_taken/); assert.throws(() => h.companyHere("blue").addMailbox("spy", "spy@red.example", "Spy"), /domain_unknown/); await put(h, ["boss@red.example", "boss@blue.example"], { from: who("z@z.example"), subject: "Both" });
  const red = h.mailboxHere("red", "boss").search("both", { now: T0 }).rows[0]!, blue = h.mailboxHere("blue", "boss").search("both", { now: T0 }).rows[0]!; assert.notEqual(red.raw, blue.raw); assert.ok(await h.keeper("red", "main").read(red.raw)); assert.equal(await h.keeper("red", "main").read(blue.raw), null, "not even with the exact name of the other's email");
  const c = h.companyHere("red"); assert.equal(c.may("p1", "boss", "read"), false); c.give("p1", "boss", "answer"); assert.ok(c.may("p1", "boss", "read") && c.may("p1", "boss", "answer")); assert.equal(c.may("p1", "boss", "manage"), false); assert.equal(h.companyHere("blue").may("p1", "boss", "read"), false); c.setPersonState("p1", "left"); assert.equal(c.may("p1", "boss", "read"), false); assert.equal(c.mailboxesOf("p1").length, 0);
});

test("plan limits: mailboxes, domains, levels, teams", () => {
  const { h } = house(() => ({ mailboxes: 3, domains: 1, levels: 2, teams: 0, catch_all: false, masters: 0 })), c = h.companyHere("s"); c.addDomain("s.example"); assert.throws(() => c.addDomain("t.example"), /domains_full/); for (const n of ["a", "b", "c"]) c.addMailbox(`box-${n}`, `${n}@s.example`, n); assert.throws(() => c.addMailbox("box-d", "d@s.example", "d"), /mailboxes_full/);
  c.addStep("box-a", "b@s.example"); c.addStep("box-b", "c@s.example"); assert.throws(() => c.addStep("box-c", "me@else.example"), /levels_full/); assert.equal(c.steps().length, 2, "a refused step is not kept"); assert.throws(() => c.addTeam("t", "t@s.example", "T", []), /teams_full/); assert.throws(() => c.setCatchAll("s.example", "box-a"), /not_in_plan/); assert.throws(() => c.addStep("box-a", "a@s.example"), /step_to_itself/);
});

test("the store: a cut at any moment, a sender who tries again, and an email that nobody holds any more", async () => {
  const { h, blobs } = house(); group(h); const raw = mail({ from: who("cloud@host.example"), to: [who("billing@one.example")] }), m = { from: "cloud@host.example", to: ["billing@one.example", "billing@two.example"], raw, proof: PASS, at: T0 }, real = blobs.put.bind(blobs);
  for (const stop of [1, 2, 2, 2]) { let n = 0; blobs.put = async (k, b) => { if (++n === stop) throw new Error("no answer"); return real(k, b); }; const r = await h.post.receive(m); assert.ok(!r.ok && r.again && r.code === 451, `stop ${stop}`); }
  blobs.put = real; assert.ok((await h.post.receive(m)).ok); assert.ok((await h.post.receive(m)).ok); await h.run(T0); for (const b of ["one-billing", "two-billing", "top-billing", "finance", "owner"]) assert.equal(h.mailboxHere("group", b).counts().emails, 1, b);
  const raws = (): number => [...blobs.kept.keys()].filter((k) => k.includes("/raw/")).length; assert.equal(raws(), 3); const f = h.mailboxHere("group", "one-billing").list("inbox").rows[0]!.thread;
  for (const [b, part] of [["one-billing", 2], ["finance", 2]] as const) { const x = h.mailboxHere("group", b); x.pastTidy(0, [], T0); x.act({ threads: [b === "one-billing" ? f : x.list("inbox").rows[0]!.thread] }, "trash", { now: T0 }); x.act({ search: "in:trash" }, "delete", { now: T0 }); x.pastTidy(0, [], T0); await h.wake("group", b); await h.run(T0); void part; }
  assert.equal(await h.keeper("group", "one").sweep(T0 + DAY - 1), 0); assert.equal(await h.keeper("group", "one").sweep(T0 + DAY), 1); assert.equal(await h.keeper("group", "top").sweep(T0 + DAY), 0, "the others still hold it"); assert.equal(raws(), 2);
  assert.ok((await h.post.receive({ ...m, at: T0 + 2 * DAY })).ok); assert.equal(raws(), 3, "and it can come again");
  // saved, never accepted, and its sender gave up: gone after a week, and nothing else with it
  const box = h.mailboxHere("group", "owner"), real2 = box.deliver.bind(box); box.deliver = () => { throw new Error("stopped"); }; assert.ok(!(await h.post.receive({ ...m, to: ["owner@top.example"], raw: mail({ from: who("cloud@host.example"), subject: "Lost" }) })).ok); box.deliver = real2; assert.equal(raws(), 4);
  const k = h.keeper("group", "top"), knows = async (b: string, f: string): Promise<boolean> => h.mailboxHere("group", b).holds(f); assert.equal(await k.strays(T0 + 6 * DAY, knows), 0); assert.equal(await k.strays(T0 + 8 * DAY, knows), 1); await k.sweep(T0 + 9 * DAY); assert.equal(raws(), 3);
});

test("a job that fails is tried again, later and later, and never lost", async () => {
  const { h } = house(), c = h.companyHere("co"); h.registryHere.take("x.example", "co"); c.addDomain("x.example"); c.addMailbox("box-a", "a@x.example", "A"); c.addStep("box-a", "me@gmail.example"); let down = true, n = 0; h.send = async () => { if (down) throw new Error("line down"); n++; };
  await put(h, "a@x.example", { from: who("z@z.example") }); const b = h.mailboxHere("co", "box-a"); assert.equal(n, 0); assert.equal(b.nextWake(), T0 + 60_000); await h.clock(T0 + 60_000); assert.equal(b.nextWake(), T0 + 180_000); down = false; await h.clock(T0 + 180_000); assert.equal(n, 1); assert.ok(b.nextWake()! > T0 + 12 * 3_600_000, "only the round of the night is left"); assert.equal(b.stuck().length, 0);
});
