/** Follow my request: one link for each conversation, that shows how far it is and nothing else. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { company, home, says, v } from "./home.js";
import { mail, PASS, text } from "./help.js";
const HOUR = 3_600_000, DAY = 24 * HOUR;
interface Seen { subject: string; first: number; came: number; handled: number | null; answered: number | null; closed: boolean; from: { name: string } }
test("the customer gets one link and sees received, being handled, answered, but no word and no name", async () => {
  const x = home(), a = await company(x, "c1", "shop.example"), co = x.h.company("c1"), boss = (await co.people())[0]!.id; await co.addMailbox("help", "help@shop.example", "Help", { kind: "shared" }); await co.give(boss, "help", "manage");
  const say = (n: string, args = {}): ReturnType<typeof x.ask> => x.ask(n, a.token, { box: "help", ...args }), look = async (l: { link: string; code: string }): Promise<Seen> => v<Seen>(await x.ask("ask.open", "", l)); let n = 0;
  const put = async (from: string, subject: string, refs: string[] = [], more: Record<string, unknown> = {}): Promise<string> => { x.clock.now += 1000; const r = await x.h.post.receive({ from, to: ["help@shop.example"], raw: mail({ from: { name: "Zoe", address: from }, subject, mid: `m${++n}@z.example`, refs, ...more }), proof: PASS, at: x.clock.now }); assert.ok(r.ok); await x.h.run(x.clock.now); await x.h.run(x.clock.now); return r.family; };
  await put("zoe@z.example", "Before it was on"); assert.equal(x.sent.length, 0);
  says(await say("track.save", { on: true, text: "  " }), "words_missing"); await v(await say("track.save", { on: true, text: "Thank you, we have your email.\nSee here how far it is:" }));
  const f = await put("zoe@z.example", "My order 81 is broken"); assert.equal(x.sent.length, 1); const raw = text(x.sent[0]!.raw), m = /#ask=([0-9a-f]{32})\.([0-9a-f]{48})/.exec(raw.replace(/=\r\n/g, "").replace(/=3D/g, "="))!; assert.ok(m, raw); const l = { link: m[1]!, code: m[2]! }; assert.match(raw, /Auto-Submitted: auto-replied/); assert.deepEqual(x.sent[0]!.to, ["zoe@z.example"]);
  let s = await look(l); assert.deepEqual([s.subject, s.handled, s.answered, s.closed, s.from.name], ["My order 81 is broken", null, null, false, "Help"]); assert.ok(!JSON.stringify(s).includes(boss));
  says(await x.ask("ask.open", "", { link: l.link, code: "0".repeat(48) }), "link_unknown"); says(await x.ask("ask.open", "", { link: "0".repeat(32), code: l.code }), "link_unknown");
  x.clock.now += HOUR; await v(await say("mail.open", { id: f })); s = await look(l); assert.equal(s.handled, x.clock.now); assert.equal(s.answered, null);
  x.clock.now += HOUR; await x.h.mailbox("c1", "help").handle(f, "answered", boss, x.clock.now); s = await look(l); assert.equal(s.answered, x.clock.now);
  await put("zoe@z.example", "Re: My order 81 is broken", ["m2@z.example"]); assert.equal(x.sent.length, 1, "one link for one conversation"); s = await look(l); assert.deepEqual([s.handled, s.answered], [null, null], "they wrote again, so it waits again"); assert.ok(s.came > s.first);
  x.clock.now += 181 * DAY; says(await x.ask("ask.open", "", l), "link_over");
});
test("never a link for a machine, a newsletter or a colleague, five a day for one address, and one email with an automatic answer", async () => {
  const x = home(), a = await company(x, "c1", "shop.example"), box = x.h.mailbox("c1", a.box), at = (await x.h.company("c1").mailbox(a.box)).address; await box.setTrack({ on: true, text: "See here:" }); let n = 0;
  const put = async (from: string, more: Record<string, unknown> = {}): Promise<number> => { const was = x.sent.length; x.clock.now += 1000; const r = await x.h.post.receive({ from, to: [at], raw: mail({ from: { name: "", address: from }, subject: `Nr ${++n}`, mid: `n${n}@z.example`, ...more }), proof: PASS, at: x.clock.now }); assert.ok(r.ok); await x.h.run(x.clock.now); await x.h.run(x.clock.now); return x.sent.length - was; };
  assert.equal(await put("robot@z.example", { more: [["Auto-Submitted", "auto-generated"]] }), 0); assert.equal(await put("news@z.example", { more: [["List-Unsubscribe", "<https://z.example/out>"]] }), 0); assert.equal(await put("kofi@shop.example"), 0);
  for (let i = 0; i < 5; i++) assert.equal(await put("zoe@z.example"), 1); assert.equal(await put("zoe@z.example"), 0); x.clock.now += DAY; assert.equal(await put("zoe@z.example"), 1);
  await box.setAutoReply({ on: true, text: "We are away until Monday." }); assert.equal(await put("tom@z.example"), 1); const raw = text(x.sent[x.sent.length - 1]!.raw); assert.match(raw, /away until Monday/); assert.match(raw, /#ask=/); assert.equal(await put("tom@z.example"), 1, "the words once in some days, the link for each request"); assert.doesNotMatch(text(x.sent[x.sent.length - 1]!.raw), /away until Monday/);
});
