// The account site's sample supplier portal (ts/src/supsample.generated.ts) is exactly what the real engine makes (ts/src/supsample.ts).
// After a change to the supplier portal engine or its sample, run `node tools/supplier_sample.mjs` once ts/dist is built.
import { test } from "node:test";
import assert from "node:assert/strict";
import { suSample } from "../src/supsample.js";
import { SU_SAMPLE } from "../src/supsample.generated.js";
test("the account site's supplier sample is the real engine's output", () => {
    const s = suSample();
    assert.equal(JSON.stringify(s), JSON.stringify(SU_SAMPLE), "stale: run node tools/supplier_sample.mjs");
    // The sample shows every part of the page: a waiting check, an expiring certificate, a won RFQ, an open one with a sealed bid,
    // a release order to confirm and a scorecard.
    assert.equal(s.view.standing, "approved");
    assert.ok(s.view.submissions.some((x) => x.state === "waiting"));
    assert.equal(s.view.certs[0].state, "expiring");
    assert.deepEqual(s.view.invitations.map((e) => e.outcome), ["won", "open"]);
    assert.ok(s.view.releases.some((r) => !r.confirmed));
    assert.deepEqual([s.account.agreements[0].live, s.account.agreements[0].waiting, s.account.invoices[0].state, s.account.auctions[0].rank, s.account.auctions[0].best], [1, true, "held", 2, 270_000]);
    assert.ok(s.view.scorecard && s.view.scorecard.deliveries === 1);
});
