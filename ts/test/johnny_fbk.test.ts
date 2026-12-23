/** Johnny's tasks FBK-02 to FBK-20 (catalog/leaders.v1.json, LynkFeedback): LynkOmni hearing its users at scale, with its own
 *  sample staff (Ana leads feedback, Ben works on it, Grace is the owner) and sample people. Every expected figure is worked out
 *  beside it (TST-001). LynkFeedback is proven on its own: nothing else of LynkOmni is brought in. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveIdeas, idRoute, idStarWord, idFingerprint } from "../src/ideaslive.js";
import type { IdContext } from "../src/ideaslive.js";

const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const T0 = Date.UTC(2027, 0, 4, 9, 0);                 // Monday 4 January 2027, 09:00 UTC
const ctx = (o: Partial<IdContext> = {}): IdContext => ({ service: "pos", device_kind: "phone", language: "fr", app_version: "0.216.0", plan: "plus", country: "RW", ...o });

function desk(): LiveIdeas {
  const L = new LiveIdeas();
  L.staff.set("ana", "feedback_lead"); L.staff.set("ben", "feedback_staff"); L.staff.set("grace", "owner");
  return L;
}
type Ok<T> = { ok: true; value: T };
/** A public idea, shown after Ana's moderation. */
function pub(L: LiveIdeas, who: string, title: string, at = T0, service = "pos", text = ""): string {
  const r = L.suggest(who, { kind: "idea", service, title, text, lang: "en", country: "RW", public: true }, at) as Ok<{ id: string }>;
  L.moderate("ana", r.value.id, true, at);
  return r.value.id;
}

test("FBK-02: a launch-day flood of low ratings and reports about one service raises one alert within 30 minutes", () => {
  const L = desk();
  for (let k = 0; k < 15; k++) L.rate(`p${k}`, "pos", 1, ctx(), T0 + k * MIN);
  for (let k = 15; k < 20; k++) L.suggest(`p${k}`, { kind: "hard_to_use", service: "pos", title: "Checkout stops after the update", text: "", lang: "en", country: "RW" }, T0 + k * MIN);
  for (let k = 0; k < 3; k++) L.rate(`c${k}`, "crm", 2, ctx({ service: "crm" }), T0 + k * MIN);
  //   at 09:20 the window is 08:50 to 09:20: all 20 about pos (15 ratings + 5 reports) reach 20; crm has 3.
  assert.deepEqual(L.manyReports(T0 + 20 * MIN), [{ service: "pos", count: 20 }]);
  //   at 09:31 the window starts after 09:01: items at 09:02 to 09:19 are 18, below 20.
  assert.deepEqual(L.manyReports(T0 + 31 * MIN), []);
});

test("FBK-03: a rating drop after a new version is found for the service and each group big enough, never below 5", () => {
  const L = desk();
  for (let k = 0; k < 6; k++) L.rate(`before${k}`, "pos", 5, ctx({ app_version: "0.216.0" }), T0 - 10 * DAY + k * HOUR);
  for (let k = 0; k < 5; k++) L.rate(`after${k}`, "pos", 3, ctx({ app_version: "0.217.0" }), T0 - DAY + k * HOUR);
  //   before (the 28 days before this week): 6 × 5 = 30 → 500 hundredths; this week 5 × 3 = 15 → 300. Drop 200 ≥ 30 (3000 bp).
  //   Each version alone has only one side, so app_version is left out; every other split has the same value for all 11.
  const d = L.ratingDrops(T0).map((x) => [x.split, x.key, x.before100, x.now100]);
  assert.deepEqual(d, [["all", "all", 500, 300], ["country", "RW", 500, 300], ["plan", "plus", 500, 300], ["device_kind", "phone", 500, 300], ["language", "fr", 500, 300]]);
  //   with only 4 ratings this week the group is under 5: nothing is said.
  const S = desk();
  for (let k = 0; k < 6; k++) S.rate(`b${k}`, "pos", 5, ctx(), T0 - 10 * DAY);
  for (let k = 0; k < 4; k++) S.rate(`a${k}`, "pos", 1, ctx(), T0 - DAY);
  assert.deepEqual(S.ratingDrops(T0), []);
});

test("FBK-04: a suggestion without a staff reply after 72 hours is due, and the first reply clears it", () => {
  const L = desk();
  const id = pub(L, "johnny", "Print a receipt twice");
  assert.deepEqual(L.replyDue(T0 + 71 * HOUR), []);
  assert.deepEqual(L.replyDue(T0 + 72 * HOUR), [id]);
  L.setStatus("ben", id, "planned", { note: "We will add Print again on the receipt screen." }, T0 + 73 * HOUR);
  assert.deepEqual(L.replyDue(T0 + 80 * HOUR), []);
});

test("FBK-05: leader tags and other labels are staff-only, logged and never on the board", () => {
  const L = desk();
  const id = pub(L, "johnny", "Public roadmap with dates");
  assert.deepEqual(L.tag("johnny", id, "quick_win", "", T0), { ok: false, error: "staff_only" });
  assert.equal(L.views.at(-1)!.allowed, false);                                                // the refusal is logged too
  assert.deepEqual(L.tag("ana", id, "leader_gap", "", T0), { ok: false, error: "needs_ref" });
  assert.deepEqual(L.tag("ana", id, "bogus" as never, "", T0), { ok: false, error: "not_a_tag" });
  assert.ok(L.tag("ana", id, "leader_gap", "feedback.staff_desk", T0).ok);
  assert.deepEqual((L.tagged("ben", "leader_gap") as Ok<{ id: string; ref: string }[]>).value, [{ id, ref: "feedback.staff_desk" }]);
  assert.ok(!JSON.stringify(L.board()[0], (_k, v: unknown) => (v instanceof Set ? [...v] : v)).includes("leader_gap"));
  assert.ok(!JSON.stringify(L.events).includes("leader_gap"));
});

test("FBK-06: the owner's weekly summary has totals only, hides small groups and is never sent empty", () => {
  const L = desk();
  assert.deepEqual(L.weeklySummary("grace", T0 - 30 * DAY), { ok: true, value: null });      // nothing happened yet
  for (let k = 0; k < 5; k++) L.rate(`old${k}`, "pos", 5, ctx(), T0 - 10 * DAY);              // last week: 25 / 5 → 500
  for (let k = 0; k < 6; k++) L.rate(`new${k}`, "pos", 4, ctx(), T0 - 2 * DAY);               // this week: 24 / 6 → 400
  const big = pub(L, "johnny", "Offline card payments queue", T0 - 3 * DAY);
  for (const v of ["mary", "li", "omar", "zoe", "sam"]) L.vote(v, big, T0 - 3 * DAY);         // 1 + 5 = 6 votes
  const small = pub(L, "mary", "Darker receipt print", T0 - 2 * DAY);                          // 1 vote: under 5, not listed
  L.setStatus("ben", small, "planned", { note: "Planned for the next printer update." }, T0 - DAY);
  assert.deepEqual(L.weeklySummary("ben", T0), { ok: false, error: "staff_only" });            // feedback staff do not get it
  const w = (L.weeklySummary("grace", T0) as Ok<{ newIdeas: number; moved: number; done: number; top: { id: string; votes: number }[]; services: unknown[] }>).value;
  assert.deepEqual([w.newIdeas, w.moved, w.done], [2, 1, 0]);
  assert.deepEqual(w.top, [{ id: big, votes: 6 }]);
  assert.deepEqual(w.services, [{ service: "pos", now100: 400, change100: -100 }]);
});

test("FBK-07: similar ideas are found while typing in other scripts, so people vote instead of making copies", () => {
  const L = desk();
  const ru = pub(L, "ivan", "Разделить счёт на две карты");
  const fr = pub(L, "amelie", "Partager l'addition entre deux cartes");
  //   "разделить", "счёт" and "карты" are shared: 3 ≥ 2. "partager", "addition" and "cartes": 3 ≥ 2.
  assert.deepEqual(L.similar("разделить счёт и карты").map((i) => i.id), [ru]);
  assert.deepEqual(L.similar("partager addition cartes").map((i) => i.id), [fr]);
  assert.deepEqual(L.similar("dark mode"), []);
});

test("FBK-08: merging copies keeps every vote and follower once, and a vote on the copy reaches the idea it joined", () => {
  const L = desk();
  const a = pub(L, "johnny", "Tips on card payments"), b = pub(L, "mary", "Card tips at the counter");
  L.vote("li", a, T0); L.vote("omar", a, T0); L.vote("omar", b, T0); L.vote("zoe", b, T0);
  //   a: johnny, li, omar; b: mary, omar, zoe. Together: johnny, li, omar, mary, zoe = 5.
  assert.deepEqual(L.merge("ben", a, b, T0), { ok: true, value: { votes: 5 } });
  assert.deepEqual(L.board().map((i) => i.id), [b]);
  assert.deepEqual((L.vote("sam", a, T0) as Ok<{ votes: number }>).value.votes, 6);
  assert.deepEqual(L.merge("johnny", a, b, T0), { ok: false, error: "staff_only" });
});

test("FBK-09: hourly limits stop floods: 10 suggestions and 30 votes an hour for one person", () => {
  const L = desk();
  const s = (k: number, at: number) => L.suggest("bot", { kind: "idea", service: "pos", title: `Idea number ${k}`, text: "", lang: "en", country: "RW" }, at);
  for (let k = 0; k < 10; k++) assert.ok(s(k, T0 + k * MIN).ok);
  assert.deepEqual(s(10, T0 + 10 * MIN), { ok: false, error: "too_many" });
  assert.ok(s(11, T0 + HOUR + 1).ok);                                                           // an hour after the first
  const ids = Array.from({ length: 31 }, (_, k) => pub(L, `a${k}`, `Board idea ${k}`));
  for (let k = 0; k < 30; k++) assert.ok(L.vote("voter", ids[k]!, T0 + k).ok);
  assert.deepEqual(L.vote("voter", ids[30]!, T0 + 30), { ok: false, error: "too_many" });
});

test("FBK-10: every status move needs its dated note, Done its version and Not planned its reason, and only real moves", () => {
  const L = desk();
  const id = pub(L, "johnny", "Export the day to a spreadsheet");
  assert.deepEqual(L.setStatus("ben", id, "done", { note: "x" }, T0), { ok: false, error: "not_a_move" });
  assert.deepEqual(L.setStatus("ben", id, "planned", { note: " " }, T0), { ok: false, error: "needs_note" });
  assert.ok(L.setStatus("ben", id, "planned", { note: "Planned for January." }, T0).ok);
  assert.ok(L.setStatus("ben", id, "in_progress", { note: "Being built." }, T0 + DAY).ok);
  assert.deepEqual(L.setStatus("ben", id, "done", { note: "Shipped." }, T0 + 2 * DAY), { ok: false, error: "needs_version" });
  assert.ok(L.setStatus("ben", id, "done", { note: "Shipped.", version: "0.218.0" }, T0 + 2 * DAY).ok);
  const other = pub(L, "mary", "A fax machine connector");
  assert.deepEqual(L.setStatus("ben", other, "not_planned", { note: "Not now." }, T0), { ok: false, error: "needs_reason" });
  assert.ok(L.setStatus("ben", other, "not_planned", { note: "Not now.", reason: "Very few shops still use fax." }, T0).ok);
  assert.ok(L.setStatus("ben", other, "under_review", { note: "Reopened after many votes." }, T0 + DAY).ok);   // it may come back
  assert.deepEqual(L.get(id)!.notes.map((n) => n.status), ["under_review", "planned", "in_progress", "done"]);
});

test("FBK-11: the author, voters and followers are told every move, staff are not, and the author is thanked with plan credit when it ships", () => {
  const L = desk();
  const id = pub(L, "johnny", "Loyalty points on every receipt");
  L.vote("mary", id, T0); L.vote("li", id, T0); L.vote("ana", id, T0); L.follow("omar", id);
  //   told: johnny, mary, li, omar (ana is staff) = 4 on each move.
  assert.equal((L.setStatus("ben", id, "planned", { note: "Planned." }, T0) as Ok<unknown[]>).value.length, 4);
  L.setStatus("ben", id, "in_progress", { note: "Being built." }, T0 + DAY);
  const done = (L.setStatus("ben", id, "done", { note: "Shipped.", version: "0.218.0" }, T0 + 2 * DAY) as Ok<{ person: string; message: string }[]>).value;
  //   4 told plus the thank-you to johnny = 5; one plan credit, never cash.
  assert.equal(done.length, 5);
  assert.deepEqual(done.filter((x) => x.message === "idea_shipped_thanks").map((x) => x.person), ["johnny"]);
  assert.deepEqual(L.credits, [{ person: "johnny", idea: id }]);
  assert.equal(L.told.length, 4 + 4 + 5);
});

test("FBK-12: a rating is 1 to 5 with words, one current per person and service, and a low one offers help without pushing it", () => {
  const L = desk();
  assert.deepEqual(L.rate("johnny", "pos", 0, ctx(), T0), { ok: false, error: "not_a_rating" });
  assert.deepEqual(L.rate("johnny", "pos", 3.5, ctx(), T0), { ok: false, error: "not_a_rating" });
  assert.deepEqual((L.rate("johnny", "pos", 2, ctx(), T0) as Ok<{ low: readonly string[] }>).value.low, ["talk_to_support", "tell_us_what_went_wrong"]);
  assert.deepEqual((L.rate("johnny", "pos", 5, ctx(), T0 + HOUR) as Ok<{ low: readonly string[] }>).value.low, []);
  assert.deepEqual(L.ratings.map((r) => r.stars), [5]);                                       // the change replaced the first
  assert.deepEqual([idStarWord(1), idStarWord(3), idStarWord(5)], ["very_poor", "okay", "excellent"]);
  const withIdea = L.rate("mary", "pos", 4, ctx(), T0, { text: "A bigger total on the screen", lang: "en", country: "RW" }) as Ok<{ idea: string | null }>;
  assert.ok(withIdea.value.idea !== null);                                                     // What would make it 5 became an idea
});

test("FBK-13: only staff see ratings, every look is logged, and a country under 5 people is hidden", () => {
  const L = desk();
  [5, 5, 4, 4, 3, 3, 2].forEach((s, k) => L.rate(`rw${k}`, "pos", s, ctx({ country: "RW" }), T0));
  [5, 5, 5].forEach((s, k) => L.rate(`ke${k}`, "pos", s, ctx({ country: "KE" }), T0));
  assert.deepEqual(L.ratingSummary("johnny", "pos", T0), { ok: false, error: "staff_only" });
  //   all 10: 26 + 15 = 41 → 410 hundredths. Spread of 1 to 5: [0, 1, 2, 2, 5]. RW: 26 / 7 = 3.714 → 371; KE has 3: hidden.
  const r = (L.ratingSummary("ana", "pos", T0, "country") as Ok<{ count: number; avg100: number; spread: number[]; groups: unknown[] }>).value;
  assert.deepEqual([r.count, r.avg100, r.spread], [10, 410, [0, 1, 2, 2, 5]]);
  assert.deepEqual(r.groups, [{ key: "KE", count: 0, avg100: null }, { key: "RW", count: 7, avg100: 371 }]);
  assert.deepEqual(L.views.map((v) => [v.by, v.allowed]), [["johnny", false], ["ana", true]]);
});

test("FBK-14: the small polite question waits for the person's first two weeks and ten uses, comes at most once a month and never on a protected screen", () => {
  const L = desk();
  const since = T0 - 13 * DAY;
  assert.equal(L.mayAsk("johnny", { now: T0, accountSince: since, uses: 50, screen: "home" }), false);   // 13 days
  assert.equal(L.mayAsk("johnny", { now: T0 + DAY, accountSince: since, uses: 9, screen: "home" }), false);   // 9 uses
  assert.equal(L.mayAsk("johnny", { now: T0 + DAY, accountSince: since, uses: 10, screen: "home" }), true);
  assert.equal(L.mayAsk("johnny", { now: T0 + DAY, accountSince: since, uses: 10, screen: "payment" }), false);
  L.askAnswered("johnny", "not_now", T0 + DAY);
  assert.equal(L.mayAsk("johnny", { now: T0 + 30 * DAY, accountSince: since, uses: 99, screen: "home" }), false);   // 29 days later
  assert.equal(L.mayAsk("johnny", { now: T0 + 31 * DAY, accountSince: since, uses: 99, screen: "home" }), true);   // 30 days
  L.askAnswered("johnny", "dont_ask_again", T0 + 31 * DAY);
  assert.equal(L.mayAsk("johnny", { now: T0 + 400 * DAY, accountSince: since, uses: 999, screen: "home" }), false);
});

test("FBK-15: a company's private ideas stay inside it: its admin sees its own staff's suggestions, never on the board, never ratings", () => {
  const L = desk();
  L.suggest("emp1", { kind: "missing", service: "acc", title: "Approve bills on the phone", text: "", lang: "en", country: "KE", public: true, org: "contoso", private: true }, T0);
  L.suggest("emp2", { kind: "idea", service: "acc", title: "Close the month in one click", text: "", lang: "en", country: "KE", org: "contoso" }, T0);
  L.suggest("other", { kind: "idea", service: "acc", title: "Bigger ledger font", text: "", lang: "en", country: "KE", org: "fabrikam" }, T0);
  assert.deepEqual(L.orgSuggestions("contoso").map((i) => i.author), ["emp1", "emp2"]);
  assert.equal(L.get(L.orgSuggestions("contoso")[0]!.id)!.public, false);                     // private wins over public
  assert.deepEqual(L.board(), []);
  assert.ok(!("ratings" in L.orgSuggestions("contoso")[0]!));
});

test("FBK-16: only the author edits their own suggestion, only while under review, and a public edit is checked again", () => {
  const L = desk();
  const id = pub(L, "johnny", "Night mode for the till");
  assert.deepEqual(L.edit("mary", id, "x", "y"), { ok: false, error: "not_yours" });
  assert.ok(L.edit("johnny", id, "Night mode for the till screen", "Easier on the eyes in bars").ok);
  assert.equal(L.get(id)!.moderated, "waiting");
  assert.deepEqual(L.board(), []);                                                              // off the board until checked again
  L.moderate("ana", id, true, T0);
  L.setStatus("ben", id, "planned", { note: "Planned." }, T0);
  assert.deepEqual(L.edit("johnny", id, "a", "b"), { ok: false, error: "already_moving" });
});

test("FBK-17: a person's data download carries their own suggestions and ratings, and leaving takes them and their votes away", () => {
  const L = desk();
  const id = pub(L, "johnny", "Bulk price change");
  L.rate("johnny", "pos", 4, ctx(), T0);
  const other = pub(L, "mary", "Shift notes");
  L.vote("johnny", other, T0);
  const d = L.download("johnny");
  assert.deepEqual([d.suggestions.map((s) => s.id), d.ratings.map((r) => r.stars)], [[id], [4]]);
  L.leave("johnny");
  assert.deepEqual(L.download("johnny"), { suggestions: [], ratings: [] });
  assert.equal(L.get(other)!.votes.size, 1);                                                   // only mary's own vote stays
});

test("FBK-18: closed ideas leave two years after closing and raw ratings after two years", () => {
  const L = desk();
  const id = pub(L, "johnny", "Old idea that shipped");
  L.setStatus("ben", id, "planned", { note: "p" }, T0); L.setStatus("ben", id, "in_progress", { note: "i" }, T0); L.setStatus("ben", id, "done", { note: "d", version: "0.218.0" }, T0);
  const open = pub(L, "mary", "Still open idea");
  L.rate("li", "pos", 3, ctx(), T0);
  L.keep(T0 + 730 * DAY);                                                                       // exactly 730 days: still kept
  assert.deepEqual([L.ideas.length, L.ratings.length], [2, 1]);
  L.keep(T0 + 731 * DAY);
  assert.deepEqual(L.ideas.map((i) => i.id), [open]);
  assert.equal(L.ratings.length, 0);
});

test("FBK-19: LynkAssist fills the form in from what the person said, labelled, and only their Send makes it a suggestion with no words in the event", () => {
  const L = desk();
  const said = "There is no way to print a receipt twice. It would help at the end of the day.";
  const d = L.draftFrom(said, "pos");
  assert.deepEqual([d.kind, d.title, d.suggested], ["missing", "There is no way to print a receipt twice.", true]);
  assert.equal(L.ideas.length, 0);                                                              // nothing sent by the draft
  const r = L.suggest("johnny", { kind: d.kind, service: d.service, title: d.title, text: d.text, lang: "en", country: "RW" }, T0) as Ok<{ id: string }>;
  assert.equal(L.events.at(-1)!.fingerprint, idFingerprint(`${d.title}\n${d.text}`));
  assert.ok(!JSON.stringify(L.events).includes("receipt"));
  assert.ok(r.value.id.startsWith("LOFBK-"));
});

test("FBK-20: each kind goes where it belongs and Coming next shows only planned and in progress public ideas", () => {
  assert.deepEqual([idRoute("fault"), idRoute("safety"), idRoute("my_country"), idRoute("wording"), idRoute("accessibility")],
    [{ goes_to: "support_case" }, { goes_to: "safety_report" }, { goes_to: "idea+waitlist" }, { goes_to: "idea+translation_feedback" }, { goes_to: "idea" }]);
  const L = desk();
  const a = pub(L, "johnny", "Split payments"), b = pub(L, "mary", "Table map"), c = pub(L, "li", "Kitchen timer");
  L.setStatus("ben", a, "planned", { note: "p" }, T0);
  L.setStatus("ben", b, "planned", { note: "p" }, T0); L.setStatus("ben", b, "in_progress", { note: "i" }, T0);
  assert.deepEqual(L.comingNext().map((i) => i.id).sort(), [a, b].sort());
  assert.ok(!L.comingNext().some((i) => i.id === c));
  assert.deepEqual(L.board({ status: "in_progress" }).map((i) => i.id), [b]);
});
