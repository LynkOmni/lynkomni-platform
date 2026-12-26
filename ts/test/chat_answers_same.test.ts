/** The device's chat assistant (ts/src/chatassist.ts) gives the same answers as the cloud's (core/chat_answers.py), step by step, over long random stories. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveChatAssist } from "../src/chatassist.js";
import { LiveInbox } from "../src/inboxlive.js";

type Step = [string, any[], number, any];
const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/chat-answers.v1.json", import.meta.url), "utf8")) as { calendar: any; stories: Step[][] };
const OPS: Record<string, (b: LiveInbox, x: LiveChatAssist, a: any[], at: number) => unknown> = {
  agent: (b, _x, [id, name, role]) => { b.addAgent({ id, name, role }); return { ok: true }; },
  open: (b, _x, [ch, lang, calendar], at) => b.open(ch, "cust", "org", lang, "", at, { calendar }),
  asks: (b, _x, [c, t], at) => { const r = b.fromCustomer(c, t, at) as any; return r.ok ? { ok: true, conv: r.conv } : r; },
  write: (b, _x, [c], at) => ({ ok: b.write(c, "ama", "public", "I can help", at, true).ok }),
  save: (_b, x, [title, texts, who], at) => x.saveCard({ title, texts }, who, at), remove: (_b, x, [id, who], at) => x.removeCard(id, who, at),
  words: (_b, x, [l, w, who], at) => x.setWords(l, w, who, at), tests: (_b, x, [t, who], at) => x.setTests(t, who, at),
  test: (_b, x, [who], at) => { const r = x.test(who, at); if (!r.result) return r; const { print: _p, ...result } = r.result; return { ok: true, result }; },
  approve: (_b, x, [who], at) => x.approve(who, at), on: (_b, x, [on, who], at) => x.switchOn(on, who, at), handle: (_b, x, [c], at) => x.handle(c, at), pick: (_b, x, [c, k], at) => x.pick(c, k, at),
  helped: (_b, x, [c, yes], at) => x.helped(c, yes, at), ask_person: (_b, x, [c], at) => x.askPerson(c, at), tick: (_b, x, _a, at) => x.tick(at),
  end: (b, x) => ({ report: x.report(), tracks: [...x.tracks.values()], said: b.convs.flatMap((c) => b.of(c.id).map((m) => [m.conv, m.author, m.text])) }),
};
V.stories.forEach((s, n) => test(`chat assistant story ${n + 1}: ${s.length} steps, the same on the device and in the cloud`, () => {
  const b = new LiveInbox(), x = new LiveChatAssist(b); b.calendars.push(V.calendar);
  s.forEach(([op, a, at, want], i) => assert.deepEqual(JSON.parse(JSON.stringify(OPS[op]!(b, x, a, at))), want, `step ${i} ${op} ${JSON.stringify(a)}`));
}));
