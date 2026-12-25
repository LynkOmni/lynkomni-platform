/** LynkChat's CHAT rules agree with the cloud's (core/chat_world.py): contract/vectors/chat-world.v1.json. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ChatUse } from "../src/chatlook.js";
import { Agreements, zoneDayEnd } from "../src/chatdeal.js";
import type { DeTerms } from "../src/chatdeal.js";
import { Senders, fairHour, scam, takeBack } from "../src/chattrust.js";
import type { TrFacts, TrMessage, TrMsg } from "../src/chattrust.js";
import { LiveInbox } from "../src/inboxlive.js";
import { OfflineDesk } from "../src/chatreach.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/chat-world.v1.json", import.meta.url).pathname, "utf8")) as Record<string, never[]>;
interface Case<I, O> { in: I; out: O }

test("the owner is told at the same conversations", () => { for (const c of V["use"] as unknown as { limit: number; tells: [number, string][] }[]) { const U = new ChatUse("free"); U.limit = () => c.limit; const got: [number, string][] = []; for (let n = 1; n < c.limit + 3; n++) { const t = U.conversation().tell; if (t) got.push([n, t]); } assert.deepEqual(got, c.tells); } });
test("days end and fair hours fall at the same minute in every place", () => {
  for (const c of V["day_end"] as unknown as Case<[string, string], number>[]) assert.equal(zoneDayEnd(...c.in), c.out, c.in.join(" ")); for (const c of V["fair_hour"] as unknown as Case<[number, string], number>[]) assert.equal(fairHour(...c.in), c.out, c.in.join(" "));
});
test("the scam shield gives the same reasons and points", () => { for (const c of V["scam"] as unknown as Case<[TrMessage, TrFacts], unknown>[]) assert.deepEqual(scam(...c.in), c.out, c.in[0].text); });
test("agreements move the same way, step by step", () => {
  for (const c of V["deals"] as unknown as { terms: DeTerms; day: string; why: string; steps: ["counter" | "yes" | "refuse", string, DeTerms | number | null, number, string][]; end: { state: string; versions: number; agreed_at: number | null } | null }[]) {
    const A = new Agreements(), p = A.propose("ana", "ben", c.terms, { day: c.day, zone: "Africa/Kigali" }, 30_000_000); assert.equal(p.why ?? "", c.why); if (!p.ok) continue;
    for (const [k, who, x, at, want] of c.steps) { const r = k === "counter" ? A.counter(p.id!, who, x as DeTerms, at) : k === "yes" ? A.sayYes(p.id!, who, x as number, at) : A.refuse(p.id!, who, at); assert.equal(r.why ?? "", want, `${k} ${who} ${at}`); }
    const a = A.all.get(p.id!)!; assert.deepEqual({ state: a.state, versions: a.versions.length, agreed_at: a.agreedAt }, c.end);
  }
});
test("answers written offline go, wait and settle the same questions", () => {
  for (const s of V["offline"] as unknown as (["customer", string] | ["answer", string, string, string, string[]])[][]) {
    const I = new LiveInbox(), conv = I.open("chat", "c", "shop", "en", "", 1).id!, ids = new Map<string, string>(); I.addAgent({ id: "ana", name: "Ana" }); let at = 1;
    for (const x of s) {
      at++; if (x[0] === "customer") { I.fromCustomer(conv, "Hi (sample)", at, undefined, x[1]); continue; }
      const D = new OfflineDesk(), open = I.unanswered(conv).map((m) => m.ref); D.write({ ref: x[1], conv, person: "ana", text: "Yes (sample)", at, seen: ids.get(x[2]) ?? x[2] }); OfflineDesk.settle(I, [D], at); assert.equal(D.held[0]?.why ?? "", x[3]);
      const left = I.unanswered(conv).map((m) => m.ref); assert.deepEqual(open.filter((r) => !left.includes(r)), x[4]); if (!x[3]) ids.set(x[1], I.of(conv).at(-1)!.id);
    }
  }
});
test("taking back, linked senders and the day's limit agree", () => {
  for (const c of V["take_back"] as unknown as Case<[TrMsg["kind"], number, string, boolean], string>[]) assert.equal(takeBack({ id: "m", by: "ana", kind: c.in[0], text: "x", at: 1000, removed: c.in[3] }, c.in[2], 1000 + c.in[1]).why ?? "", c.out);
  for (const c of V["linked"] as unknown as { marks: Record<string, string[]>; out: string[] }[]) { const S = new Senders(); for (const [k, m] of Object.entries(c.marks)) S.add(k, m, 0); assert.deepEqual(S.linked("s0"), c.out); }
  const S = new Senders(); S.add("a", [], 0); for (const c of V["daily"] as unknown as { days: number; out: number | null }[]) assert.equal(S.daily("a", c.days * 1440), c.out);
});
