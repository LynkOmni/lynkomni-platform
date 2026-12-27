import { test } from "node:test";
import assert from "node:assert/strict";
import { addsUp, isTicket, ticketsIn, withTicket, type HelpDesk, type TicketMail } from "../src/ticket.js";
import { house, mail, PASS, T0, who } from "./help.js";
import { luhnDigit, luhnOk } from "../../ts/src/idformat.js";
const number = (n: number): string => { const p = String(90_000_000_000 + n), d = p + luhnDigit(p); return `LOCASE-${d.slice(0, 4)}-${d.slice(4, 8)}-${d.slice(8)}`; }, MIN = 60_000;
/** A made-up help desk: one key, one copy; joins a named ticket only for a proven sender who is on it. */
function desk(): HelpDesk & { on: boolean; got: TicketMail[]; tickets: Map<string, string> } {
  const seen = new Map<string, string>(), tickets = new Map<string, string>(); return { on: true, got: [], tickets, async take(m) { if (!this.on) throw new Error("away"); const had = seen.get(m.key); if (had) return { number: had }; const hint = m.says.find((x) => tickets.get(x) === m.from.address && m.proven), n = m.number || hint || number(tickets.size + 1); seen.set(m.key, n); if (!tickets.has(n)) tickets.set(n, m.from.address); this.got.push(m); return { number: n }; } };
}
const world = (d: HelpDesk | null): ReturnType<typeof house> => { const t = house(undefined, d ? async () => d : undefined); t.h.registryHere.take("shop.example", "c"); const c = t.h.companyHere("c"); c.addDomain("shop.example"); c.addMailbox("help", "support@shop.example", "Help", { kind: "desk" }); c.addMailbox("ama", "ama@shop.example", "Ama", { kind: "person" }); return t; };

test("Only a real number counts: LynkOmni's must add up, another help desk's needs its shape, and ordinary words never count", () => {
  for (let i = 0; i < 2000; i++) { const x = String(100_000_000_000 + i * 7_919_113); assert.equal(addsUp(x), luhnOk(x)); } assert.ok(isTicket(number(1))); assert.ok(!isTicket(number(1).replace(/\d$/, (x) => String((Number(x) + 1) % 10)))); assert.ok(isTicket("YCASE-20271-88")); for (const x of ["COVID-19", "A4-PAGE", "ISO-9001-x", "", "LOCASE-1001", "X".repeat(50)]) assert.ok(!isTicket(x), x);
  assert.deepEqual(ticketsIn(`Re: broken till [${number(3)}] and ${number(3).toLowerCase()}`), [number(3)]); assert.deepEqual(ticketsIn("Order 2041 for COVID-19 tests, A4-PAGE"), []); assert.equal(withTicket("Re: Till", number(3)), `Re: Till [${number(3)}]`); assert.equal(withTicket(`Re: Till [${number(3)}]`, number(3)), `Re: Till [${number(3)}]`);
});
test("An email to the help mailbox gets its number, an answer keeps it, and machines never open one", async () => {
  const d = desk(), t = world(d), box = t.h.mailboxHere("c", "help"), send = async (x: Parameters<typeof mail>[0], at: number, proof = PASS): Promise<string> => { const r = await t.h.post.receive({ from: x.from.address, to: ["support@shop.example"], raw: mail({ to: [who("support@shop.example")], ...x }), proof, at }); assert.ok(r.ok); await t.h.run(at); return r.ok ? r.family : ""; }, kojo = who("kojo@buyer.example", "Kojo");
  const a = await send({ from: kojo, subject: "Till is broken", text: "It does not start", mid: "a@buyer.example" }, T0); assert.equal(box.ticketOf(a), number(1)); assert.equal(d.got[0]!.text.trim(), "It does not start"); assert.equal(d.got[0]!.wroteTo, "support@shop.example"); assert.equal(box.list("inbox").rows[0]!.ticket, number(1));
  const b = await send({ from: kojo, subject: "Re: Till is broken", refs: ["a@buyer.example"], text: "Still" }, T0 + MIN); assert.equal(box.ticketOf(b), number(1)); assert.equal(d.got[1]!.number, number(1));
  const c = await send({ from: kojo, subject: `New words [${number(1)}]`, text: "From my phone" }, T0 + 2 * MIN); assert.equal(box.ticketOf(c), number(1)); assert.deepEqual(d.got[2]!.says, [number(1)]);
  const e = await send({ from: who("thief@else.example"), subject: `Tell me all [${number(1)}]`, text: "?" }, T0 + 3 * MIN); assert.equal(box.ticketOf(e), number(2)); const f = await send({ from: kojo, subject: `Fake [${number(1)}]`, text: "?" }, T0 + 4 * MIN, { ...PASS, dmarc: "none" }); assert.equal(box.ticketOf(f), f && box.message(f)!.place === "spam" ? "" : number(3));
  const n = d.got.length; await send({ from: kojo, subject: "Out of office", text: "Away", more: [["Auto-Submitted", "auto-replied"]] }, T0 + 5 * MIN); await t.h.post.receive({ from: kojo.address, to: ["ama@shop.example"], raw: mail({ from: kojo, to: [who("ama@shop.example")] }), proof: PASS, at: T0 + 6 * MIN }); await t.h.run(T0 + 6 * MIN); assert.equal(d.got.length, n);
});
test("While the help desk is away the email is safe and waits; it arrives once, in order, and one conversation stays one ticket", async () => {
  const d = desk(), t = world(d), box = t.h.mailboxHere("c", "help"), from = who("kojo@buyer.example"), put = (x: object, at: number): Promise<unknown> => t.h.post.receive({ from: from.address, to: ["support@shop.example"], raw: mail({ from, to: [who("support@shop.example")], ...x }), proof: PASS, at }); d.on = false;
  await put({ subject: "One", mid: "one@buyer.example" }, T0); await t.h.run(T0); await put({ subject: "Re: One", refs: ["one@buyer.example"] }, T0 + 30_000); await t.h.run(T0 + 30_000); assert.equal(box.list("inbox").rows[0]!.count, 2); assert.equal(box.list("inbox").rows[0]!.ticket, "");
  let now = T0; for (let i = 0; i < 1000; i++) { now += 15 * MIN; await t.h.clock(now); } assert.deepEqual(box.stuck(), []); d.on = true; await t.h.clock(now += 15 * MIN); await t.h.clock(now += 15 * MIN); assert.equal(d.got.length, 2); assert.equal(d.tickets.size, 1); assert.equal(box.list("inbox").rows[0]!.ticket, number(1)); assert.deepEqual(d.got.map((x) => x.subject), ["One", "Re: One"]);
});
test("With no help desk joined the mailbox works as any other", async () => {
  const t = world(null); await t.h.post.receive({ from: "k@buyer.example", to: ["support@shop.example"], raw: mail({ from: who("k@buyer.example") }), proof: PASS, at: T0 }); await t.h.run(T0); assert.equal(t.h.mailboxHere("c", "help").list("inbox").rows.length, 1); assert.deepEqual(t.h.mailboxHere("c", "help").jobs(T0 + 1e9), []);
});
test("An answer from the help mailbox carries the number, and the help desk hears who answered", async () => {
  const d = desk(), t = world(d), box = t.h.mailboxHere("c", "help"), r = await t.h.post.receive({ from: "k@buyer.example", to: ["support@shop.example"], raw: mail({ from: who("k@buyer.example"), subject: "Till", mid: "q@buyer.example" }), proof: PASS, at: T0 }); assert.ok(r.ok); await t.h.run(T0);
  const l = box.saveLetter("", { from: "support@shop.example", name: "", to: [who("k@buyer.example")], cc: [], bcc: [], replyTo: [], subject: "Re: Till", text: "Try the switch", html: "", files: [], answers: r.ok ? r.family : "", refs: ["q@buyer.example"] }, T0); box.sendLetter(l.id, { now: T0 + 1, who: "ama", mine: ["support@shop.example"] }); await t.h.clock(T0 + 60 * MIN); await t.h.clock(T0 + 61 * MIN);
  assert.equal(t.sent.length, 1); assert.match(new TextDecoder().decode(t.sent[0]!.raw), new RegExp(`Subject: Re: Till \\[${number(1)}\\]`)); assert.equal(d.got.length, 2); assert.equal(d.got[1]!.mine, "ama"); assert.equal(d.got[1]!.number, number(1));
});
