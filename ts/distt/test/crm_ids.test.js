/** Leads and deals open by their own public ids from the identifier registry (owner, 8 December 2026): LOLEAD- and LODEAL-, random
 *  with the check digit, never sequential and never given twice. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
import { LiveLeads } from "../src/leadlive.js";
import { LiveDeals } from "../src/deallive.js";
import { luhnOk } from "../src/idformat.js";
const TEAM = [{ id: "owner", role: "owner", team: "" }, { id: "ana", role: "staff", team: "sales" }];
test("leads and deals carry LOLEAD- and LODEAL- ids that open them", () => {
    const crm = new LiveCRM(TEAM, () => "2027-01-04"), L = new LiveLeads(crm, () => "2027-01-04T08:00Z"), D = new LiveDeals(crm, TEAM);
    L.setMembers([{ id: "ana", langs: ["en"], products: ["cloud"], capacity: 50 }]);
    L.setRules([{ id: "R1", name: "All", when: {}, method: "round_robin", members: ["ana"], manager: "owner" }], "owner");
    const acc = crm.addAccount({ name: "Contoso Ltd", country: "US", territory: "Americas" }, "ana").id;
    for (let i = 0; i < 40; i++)
        assert.ok(L.capture({ name: `Person ${i}`, company: `Firm ${i}`, email: `p${i}@firm${i}.example`, country: "US", language: "en", product: "cloud", source: "form" }, "ana").ok);
    D.savePipeline({ id: "P1", name: "Main", chances: {}, exit: {}, playbook: {} }, "owner");
    for (let i = 0; i < 10; i++)
        assert.ok(D.open({ name: `Deal ${i}`, account: acc, pipeline: "P1", amount: 100, currency: "USD", close: "2027-03-31" }, "owner").ok);
    const shape = (code) => new RegExp(`^LO${code}-(\\d{4})-(\\d{4})-(\\d{4})$`);
    for (const [code, ids] of [["LEAD", L.leads.map((l) => l.id)], ["DEAL", D.deals.map((d) => d.id)]]) {
        assert.equal(new Set(ids).size, ids.length, `${code} ids are never given twice`);
        for (const id of ids) {
            const m = shape(code).exec(id);
            assert.ok(m, id);
            assert.ok(luhnOk(m.slice(1).join("")), `${id} carries its check digit`);
        }
    }
    assert.equal(L.byId(L.leads[7].id), L.leads[7]);
    assert.equal(D.byId(D.deals[3].id), D.deals[3]);
    assert.equal(L.byId("LOLEAD-0000-0000-0000"), undefined);
});
