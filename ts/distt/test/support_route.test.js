/** LynkSupport's routing agrees with the server (contract/vectors/support-route.v1.json; SUPPORT, 2026-12-25). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { srChoose, srFamily, srNeeds, srOrder, srRegion } from "../src/supportroute.js";
import { suDesk } from "../src/supportlive.js";
import { SUPPORT_RULES } from "../src/support.generated.js";
const V = JSON.parse(readFileSync("../contract/vectors/support-route.v1.json", "utf8"));
const answer = (a, t, helpers) => {
    const n = srNeeds(a.topic, a.service, a.issue ?? undefined), desk = suDesk(a), { before, ...rest } = t;
    const r = srChoose({ ...rest, desk, skill: n.skill, right: n.right, region: srRegion(t.country), ...(before ? { before } : {}) }, helpers);
    return `${desk}|${n.skill}|${n.right ?? ""}|${r.helper ?? ""}|${r.step}`;
};
test("300 tickets among 60 helpers: the same desk, skill, right, helper and reason as the server", () => { for (const c of V.cases)
    assert.equal(answer(c.ask, c.ticket, V.helpers), c.answer); });
test("the order of a line and the region of a country are the server's", () => { assert.deepEqual([...V.line].sort(srOrder).map((x) => x.n), V.order); for (const [c, r] of Object.entries(V.regions))
    assert.equal(srRegion(c), r); });
test("SUP-22: the app and the server choose the same helper for 5,000 tickets, for the same reason", () => {
    let x = V.many.seed;
    const next = () => { x = (x * 48271) % 2147483647; return x; };
    const R = SUPPORT_RULES.routing, pick = (xs) => xs[next() % xs.length], L = ["en", "fr", "ar", "sw", "pt", "hi"], C = Object.keys(V.regions);
    const issues = R.issues, services = Object.values(R.families).flat(), cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0), skills = [...new Set([...issues.map((i) => i.skill).filter((s) => s !== ""), ...Object.keys(R.families)])].sort(cmp), desks = SUPPORT_RULES.desks.map((d) => d.id);
    const two = (n) => `h${String(n).padStart(2, "0")}`, helpers = [];
    for (let k = 0; k < 60; k++) {
        const c = pick(C), h = { id: two(k), desk: pick(desks), langs: [pick(L), pick(L)], load: next() % 5, last: next() % 1000, hard: next() % 4, wins_bp: next() % 10000, country: c, region: srRegion(c), knows: [`a${next() % 300}`] };
        if (next() % 3)
            h.skills = [...new Set(Array.from({ length: 12 }, () => pick(skills)))].sort(cmp);
        if (next() % 4 === 0)
            h.rights = ["payment_view", "billing_view"];
        if (next() % 3 === 0)
            h.refreshed = [...new Set(Array.from({ length: 6 }, () => pick(issues).id))].sort(cmp);
        helpers.push(h);
    }
    const out = [];
    for (let k = 0; k < V.many.n; k++) {
        const i = next() % 3 ? pick(issues) : null, topic = (i ? i.topic : pick(SUPPORT_RULES.topics)), service = pick(services), side = next() % 5 === 0 ? "external" : "internal", asks = pick(SUPPORT_RULES.asks), country = pick(C);
        const t = { account: `a${next() % 300}`, country, lang: pick(L), hard: next() % 2 === 0, before: next() % 4 === 0 ? two(next() % 60) : null, about: topic === "complaint" ? [two(next() % 60)] : [] };
        const fresh = i && next() % 6 === 0 ? { fresh: i.id } : {};
        out.push(answer({ topic, service, side, asks, issue: i ? i.id : null }, { ...t, ...fresh }, helpers));
    }
    assert.equal(createHash("sha256").update(out.join("\n")).digest("hex"), V.many.sha256);
});
test("every service has its family, and only the health desk helps LynkMedix", () => { assert.equal(srFamily("lynkpos"), "selling"); assert.equal(suDesk({ topic: "technical", side: "internal", asks: "business", service: "lynkmedix" }), "health"); assert.equal(suDesk({ topic: "technical", side: "internal", asks: "business", service: "api" }), "developers"); });
