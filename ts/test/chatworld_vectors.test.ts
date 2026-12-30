/** LynkChat's CHAT rules agree with the cloud's (core/chat_world.py): contract/vectors/chat-world.v1.json. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ChatUse, checkLook, nearestLook } from "../src/chatlook.js";
import { LiveShared } from "../src/chatgroup.js";
import { Branches, ChatPaths, openAtClose, week } from "../src/chatteam.js";
import type { ChatPath } from "../src/chatteam.js";
import { Agreements, RefundMirror, SharedBaskets, ShopRequests, zoneDayEnd } from "../src/chatdeal.js";
import type { DeTerms } from "../src/chatdeal.js";
import { Senders, atPlace, closeBusiness, fairHour, placesDue, plannedWhy, scam, trTakeBack } from "../src/chattrust.js";
import type { TrFacts, TrMessage, TrMsg } from "../src/chattrust.js";
import { LiveInbox } from "../src/inboxlive.js";
import { OfflineDesk } from "../src/chatreach.js";
import { PhoneLines, lineOpen } from "../src/chatlines.js";
import { laBackAt, laterByDay, laIsBack, laOutcome, laPlanWhy, laTaskWhy } from "../src/chatlater.js";
import { findChats } from "../src/chatfind.js";
import { kpFits, kpProblem, kpRush } from "../src/chatknown.js";
import { cvKind, cvOwn, mnMay, mnMistake, mnNew, mnStep } from "../src/chatcover.js";
import { chatStaff, chatFigures } from "../src/chatfigures.js";
import { cvFind, cvGreets, cvGreetWhy, cvHost, cvLine, cvNotice, cvNoticeWhy, cvOurs, cvPage } from "../src/chatvisit.js";
import type { BizCalendar } from "../src/bizcal.js";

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
  for (const c of V["take_back"] as unknown as Case<[TrMsg["kind"], number, string, boolean], string>[]) assert.equal(trTakeBack({ id: "m", by: "ana", kind: c.in[0], text: "x", at: 1000, removed: c.in[3] }, c.in[2], 1000 + c.in[1]).why ?? "", c.out);
  for (const c of V["linked"] as unknown as { marks: Record<string, string[]>; out: string[] }[]) { const S = new Senders(); for (const [k, m] of Object.entries(c.marks)) S.add(k, m, 0); assert.deepEqual(S.linked("s0"), c.out); }
  const S = new Senders(); S.add("a", [], 0); for (const c of V["daily"] as unknown as { days: number; out: number | null }[]) assert.equal(S.daily("a", c.days * 1440), c.out);
});

// ---- the jobs inside a chat (core/chat_jobs.py) --------------------------------------------------------------------------------------
type Any = ReturnType<typeof JSON.parse>;
test("shared chats go the same way, step by step", () => {
  for (const c of V["shared"] as unknown as Any[]) {
    let n = 0; const S = new LiveShared("max", () => `c${++n}`), id = S.open({ about: "order", record: "Lunch (sample)", by: "p0", name: "Ana", staff: c.staff, currency: "USD" }, 30_000_000).id!, ids = (): string[] => S.chats.get(id)!.votes.map((v) => v.id); let at = 0;
    for (const [k, who, a, t, want] of c.steps as Any[]) {
      at = t; const r = k === "invite" ? S.invite(id, who, t) : k === "stop" ? S.stopLink(id, who) : k === "join" ? S.join(a[0], { id: who, name: "N", staff: a[1] }, a[2], t) : k === "leave" ? S.leave(id, who, t) : k === "write" ? S.write(id, who, a[0], t) : k === "order" ? S.order(id, who, a[0], a[1], a[2])
        : k === "agree" ? S.agree(id, who, a[0]) : k === "paid" ? S.paid(id, who, a[0], a[1]) : k === "ask" ? S.ask(id, who, "Where? (sample)", a[0], t) : k === "vote" ? S.vote(id, ids()[a[0]] ?? "", who, a[1]) : k === "vote_end" ? S.closeVote(id, ids()[a[0]] ?? "", who) : k === "bring" ? S.bring(id, a[0], who) : S.end(id, who, t); assert.equal(r.why ?? "", want, `${k} ${who} ${JSON.stringify(a)}`);
    }
    assert.deepEqual(S.summary(id), c.summary); assert.deepEqual(S.owe(id), c.owe); assert.deepEqual(c.views.map((_: unknown, i: number) => S.view(id, `p${i}`, at).length), c.views); assert.equal(S.view(id, "p0", at + 31 * 1440).length, c.late); assert.deepEqual(ids().map((v) => S.result(id, v)), c.results);
  }
});
test("one basket with two hands ends the same, piece by piece", () => {
  for (const c of V["basket"] as unknown as Any[]) {
    const left: Record<string, number> = { rice: 5, beans: 3, oil: 2 }, price: Record<string, number> = { rice: 450, beans: 200, oil: 999 }, taken = new Map<string, readonly { sku: string; quantity: number }[]>();
    const B = new SharedBaskets({ price: (s) => price[s] ?? null, free: (s) => left[s] ?? 0, take: (k, l) => { if (taken.has(k)) return true; if (l.some((x) => (left[x.sku] ?? 0) < x.quantity)) return false; for (const x of l) left[x.sku]! -= x.quantity; taken.set(k, l); return true; }, give: (k) => { for (const x of taken.get(k) ?? []) left[x.sku]! += x.quantity; taken.delete(k); } }), id = B.open();
    for (const [k, a, want, short, see] of c.steps as Any[]) { const r: { why?: string; short?: string[] } = k === "add" ? B.change(id, "customer", a[2], { sku: a[0], add: a[1] }) : k === "set" ? B.change(id, "seller", a[2], { sku: a[0], set: a[1], rev: a[3] }) : k === "agree" ? B.agree(id, a[0]) : (B.cancel(id), {}); assert.equal(r.why ?? "", want); assert.deepEqual([...(r.short ?? [])].sort(), short); assert.deepEqual(B.see(id), see); } assert.deepEqual(left, c.left);
  }
});
test("requests to several shops compare the same, and each shop sees the same little", () => {
  for (const c of V["request"] as unknown as Any[]) { const R = new ShopRequests(), q = R.ask("ana", c.items, c.shops, "USD", 30_000_000); assert.equal(q.why ?? "", c.why); if (!q.ok) continue; for (const [shop, lines, at, want] of c.steps as Any[]) assert.equal(R.offer(q.id!, shop, lines, at).why ?? "", want); assert.deepEqual(R.compare(q.id!, "ana"), c.compare); assert.equal(R.choose(q.id!, c.pick[0], c.pick[1]).why ?? "", c.picked); assert.deepEqual(c.views.map((_: unknown, i: number) => R.shopView(q.id!, `s${i}`, 30_000_002)), c.views); }
});
test("a refund mirrors the partner's notices the same way", () => { for (const c of V["refund"] as unknown as Any[]) { const M = new RefundMirror(); M.ask("r", 1000, "USD", 30_000_000); for (const [ref, step, amount, at, want, state, back] of c.steps as Any[]) { assert.equal(M.partner("r", { ref, step, amount, at }).why ?? "", want); assert.equal(M.state("r"), state); assert.equal(M.all.get("r")!.returned, back); } assert.deepEqual(M.all.get("r")!.steps.map((s) => s.step), c.order); } });
test("chat paths have the same problems and lead to the same place", () => { for (const c of V["path"] as unknown as Any[]) { const p = { start: c.start, steps: c.steps } as ChatPath; assert.deepEqual(ChatPaths.problems(p).map((x) => [x.step, x.why]), c.problems); if (!c.problems.length || c.steps.every((s: Any) => s.kind !== "choose" || s.choices)) assert.deepEqual(ChatPaths.walk(p, c.answers), c.walk); } });
test("a look is judged and made smaller the same way on every plan", () => { for (const c of V["look"] as unknown as Any[]) for (const p of ["free", "plus", "pro", "max"] as const) { assert.deepEqual(checkLook(c.in, p, V["known"] as never, "hill"), c.out[p].check, JSON.stringify(c.in)); assert.deepEqual(nearestLook(c.in, p), c.out[p].nearest); } });
test("customers walk the approved path while a newer one is written", () => {
  const P = new ChatPaths("pro"), steps = [{ id: "a", kind: "say" as const, text: "Old (sample)", next: "p" }, { id: "p", kind: "person" as const, text: "" }], id = P.save({ name: "Hours", start: "a", steps }, "ana").id!; assert.equal(P.all[0]!.running, null); P.try(id); assert.ok(P.switchOn(id, "ben").ok); P.save({ id, name: "Hours", start: "a", steps: [{ ...steps[0]!, text: "New (sample)" }, steps[1]!] }, "ana");
  assert.equal(P.all[0]!.running!.steps[0]!.text, "Old (sample)"); assert.equal(P.switchOn(id, "ben").why, "try_first"); P.try(id); P.switchOn(id, "ben"); assert.equal(P.all[0]!.running!.steps[0]!.text, "New (sample)");
});
test("branches, closing for good, the day and the week agree", () => {
  for (const c of V["branches"] as unknown as Any[]) { const B = new Branches(); for (const [id, b] of Object.entries(c.branches as Record<string, Any>)) B.add({ id, strict: null, ...b }); for (const [[branch, brand, lang, at], want] of c.asks as Any[]) { const r = B.branchFor({ ...(branch ? { branch } : {}), brand, lang }, at); assert.deepEqual(r && [r.branch, r.why], want); } }
  for (const c of V["closing"] as unknown as Any[]) assert.deepEqual(closeBusiness(c.chats, c.goes), c.out); for (const c of V["week"] as unknown as Any[]) assert.deepEqual(week(c.rows), c.out); for (const c of V["at_close"] as unknown as Any[]) assert.deepEqual(openAtClose(c.convs, 20, 80), c.out);
});
test("the phone lines ring, wait and end the same, step by step", () => {
  const cal: BizCalendar = { id: "shop", offset: 120, days: [1, 2, 3, 4, 5], open: 480, close: 1020, holidays: ["2027-01-20"], changes: [{ from: 30_010_000, offset: 60 }] };
  for (const c of V["line_open"] as unknown as Any[]) assert.equal(lineOpen(cal, c.at), c.open, String(c.at));
  for (const c of V["phone_lines"] as unknown as Any[]) {
    const P = new PhoneLines(); for (const [id, x] of Object.entries(c.lines) as Any[]) assert.equal(P.line(id, x.name, x.cal, x.people, x.most, x.urgent), "");
    for (const [k, a, at, want, seen] of c.steps as Any[]) {
      const got = k === "sign" ? P.sign(a[0], a[1], at) : k === "come" ? P.come(a[0], a[1], a[2], at) : k === "tick" ? P.tick(at) : k === "answer" ? P.answer(a[0], a[1], at) : k === "ready" ? P.ready(a[0], at) : k === "back" ? P.askBack(a[0]) : k === "end" ? P.end(a[0], at) : k === "no" ? P.noReply(a[0], at) : P.message(a[0], at);
      assert.deepEqual(got, want, `${k} ${a} ${at}`); assert.deepEqual(P.calls.slice(-4).map((x) => [x.id, x.state, P.place(x.id), P.about(x.id)]), seen);
    }
    assert.deepEqual(P.calls, c.calls); assert.deepEqual(P.report("main", 0, c.steps.at(-1)[2]), c.report);
  }
});
test("the figures count, hide small groups and find the slow hours the same", () => {
  for (const c of V["later_plan"] as unknown as Any[]) assert.equal(laPlanWhy(...(c.in as Parameters<typeof laPlanWhy>)), c.out); for (const c of V["later_outcome"] as unknown as Any[]) assert.equal(laOutcome(...(c.in as Parameters<typeof laOutcome>)), c.out); for (const c of V["later_night"] as unknown as Any[]) assert.equal(laterByDay(...(c.in as Parameters<typeof laterByDay>)), c.out);
  for (const c of V["later_back"] as unknown as Any[]) { assert.equal(laIsBack(...(c.in as Parameters<typeof laIsBack>)), c.out); assert.equal(laBackAt(c.in[0].until, c.in[1]), c.at); } for (const c of V["later_task"] as unknown as Any[]) assert.equal(laTaskWhy(...(c.in as Parameters<typeof laTaskWhy>)), c.out);
  for (const c of V["staff"] as unknown as Any[]) assert.deepEqual(chatStaff(c.at.map((at: number) => ({ person: "c", at, channel: "chat", lang: "en", waited: 1, promised: 60, answered: true })), c.day, c.an_hour), c.out);
  for (const c of V["find"] as unknown as Any[]) { const rows = c.rows.map(([conv, msg, at, text, who, channel, state]: Any) => ({ conv, msg, at, text, who, channel, state })); assert.deepEqual(findChats(rows, c.ask), c.out); }
  for (const c of V["figures"] as unknown as Any[]) { const rows = c.rows.map(([person, at, channel, lang, waited, promised, answered]: Any) => ({ person, at, channel, lang, waited, promised, answered })); assert.deepEqual(chatFigures(rows, c.since, c.to), c.out); }
});

test("hurtful messages are covered the same, and a cry for help never is", () => {
  const all = V["cover"] as unknown as Any[]; assert.ok(all.length > 400 && all.some((c) => c.out === "threat") && all.some((c) => c.out === "abuse"));
  for (const c of all) { assert.equal(cvKind(c.text, c.own), c.out, c.text); if (/kill myself|end my life/.test(c.text)) assert.equal(c.out, ""); }
  for (const c of V["cover_own"] as unknown as Any[]) assert.deepEqual(cvOwn(c.in), c.out);
});

test("reminders, the pause and taking a wrong one back go the same", () => {
  const kinds = new Set<string>();
  for (const log of V["manners"] as unknown as Any[][]) { const st = mnNew(); for (const [a, want, until, hits] of log) {
    const got = a[0] === "step" ? mnStep(st, a[1], a[2], { warnings: a[3], pause: a[4], may: a[5] }) : a[0] === "may" ? mnMay(st, a[1], a[2]) : a[0] === "mistake" ? mnMistake(st, a[1]) : ((st.ended = a[1]), null);
    assert.deepEqual([got, st.until, st.hits.length], [want, until, hits], JSON.stringify(a)); if (a[0] === "step") kinds.add(got as string); } }
  assert.deepEqual([...kinds].sort(), ["", "last", "lead", "pause", "polite", "remind"]);
});

test("a shared problem is found, answered and refused the same", () => {
  const fits = V["known_fits"] as unknown as Any[], rush = V["known_rush"] as unknown as Any[]; assert.ok(fits.some((c) => c.out) && fits.some((c) => !c.out) && rush.some((c) => c.out.length) && rush.some((c) => !c.out.length));
  for (const c of fits) assert.equal(kpFits(c.in[0], c.in[1], c.in[2], c.in[3]), c.out);
  for (const c of rush) assert.deepEqual(kpRush(c.rows.map(([person, at, text, lang]: Any) => ({ person, at, text, lang })), c.at), c.out);
  for (const c of V["known_problem"] as unknown as Any[]) assert.equal(kpProblem(c.in[0], c.in[1]), c.out, JSON.stringify(c.in));
});

test("what a visitor finds beside the chat is the same on the device and in the cloud", () => {
  const v = V["visit"] as unknown as Record<string, Any[]>;
  for (const [text, day, want] of v["why"]!) assert.equal(cvNoticeWhy(text, day, "2026-12-30"), want, `${text} ${day}`);
  for (const [ends, today, want] of v["shown"]!) assert.equal(cvNotice({ text: "Hello", ends }, today), want, `${ends} ${today}`);
  for (const [x, want] of v["host"]!) assert.equal(cvHost(x), want, x); for (const [x, want] of v["page"]!) assert.equal(cvPage(x), want, x);
  for (const [text, page, after, want] of v["greet_why"]!) assert.equal(cvGreetWhy({ text, page, after }), want, `${text} ${page} ${after}`); for (const [at, n, open, want] of v["greets"]!) assert.equal(cvGreets({ text: "Hi", page: "/shop", after: 15 }, at, n, open), want, `${at} ${n}`);
  for (const [hosts, from, want] of v["own"]!) assert.equal(cvOurs(hosts, from), want, from);
  for (const [ahead, waits, waited, had, want] of v["line"]!) assert.deepEqual(cvLine(ahead, waits, waited, had), want);
  for (const [text, lang, want] of v["find"]!) assert.deepEqual(cvFind(v["cards"] as never, text, lang), want, text);
  assert.ok(v["find"]!.some((x) => x[2].length) && v["line"]!.some((x) => x[4].minutes) && v["why"]!.some((x) => x[2] === "day"));
});

test("planned news arrives at the same hour on each reader's own clock", () => {
  const p = V["planned"] as unknown as Record<string, Any[]>; for (const [w, z, want] of p["place"]!) assert.equal(atPlace(w, z), want, `${w} ${z}`); for (const [w, zs, now, want] of p["due"]!) assert.deepEqual(placesDue(w, zs, now), want); for (const [t, w, n, want] of p["why"]!) assert.equal(plannedWhy(t, w, 1000, n), want);
  const S = new Senders(), T = Date.UTC(2026, 11, 30, 12, 0) / 60_000, wall = Date.UTC(2026, 11, 31, 9, 0) / 60_000; S.add("me", [], 0); for (const [n, z] of [["Aya", "Asia/Tokyo"], ["Ben", "Africa/Douala"], ["Cy", "America/New_York"]] as const) { S.person({ person: n, zone: z }, 0); S.follow(n, "me", "news", true); S.follow(n, "me", "offers", true); }
  const o = S.planLater("me", "offers", "New bread", wall, T).id!, n = S.planLater("me", "news", "We moved", wall, T).id!; assert.equal(S.planLater("me", "news", "x", T, T).why, "past"); assert.deepEqual(S.planTick("max", wall - 541), []);
  assert.deepEqual(S.planTick("max", wall - 540).map((x) => x.send.map((y) => y.person)), [["Aya"]]); assert.deepEqual(S.planTick("max", wall - 540), []); assert.deepEqual([S.newsFor("Aya", wall - 540).length, S.newsFor("Ben", wall - 540).length], [1, 0]);
  S.follow("Ben", "me", "offers", false); assert.deepEqual(S.planTick("max", wall - 60), [], "no longer a yes"); assert.equal(S.newsFor("Ben", wall - 60).length, 1); assert.ok(S.stopPlan("me", o).ok); assert.deepEqual(S.planTick("max", wall + 400), []); assert.ok(!S.stopPlan("me", o).ok); S.planTick("max", wall + 720); assert.deepEqual([S.plans[1]!.id, S.plans[1]!.state, S.plans[1]!.sent], [n, "sent", 3]);
});
