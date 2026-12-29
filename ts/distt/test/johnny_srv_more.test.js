/** Johnny's SRV-02 to SRV-19 (catch-up 4, beat the leader for LynkSurvey): attributes rated beside the score and their key drivers,
 *  topics in comments found by the business's own words (a comment's feeling only from its score), suggested topics, customers who
 *  may leave, and action plans for branches whose change counts only when it is bigger than its margin. At an invented sample
 *  organisation. SRV-02 to SRV-18 use LynkSurvey alone; SRV-19 joins LynkCRM's service desk. Every expected figure is worked by
 *  hand beside it (TST-001). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveFeedback, fbCasesFor, fbMentions } from "../src/feedlive.js";
import { LiveInbox } from "../src/inboxlive.js";
import { LiveService, sampleCalendar } from "../src/servicelive.js";
/** The organisation: Global, EMEA and APAC, France and Japan, the Paris, Lyon and Tokyo branches; its people. */
function org(cases = null) {
    const F = new LiveFeedback(cases);
    const u = (id, parent, kind) => assert.ok(F.addUnit({ id, name: `${id} (sample)`, parent, kind }).ok, id);
    u("g", null, "global");
    u("emea", "g", "region");
    u("apac", "g", "region");
    u("fr", "emea", "country");
    u("jp", "apac", "country");
    u("paris", "fr", "branch");
    u("lyon", "fr", "branch");
    u("tokyo", "jp", "branch");
    const p = (id, role, unit) => F.addPerson({ id, name: `${id} (sample)`, role, unit });
    p("owner", "owner", "g");
    p("amara", "cx_lead", "g");
    p("ben", "cx_lead", "g");
    p("elena", "unit_lead", "emea");
    p("kenji", "unit_lead", "apac");
    p("ana", "analyst", "fr");
    p("paul", "follow_up", "paris");
    return F;
}
const CSAT_TEXT = { intro: "Thank you for shopping (sample).", score: "How satisfied were you? (sample)", reason: "What is it mostly about? (sample)", comment: "Anything else? (sample)" };
/** An anonymous checkout satisfaction survey (1 to 5) in English and French with three attributes, built by Amara, approved by Ben. */
function checkout(F, attrs = ["speed", "staff", "price"], langs = ["en", "fr"]) {
    const s = F.build("amara", { name: "Checkout CSAT (sample)", kind: "transaction", metric: "csat", languages: langs, anonymous: true, day: "2027-02-01" }).id;
    for (const a of attrs)
        assert.ok(F.addAttribute("amara", s, a).ok, a);
    for (const l of langs) {
        for (const [k, v] of Object.entries(CSAT_TEXT))
            assert.ok(F.write("amara", s, l, k, `${v} [${l}]`).ok);
        for (const a of attrs)
            assert.ok(F.write("amara", s, l, `attr:${a}`, `How was the ${a}? (sample) [${l}]`).ok);
    }
    assert.ok(F.submit("amara", s).ok);
    assert.ok(F.approve("ben", s).ok);
    return s;
}
/** The 20 Paris answers of 10 February 2027: [score, speed, staff, price, comment, language]; 0 means not rated.
 *  Speed: rows 1 to 10 high (5), 11 to 16 low (1), 17 to 20 middle (3). Staff: high on 1 to 12, 17, 18; low on 13 and 14. Price: high on
 *  1 to 13; low on 14 to 18; not rated on 19 and 20. Good (4 and 5): rows 1 to 9, 11, 17 and 18 = 12 of 20. */
const FEB = [
    [5, 5, 5, 5, "Friendly staff, quick checkout", "en"], [5, 5, 5, 5, "The staff were friendly", "en"], [5, 5, 5, 5, "Friendly team", "en"], [5, 5, 5, 5, "Personnel aimable", "fr"],
    [5, 5, 5, 5, "Great price", "en"], [5, 5, 5, 5, "Nice music", "en"], [5, 5, 5, 5, "", "en"], [5, 5, 5, 5, "", "en"], [5, 5, 5, 5, "", "en"],
    [2, 5, 5, 5, "I had to wait too long", "en"], [4, 1, 5, 5, "Slow but fine", "en"], [2, 1, 5, 5, "Trop d'attente", "fr"], [2, 1, 1, 5, "Long queue and rude staff", "en"],
    [1, 1, 1, 1, "Waited forever, too expensive", "en"], [3, 1, 0, 1, "待ち時間が長い", "ja"], [3, 1, 0, 1, "", "en"], [5, 3, 5, 1, "Fair prices", "en"], [4, 3, 5, 1, "Prices are fine", "en"],
    [3, 3, 0, 0, "Expensive", "en"], [1, 3, 0, 0, "", "en"],
];
function february(F, s, unit = "paris", day = "2027-02-10", rows = FEB) {
    for (const [score, speed, staff, price, comment, lang] of rows) {
        const ratings = {};
        if (speed)
            ratings["speed"] = speed;
        if (staff)
            ratings["staff"] = staff;
        if (price)
            ratings["price"] = price;
        assert.ok(F.answer({ survey: s, unit, lang }, { score, comment, ratings }, day).ok);
    }
}
const TOPICS = (F) => {
    const add = (name, words) => F.addTopic("amara", { name, words }, "2027-02-11").id;
    return {
        waiting: add("Waiting", { en: ["wait*", "slow", "queue"], fr: ["attente", "lent*"], ja: ["待"] }),
        staff: add("Staff", { en: ["staff", "friendly", "rude", "team"], fr: ["personnel", "aimable"] }),
        price: add("Price", { en: ["price*", "expensive"], fr: ["prix", "cher"] }),
    };
};
test("SRV-02 attributes are questions too: written in every language before the survey goes live", () => {
    const F = org();
    const s = F.build("amara", { name: "Checkout CSAT (sample)", kind: "transaction", metric: "csat", languages: ["en", "fr"], anonymous: true, day: "2027-02-01" }).id;
    assert.equal(F.addAttribute("elena", s, "speed").why, "role");
    assert.equal(F.addAttribute("amara", s, "Speed").why, "attribute", "small letters, numbers and underscores");
    for (const a of ["speed", "staff", "price"])
        assert.ok(F.addAttribute("amara", s, a).ok);
    assert.equal(F.addAttribute("amara", s, "speed").why, "attribute", "once");
    for (const [k, v] of Object.entries(CSAT_TEXT))
        for (const l of ["en", "fr"])
            F.write("amara", s, l, k, v);
    // Fixed questions written: 4 anonymous keys × 2 languages. Still to write: 3 attributes × 2 languages = 6.
    assert.equal(F.missing(s).length, 6);
    assert.deepEqual(F.submit("amara", s), { ok: false, why: "translations", value: 6 });
    for (const a of ["speed", "staff", "price"]) {
        F.write("amara", s, "en", `attr:${a}`, `How was the ${a}? (sample)`);
        F.write("amara", s, "fr", `attr:${a}`, `Et le ${a} ? (sample)`);
    }
    assert.equal(F.write("amara", s, "en", "attr:parking", "x").why, "key", "only the survey's own attributes");
    assert.ok(F.submit("amara", s).ok);
    assert.equal(F.addAttribute("amara", s, "parking").why, "state", "a survey sent for approval does not change");
    // At most 12 attributes on a survey.
    const t = F.build("amara", { name: "Big (sample)", kind: "relationship", metric: "nps", languages: ["en"], anonymous: false, day: "2027-02-01" }).id;
    for (let i = 0; i < 12; i++)
        assert.ok(F.addAttribute("amara", t, `a${i}`).ok);
    assert.equal(F.addAttribute("amara", t, "a12").why, "attributes_limit");
});
test("SRV-03 ratings are checked: only the survey's attributes, whole numbers from 1 to 5, and never required", () => {
    const F = org();
    const s = checkout(F);
    const a = (ratings) => F.answer({ survey: s, unit: "paris", lang: "en" }, { score: 4, ratings }, "2027-02-10").why;
    assert.equal(a({ parking: 3 }), "rating");
    assert.equal(a({ speed: 0 }), "rating");
    assert.equal(a({ speed: 6 }), "rating");
    assert.equal(a({ speed: 2.5 }), "rating");
    assert.equal(a({ speed: 5, staff: 1 }), undefined);
    assert.equal(a({}), undefined, "a customer may rate nothing");
    assert.deepEqual(F.answers.map((x) => x.ratings), [{ speed: 5, staff: 1 }, {}]);
});
test("SRV-04 key drivers: speed is the one to fix first, price is a strength, staff has too few low ratings to judge", () => {
    const F = org();
    const s = checkout(F);
    february(F, s);
    // Speed: high on rows 1–10, of which 1–9 good → 9/10 = 900; low on rows 11–16, of which only row 11 good → 1/6 = 166.67 → 167.
    //   Impact 900 − 167 = 733 (73.3 points). Rated 20, high 10 → performance 10/20 = 500 (50.0%). 733 ≥ 150 and 500 < 700 → fix first.
    // Price: high on rows 1–13, good 1–9 and 11 = 10 → 10/13 = 769.23 → 769; low on rows 14–18, good 17 and 18 → 2/5 = 400.
    //   Impact 769 − 400 = 369. Rated 18, high 13 → 13/18 = 722.2 → 722 ≥ 700 → keep.
    // Staff: high on 14 rows, low on only 2 (rows 13, 14) < 5 → no impact; rated 16, high 14 → 875. Without an impact, no place.
    const d = F.drivers("ana", { surveys: [s], unit: "paris" }, "2027-02-12");
    assert.equal(d.n, 20);
    assert.deepEqual(d.rows, [
        { attr: "speed", rated: 20, nHigh: 10, nLow: 6, impact: 733, performance: 500, quadrant: "fix_first" },
        { attr: "price", rated: 18, nHigh: 13, nLow: 5, impact: 369, performance: 722, quadrant: "keep" },
        { attr: "staff", rated: 16, nHigh: 14, nLow: null, impact: null, performance: 875, quadrant: null },
    ]);
});
test("SRV-05 drivers follow the viewer's part of the organisation and every look is logged", () => {
    const F = org();
    const s = checkout(F);
    february(F, s);
    assert.equal(F.drivers("kenji", { surveys: [s], unit: "paris" }, "2027-02-12"), null, "APAC's lead never sees Paris");
    assert.equal(F.drivers("paul", { surveys: [s], unit: "paris" }, "2027-02-12"), null, "a follow-up person sees only their follow-ups");
    assert.ok(F.drivers("elena", { surveys: [s], unit: "emea" }, "2027-02-12"));
    assert.deepEqual(F.log.filter((l) => l.what === "drivers").map((l) => [l.by, l.ok]), [["kenji", false], ["paul", false], ["elena", true]]);
    // Lyon has no answers: every figure is hidden, nothing is guessed.
    assert.deepEqual(F.drivers("elena", { surveys: [s], unit: "lyon" }, "2027-02-12").rows.map((r) => [r.attr, r.rated, r.impact, r.quadrant]), [["price", null, null, null], ["speed", null, null, null], ["staff", null, null, null]]);
});
test("SRV-06 topics in comments: Waiting, Price and Staff, each with its result and how customers felt by their scores", () => {
    const F = org();
    const s = checkout(F);
    february(F, s);
    TOPICS(F);
    // Comments: rows 1–6, 10–15, 17–19 = 15.
    // Waiting: rows 10 (wait*), 11 (slow), 12 (attente, French), 13 (queue), 14 (waited), 15 (待, found anywhere: written without spaces) = 6.
    //   Good: row 11 only → 1/6 → 167. Feeling by score: 2 neg, 4 pos, 2 neg, 2 neg, 1 neg, 3 neutral → 1 positive, 1 neutral, 4 negative.
    // Price: rows 5 (price), 14 (expensive), 17 (prices), 18 (prices), 19 (expensive) = 5. Good: 5, 17, 18 → 3/5 = 600. 3 pos, 1 neutral (19), 1 neg (14).
    // Staff: rows 1, 2, 3 (team), 4 (personnel, French), 13 (rude, staff) = 5. Good: 1–4 → 4/5 = 800. 4 positive, 1 negative.
    // No topic: row 6 ("Nice music") = 1, below 5 → hidden.
    const r = F.topicResults("ana", { surveys: [s], unit: "paris" }, "2027-02-12");
    assert.deepEqual([r.comments, r.none], [15, null]);
    assert.deepEqual(r.rows.map((x) => [x.name, x.n, x.value, x.sentiment]), [
        ["Waiting", 6, 167, { positive: 1, neutral: 1, negative: 4 }],
        ["Price", 5, 600, { positive: 3, neutral: 1, negative: 1 }],
        ["Staff", 5, 800, { positive: 4, neutral: 0, negative: 1 }],
    ]);
    assert.deepEqual(r.rows[0].comments, ["I had to wait too long", "Slow but fine", "Trop d'attente", "Long queue and rude staff", "Waited forever, too expensive", "待ち時間が長い"]);
});
test("SRV-07 topics are hidden below 5 mentions and comments never carry anyone", () => {
    const F = org();
    const s = checkout(F);
    february(F, s);
    TOPICS(F);
    F.addTopic("amara", { name: "Music", words: { en: ["music"] } }, "2027-02-11");
    F.addTopic("amara", { name: "Parking", words: { en: ["parking"] } }, "2027-02-11");
    const r = F.topicResults("ana", { surveys: [s], unit: "paris" }, "2027-02-12");
    const music = r.rows.find((x) => x.name === "Music"), parking = r.rows.find((x) => x.name === "Parking");
    assert.deepEqual([music.n, music.hidden, music.value, music.comments], [null, true, null, []], "1 mention: hidden");
    assert.deepEqual([parking.n, parking.hidden], [0, false], "none: shown as none");
    assert.ok(F.answers.every((a) => a.contact === null), "an anonymous survey's answers carry nobody");
    // Lyon has 3 comments: below 5, no topic shows anything.
    february(F, s, "lyon", "2027-02-10", FEB.slice(9, 12));
    // Waiting: wait, slow, attente = 3 → hidden; the rest none. Hidden ones come last, the rest by name.
    assert.deepEqual(F.topicResults("elena", { surveys: [s], unit: "lyon" }, "2027-02-12").rows.map((x) => [x.name, x.n]), [["Music", 0], ["Parking", 0], ["Price", 0], ["Staff", 0], ["Waiting", null]]);
    assert.equal(fbMentions("Le prix est trop cher", ["price*", "prix"]), true, "a topic's words in every language");
    // Matching: whole words in spaced languages, a * stem, anywhere in languages written without spaces.
    assert.equal(fbMentions("Staffing issues", ["staff"]), false);
    assert.equal(fbMentions("Staffing issues", ["staff*"]), true);
    assert.equal(fbMentions("ＷＡＩＴ", ["wait"]), true, "the same letters however they were typed");
    assert.equal(fbMentions("排队太久了", ["排队"]), true);
});
test("SRV-08 suggested topics: words in at least 5 comments that no topic covers, for a person to add", () => {
    const F = org();
    const s = checkout(F);
    const notes = ["Parking was full", "No parking nearby", "PARKING, again!", "parking lot closed", "Great parking", "Parking ok, lot full", "Card reader slow"];
    for (const c of notes)
        F.answer({ survey: s, unit: "paris", lang: "en" }, { score: 3, comment: c }, "2027-02-10");
    // "parking" is in 6 comments; "full" in 2, "lot" is under 4 letters; nothing else reaches 5.
    assert.deepEqual(F.suggestTopics("ana", { surveys: [s], unit: "paris" }, "2027-02-12"), [{ word: "parking", n: 6 }]);
    F.addTopic("amara", { name: "Parking", words: { en: ["parking"] } }, "2027-02-12");
    assert.deepEqual(F.suggestTopics("ana", { surveys: [s], unit: "paris" }, "2027-02-12"), [], "covered now");
    assert.equal(F.suggestTopics("kenji", { surveys: [s], unit: "paris" }, "2027-02-12"), null);
});
test("SRV-09 topics are the business's own and checked", () => {
    const F = org();
    assert.equal(F.addTopic("elena", { name: "Waiting", words: { en: ["wait"] } }, "2027-02-11").why, "role", "a unit lead does not build");
    assert.ok(F.addTopic("ana", { name: "Waiting", words: { en: ["wait"] } }, "2027-02-11").ok, "an analyst does");
    assert.equal(F.addTopic("amara", { name: "Waiting", words: { en: ["queue"] } }, "2027-02-11").why, "name");
    assert.equal(F.addTopic("amara", { name: "Empty", words: { en: [" ", ""] } }, "2027-02-11").why, "words");
    assert.equal(F.addTopic("amara", { name: "Many", words: { en: Array.from({ length: 31 }, (_, i) => `w${i}`) } }, "2027-02-11").why, "words", "30 words at most");
    for (let i = 1; i < 50; i++)
        assert.ok(F.addTopic("amara", { name: `T${i}`, words: { en: [`w${i}`] } }, "2027-02-11").ok);
    assert.equal(F.addTopic("amara", { name: "T50", words: { en: ["x"] } }, "2027-02-11").why, "topics_limit", "50 topics at most");
    assert.ok(F.removeTopic("amara", F.topics[0].id).ok);
    assert.equal(F.topics.length, 49);
});
/** A relationship NPS survey in English for named customers, live, built by Amara and approved by Ben. */
function nps(F, name = "Relationship NPS (sample)", attrs = []) {
    const s = F.build("amara", { name, kind: "relationship", metric: "nps", languages: ["en"], anonymous: false, day: "2027-01-02" }).id;
    for (const a of attrs)
        F.addAttribute("amara", s, a);
    for (const [k, v] of Object.entries({ ...CSAT_TEXT, contact_ok: "May we contact you? (sample)" }))
        F.write("amara", s, "en", k, v);
    for (const a of attrs)
        F.write("amara", s, "en", `attr:${a}`, `How was the ${a}? (sample)`);
    assert.ok(F.submit("amara", s).ok);
    assert.ok(F.approve("ben", s).ok);
    return s;
}
function ask(F, s, contact, day, score, contactOk) {
    const sent = F.invite("amara", s, [contact], day).sent;
    assert.equal(sent.length, 1, `${contact} on ${day}`);
    assert.ok(F.answer({ invite: sent[0] }, { score, contactOk }, day).ok);
}
test("SRV-10 customers who may leave: a big fall, or a bad answer whose follow-up is still open", () => {
    const F = org();
    const s = nps(F);
    for (const c of ["c1", "c2", "c3", "c4"])
        F.addContact({ id: c, unit: "paris", lang: "en" });
    // January, then again 60 days later (the contact rules allow it: more than 30 days apart, 2 in 90 days).
    ask(F, s, "c1", "2027-01-08", 9, false);
    ask(F, s, "c1", "2027-03-09", 4, true); // 9 → 4: a fall of 5 ≥ 3 → maybe leaving (drop)
    ask(F, s, "c2", "2027-01-08", 7, false);
    ask(F, s, "c2", "2027-03-09", 6, true); // 7 → 6: a fall of 1; 6 is bad with consent → follow-up open
    ask(F, s, "c3", "2027-01-08", 9, false);
    ask(F, s, "c3", "2027-03-09", 3, false); // no consent to be contacted: never listed
    ask(F, s, "c4", "2027-01-08", 5, false);
    ask(F, s, "c4", "2027-03-09", 4, true); // 5 → 4, follow-up closed below: not listed
    const fu4 = F.follows.find((f) => f.contact === "c4");
    assert.ok(F.closeFollow("paul", fu4.id, { outcome: "explained", note: "Called back (sample).", told: true }, "2027-03-10").ok);
    assert.deepEqual(F.atRisk("elena", "emea", "2027-03-10").map((r) => [r.contact, r.score, r.previous, r.why]), [["c1", 4, 9, "drop"], ["c2", 6, 7, "open_follow_up"]]);
    assert.equal(F.atRisk("ana", "fr", "2027-03-10"), null, "an analyst does not follow up");
    assert.equal(F.atRisk("kenji", "paris", "2027-03-10"), null);
    const fu2 = F.follows.find((f) => f.contact === "c2");
    F.closeFollow("paul", fu2.id, { outcome: "fixed", note: "Sorted (sample).", told: true }, "2027-03-11");
    assert.deepEqual(F.atRisk("elena", "emea", "2027-03-11").map((r) => r.contact), ["c1"], "c1 fell by 5: still worth a call");
    assert.deepEqual(F.log.filter((l) => l.what === "at_risk").map((l) => l.ok), [true, false, false, true]);
});
test("SRV-11 anonymous answers count in drivers and topics but never make anyone a customer who may leave", () => {
    const F = org();
    const s = checkout(F);
    february(F, s);
    TOPICS(F);
    assert.ok(F.drivers("ana", { surveys: [s], unit: "paris" }, "2027-02-12").rows[0].impact > 0);
    assert.ok(F.topicResults("ana", { surveys: [s], unit: "paris" }, "2027-02-12").rows[0].n > 0);
    assert.deepEqual(F.atRisk("amara", "g", "2027-02-12"), [], "20 answers, 6 of them bad, nobody listed");
    assert.equal(F.follows.length, 0, "and no follow-up: nobody to call");
});
/** Elena's plan for Paris: faster checkouts, target 75.0% satisfied, one action for Ana due 20 March. */
function speedPlan(F, s) {
    const id = F.makePlan("elena", { unit: "paris", surveys: [s], focus: { kind: "driver", id: "speed" }, title: "Faster checkouts (sample)", target: 750 }, "2027-02-20").id;
    const act = F.addAction("elena", id, { text: "Open a second till at lunch (sample)", owner: "ana", due: "2027-03-20" }).id;
    return { id, act };
}
test("SRV-12 an action plan: made by the region's lead, approved by someone else, its baseline kept, closed only when its actions are", () => {
    const F = org();
    const s = checkout(F);
    february(F, s);
    const { id, act } = speedPlan(F, s);
    assert.ok(F.submitPlan("elena", id).ok);
    assert.equal(F.approvePlan("elena", id, "2027-03-01").why, "own");
    assert.equal(F.approvePlan("kenji", id, "2027-03-01").why, "role", "APAC's lead does not see Paris");
    assert.equal(F.approvePlan("ana", id, "2027-03-01").why, "role", "an analyst does not approve");
    assert.ok(F.approvePlan("amara", id, "2027-03-01").ok);
    // Baseline: the 90 days before 1 March (1 Dec to 28 Feb): the 20 February answers, 12 good → 600.
    // Margin: z² × G(n − G) / n³ = 1.96² × 12 × 8 / 20³ in tenths: 3,841,600 × 96 / 8,000 = 46,099.2 → √ = 214.71 → 215.
    const pl = F.plan(id);
    assert.deepEqual([pl.state, pl.start, pl.baseline], ["active", "2027-03-01", { n: 20, value: 600, margin: 215 }]);
    assert.equal(F.closePlan("elena", id, "2027-03-30").why, "actions_open");
    assert.equal(F.doneAction("paul", id, act, "2027-03-15").why, "role", "only its owner or the plan's maker");
    assert.ok(F.doneAction("ana", id, act, "2027-03-15").ok);
    // March: 20 answers, 17 good → 850 (margin 3,841,600 × 17 × 3 / 8,000 = 24,490.2 → √ = 156.49 → 156).
    // Change 850 − 600 = +250; its margin √(3,841,600 × (96 + 51) / 8,000) = √70,589.4 = 265.69 → 266. 250 < 266: not proven yet.
    const march = Array.from({ length: 20 }, (_, i) => [i < 17 ? 5 : 2, 5, 5, 5, "", "en"]);
    february(F, s, "paris", "2027-03-25", march);
    assert.ok(F.closePlan("elena", id, "2027-03-30").ok);
    assert.deepEqual(F.plan(id).after, { n: 20, value: 850, margin: 156, diff: 250, changeMargin: 266, real: false });
});
test("SRV-13 plans are checked: who makes them, what they focus on, the target, each action's owner and due day", () => {
    const F = org();
    const s = checkout(F);
    TOPICS(F);
    const make = (by, o) => F.makePlan(by, { unit: "paris", surveys: [s], focus: { kind: "driver", id: "speed" }, title: "Plan (sample)", target: 700, ...o }, "2027-02-20").why;
    assert.equal(make("ana", {}), "role", "an analyst does not make plans");
    assert.equal(make("paul", {}), "role");
    assert.equal(make("kenji", {}), "role", "not his part");
    assert.equal(make("elena", { focus: { kind: "driver", id: "parking" } }), "focus");
    assert.equal(make("elena", { focus: { kind: "topic", id: "top-999" } }), "focus");
    assert.equal(make("elena", { target: 1001 }), "target", "a share is 0 to 1,000 tenths");
    assert.equal(make("elena", { target: -1 }), "target");
    assert.equal(make("elena", { title: " " }), "name");
    const id = F.makePlan("elena", { unit: "paris", surveys: [s], focus: { kind: "reason", id: "price" }, title: "Clearer prices (sample)", target: 700 }, "2027-02-20").id;
    assert.equal(F.submitPlan("elena", id).why, "actions", "a plan needs at least one action");
    assert.equal(F.addAction("elena", id, { text: "x", owner: "kenji", due: "2027-03-01" }).why, "owner", "an owner who sees the unit");
    assert.equal(F.addAction("elena", id, { text: "x", owner: "ana", due: "next week" }).why, "due");
    for (let i = 0; i < 20; i++)
        assert.ok(F.addAction("elena", id, { text: `Step ${i} (sample)`, owner: "ana", due: "2027-03-01" }).ok);
    assert.equal(F.addAction("elena", id, { text: "21", owner: "ana", due: "2027-03-01" }).why, "actions_limit");
    assert.ok(F.submitPlan("elena", id).ok);
    assert.equal(F.sendBackPlan("elena", id).why, "role", "never by its maker");
    assert.ok(F.sendBackPlan("amara", id).ok);
    assert.equal(F.dropPlan("elena", id, " ", "2027-02-21").why, "reason");
    assert.ok(F.dropPlan("elena", id, "Merged into the speed plan (sample)", "2027-02-21").ok);
    assert.equal(F.submitPlan("elena", id).why, "state", "a dropped plan stays dropped");
});
test("SRV-14 late actions show for the people who see the plan, until they are done or dropped with a reason", () => {
    const F = org();
    const s = checkout(F);
    const { id, act } = speedPlan(F, s);
    const second = F.addAction("elena", id, { text: "Train two more cashiers (sample)", owner: "elena", due: "2027-03-10" }).id;
    F.submitPlan("elena", id);
    F.approvePlan("amara", id, "2027-03-01");
    assert.deepEqual(F.lateActions("elena", "2027-03-15").map((x) => [x.action, x.due]), [[second, "2027-03-10"]], "only the one past its day");
    assert.deepEqual(F.lateActions("elena", "2027-03-21").map((x) => x.action), [act, second]);
    assert.deepEqual(F.lateActions("kenji", "2027-03-21"), [], "not his part");
    assert.equal(F.dropAction("elena", id, second, "").why, "reason");
    assert.ok(F.dropAction("elena", id, second, "Hired instead (sample)").ok);
    assert.ok(F.doneAction("elena", id, act, "2027-03-22").ok, "the plan's maker may mark it done");
    assert.deepEqual(F.lateActions("elena", "2027-03-30"), []);
    assert.ok(F.closePlan("elena", id, "2027-03-30").ok, "every action done or dropped");
    assert.deepEqual(F.plan(id).after.value, null, "no March answers: nothing to compare, nothing guessed");
    assert.equal(F.plan(id).after.real, false);
});
test("SRV-15 a change counts as real only when it is bigger than its margin", () => {
    const F = org();
    const s = checkout(F);
    february(F, s);
    const { id, act } = speedPlan(F, s);
    F.submitPlan("elena", id);
    F.approvePlan("amara", id, "2027-03-01");
    F.doneAction("ana", id, act, "2027-03-10");
    // March and April: 40 answers, 36 good → 900. Change +300. Margin √(3,841,600 × (96/8,000 + 144/64,000)) = √(3,841,600 × 0.01425)
    // = √54,742.8 = 233.97 → 234. 300 > 234: real. After's own margin: 3,841,600 × 36 × 4 / 64,000 = 8,643.6 → √ = 92.97 → 93.
    february(F, s, "paris", "2027-04-02", Array.from({ length: 40 }, (_, i) => [i < 36 ? 5 : 1, 5, 5, 5, "", "en"]));
    assert.ok(F.closePlan("elena", id, "2027-04-30").ok);
    assert.deepEqual(F.plan(id).after, { n: 40, value: 900, margin: 93, diff: 300, changeMargin: 234, real: true });
    assert.deepEqual(F.log.filter((l) => l.what.startsWith("plan_")).map((l) => [l.what, l.by]), [["plan_made", "elena"], ["plan_approved", "amara"], ["plan_done", "elena"]]);
});
test("SRV-16 drivers on an NPS survey: impact in points of NPS", () => {
    const F = org();
    const s = nps(F, "NPS with speed (sample)", ["speed"]);
    // 10 rate speed high: 6 promoters, 3 passives, 1 detractor → (6 − 1)/10 = 500. 5 rate it low: 1 passive, 4 detractors → −4/5 = −800.
    // Impact 500 − (−800) = 1,300 (130 points). Rated 15, high 10 → 10/15 = 666.67 → 667 < 700 → fix first.
    const rows = [[10, 5], [10, 5], [9, 5], [9, 4], [9, 4], [10, 4], [8, 5], [7, 4], [8, 4], [3, 5], [7, 1], [2, 1], [4, 2], [0, 1], [6, 2]];
    for (const [score, speed] of rows)
        assert.ok(F.answer({ survey: s, unit: "tokyo", lang: "en" }, { score, ratings: { speed } }, "2027-02-10").ok);
    assert.deepEqual(F.drivers("kenji", { surveys: [s], unit: "apac" }, "2027-02-12").rows, [{ attr: "speed", rated: 15, nHigh: 10, nLow: 5, impact: 1300, performance: 667, quadrant: "fix_first" }]);
    // Before 10 February there is nothing: every figure hidden.
    assert.deepEqual(F.drivers("kenji", { surveys: [s], unit: "apac", to: "2027-02-09" }, "2027-02-12").rows[0].impact, null);
});
test("SRV-17 attribute questions keep their {placeholders} in every language and the customer reads them in theirs", () => {
    const F = org();
    const s = F.build("amara", { name: "Store NPS (sample)", kind: "relationship", metric: "nps", languages: ["en", "fr"], anonymous: false, day: "2027-01-02" }).id;
    F.addAttribute("amara", s, "store");
    for (const l of ["en", "fr"])
        for (const [k, v] of Object.entries({ ...CSAT_TEXT, contact_ok: "May we contact you? (sample)" }))
            F.write("amara", s, l, k, v);
    F.write("amara", s, "en", "attr:store", "How was {store}? (sample)");
    F.write("amara", s, "fr", "attr:store", "Comment était le magasin ? (sample)");
    assert.deepEqual(F.missing(s), [{ lang: "fr", key: "attr:store", why: "placeholders" }]);
    F.write("amara", s, "fr", "attr:store", "Comment était {store} ? (sample)");
    assert.ok(F.submit("amara", s).ok);
    assert.ok(F.approve("ben", s).ok);
    F.addContact({ id: "c9", unit: "paris", lang: "fr" });
    const inv = F.invite("amara", s, ["c9"], "2027-01-08").sent[0];
    assert.equal(F.questions(inv)["attr:store"], "Comment était {store} ? (sample)");
});
test("SRV-18 drivers and topics read several surveys of one measure together, never two measures", () => {
    const F = org();
    const a = checkout(F);
    const b = checkout(F, ["speed"]);
    february(F, a, "paris", "2027-02-10", FEB.slice(0, 10));
    february(F, b, "paris", "2027-02-10", FEB.slice(10).map((r) => [r[0], r[1], 0, 0, r[4], r[5]]));
    // Together the speed ratings are the same 20 as SRV-04: the same impact 733 and performance 500.
    const both = F.drivers("ana", { surveys: [a, b], unit: "paris" }, "2027-02-12");
    assert.deepEqual(both.rows.find((r) => r.attr === "speed"), { attr: "speed", rated: 20, nHigh: 10, nLow: 6, impact: 733, performance: 500, quadrant: "fix_first" });
    const n = nps(F);
    assert.equal(F.drivers("ana", { surveys: [a, n], unit: "paris" }, "2027-02-12"), null, "CSAT and NPS never mix");
    assert.equal(F.topicResults("ana", { surveys: [a, n], unit: "paris" }, "2027-02-12"), null);
});
test("SRV-19 joined with LynkCRM: a customer who may leave because their case is still open, until the desk solves it", () => {
    const inbox = new LiveInbox();
    const S = new LiveService(inbox);
    S.calendars = [{ ...sampleCalendar(), days: [0, 1, 2, 3, 4, 5, 6], open: 0, close: 1440 }];
    S.addAgent({ id: "agent-1", name: "agent-1", role: "agent", skills: ["feedback"], langs: ["en"], entitlements: ["standard"], online: true, calendar: S.calendars[0].id, team: "t1" });
    S.addCategory({ id: "unhappy", skills: ["feedback"], rootCause: false });
    S.addCustomer({ id: "c5", org: "org-c5", entitlement: "standard", calendar: S.calendars[0].id });
    const minuteOf = (day) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), 10) / 60_000;
    const F = org(fbCasesFor(S, { category: { other: "unhappy" }, minuteOf }));
    const s = nps(F);
    F.addContact({ id: "c5", unit: "paris", lang: "en" });
    ask(F, s, "c5", "2027-01-08", 8, false);
    ask(F, s, "c5", "2027-03-09", 6, true); // 8 → 6: a fall of 2 < 3; the follow-up is a case
    const fu = F.follows[0];
    assert.equal(fu.state, "in_case");
    assert.deepEqual(F.atRisk("amara", "g", "2027-03-10").map((r) => [r.contact, r.why]), [["c5", "open_follow_up"]]);
    assert.ok(S.solve(fu.caseId, "agent-1", minuteOf("2027-03-10")).ok);
    assert.ok(F.closeFollow("paul", fu.id, { outcome: "fixed", note: "Sorted on the desk (sample).", told: true }, "2027-03-10").ok);
    assert.deepEqual(F.atRisk("amara", "g", "2027-03-10"), []);
});
