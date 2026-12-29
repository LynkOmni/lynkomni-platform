/** Work apps, the owner's page (Continue with LynkOmni for organisations): nothing takes effect before the fresh proof, and other people's words are only text. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { WA_WORDS, WorkApps, waSample, workAppsHtml } from "../src/workapps.js";
import { dvFigures } from "../src/devview.js";
import { elProblem } from "../src/elsewhere.js";
const EN = Object.assign({}, ...["web/waysin", "web/permissions"].map((d) => JSON.parse(readFileSync(new URL(`../../../${d}/strings.en.json`, import.meta.url).pathname, "utf8"))));
const t = (k, v = {}) => { assert.ok(EN[k], k); return EN[k].replace(/\{(\w+)\}/g, (_, x) => String(v[x])); };
const look = (owner = true) => ({ t, owner, country: (c) => c, countries: ["KE", "RW"], num: String, notice: (l, x) => `[${l}] ${x}` });
test("every word the page picks by state exists", () => { for (const w of WA_WORDS)
    assert.ok(EN[w], w); });
test("allowing, rules and stopping wait for the proof, and are then written down", () => {
    const w = new WorkApps(waSample(), 3);
    w.act("allow:learn", t);
    assert.equal(w.app("learn").on, false);
    assert.deepEqual(w.wait, { what: "allow", app: "learn" });
    assert.deepEqual(w.proved(t, "Grace", "1 Jan"), { event: "work_app.allowed", app: "Safe Kitchen" });
    assert.equal(w.app("learn").on, true);
    assert.equal(w.proved(t, "Grace", "1 Jan"), null);
    w.input("hours", "8", false);
    w.input("known", "", true);
    w.input("country", "RW", false);
    assert.equal(w.rules.hours, null);
    w.act("rules", t);
    w.proved(t, "Grace", "1 Jan");
    assert.deepEqual(w.rules, { again_min: null, hours: 8, known_device: true, countries: ["RW"] });
    w.act("uncountry:RW", t);
    assert.deepEqual(w.rules.countries, ["RW"]);
    w.act("stop:rota", t);
    w.proved(t, "Grace", "2 Jan");
    assert.equal(w.app("rota").using, 0);
    const h = workAppsHtml(w, look());
    assert.ok(h.includes("Grace stopped Rota Board") && h.includes("[success]"));
    assert.deepEqual(w.changes.map((c) => c.what), ["stopped", "rules", "allowed"]);
});
test("who may use an app changes only when saved, and a connection needs a real address and a secret that then leaves the page", () => {
    const w = new WorkApps(waSample(), 3);
    w.act("open:rota", t);
    w.act("role:rota:staff", t);
    assert.deepEqual(w.app("rota").roles, ["manager", "staff"]);
    w.act("allow:rota", t);
    w.proved(t, "Grace", "1 Jan");
    assert.deepEqual(w.app("rota").roles, ["manager"]);
    w.input("address", "http://10.0.0.1/", false);
    w.input("secret", "12345678", false);
    w.act("connect:rota", t);
    assert.equal(w.wait, null);
    assert.equal(w.told.level, "error");
    w.input("address", "https://app.example.com/scim", false);
    w.act("connect:rota", t);
    w.proved(t, "Grace", "1 Jan");
    assert.deepEqual(w.typed, {});
    const h = workAppsHtml(w, look());
    assert.ok(h.includes(t("pm_wa_told", { n: "3" })) && !h.includes("12345678"));
});
test("only the owner can press anything, and an app's own words stay words", () => {
    const w = new WorkApps([{ ...waSample()[0], name: "<img src=x>" }], 1), h = workAppsHtml(w, look(false));
    assert.ok(h.includes(EN["pm_wa_owner"]) && !h.includes("<img"));
    assert.equal((h.match(/data-wa="(allow|stop|rules)[^>]*(?<! disabled)>/g) ?? []).length, 0);
});
test("an older app needs its SAML name and one address", () => {
    const s = { redirects: ["https://a.example.com/acs"], purpose: "So your books are there", facts: { name: "needs" }, server: false, signOut: "", company: "X", work: "work", stay: false };
    assert.equal(elProblem({ ...s, entity: "https://a.example.com" }), null);
    assert.equal(elProblem({ ...s, entity: "" }), "entity");
    assert.equal(elProblem({ ...s, entity: "https://a.example.com", redirects: [...s.redirects, "https://b.example.com/acs"] }), "entity");
});
test("the developer sees how many said yes, never a number small enough to point at someone", () => { assert.deepEqual(dvFigures({ started: 12, yes: 4, no: 0 }), [["ag_log_started", 12], ["fb_yes", null], ["fb_no", 0]]); assert.deepEqual(dvFigures().map((x) => x[1]), [0, 0, 0]); });
