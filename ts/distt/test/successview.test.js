/** Customer success pages (ts/src/successview.ts) inside the office view: every page draws empty and with the sample (labelled
 *  Sample), no word is missing, health always shows its reasons, the sample's renewal opens with its contraction and churn risk,
 *  the contracted value agrees with LynkAcc, and the buttons go through the engine's rules (nobody approves what they recorded). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { OfficeView } from "../src/officeview.js";
import { CS_PAGES } from "../src/successview.js";
import { NAV } from "../src/navigation.generated.js";
import { keepValue } from "../src/storage.js";
import { ACC_KEEP } from "../src/accview.js";
import { LivePortfolio, PfList } from "../src/portlive.js";
const root = new URL("../../..", import.meta.url).pathname;
const read = (f) => JSON.parse(readFileSync(`${root}/web/${f}/strings.en.json`, "utf8"));
const EN = read("office"), NV = read("navigation"), FD = read("fields"), WK = read("work");
const t = (k, v = {}) => (EN[k] ?? NV[k] ?? FD[k] ?? WK[k] ?? `MISSING:${k}`).replace(/\{(\w+)\}/g, (m, x) => (x in v ? String(v[x]) : m));
const mk = (P) => { keepValue(ACC_KEEP, null); keepValue(`${ACC_KEEP}.sample`, null); return new OfficeView({ t, money: (n) => `$${(n / 100).toFixed(2)}`, icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "owner", user: "u-owner", today: "2026-11-20", taxBp: () => 1800, ...(P ? { portfolio: () => P } : {}) }); };
test("success pages draw empty and with the sample, labelled Sample, with no missing words", () => {
    const P = new LivePortfolio({ today: "2026-11-20", people: new PfList() });
    const v = mk(P);
    for (const p of CS_PAGES) {
        const h = v.cs.draw(p);
        assert.match(h, /data-act="of:cs:sample"/, p);
        assert.ok(!h.includes("MISSING:"), p);
    }
    v.act("of:cs:sample");
    for (const who of ["u-owner", "u-csm", "u-lead", "u-sales", "u-amina"]) {
        v.input("of:cs:who", who);
        for (const p of CS_PAGES) {
            const h = v.cs.draw(p);
            assert.ok(!h.includes("MISSING:"), `${p} ${who}: ${h.match(/MISSING:\w+/)?.[0]}`);
            assert.ok(!/undefined|NaN/.test(h), `${p} ${who}`);
            assert.ok(h.includes(EN["cs_sample_on"]), `${p} is labelled Sample`);
        }
    }
    // The onboarding projects opened in LynkProj's portfolio, one task per step.
    assert.equal(P.projects.length, 2);
    assert.equal(P.tasks.length, 10);
});
test("health is explained, the renewal opens on time with its risks, and the books agree", () => {
    const v = mk();
    v.act("of:cs:sample");
    const X = v.cs.X, today = "2026-11-20";
    const [a, , c] = X.subs;
    // Contoso: 90 of 120 seats (7,500 bp, 70 points: 9 lost), 1 urgent case (8 lost), last call 43 days ago (6 lost): 77, green.
    const h = X.health(a.id, today);
    assert.equal(h.score, 77);
    assert.equal(h.rag, "green");
    assert.match(v.cs.draw("crm_success"), /Only 75% of seats in use: 9 points lost/);
    // Northwind: 8 of 25 seats (3,200 bp, 0 points: 30 lost), 3 cases (20 points: 16 lost), 45 days overdue (0 points: 20 lost),
    // 80 days since the last call (20 points: 12 lost), onboarding not started (full): 100 - 78 = 22, red.
    const hc = X.health(c.id, today);
    assert.equal(hc.score, 22);
    assert.equal(hc.rag, "red");
    // Both renewals opened today: Contoso's end is 90 days out, Northwind's 60.
    assert.equal(X.renewals.length, 2);
    const rn = X.renewals.find((r) => r.sub === c.id);
    assert.deepEqual(rn.risks.map((r) => r.key), ["contraction", "churn"]);
    assert.match(v.cs.draw("crm_renewals"), /Churn: \$7500\.00 at risk/);
    // Every subscription is in LynkAcc and billed once; deferred revenue there is the same figure.
    for (const row of X.ledger())
        assert.ok(row.agrees, row.sub);
    const deferred = X.ledger().reduce((s, r) => s + r.deferred, 0);
    assert.equal(v.acc.books.balance("2520"), deferred);
    assert.match(v.cs.draw("acc_subscriptions"), />Agrees</);
    assert.ok(!v.cs.draw("acc_subscriptions").includes("Differs"));
});
test("nobody approves what they recorded", () => {
    const v = mk();
    v.act("of:cs:sample");
    const r = v.cs.X.renewals[0];
    v.input("of:cs:who", "u-csm");
    v.act(`of:cs:record:${r.id}`);
    v.input("of:cs:f:outcome", "renewed");
    v.act(`of:cs:dorecord:${r.id}`);
    assert.equal(v.cs.note?.ok, true);
    v.act(`of:cs:approve:${r.id}`);
    assert.equal(v.cs.note?.ok, false);
    v.input("of:cs:who", "u-lead");
    v.act(`of:cs:approve:${r.id}`);
    assert.equal(v.cs.note?.ok, true);
    assert.match(v.cs.draw("crm_renewals"), /Value before and after/);
});
