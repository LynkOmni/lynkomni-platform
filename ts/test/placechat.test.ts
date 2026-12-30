import test from "node:test";
import assert from "node:assert/strict";
import { CounterChats, PlaceChat, PL_RING_S } from "../src/placechat.js";
import type { PlEmit } from "../src/placechat.js";
import { CHAT } from "../src/chat.generated.js";
import type { ChatRegister } from "../src/chat.js";
import { SOUNDS } from "../src/sounds.generated.js";

const reg = CHAT as unknown as ChatRegister, t = (k: string): string => (k === "ch_code_words" ? "pin, code, password" : k);
function set(online = true): { log: [string, Record<string, unknown>, string][]; w: { now: number; online: boolean }; pl: PlaceChat; cc: CounterChats } {
  const log: [string, Record<string, unknown>, string][] = [], w = { now: 1_000_000, online }; let n = 0;
  const p = { now: () => w.now, id: () => `id${++n}`, online: () => w.online, reg, emit: ((a, b, c) => { log.push([a, b, c]); }) as PlEmit };
  return { log, w, pl: new PlaceChat({ ...p, phone: () => "https://shop.lynkomni.com/sample.shop/chat#CODE" }), cc: new CounterChats(p) };
}
const day = { tones: true, vibration: true, ring: true, volume: "medium" as const };

test("the person writes without an account; the words never go into a signal", () => {
  const { log, pl } = set(); pl.input("chat", "Do you have size 42?"); assert.ok(pl.send(t));
  assert.deepEqual(log.map((x) => x[0]), ["ConversationOpened", "MessagePosted"]); assert.ok(!JSON.stringify(log).includes("size 42")); assert.equal(pl.msgs[0]!.state, "sent");
  assert.ok(log.every((x) => x[2] === "device"));
});
test("a card number is held back, then goes only masked", () => {
  const { pl } = set(); pl.input("chat", "my card 4111 1111 1111 1111"); assert.ok(!pl.send(t)); assert.equal(pl.msgs.length, 0); assert.ok(pl.warn.length);
  assert.ok(pl.send(t, true)); assert.ok(!pl.msgs[0]!.text.includes("4111 1111 1111 1111"));
});
test("without internet a message waits and leaves when it is back", () => {
  const { w, pl } = set(false); pl.input("chat", "Hello"); pl.send(t); assert.equal(pl.msgs[0]!.state, "queued"); assert.ok(!pl.tick()); w.online = true; assert.ok(pl.tick()); assert.equal(pl.msgs[0]!.state, "sent");
});
test("after the visit nothing stays, and a late answer never shows to the next person", () => {
  const { pl } = set(); pl.input("chat", "Hello"); pl.send(t); const id = pl.id; pl.act("pl:phone", t); assert.match(pl.address, /#CODE$/); pl.clear();
  assert.deepEqual([pl.id, pl.msgs.length, pl.draft, pl.address], ["", 0, "", ""]); assert.ok(!pl.answer(id, "Coming", undefined)); assert.equal(pl.msgs.length, 0);
});
test("a state never goes back", () => { const { pl } = set(); pl.input("chat", "Hi"); pl.send(t); const m = pl.msgs[0]!; pl.told(m.id, "confirmed"); pl.told(m.id, "accepted"); assert.equal(m.state, "confirmed"); });
test("the counter rings at once and again until somebody opens the chat", () => {
  const { w, cc } = set(); assert.equal(cc.ring(SOUNDS, day), null); cc.arrive("c1", "LynkKiosk", "m1", "Hello");
  assert.equal(cc.ring(SOUNDS, day)?.tone, "chat_counter"); assert.equal(cc.ring(SOUNDS, day), null); w.now += PL_RING_S * 1000; assert.equal(cc.ring(SOUNDS, day)?.tone, "chat_counter");
  cc.act("cc:open:c1", t); w.now += PL_RING_S * 1000; assert.equal(cc.ring(SOUNDS, day), null);
});
test("never on a protected screen; the ring comes right after it", () => {
  const { cc } = set(); cc.arrive("c1", "LynkKiosk", "m1", "Hello"); assert.equal(cc.ring(SOUNDS, { ...day, screen: "payment" }), null); assert.equal(cc.ring(SOUNDS, day)?.tone, "chat_counter");
});
test("switched off by the manager it is silent, and the line still shows", () => {
  const { cc } = set(); cc.arrive("c1", "LynkKiosk", "m1", "Hello"); assert.deepEqual(cc.ring(SOUNDS, { ...day, ring: false }), { tone: null, vibrate: null }); assert.match(cc.lineHtml({ t, icon: () => "" }, "tab:chats"), /pl_new/);
});
test("the same message twice is one, opening marks it seen, and a person who left gets no answer", () => {
  const { log, cc } = set(); cc.arrive("c1", "LynkKiosk", "m1", "Hello"); cc.arrive("c1", "LynkKiosk", "m1", "Hello"); assert.equal(cc.threads[0]!.msgs.length, 1);
  cc.act("cc:open:c1", t); assert.deepEqual(log.filter((x) => x[0] === "MessageStateChanged").map((x) => x[1]["state"]), ["accepted", "confirmed"]); cc.act("cc:say:2", t); assert.equal(cc.threads[0]!.msgs[1]!.text, "pl_r2");
  cc.leave("c1"); assert.ok(!cc.send(t, "Hello?")); assert.equal(cc.waiting.length, 0);
});
test("a file goes from the person's phone to the counter; the screen shows only how many came, and nothing after the visit", () => {
  const { w } = set(); let n = 0; const p = { now: () => w.now, id: () => `f${++n}`, online: () => w.online, reg, emit: (() => undefined) as PlEmit, phone: () => null, files: () => "https://account.lynkomni.com/documents#CODE" };
  const pl = new PlaceChat(p); assert.ok(pl.act("pl:file", t)); const id = pl.id; assert.match(pl.sendTo, /#CODE$/); assert.ok(pl.fileCame(id)); assert.equal(pl.got, 1);
  pl.clear(); assert.deepEqual([pl.sendTo, pl.got], ["", 0]); assert.ok(!pl.fileCame(id)); w.online = false; pl.act("pl:file", t); assert.equal(pl.sendTo, "");
});
test("the counter opens and prints a file only once its check says it is safe", () => {
  const { w } = set(), did: string[] = []; const cc = new CounterChats({ now: () => w.now, id: () => "x", online: () => true, reg, emit: (() => undefined) as PlEmit, print: (f) => { did.push(`print ${f}`); }, view: (f) => { did.push(`view ${f}`); } });
  cc.file("c1", "LynkKiosk", { id: "a", type: "pdf", kb: 10, check: "looking" }); cc.file("c1", "LynkKiosk", { id: "b", type: "docm", kb: 9, check: "held" }); assert.equal(cc.waiting.length, 1);
  cc.act("cc:open:c1", t); cc.act("cc:print:a", t); cc.act("cc:print:b", t); cc.act("cc:view:b", t); assert.deepEqual(did, []);
  cc.file("c1", "LynkKiosk", { id: "a", type: "pdf", kb: 10, check: "safe" }); cc.file("c1", "LynkKiosk", { id: "b", type: "docm", kb: 9, check: "looking" }); assert.equal(cc.threads[0]!.files.length, 2);
  cc.act("cc:print:a", t); cc.act("cc:print:b", t); assert.deepEqual(did, ["print a"]);
});
