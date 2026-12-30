/** The small parts that keep one server open in a flood: turns, the page, passwords worked out beside everything else, and the lines of the mail door. */
import { test } from "node:test"; import assert from "node:assert/strict"; import { Pages, Turns } from "../hosts/node/turns.js"; import { Slow } from "../hosts/node/slow.js"; import { SmtpServer } from "../hosts/node/smtp.js"; import { keepPassword, nobodys, passwordFits } from "../src/argon2.js"; import { mail, text, who } from "./help.js";
const nap = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });

test("Turns: whoever asks once waits one round, however often the others ask; and those who can't be served hear it at once", async () => {
  const t = new Turns(1, 3, 5), order: string[] = [], go = (who: string): Promise<void> => t.enter(who).then((ok) => { order.push(ok ? who : `${who} no`); }); assert.equal(await t.enter("first"), true);
  const all = [go("crowd"), go("crowd"), go("crowd"), go("crowd"), go("ama")]; await nap(5); assert.deepEqual(order, ["crowd no"], "three wait for one place, the fourth is told"); for (let i = 0; i < 4; i++) { t.leave(); await nap(1); }
  await Promise.all(all); assert.deepEqual(order.slice(1), ["crowd", "ama", "crowd", "crowd"]); t.leave(); assert.equal(await t.enter("late"), true, "and nobody is left waiting"); t.leave();
  const f = new Turns(1, 9, 3), said: string[] = []; await f.enter("x"); const wait = [1, 2, 3].map((i) => f.enter("crowd").then((ok) => { said.push(`${i} ${ok}`); })); const ama = f.enter("ama").then((ok) => { said.push(`ama ${ok}`); }); await nap(5); assert.deepEqual(said, ["3 false"], "when it is full, the longest line gives one up"); for (let i = 0; i < 3; i++) { f.leave(); await nap(1); } await Promise.all([...wait, ama]); assert.deepEqual(said, ["3 false", "1 true", "ama true", "2 true"]);
});

test("The page: pressed once for each version, everybody gets their first at once, and a crowd can't fill the line", async () => {
  const p = new Pages(2, 3, 6), now = 60_000_000; let made = 0; const page = async (): Promise<Uint8Array> => { made++; return new TextEncoder().encode("a page ".repeat(5000)); }, br = await p.get("v1", "br", page); await Promise.all([p.get("v1", "br", page), p.get("v1", "br", page)]); assert.equal(made, 1); assert.ok(br!.length < 500); assert.equal((await p.get("v2", "", page))!.length, 35_000); assert.equal(made, 2);
  await assert.rejects(() => p.get("v3", "br", async () => { throw new Error("gone"); })); assert.equal((await p.get("v3", "", page))!.length, 35_000); assert.equal(await p.get("v4", "br", async () => null), null); assert.ok(await p.get("v4", "br", page), "what failed is tried again");
  assert.deepEqual(Array.from({ length: 5 }, () => p.may("crowd", now)), [true, true, true, false, false]); assert.equal(p.may("ama", now), true); assert.equal(p.may("kofi", now), true); assert.equal(p.may("esi", now), true); assert.equal(p.may("yaw", now), false, "six in one second is all the line carries"); assert.equal(p.may("yaw", now + 1000), true); assert.equal(p.may("crowd", now + 60_000), true);
});

test("Passwords are worked out beside everything else: whoever is known or did a sum comes first, and nothing waits meanwhile", async () => {
  const s = new Slow(1, 3), kept = await s.keep("four calm words here"); try {
    assert.equal(passwordFits("four calm words here", kept), true); assert.equal(await s.fits("four calm words here", kept), true); assert.equal(await s.fits("another", kept), false); assert.equal(await s.fits("another", "not a kept one"), false); assert.equal(s.busy, 0);
    const order: string[] = [], a = [1, 2, 3].map((i) => s.fits("guess", kept, false).then((ok) => { order.push(`guess ${i} ${ok}`); })); assert.ok(s.busy >= 1); const b = s.fits("four calm words here", kept, true).then((ok) => { order.push(`ama ${ok}`); }); let steps = 0; const t = setInterval(() => { steps++; }, 5); await Promise.all([...a, b]); clearInterval(t as unknown as number); assert.deepEqual(order, ["guess 1 false", "ama true", "guess 2 false", "guess 3 false"]); assert.ok(steps > 10, `the server went on meanwhile, ${steps} steps`);
    const l = [1, 2, 3, 4].map(() => s.fits("guess", kept, false)); await assert.rejects(() => s.fits("guess", kept, false), { code: "slow_down" }); await Promise.all(l);
  } finally { await s.stop(); }
  assert.equal(nobodys().length, keepPassword("x").length); assert.equal(passwordFits("", nobodys()), false);
});

test("The mail door: whoever only holds a line gives it back when others need it, and a server that brought good mail comes in first", async () => {
  interface Sock { on(n: string, f: (x: Uint8Array) => void): void; write(b: string): void; destroy(): void } const net = await import("node:net" as string) as { connect(o: { port: number; host: string; localAddress: string }): Sock };
  let n = 0; const s = new SmtpServer({ name: "mx.bank.example", maxCalls: 3, post: { knows: async (a: string) => a === "ama@bank.example", receive: async () => ({ ok: true, family: `f${++n}` }) } as never }), port = await s.listen(), call = (from: string): { s: Sock; heard: () => string; over: () => boolean } => { const c = net.connect({ port, host: "127.0.0.1", localAddress: from }); let t = "", over = false; c.on("data", (b) => { t += text(b); }); c.on("close", () => { over = true; }); c.on("error", () => undefined); return { s: c, heard: () => t, over: () => over }; };
  try {
    const good = call("127.0.1.1"), raw = text(mail({ from: who("a@out.example"), to: [who("ama@bank.example")], subject: "Hello", mid: "1@out.example" })); await nap(50); for (const x of ["EHLO out.example\r\n", "MAIL FROM:<a@out.example>\r\n", "RCPT TO:<ama@bank.example>\r\n", "DATA\r\n", `${raw}\r\n.\r\n`]) { good.s.write(x); await nap(40); } assert.match(good.heard(), /250 2\.0\.0 Kept as f1/); good.s.destroy(); await nap(30);
    const held = ["127.0.2.1", "127.0.2.2", "127.0.2.3"].map(call); await nap(60); for (const h of held) assert.match(h.heard(), /^220 /); const stranger = call("127.0.3.1"); await nap(60); assert.match(stranger.heard(), /^421 /, "nobody had their three seconds yet"); const friend = call("127.0.1.1"); await nap(60); assert.match(friend.heard(), /^220 /); assert.equal(held[0]!.over(), true, "the one who held it longest"); assert.equal(held[1]!.over(), false);
    await nap(3000); const later = call("127.0.3.1"); await nap(60); assert.match(later.heard(), /^220 /); assert.equal(held[1]!.over(), true); assert.equal(friend.over(), false); for (const x of [...held, stranger, friend, later]) x.s.destroy();
  } finally { await s.stop(); }
});
test("The mail door: a line that was given up is really gone, also when the other side never hangs up", async () => {
  interface Sock { on(n: string, f: (x: Uint8Array) => void): void; write(b: string): void; destroy(): void } const net = await import("node:net" as string) as { connect(o: { port: number; host: string; localAddress: string; allowHalfOpen: boolean }): Sock };
  const s = new SmtpServer({ name: "mx.bank.example", maxCalls: 1, post: { knows: async () => false } as never }), port = await s.listen(), call = (from: string): { s: Sock; over: () => boolean } => { const c = net.connect({ port, host: "127.0.0.1", localAddress: from, allowHalfOpen: true }); let over = false; c.on("data", () => undefined); c.on("close", () => { over = true; }); c.on("error", () => undefined); return { s: c, over: () => over }; };
  try { const first = call("127.0.2.1"); await nap(50); const refused = call("127.0.2.2"); await nap(50); first.s.write("QUIT\r\n"); await nap(2200); for (const x of [first, refused]) { x.s.write("NOOP\r\n"); await nap(20); x.s.write("NOOP\r\n"); } await nap(60); assert.equal(refused.over(), true, "the one who was refused"); assert.equal(first.over(), true, "the one who said goodbye"); } finally { await s.stop(); }
});
