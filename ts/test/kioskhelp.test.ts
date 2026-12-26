import test from "node:test";
import assert from "node:assert/strict";
import { CHAT } from "../src/chat.generated.js";
import { chatMirrorHtml } from "../src/chatmirror.js";
import type { ChatLook, ChatMsg } from "../src/chatview.js";
import { KH, KioskHelp, khFind, type KhJob } from "../src/kioskhelp.js";

const JOBS: KhJob[] = [{ go: "go:door", title: "Check in or out", sub: "Attendance" }, { go: "go:tickets", title: "Take a ticket", sub: "Queue" }, { go: "go:provider", title: "Pay a provider", sub: "Everyday payments" }];
const look: ChatLook = { t: (k, v) => (v && Object.keys(v).length ? `${k}(${Object.values(v).join(",")})` : k), icon: () => "", chip: () => "", clock: () => "10:00", reducedMotion: false };
function kiosk() {
  const o = { now: 1000, online: true, asked: [] as string[][], said: [] as string[], left: 0 };
  const h = new KioskHelp({ reg: CHAT, look: () => look, jobs: () => JOBS, online: () => o.online, now: () => o.now, door: { ask: (s) => { o.asked.push([...s]); }, say: (s) => { o.said.push(s); }, leave: () => { o.left += 1; } } });
  h.start(); return { h, o };
}
const say = (h: KioskHelp, text: string): void => { h.draft = text; h.send(); };
const lines = (h: KioskHelp): string[] => h.msgs.filter((m) => m.line).map((m) => m.line!.kind);

test("LynkAssist answers first and is said to be an assistant, with the kiosk's own jobs to choose from", () => {
  const { h } = kiosk(), html = h.html();
  assert.match(html, /data-who="assistant"/); assert.match(html, /ch_id_not_person/); assert.match(html, /ch_talk_person/);
  assert.deepEqual(h.msgs[0]!.choices!.map((c) => c.id), ["go:door", "go:tickets", "go:provider"]);
});
test("a question finds the job by its words, offline too, and an unknown one never gets a made-up answer", () => {
  assert.equal(khFind(JOBS, "I want a TICKET please")?.go, "go:tickets"); assert.equal(khFind(JOBS, "xyz"), null); assert.equal(khFind(JOBS, ""), null);
  assert.equal(khFind([{ go: "a", title: "签到或签退", sub: "考勤" }, { go: "b", title: "缴费", sub: "日常付款" }], "我想缴费")?.go, "b");                    // writing without spaces
  const { h, o } = kiosk(); o.online = false; say(h, "where can I pay?");
  const a = h.msgs.at(-1)!; assert.equal(a.author, "assistant"); assert.deepEqual(a.choices!.map((c) => c.id), ["go:provider"]);
  assert.equal(h.act(`choice:${a.id}:go:provider`), "go:provider"); assert.equal(h.msgs.length, 0);
  h.start(); say(h, "xyz"); assert.equal(h.msgs.at(-1)!.text, "kh_none"); assert.equal(h.act("choice:k1:go:elsewhere"), "");
});
test("a person: the search, who joined, who it was passed to and who left are all said, and what was asked goes with it", () => {
  const { h, o } = kiosk(); say(h, "xyz"); h.act("person"); assert.deepEqual(o.asked, [["xyz"]]);
  assert.match(h.html(), /ring-turning/); h.heard({ said: "nobody yet" }); assert.notEqual(h.msgs.at(-1)!.text, "nobody yet");      // nobody speaks before they joined
  h.heard({ finding: "next" }); assert.match(h.html(), /ch_find_next/);
  h.heard({ joined: "Ama" }); assert.match(h.html(), /ch_id_live\(Ama\)/); h.heard({ said: "Hello" }); assert.equal(h.msgs.at(-1)!.from!.name, "Ama");
  h.heard({ passed: { from: "Ama", to: "Daniel", team: "Payments" } }); assert.match(h.html(), /ch_id_live\(Daniel\)/);
  h.act("person"); assert.equal(o.asked.length, 1);                                                                               // asking again changes nothing while somebody is there
  h.heard({ left: true }); assert.deepEqual(lines(h), ["joined", "passed", "left"]); assert.equal(h.who, "assistant");
});
test("a supervisor joins as a supervisor", () => { const { h } = kiosk(); h.person(); h.heard({ joined: "Grace", supervisor: true }); assert.deepEqual(lines(h), ["supervisor_joined"]); assert.match(h.html(), /ch_id_live_supervisor/); });
test("a card number is hidden before it goes, and only after the person says so", () => {
  const { h, o } = kiosk(); h.person(); h.heard({ joined: "Ama" }); say(h, "my card 4242 4242 4242 4242"); assert.equal(o.said.length, 0); assert.match(h.html(), /ch_warn_never_ask/);
  h.act("edit"); assert.equal(h.warning.length, 0); h.send(); h.act("sendmasked"); assert.equal(o.said.length, 1); assert.doesNotMatch(o.said[0]!, /4242 4242 4242/); assert.doesNotMatch(JSON.stringify(h.msgs), /4242 4242 4242/);
});
test("without internet nobody is promised, and words to a person wait in the box", () => {
  const { h, o } = kiosk(); o.online = false; h.act("person"); assert.equal(o.asked.length, 0); assert.equal(h.msgs.at(-1)!.text, "kh_offline");
  o.online = true; h.person(); h.heard({ joined: "Ama" }); o.online = false; say(h, "still me"); assert.equal(h.draft, "still me"); assert.equal(o.said.length, 0); assert.match(h.html(), /ring-broken/);
});
test("closed: the time is shown and LynkAssist answers again", () => {
  const { h, o } = kiosk(); h.person(); h.heard({ closed: "Monday 07:00" }); assert.match(h.html(), /ch_find_closed\(Monday 07:00\)/); say(h, "ticket"); assert.equal(h.who, "assistant"); assert.equal(o.said.length, 0); assert.equal(h.msgs.at(-1)!.text, "kh_found(Take a ticket)");
});
test("nothing stays for the next person: ending, leaving and a quiet minute all clear it, and late news is dropped", () => {
  const { h, o } = kiosk(); say(h, "xyz"); h.person(); h.heard({ joined: "Ama" }); assert.equal(h.act("end"), "home"); assert.equal(o.left, 1); assert.equal(h.msgs.length, 0); assert.equal(h.draft, "");
  h.heard({ said: "are you there?" }); assert.equal(h.msgs.length, 0); assert.equal(h.tick(), false);
  h.start(); o.now += KH.still_s; assert.equal(h.tick(), false); assert.match(h.html(), /kh_still/); h.act("here"); assert.doesNotMatch(h.html(), /kh_still/);
  h.draft = "half"; o.now += KH.clear_s; assert.equal(h.tick(), true); assert.equal(h.draft + h.msgs.length, "0");
});
test("the customer's screen shows who helps, the newest line and answer, and never what was typed", () => {
  const m = (x: Partial<ChatMsg> & Pick<ChatMsg, "id" | "author" | "text">): ChatMsg => ({ out: false, at: 1, state: "accepted", ...x });
  const html = chatMirrorHtml(CHAT, look, { who: "support", state: "online", name: "Ama" }, [m({ id: "1", author: "assistant", text: "first", choices: [{ id: "a", label: "press me" }] }), m({ id: "2", author: "customer", text: "my secret", out: true }),
    m({ id: "3", author: "system", text: "", line: { kind: "joined", values: { name: "Ama" } } }), m({ id: "4", author: "support", text: "newest", from: { name: "Ama" } }), m({ id: "5", author: "assistant", text: "for the team", agentOnly: true })]);
  assert.match(html, /newest/); assert.match(html, /data-line="joined"/); for (const x of ["my secret", "first", "for the team", "press me", "<button", "<input"]) assert.ok(!html.includes(x), x);
});
