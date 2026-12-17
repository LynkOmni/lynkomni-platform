/** Johnny's FBK-01 (FEEDBACK UPDATE, owner 2026-12-17): LynkFeedback on its own. Every expected figure is worked by hand beside it. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveIdeas, idRoute, idStarWord, idFingerprint } from "../src/ideaslive.js";
import { luhnOk } from "../src/idformat.js";

const DAY = 86400000, HOUR = 3600000;
const T0 = Date.UTC(2026, 11, 1, 9, 0);   // 1 December 2026, 09:00 UTC
const ctx = { service: "pos", device_kind: "phone", language: "fr", app_version: "0.205.0", plan: "plus", country: "RW" };

function world(): LiveIdeas {
  const L = new LiveIdeas();
  L.staff.set("ana", "feedback_lead"); L.staff.set("ben", "feedback_staff");
  return L;
}

test("FBK-01 1: a fault opens a support case and a safety matter the safety report; neither lands on the board", () => {
  const L = world();
  const f = L.suggest("johnny", { kind: "fault", service: "pos", title: "The receipt printer stops", text: "", lang: "en", country: "RW" }, T0);
  assert.deepEqual(f, { ok: true, value: { goes_to: "support_case" } });
  assert.deepEqual(idRoute("safety"), { goes_to: "safety_report" });
  assert.deepEqual(idRoute("my_country"), { goes_to: "idea+waitlist" });
  assert.equal(L.ideas.length, 0);   // nothing was added to the board
});

test("FBK-01 2: a suggestion gets a checked LOFBK- id, keeps only the context the person said yes to, and its words never enter an event", () => {
  const L = world();
  const no = L.suggest("johnny", { kind: "idea", service: "pos", title: "Split a bill between two cards", text: "Let a table pay half and half.", lang: "en", country: "RW", public: true, context: ctx }, T0);
  assert.ok(no.ok && "id" in no.value);
  const id = (no as { ok: true; value: { id: string } }).value.id;
  assert.ok(/^LOFBK-\d{4}-\d{4}-\d{4}$/.test(id));
  assert.ok(luhnOk(id.replace(/\D/g, "")));
  assert.equal(L.get(id)!.context, null);   // no yes, no context
  const yes = L.suggest("johnny", { kind: "missing", service: "pos", title: "Tips by card", text: "", lang: "en", country: "RW", contextYes: true, context: ctx }, T0 + 1);
  const yid = (yes as { ok: true; value: { id: string } }).value.id;
  assert.equal(L.get(yid)!.context!.language, "fr");
  assert.equal(L.events[0]!.type, "SuggestionSent");
  assert.equal(L.events[0]!.fingerprint, idFingerprint("Split a bill between two cards\nLet a table pay half and half."));
  assert.ok(!JSON.stringify(L.events).includes("half and half"));
  // A screenshot is refused on a payment screen.
  assert.deepEqual(L.suggest("johnny", { kind: "idea", service: "pos", title: "x y z", text: "", lang: "en", country: "RW", screenshotFrom: "payment" }, T0 + 2), { ok: false, error: "no_screenshot_here" });
});

test("FBK-01 3: a public idea shows only after moderation; a similar idea is found while typing; one vote per account", () => {
  const L = world();
  const a = L.suggest("johnny", { kind: "idea", service: "pos", title: "Split the bill between cards", text: "Pay half each with two cards", lang: "en", country: "RW", public: true }, T0) as { ok: true; value: { id: string } };
  const id = a.value.id;
  assert.equal(L.board().length, 0);   // waiting for moderation
  assert.deepEqual(L.moderate("cleo", id, true, T0), { ok: false, error: "staff_only" });
  L.moderate("ana", id, true, T0);
  assert.equal(L.board().length, 1);
  // "split" and "bill" and "cards" are shared words (3 ≥ 2), so Mary sees it while typing.
  assert.deepEqual(L.similar("Can I split the bill with two cards?").map((i) => i.id), [id]);
  assert.equal(L.similar("Dark mode please").length, 0);
  // Votes: the author counts 1; Mary adds 1 = 2; Mary again takes hers back = 1; Mary again = 2.
  assert.deepEqual((L.vote("mary", id, T0) as { ok: true; value: { votes: number } }).value.votes, 2);
  assert.deepEqual((L.vote("mary", id, T0 + 1) as { ok: true; value: { votes: number } }).value.votes, 1);
  assert.deepEqual((L.vote("mary", id, T0 + 2) as { ok: true; value: { votes: number } }).value.votes, 2);
  assert.deepEqual(L.vote("", id, T0), { ok: false, error: "signed_in_only" });
});

test("FBK-01 4: fair voting: 30 votes an hour, the 31st waits; an hour later it goes through", () => {
  const L = world();
  const ids: string[] = [];
  for (let i = 0; i < 31; i++) { const r = L.suggest(`p${i}`, { kind: "idea", service: "crm", title: `Idea number ${i} for contacts`, text: "", lang: "en", country: "KE", public: true }, T0) as { ok: true; value: { id: string } }; L.moderate("ana", r.value.id, true, T0); ids.push(r.value.id); }
  for (let i = 0; i < 30; i++) assert.equal(L.vote("zed", ids[i]!, T0 + i).ok, true);
  assert.deepEqual(L.vote("zed", ids[30]!, T0 + 30), { ok: false, error: "too_many" });
  assert.equal(L.vote("zed", ids[30]!, T0 + HOUR + 1).ok, true);
});

test("FBK-01 5: statuses move only by the register, each with a dated note; Done needs its version, Not planned its reason", () => {
  const L = world();
  const id = (L.suggest("johnny", { kind: "idea", service: "pos", title: "Split the bill", text: "", lang: "en", country: "RW", public: true }, T0) as { ok: true; value: { id: string } }).value.id;
  L.moderate("ana", id, true, T0);
  assert.deepEqual(L.setStatus("ana", id, "done", { note: "Shipped", version: "0.210.0" }, T0), { ok: false, error: "not_a_move" });
  assert.deepEqual(L.setStatus("ana", id, "planned", { note: "" }, T0), { ok: false, error: "needs_note" });
  assert.equal(L.setStatus("ana", id, "planned", { note: "In the next section" }, T0 + DAY).ok, true);
  assert.equal(L.setStatus("ben", id, "in_progress", { note: "Being built" }, T0 + 2 * DAY).ok, true);
  assert.deepEqual(L.setStatus("ben", id, "done", { note: "Shipped" }, T0 + 3 * DAY), { ok: false, error: "needs_version" });
  const other = (L.suggest("mary", { kind: "idea", service: "pos", title: "Print in gold ink", text: "", lang: "en", country: "RW" }, T0) as { ok: true; value: { id: string } }).value.id;
  assert.deepEqual(L.setStatus("ana", other, "not_planned", { note: "Not now" }, T0), { ok: false, error: "needs_reason" });
  assert.equal(L.setStatus("ana", other, "not_planned", { note: "Not now", reason: "Receipt printers print in one colour" }, T0).ok, true);
  assert.deepEqual(L.get(id)!.notes.map((n) => n.status), ["under_review", "planned", "in_progress"]);
  assert.deepEqual(L.comingNext().map((i) => i.id), [id]);
});

test("FBK-01 6: closing the loop: author, voters and followers are told; the author is thanked with plan credit when it ships", () => {
  const L = world();
  const id = (L.suggest("johnny", { kind: "idea", service: "pos", title: "Split the bill", text: "", lang: "en", country: "RW", public: true }, T0) as { ok: true; value: { id: string } }).value.id;
  L.moderate("ana", id, true, T0);
  L.vote("mary", id, T0); L.follow("kofi", id);
  L.setStatus("ana", id, "planned", { note: "Planned" }, T0 + DAY);
  L.setStatus("ana", id, "in_progress", { note: "Building" }, T0 + 2 * DAY);
  const t = L.setStatus("ana", id, "done", { note: "Shipped", version: "0.210.0" }, T0 + 3 * DAY) as { ok: true; value: { person: string; message: string }[] };
  // johnny, mary and kofi are told (3), and johnny is thanked (1) = 4 messages for this move.
  assert.equal(t.value.length, 4);
  assert.deepEqual(t.value.filter((x) => x.message === "idea_status_changed").map((x) => x.person).sort(), ["johnny", "kofi", "mary"]);
  assert.deepEqual(L.credits, [{ person: "johnny", idea: id }]);
  assert.equal(L.get(id)!.notes.at(-1)!.version, "0.210.0");
  // Over the three moves: 3 + 3 + 4 = 10 told.
  assert.equal(L.told.length, 10);
});

test("FBK-01 7: merging copies keeps every vote and follower", () => {
  const L = world();
  const a = (L.suggest("johnny", { kind: "idea", service: "pos", title: "Split the bill", text: "", lang: "en", country: "RW", public: true }, T0) as { ok: true; value: { id: string } }).value.id;
  const b = (L.suggest("mary", { kind: "idea", service: "pos", title: "Pay half and half", text: "", lang: "en", country: "RW", public: true }, T0) as { ok: true; value: { id: string } }).value.id;
  L.moderate("ana", a, true, T0); L.moderate("ana", b, true, T0);
  L.vote("kofi", b, T0); L.vote("ama", b, T0);
  // a has johnny (1); b has mary, kofi, ama (3); merged: 4 distinct people.
  assert.deepEqual(L.merge("ana", b, a, T0), { ok: true, value: { votes: 4 } });
  assert.deepEqual(L.board().map((i) => i.id), [a]);
  assert.equal(L.events.at(-1)!.type, "SuggestionsMerged");
});

test("FBK-01 8: ratings: one current per person per service, low ratings offer help, only staff see the totals and groups under 5 stay hidden", () => {
  const L = world();
  assert.equal(idStarWord(1), "very_poor"); assert.equal(idStarWord(5), "excellent");
  assert.deepEqual(L.rate("p1", "pos", 6, ctx, T0), { ok: false, error: "not_a_rating" });
  // Four people: 5, 4, 4, 2 → under 5 people, so nothing is shown.
  [5, 4, 4, 2].forEach((s, i) => L.rate(`p${i}`, "pos", s, ctx, T0 + i));
  const four = L.ratingSummary("ana", "pos", T0) as { ok: true; value: { count: number; avg100: number | null; spread: number[] | null } };
  assert.deepEqual([four.value.count, four.value.avg100, four.value.spread], [4, null, null]);
  // p0 changes 5 → 3 (still one rating each); p4 rates 1 and is offered help.
  L.rate("p0", "pos", 3, ctx, T0 + 10);
  const low = L.rate("p4", "pos", 1, { ...ctx, country: "KE" }, T0 + 11, { text: "Make the menu shorter", lang: "en", country: "KE" }) as { ok: true; value: { low: readonly string[]; idea: string | null } };
  assert.deepEqual([...low.value.low], ["talk_to_support", "tell_us_what_went_wrong"]);
  assert.ok(low.value.idea);   // "What would make it a 5?" became a suggestion
  // Five ratings 3, 4, 4, 2, 1: sum 14, average 14/5 = 2.80 → 280 hundredths; spread [1, 1, 1, 2, 0].
  const five = L.ratingSummary("ana", "pos", T0 + 12, "country") as { ok: true; value: { count: number; avg100: number | null; spread: number[] | null; groups: { key: string; count: number; avg100: number | null }[] } };
  assert.deepEqual([five.value.count, five.value.avg100, five.value.spread], [5, 280, [1, 1, 1, 2, 0]]);
  // By country: KE has 1 and RW has 4, both under 5, so both are hidden.
  assert.deepEqual(five.value.groups, [{ key: "KE", count: 0, avg100: null }, { key: "RW", count: 0, avg100: null }]);
  // Not staff: refused, and the refusal is logged with every staff look.
  assert.deepEqual(L.ratingSummary("johnny", "pos", T0), { ok: false, error: "staff_only" });
  assert.deepEqual(L.views.filter((v) => v.what.startsWith("ratings:")).map((v) => v.allowed), [true, true, false]);
  // Ratings are never on the board and the events carry no stars or words.
  assert.ok(!JSON.stringify(L.board()).includes("stars"));
  assert.ok(L.events.filter((e) => e.type === "ServiceRated").every((e) => !("fingerprint" in e)));
});

test("FBK-01 9: the small polite question: never in the first 14 days, never before 10 uses, never on a payment screen, at most once a month", () => {
  const L = world();
  const since = T0;
  assert.equal(L.mayAsk("mary", { now: since + 13 * DAY, accountSince: since, uses: 50, screen: "home" }), false);   // day 13 < 14
  assert.equal(L.mayAsk("mary", { now: since + 20 * DAY, accountSince: since, uses: 9, screen: "home" }), false);    // 9 uses < 10
  assert.equal(L.mayAsk("mary", { now: since + 20 * DAY, accountSince: since, uses: 10, screen: "payment" }), false);
  assert.equal(L.mayAsk("mary", { now: since + 20 * DAY, accountSince: since, uses: 10, screen: "home" }), true);
  L.askAnswered("mary", "not_now", since + 20 * DAY);
  assert.equal(L.mayAsk("mary", { now: since + 49 * DAY, accountSince: since, uses: 20, screen: "home" }), false);  // 29 days later
  assert.equal(L.mayAsk("mary", { now: since + 50 * DAY, accountSince: since, uses: 20, screen: "home" }), true);   // 30 days later
  L.askAnswered("mary", "dont_ask_again", since + 50 * DAY);
  assert.equal(L.mayAsk("mary", { now: since + 400 * DAY, accountSince: since, uses: 99, screen: "home" }), false);
});

test("FBK-01 10: the person's own suggestions and ratings are in their download, edited only by them while under review, and leave with the account", () => {
  const L = world();
  const id = (L.suggest("johnny", { kind: "wording", service: "pos", title: "Use Till, not Register", text: "", lang: "en", country: "RW" }, T0) as { ok: true; value: { id: string } }).value.id;
  L.rate("johnny", "pos", 4, ctx, T0);
  assert.deepEqual(L.edit("mary", id, "x", "y"), { ok: false, error: "not_yours" });
  assert.equal(L.edit("johnny", id, "Use Till instead of Register", "").ok, true);
  const d = L.download("johnny");
  assert.deepEqual(d.suggestions.map((s) => [s.title, s.status]), [["Use Till instead of Register", "under_review"]]);
  assert.deepEqual(d.ratings.map((r) => [r.service, r.stars]), [["pos", 4]]);
  L.setStatus("ana", id, "planned", { note: "Next wording pass" }, T0 + DAY);
  assert.deepEqual(L.edit("johnny", id, "x", ""), { ok: false, error: "already_moving" });
  L.leave("johnny");
  assert.deepEqual(L.download("johnny"), { suggestions: [], ratings: [] });
  // LynkAssist only fills the form in: it never sends.
  const draft = L.draftFrom("There is no way to split a bill. It would help tables of friends.", "pos");
  assert.deepEqual([draft.kind, draft.title, draft.suggested], ["missing", "There is no way to split a bill.", true]);
  assert.equal(L.ideas.length, 0);
});
