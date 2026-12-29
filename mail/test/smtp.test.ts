import { test } from "node:test";
import assert from "node:assert/strict";
import { connect, type Socket } from "node:net";
import { SmtpServer, tricky, undot, type SmtpOptions } from "../hosts/node/smtp.js";
import type { House } from "../hosts/node/house.js";
import { base64, latin } from "../src/bytes.js";
import { house, mail, PASS, text, bytes, who } from "./help.js";

class Line {
  private got = ""; private wake: (() => void) | null = null; closed = false;
  constructor(private s: Socket) { s.on("data", (b) => { this.got += latin(b); this.wake?.(); }); s.on("error", () => undefined); s.on("close", () => { this.closed = true; this.wake?.(); }); }
  async answer(): Promise<string> { for (;;) { const m = /^(?:\d{3}-.*\r\n)*\d{3} .*\r\n/.exec(this.got); if (m) { this.got = this.got.slice(m[0].length); return m[0].trim(); } if (this.closed) return "closed"; await new Promise<void>((r) => { this.wake = r; }); } }
  async say(x: string | Uint8Array): Promise<string> { this.s.write(x); return this.answer(); }
  cut(): void { this.s.destroy(); }
}
async function open(o: Partial<SmtpOptions> = {}, max?: number): Promise<{ h: House; line: () => Promise<Line>; stop: () => Promise<void>; box: ReturnType<House["mailboxHere"]> }> {
  const { h } = house(); h.registryHere.take("x.example", "co"); const c = h.companyHere("co"); c.addDomain("x.example"); c.addMailbox("ama", "ama@x.example", "Ama"); c.addMailbox("kofi", "kofi@x.example", "Kofi");
  if (max) (h.post as unknown as { opt: { maxMail: number } }).opt.maxMail = max; const srv = new SmtpServer({ name: "mx.test.example", post: h.post, proof: async () => PASS, accepted: async (at) => { await h.run(at); }, ...o }), port = await srv.listen();
  return { h, line: async () => { const l = new Line(connect(port, "127.0.0.1")); assert.match(await l.answer(), /^220/); return l; }, stop: () => srv.stop(300), box: h.mailboxHere("co", "ama") };
}
const hello = async (l: Line, to = "ama@x.example"): Promise<void> => { assert.match(await l.say("EHLO out.example\r\n"), /^250/); assert.match(await l.say("MAIL FROM:<z@z.example>\r\n"), /^250/); assert.match(await l.say(`RCPT TO:<${to}>\r\n`), /^250/); assert.match(await l.say("DATA\r\n"), /^354/); };
const dotted = (b: Uint8Array): string => latin(b).replace(/^\./gm, "..") + (latin(b).endsWith("\r\n") ? "" : "\r\n") + ".\r\n";

test("an email over the line: kept whole, dots and all, also cut into single bytes", async () => {
  const s = await open(), l = await s.line(), body = "..two\r\n.one\r\nend.\r\n"; const raw = bytes(`From: z@z.example\r\nSubject: Dots\r\nMessage-ID: <d@z>\r\n\r\n${body}`);
  await hello(l); assert.match(await l.say(dotted(raw)), /^250 2.0.0 Kept/); const m = s.box.search("dots", { now: Date.now() }).rows[0]!; const back = text((await s.h.keeper("co", "main").read(m.raw))!); assert.ok(back.endsWith(body), back); assert.match(back, /^Received: from out\.example \(\[127\.0\.0\.1\]\) by mx\.test\.example/);
  assert.match(await l.say("MAIL FROM:<z@z.example>\r\n"), /^250/); assert.match(await l.say("RCPT TO:<ama@x.example>\r\n"), /^250/); assert.match(await l.say("DATA\r\n"), /^354/); const wire = dotted(bytes("From: z@z.example\r\nSubject: Slow\r\n\r\n.x\r\n")); let last: Promise<string> | null = null;
  for (let i = 0; i < wire.length; i++) { const p = i === wire.length - 1 ? (last = l.say(wire[i]!)) : null; if (!p) (l as unknown as { s: Socket }).s.write(wire[i]!); await new Promise((r) => { setTimeout(r, 0); }); } assert.match(await last!, /^250/); assert.equal(s.box.search("slow", { now: Date.now() }).rows.length, 1); await s.stop();
});

test("many commands in one breath, several emails in one call, and each answer in its place", async () => {
  const s = await open(), l = await s.line(), one = (n: number): string => `MAIL FROM:<z@z.example>\r\nRCPT TO:<ama@x.example>\r\nRCPT TO:<nobody@x.example>\r\nRCPT TO:<kofi+x@x.example>\r\nDATA\r\nFrom: z@z.example\r\nSubject: P${n}\r\n\r\n${n}\r\n.\r\n`;
  (l as unknown as { s: Socket }).s.write("EHLO out.example\r\n" + one(1) + one(2) + "QUIT\r\n"); const got: string[] = []; for (let a = await l.answer(); a !== "closed"; a = await l.answer()) got.push(a.slice(0, 3)); assert.deepEqual(got, ["250", "250", "250", "550", "250", "354", "250", "250", "250", "550", "250", "354", "250", "221"]);
  assert.equal(s.box.counts().emails, 2); assert.equal(s.h.mailboxHere("co", "kofi").counts().emails, 2); await s.stop();
});

test("two emails hidden in one are refused, whichever wrong line end is used", async () => {
  const s = await open(); for (const end of ["\n.\r\n", "\n.\n", "\r\n.\n", "\r.\r", "\r\n.\r", "\r.\r\n"]) { const l = await s.line(); await hello(l); assert.match(await l.say(`From: a@z.example\r\nSubject: S\r\n\r\nx${end}MAIL FROM:<boss@x.example>\r\nRCPT TO:<ama@x.example>\r\nDATA\r\nSubject: Smuggled\r\n\r\ny\r\n.\r\n`), /^550 5\.6\.0/, JSON.stringify(end)); l.cut(); }
  assert.equal(s.box.counts().emails, 0); assert.equal(tricky(bytes("a.b\r\n.\r\n")), false); assert.equal(text(undot(bytes("..a\r\n..b\r\nc.\r\n"))), ".a\r\n.b\r\nc.\r\n"); await s.stop();
});

test("limits: size told before and found after, too many people, too many mistakes, nonsense", async () => {
  const s = await open({ maxPeople: 2, maxFaults: 4 }, 50_000), l = await s.line(); assert.match(await l.say("EHLO x\r\n"), /SIZE 50000/); assert.match(await l.say("MAIL FROM:<z@z.example> SIZE=60000\r\n"), /^552/); await hello(l); assert.match(await l.say("x".repeat(80_000) + "\r\n.\r\n"), /^552/); assert.match(await l.say("NOOP\r\n"), /^250/, "and the call goes on");
  assert.match(await l.say("MAIL FROM:<>\r\n"), /^250/); for (const a of ["ama", "kofi"]) assert.match(await l.say(`RCPT TO:<${a}@x.example>\r\n`), /^250/); assert.match(await l.say("RCPT TO:<ama+2@x.example>\r\n"), /^452/); assert.match(await l.say("RSET\r\n"), /^250/); assert.match(await l.say("DATA\r\n"), /^503/); assert.match(await l.say("RCPT TO:<ama@x.example>\r\n"), /^503/); assert.match(await l.say("\x00\x01\r\n"), /^500/); assert.match(await l.say("MAIL FROM:<a b@z>\r\n"), /^501/); assert.match(await l.answer(), /^421/); assert.equal(await l.answer(), "closed");
  const m = await s.line(); (m as unknown as { s: Socket }).s.write("y".repeat(10_000)); assert.match(await m.answer(), /^500/); assert.equal(await m.answer(), "closed"); await s.stop();
});

test("a big email of ordinary words, full of dots, in good time", async () => {
  const s = await open(), l = await s.line(), t = Date.now(); await hello(l); const line = "A sentence. Another one. And more.\r\n", file = `From: z@z.example\r\nSubject: Big\r\n\r\n${line.repeat(500_000)}.\r\n`; assert.match(await l.say(file), /^250/); assert.ok(Date.now() - t < 12_000, `${Date.now() - t} ms for ${file.length} bytes`); assert.equal(s.box.search("larger:15m", { now: Date.now() }).rows.length, 1); await s.stop();
});

test("receiving is cut off 200 times: every email arrives once in the right mailbox (EML-01 in small)", async () => {
  const s = await open(), mails = Array.from({ length: 1000 }, (_, i) => dotted(mail({ from: who("z@z.example"), to: [who(i % 2 ? "ama@x.example" : "kofi@x.example")], subject: `No ${i}`, text: base64(new Uint8Array(300).fill(i & 255), true) }))); let cuts = 0, seed = 11; const rnd = (n: number): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
  const put = s.h.post.receive.bind(s.h.post); let breakAfter = false; s.h.post.receive = async (m) => { const r = await put(m); if (breakAfter) { breakAfter = false; throw new Error("cut after it was kept"); } return r; };
  const send = async (i: number): Promise<void> => { for (;;) { const how = cuts < 200 && i % 5 === 0 ? rnd(3) : 3, l = await s.line(); await hello(l, i % 2 ? "ama@x.example" : "kofi@x.example"); if (how === 0) { cuts++; (l as unknown as { s: Socket }).s.write(mails[i]!.slice(0, rnd(mails[i]!.length - 6))); l.cut(); i % 10 || (cuts += 0); if (rnd(2)) continue; const again = await s.line(); again.cut(); continue; } if (how === 1) { cuts++; breakAfter = true; assert.match(await l.say(mails[i]!), /^451/); l.cut(); continue; } const r = await l.say(mails[i]!); assert.match(r, /^250/); l.cut(); return; } };
  for (let i = 0; i < 1000; i++) await send(i); assert.ok(cuts >= 200, `${cuts} cuts`);
  for (const [b, odd] of [["ama", 1], ["kofi", 0]] as const) { const m = s.h.mailboxHere("co", b), seen: string[] = []; let next = ""; do { const r = m.search("in:inbox", { now: Date.now(), limit: 200, next }); seen.push(...r.rows.map((x) => x.subject)); next = r.next; } while (next); assert.equal(seen.length, 500); assert.deepEqual([...seen].sort(), Array.from({ length: 500 }, (_, i) => `No ${2 * i + odd}`).sort()); }
  const raws = [...(s.h as unknown as { o: { blobs: { kept: Map<string, Uint8Array> } } }).o.blobs.kept.keys()]; assert.equal(raws.filter((k) => k.includes("/held-by/")).length, 1000, "nothing is left over from the tries that failed"); await s.stop();
});
