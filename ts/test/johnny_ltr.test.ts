/** Johnny's tasks LTR-01 to LTR-20 (catalog/leaders.v1.json, LynkLetter): LynkOmni's own newsletter run by its own sample
 *  staff (Johnny writes, Ana and Cleo edit, Grace is the owner, Sam from support has no part). Readers are only vault references
 *  (r01, r02 and so on) with the time zone of their country in whole minutes. Every expected figure is worked out beside it
 *  (TST-001). LynkLetter is proven on its own: nothing else of LynkOmni is brought in. */
import { test } from "node:test";
import "../src/blogdesk.js";
import assert from "node:assert/strict";
import { LiveLetter, ltLocal, ltQuietUntil, ltChecks, ltErrors } from "../src/letterlive.js";
import type { LtList } from "../src/letterlive.js";
import type { BlBlock, BlogFacts } from "../src/bloglive.js";

const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const T0 = Date.UTC(2027, 0, 4, 9, 0);                 // Monday 4 January 2027, 09:00 UTC
/** Sample facts: LynkPOS Plus at 1500 cents (the locked price), 51 languages; only these addresses exist. */
const FACTS: BlogFacts = {
  price: (f, t) => (f === "lynkpos" && t === "plus" ? 1500 : null),
  count: (k) => (k === "languages" ? 51 : null),
  name: (f) => (f === "lynkpos" ? "LynkPOS" : null),
  page: (f) => (f === "lynkpos" ? "/pos" : null),
  isAddress: (p) => ["/pos", "/pricing", "/blog"].includes(p),
};
const STAFF = [{ id: "johnny", role: "writer" as const }, { id: "ana", role: "editor" as const }, { id: "cleo", role: "editor" as const },
  { id: "grace", role: "owner" as const }, { id: "sam", role: "support" as const }];
/** Exactly 40 words (counted one by one: Every ... night). */
const FORTY = "Every shop can sell offline and online from one place with LynkPOS while stock stays right on every device and the books follow by themselves so the owner sees the whole day at once without typing anything twice at night";
const body = (): BlBlock[] => [{ k: "heading", level: 2, text: "What is new" }, { k: "paragraph", text: FORTY },
  { k: "paragraph", text: "See the [plans](/pricing) and [how selling works](/pos)." }, { k: "product", family: "lynkpos" }, { k: "fact", fact: "price", family: "lynkpos", tier: "plus" }];

function desk() {
  const lt = new LiveLetter(STAFF, FACTS);
  lt.testList = ["ana", "cleo", "grace"];
  return lt;
}
/** Signs up and confirms readers r01.. at the given time zone. */
function readers(lt: LiveLetter, n: number, tzMin = 0, list: LtList = "product", from = 1): string[] {
  const out: string[] = [];
  for (let k = from; k < from + n; k++) { const ref = `r${String(k).padStart(2, "0")}`; lt.subscribe(ref, [list], "en", tzMin, true, T0 - 2 * DAY); lt.confirm(ref, T0 - 2 * DAY + HOUR); out.push(ref); }
  return out;
}
/** An issue written by Johnny, approved by Ana, tested to the staff list: ready to send. */
function ready(lt: LiveLetter, at = T0, list: LtList = "product", subject = "LynkPOS now sells offline and online"): string {
  const id = lt.create("johnny", at, { list, subject, preheader: "One place for the counter and the web", blocks: body() }).id!;
  assert.ok(lt.submit("johnny", at, id).ok);
  assert.ok(lt.review("ana", at, id, true).ok);
  assert.ok(lt.test("johnny", at, id, ["ana", "grace"]).ok);
  return id;
}

test("LTR-01: nobody is on the list until they confirm by email, and the answer never gives away who is already there", () => {
  const lt = desk();
  assert.equal(lt.subscribe("r01", ["product"], "en", 0, false, T0).why, "consent");          // consent is never pre-ticked
  assert.deepEqual(lt.subscribe("r01", ["product"], "en", 0, true, T0), { ok: true, mail: true });
  assert.equal(lt.reader("r01")!.state, "pending");
  //   a second try 30 minutes later is inside the 60-minute wait: no second confirmation mail.
  assert.deepEqual(lt.subscribe("r01", ["product"], "en", 0, true, T0 + 30 * MIN), { ok: true, mail: false });
  //   the click after 49 hours is past the 48-hour window.
  assert.equal(lt.confirm("r01", T0 + 49 * HOUR).why, "expired");
  assert.equal(lt.subscribe("r01", ["product"], "en", 0, true, T0 + 49 * HOUR).mail, true);
  assert.ok(lt.confirm("r01", T0 + 50 * HOUR).ok);
  //   signing up again while confirmed changes nothing and sends nothing; the answer is the same shape as a new sign-up.
  assert.deepEqual(lt.subscribe("r01", ["product"], "en", 0, true, T0 + 51 * HOUR), { ok: true, mail: false });
  assert.equal(lt.reader("r01")!.state, "confirmed");
  assert.equal(lt.subscribe("r02", ["newsletter" as LtList], "en", 0, true, T0).why, "lists");
});

test("LTR-02: no list is ever imported, and a reader who never confirmed gets nothing", () => {
  const lt = desk();
  assert.equal(lt.importList().why, "imports");
  readers(lt, 5);
  lt.subscribe("r06", ["product"], "en", 0, true, T0);                                         // never clicks
  const r = lt.send("grace", T0, ready(lt)).result!;
  //   five confirmed readers delivered, r06 skipped as pending.
  assert.equal(r.sent.length, 5);
  assert.deepEqual(r.skipped, [{ ref: "r06", why: "pending" }]);
});

test("LTR-03: the preference centre changes lists, how often and language, and the event carries no address", () => {
  const lt = desk(); readers(lt, 1);
  assert.ok(lt.prefs("r01", T0, { lists: ["product", "developer"], freq: "monthly", lang: "fr" }).ok);
  const r = lt.reader("r01")!;
  assert.deepEqual([r.lists, r.freq, r.lang], [["product", "developer"], "monthly", "fr"]);
  assert.equal(lt.prefs("r01", T0, { lists: [] }).why, "lists");
  assert.equal(lt.prefs("r01", T0, { freq: "daily" as never }).why, "freq");
  const ev = lt.events.filter((e) => e.type === "LetterPreferencesChanged").at(-1)!;
  assert.deepEqual(ev.payload, { ref: "r01", what: "freq,lang,lists" });
});

test("LTR-04: a pause of 30 days holds every letter, then sending starts again by itself", () => {
  const lt = desk(); readers(lt, 1);
  assert.equal(lt.pause("r01", T0, 45).why, "days");                                          // only 30 or 90
  assert.ok(lt.pause("r01", T0, 30).ok);
  const first = lt.send("grace", T0, ready(lt)).result!;
  assert.deepEqual(first.skipped, [{ ref: "r01", why: "paused" }]);
  assert.deepEqual(lt.resume(T0 + 29 * DAY), []);                                             // day 29: still paused
  assert.deepEqual(lt.resume(T0 + 30 * DAY), ["r01"]);                                         // day 30: back
  const later = lt.send("grace", T0 + 30 * DAY, ready(lt, T0 + 30 * DAY)).result!;
  assert.deepEqual(later.sent.map((s) => s.ref), ["r01"]);
});

test("LTR-05: one click leaves from every letter, twice changes nothing, and only the person signing up again comes back", () => {
  const lt = desk(); readers(lt, 1);
  const h = lt.headers("l1", "https://lynkomni.com/letter/leave?t=sample", "leave@news.lynkomni.com");
  assert.equal(h["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");
  assert.equal(h["List-Unsubscribe"], "<https://lynkomni.com/letter/leave?t=sample>, <mailto:leave@news.lynkomni.com>");
  assert.ok(lt.unsubscribe("r01", T0).ok); assert.ok(lt.unsubscribe("r01", T0 + MIN).ok);
  assert.equal(lt.events.filter((e) => e.type === "LetterUnsubscribed").length, 1);
  assert.deepEqual(lt.send("grace", T0, ready(lt)).result!.skipped, [{ ref: "r01", why: "unsubscribed" }]);
  //   signing up again starts as pending: nothing is sent until the new click.
  assert.equal(lt.subscribe("r01", ["product"], "en", 0, true, T0 + HOUR).mail, true);
  assert.equal(lt.reader("r01")!.state, "pending");
});

test("LTR-06: a hard bounce stops at once, and three soft bounces stop too", () => {
  const lt = desk(); readers(lt, 2);
  lt.bounce("r01", true, T0);
  lt.bounce("r02", false, T0); lt.bounce("r02", false, T0 + DAY);
  assert.equal(lt.reader("r02")!.state, "confirmed");                                          // two soft: still sent
  lt.bounce("r02", false, T0 + 2 * DAY);                                                        // the third: 3 >= soft_bounce_max 3
  assert.equal(lt.reader("r02")!.state, "bounced");
  assert.deepEqual(lt.send("grace", T0 + 3 * DAY, ready(lt, T0 + 3 * DAY)).result!.skipped.map((s) => s.why), ["bounced", "bounced"]);
  assert.equal(lt.events.filter((e) => e.type === "LetterBounced").length, 2);
});

test("LTR-07: a reader who marks a letter as spam is never sent another", () => {
  const lt = desk(); readers(lt, 6);
  const first = ready(lt); lt.send("grace", T0, first);
  lt.complain("r03", T0 + HOUR);
  const second = lt.send("grace", T0 + DAY, ready(lt, T0 + DAY)).result!;
  //   six readers, one complained: five delivered.
  assert.equal(second.sent.length, 5);
  assert.deepEqual(second.skipped, [{ ref: "r03", why: "complained" }]);
  assert.equal(lt.get(first)!.results.complaints, 1);
});

test("LTR-08: the checks refuse a typed price, a claim, a competitor, a retired name and a broken inside link before review", () => {
  const lt = desk();
  const bad: BlBlock[] = [{ k: "paragraph", text: `${FORTY}. Now only $15 and guaranteed.` }, { k: "paragraph", text: "Better than Mailchimp and LynkLedger. [click here](/nowhere)" }];
  const id = lt.create("johnny", T0, { list: "product", subject: "Hi", blocks: bad }).id!;
  const found = lt.checks(id).map((p) => `${p.level}:${p.check}`).sort();
  //   subject "Hi" has 2 characters (< 10); "$15" typed; "guaranteed" banned; Mailchimp a leader; LynkLedger retired;
  //   /nowhere is not an address (error) and "click here" a vague link (warning).
  assert.deepEqual(found, ["error:banned_words", "error:competitor_names", "error:inside_links", "error:retired_names", "error:subject_length", "error:typed_figures", "warning:link_text"]);
  assert.equal(lt.submit("johnny", T0, id).why, "checks");
  assert.equal(lt.get(id)!.state, "draft");
});

test("LTR-09: the writer never approves their own issue and never sends; an editor who did not write it approves", () => {
  const lt = desk();
  const id = lt.create("johnny", T0, { list: "product", subject: "LynkPOS now sells offline and online", blocks: body() }).id!;
  assert.ok(lt.submit("johnny", T0, id).ok);
  assert.equal(lt.review("johnny", T0, id, true).why, "own_issue");
  assert.equal(lt.review("sam", T0, id, true).why, "role");
  assert.equal(lt.review("ana", T0, id, false).why, "reason");                                // sending back needs a reason
  assert.ok(lt.review("ana", T0, id, true).ok);
  assert.ok(lt.test("johnny", T0, id, ["ana"]).ok);
  assert.equal(lt.send("johnny", T0, id).why, "role");
  assert.ok(lt.send("ana", T0, id).ok);
});

test("LTR-10: sending waits for a test to the staff list on the exact version, and any change needs approval and a test again", () => {
  const lt = desk(); readers(lt, 1);
  const id = lt.create("johnny", T0, { list: "product", subject: "LynkPOS now sells offline and online", blocks: body() }).id!;
  lt.submit("johnny", T0, id); lt.review("ana", T0, id, true);
  assert.equal(lt.send("grace", T0, id).why, "test");
  assert.equal(lt.test("johnny", T0, id, ["r01"]).why, "not_staff");                          // a reader is never a tester
  assert.equal(lt.test("johnny", T0, id, Array.from({ length: 11 }, (_, k) => `s${k}`)).why, "test_list");   // 11 > 10
  assert.ok(lt.test("johnny", T0, id, ["cleo"]).ok);
  assert.ok(lt.edit("johnny", T0, id, { subject: "LynkPOS sells offline and online now" }).ok);
  assert.equal(lt.get(id)!.state, "draft");
  lt.submit("johnny", T0, id); lt.review("ana", T0, id, true);
  assert.equal(lt.send("grace", T0, id).why, "test");                                          // the old test was for the old version
  lt.test("johnny", T0, id, ["cleo"]);
  assert.ok(lt.send("grace", T0, id).ok);
});

test("LTR-11: nothing leaves while SPF, DKIM or DMARC is missing on the sending domain", () => {
  const lt = desk(); readers(lt, 1);
  const id = ready(lt);
  lt.domain = { spf: true, dkim: true, dmarc: false };
  assert.equal(lt.send("grace", T0, id).why, "domain");
  assert.equal(lt.get(id)!.state, "approved");
  lt.domain = { spf: true, dkim: true, dmarc: true };
  assert.ok(lt.send("grace", T0, id).ok);
});

test("LTR-12: every reader is reached in their own daytime: quiet hours are held to their morning", () => {
  //   at 09:00 UTC: UTC is 09:00 (day), UTC-8 is 01:00 (quiet until 08:00 local = 16:00 UTC), UTC+13 is 22:00 (quiet until
  //   08:00 local next day = 19:00 UTC).
  assert.equal(ltQuietUntil(T0, 0), null);
  assert.equal(ltQuietUntil(T0, -480), T0 + 7 * HOUR);
  assert.equal(ltQuietUntil(T0, 780), T0 + 10 * HOUR);
  const lt = desk();
  readers(lt, 1, 0); readers(lt, 1, -480, "product", 2); readers(lt, 1, 780, "product", 3);
  const id = ready(lt);
  const r = lt.send("grace", T0, id).result!;
  assert.deepEqual(r.sent.map((s) => s.ref), ["r01"]);
  assert.deepEqual(r.held.map((h) => [h.ref, h.at - T0]), [["r02", 7 * HOUR], ["r03", 10 * HOUR]]);
  assert.deepEqual(lt.release(T0 + 7 * HOUR).sent.map((s) => s.ref), ["r02"]);
  assert.equal(lt.get(id)!.state, "sending");
  assert.deepEqual(lt.release(T0 + 10 * HOUR).sent.map((s) => s.ref), ["r03"]);
  assert.equal(lt.get(id)!.state, "sent");
});

test("LTR-13: never two letters in one reader's day: the second waits for their next morning", () => {
  const lt = desk(); readers(lt, 1, 0, "product"); lt.prefs("r01", T0, { lists: ["product", "company"] });
  lt.send("grace", T0, ready(lt, T0, "product"));
  const second = ready(lt, T0 + 2 * HOUR, "company", "LynkOmni opens in more countries");
  const r = lt.send("grace", T0 + 2 * HOUR, second).result!;
  //   r01 had one letter on 4 January (UTC): held to 5 January 08:00 UTC = T0 + 23 hours.
  assert.deepEqual(r.held, [{ ref: "r01", at: T0 + 23 * HOUR, why: "today" }]);
  assert.equal(lt.release(T0 + 23 * HOUR).sent.length, 1);
  assert.deepEqual(lt.reader("r01")!.sentDays, ["2027-01-04", "2027-01-05"]);
});

test("LTR-14: a weekly reader gets only the first issue of their week", () => {
  const lt = desk(); readers(lt, 1); lt.prefs("r01", T0, { freq: "weekly" });
  assert.equal(lt.send("grace", T0, ready(lt)).result!.sent.length, 1);
  const two = lt.send("grace", T0 + 2 * DAY, ready(lt, T0 + 2 * DAY)).result!;               // 2 days later: same week
  assert.deepEqual(two.skipped, [{ ref: "r01", why: "frequency" }]);
  const eight = lt.send("grace", T0 + 8 * DAY, ready(lt, T0 + 8 * DAY)).result!;             // 8 days after the first: a new week
  assert.equal(eight.sent.length, 1);
});

test("LTR-15: each reader gets their own language, and English is kept and said where the translation failed", () => {
  const lt = desk();
  lt.subscribe("r01", ["product"], "fr", 0, true, T0); lt.confirm("r01", T0);
  lt.subscribe("r02", ["product"], "sw", 0, true, T0); lt.confirm("r02", T0);
  lt.subscribe("r03", ["product"], "en", 0, true, T0); lt.confirm("r03", T0);
  const id = ready(lt);
  lt.translate(id, ["en", "fr", "sw"], (l) => l === "fr");
  assert.deepEqual(lt.get(id)!.translations, { fr: "machine", sw: "kept_english" });
  const r = lt.send("grace", T0, id).result!;
  assert.deepEqual(r.sent.map((s) => [s.ref, s.lang, s.keptEnglish]), [["r01", "fr", false], ["r02", "en", true], ["r03", "en", false]]);
});

test("LTR-16: a subject test decides only by visits to LynkOmni's own pages, and keeps the editor's subject when they are too few", () => {
  const lt = desk(); readers(lt, 40);
  const id = lt.create("johnny", T0, { list: "product", subject: "LynkPOS now sells offline and online", blocks: body() }).id!;
  lt.edit("johnny", T0, id, { subjectB: "Sell at the counter and online in one place" });
  lt.submit("johnny", T0, id); lt.review("ana", T0, id, true); lt.test("johnny", T0, id, ["ana"]);
  const r = lt.send("grace", T0, id).result!;
  //   40 readers × 1000 bps = 4 for each subject: 8 now (4 a, 4 b), 32 wait 4 hours.
  assert.deepEqual([r.sent.filter((s) => s.variant === "a").length, r.sent.filter((s) => s.variant === "b").length, r.held.length], [4, 4, 32]);
  lt.visit(id, "a"); lt.visit(id, "a"); lt.visit(id, "a");
  for (let k = 0; k < 7; k++) lt.visit(id, "b");
  assert.equal(lt.pickWinner(T0 + 3 * HOUR, id).why, "wait");
  //   a = 3 is below 5: the editor's first subject is kept although b had 7.
  const w = lt.pickWinner(T0 + 4 * HOUR, id).result!;
  assert.equal(lt.get(id)!.winner, "a");
  assert.equal(w.sent.length, 32);
  assert.equal(lt.get(id)!.results.delivered, 40);                                             // 8 + 32
  assert.equal(lt.get(id)!.state, "sent");
});

test("LTR-17: with enough visits on both, the subject with more visits wins and goes to everyone else", () => {
  const lt = desk(); readers(lt, 20);
  const id = lt.create("johnny", T0, { list: "product", subject: "LynkPOS now sells offline and online", blocks: body() }).id!;
  lt.edit("johnny", T0, id, { subjectB: "Sell at the counter and online in one place" });
  lt.submit("johnny", T0, id); lt.review("cleo", T0, id, true); lt.test("johnny", T0, id, ["cleo"]);
  //   20 × 1000 bps = 2 each: 4 now, 16 wait.
  assert.equal(lt.send("grace", T0, id).result!.held.length, 16);
  for (let k = 0; k < 6; k++) lt.visit(id, "a");
  for (let k = 0; k < 9; k++) lt.visit(id, "b");
  lt.pickWinner(T0 + 4 * HOUR, id);
  //   a = 6 and b = 9 both reach 5; 9 > 6: b wins and becomes the subject.
  assert.equal(lt.get(id)!.winner, "b");
  assert.equal(lt.get(id)!.subject, "Sell at the counter and online in one place");
});

test("LTR-18: results have no opens, and every figure below 5 stays hidden", () => {
  const lt = desk(); readers(lt, 12);
  const id = ready(lt); lt.send("grace", T0, id);
  lt.bounce("r01", true, T0 + HOUR); lt.bounce("r02", true, T0 + HOUR);
  for (const r of ["r03", "r04", "r05", "r06", "r07"]) lt.unsubscribe(r, T0 + 2 * HOUR);
  //   delivered 12; bounced 2 (< 5, hidden); unsubscribed 5 (shown); complaints 0 (hidden); visits 0 (hidden); no subject B.
  assert.deepEqual(lt.results("grace", id), { delivered: 12, bounced: null, unsubscribed: 5, complaints: null, visitsA: null, visitsB: null });
  assert.equal(lt.results("sam", id), null);                                                   // support has no part
  assert.ok(!("opens" in (lt.results("grace", id) ?? {})));
});

test("LTR-19: once a year every reader is asked Still want this?, and those who do not answer in 30 days leave", () => {
  const lt = desk(); readers(lt, 2);
  //   confirmed at T0 - 2 days + 1 hour; 365 days later is T0 + 363 days + 1 hour.
  assert.deepEqual(lt.reconfirmDue(T0 + 363 * DAY), []);
  assert.deepEqual(lt.reconfirmDue(T0 + 364 * DAY), ["r01", "r02"]);
  assert.deepEqual(lt.reconfirmDue(T0 + 365 * DAY), []);                                       // asked once only
  assert.ok(lt.stillWant("r01", T0 + 370 * DAY).ok);
  assert.deepEqual(lt.lapse(T0 + 393 * DAY), []);                                              // 29 days after asking
  assert.deepEqual(lt.lapse(T0 + 394 * DAY), ["r02"]);                                         // 30 days
  assert.equal(lt.reader("r01")!.state, "confirmed");
  assert.equal(lt.reader("r02")!.state, "lapsed");
});

test("LTR-20: a scheduled issue goes out by itself; staff figures hide small groups; events and the plain text carry no address", () => {
  const lt = desk(); const refs = readers(lt, 7); readers(lt, 2, 0, "developer", 8);
  const id = ready(lt);
  assert.equal(lt.schedule("johnny", T0, id, T0 + DAY).why, "role");
  assert.equal(lt.schedule("grace", T0, id, T0 + 91 * DAY).why, "time");                      // 91 > 90 days
  assert.ok(lt.schedule("grace", T0, id, T0 + DAY).ok);
  assert.deepEqual(lt.tick(T0 + DAY - MIN), []);
  assert.deepEqual(lt.tick(T0 + DAY), [id]);
  assert.equal(lt.get(id)!.results.delivered, 7);                                              // the product list only
  //   9 confirmed (7 + 2): shown; 0 in every other state: hidden.
  assert.deepEqual(lt.counts("grace"), { pending: null, confirmed: 9, paused: null, unsubscribed: null, bounced: null, complained: null, lapsed: null });
  assert.equal(lt.counts("sam"), null);
  assert.ok(lt.events.every((e) => !JSON.stringify(e.payload).includes("@")));
  const text = lt.plainText(id);
  assert.ok(text.includes("plans (https://lynkomni.com/pricing)") && text.includes("LynkPOS (https://lynkomni.com/pos)"));
  assert.ok(text.includes("lynkpos plus: 1500"));                                             // the live price in whole cents
  assert.deepEqual(lt.archive().map((i) => i.key), [id]);
  assert.equal(refs.length, 7);
  assert.equal(ltLocal(T0, 0).day, "2027-01-04");
  assert.equal(ltErrors(ltChecks(lt.get(id)!, FACTS)).length, 0);
});
