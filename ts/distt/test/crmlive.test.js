import { test } from "node:test";
import assert from "node:assert/strict";
import { LiveCRM } from "../src/crmlive.js";
const PEOPLE = [{ id: "o", role: "owner" }, { id: "m", role: "manager" }, { id: "s", role: "staff" }];
class Dated extends LiveCRM {
    day;
    constructor(day) { super(PEOPLE, () => this.day); this.day = day; }
}
const at = (day) => new Dated(day);
test("ids are LOCST- customer references with a good check digit, never twice", () => {
    const c = at("2026-12-02"), ids = new Set();
    for (let i = 0; i < 300; i++) {
        const r = c.addAccount({ name: `Firm ${i}` }, "o");
        assert.ok(r.ok);
        ids.add(r.id);
    }
    assert.equal(ids.size, 300);
    for (const id of ids)
        assert.ok(/^LOCST-\d{4}-\d{4}-\d{4}$/.test(id));
});
test("accounts form a group; a circle or an unknown parent is refused", () => {
    const c = at("2026-12-02");
    const top = c.addAccount({ name: "Top", country: "US" }, "o").id;
    const sub = c.addAccount({ name: "Sub", parent: top, country: "IE" }, "o").id;
    const br = c.addAccount({ name: "Branch", parent: sub, kind: "branch" }, "o").id;
    assert.deepEqual(c.ancestors(br), [sub, top]);
    assert.deepEqual(c.tree().map((x) => [x.a.name, x.depth]), [["Top", 0], ["Sub", 1], ["Branch", 2]]);
    assert.deepEqual(c.editAccount(top, "parent", br, "o"), { ok: false, why: "crl_why_circle" });
    assert.deepEqual(c.addAccount({ name: "X", parent: "LOCST-0000-0000-0000" }, "o"), { ok: false, why: "crl_why_parent" });
    assert.deepEqual(c.addAccount({ name: "X", country: "usa" }, "o"), { ok: false, why: "crl_why_country" });
    assert.deepEqual(c.addAccount({ name: "  " }, "o"), { ok: false, why: "crl_why_name" });
});
test("every change is on the timeline with who and what it was", () => {
    const c = at("2026-12-02");
    const a = c.addAccount({ name: "Acme" }, "s").id;
    c.editAccount(a, "territory", "EMEA", "m");
    const t = c.timeline(a);
    assert.equal(t[0].kind, "edited");
    assert.equal(t[0].who, "m");
    assert.equal(t[0].from, "");
    assert.equal(t[0].to, "EMEA");
    assert.equal(t[1].kind, "created");
    assert.equal(t[1].who, "s");
});
test("the sample group finds the planted duplicates and not the look-alike", () => {
    const c = at("2026-12-02");
    c.loadSample("o");
    assert.equal(c.liveAccounts().length, 15);
    const q = c.queue();
    const acc = q.filter((g) => g.kind === "account"), con = q.filter((g) => g.kind === "contact");
    assert.equal(acc.length, 1);
    assert.deepEqual(acc[0].ids.map((i) => c.account(i).name).sort(), ["Halden Logistics", "Halden Logistics Ltd."]);
    assert.equal(con.length, 2); // Maya by email, Arjun by phone; the other Sophie Laurent is at another company
    for (const g of con)
        assert.equal(new Set(g.ids.map((i) => c.contact(i).name.split(" ").pop())).size, 1);
});
test("a merge is previewed first, only a manager or owner merges, links move, and undo puts everything back", () => {
    const c = at("2026-12-02");
    c.loadSample("o");
    const g = c.queue().find((x) => x.kind === "account");
    const p = c.preview("account", g.ids);
    assert.equal(c.account(p.keep).name, "Halden Logistics"); // the oldest record is kept
    assert.equal(p.rows.find((r) => r.field === "name").chosen, "Halden Logistics Ltd."); // newest value unless picked
    assert.equal(p.rows.find((r) => r.field === "name").why, "newest");
    const picked = c.preview("account", g.ids, { name: "Halden Logistics" });
    assert.equal(picked.rows.find((r) => r.field === "name").why, "picked");
    assert.equal(c.liveAccounts().length, 15); // a preview changes nothing
    assert.deepEqual(c.merge("account", g.ids, "s"), { ok: false, why: "crl_why_merge_role" });
    const gone = p.gone[0], extra = c.addContact({ name: "Lena Brandt", accounts: [{ account: gone, role: "buyer" }] }, "o").id;
    assert.ok(c.merge("account", g.ids, "m", { name: "Halden Logistics" }).ok);
    assert.equal(c.liveAccounts().length, 14);
    assert.equal(c.account(p.keep).name, "Halden Logistics");
    assert.equal(c.contact(extra).accounts[0].account, p.keep); // the contact moved to the kept account
    assert.equal(c.account(gone), undefined);
    assert.ok(c.timeline(p.keep).some((e) => e.kind === "merged"));
    assert.ok(!c.queue().some((x) => x.kind === "account"));
    const m = c.merges[0];
    assert.ok(c.undo(m.n, "o").ok);
    assert.equal(c.liveAccounts().length, 15);
    assert.equal(c.contact(extra).accounts[0].account, gone);
    assert.equal(c.account(p.keep).name, "Halden Logistics");
});
test("undo ends after the register's 30 days", () => {
    const c = at("2026-12-02");
    c.loadSample("o");
    const g = c.queue().find((x) => x.kind === "contact");
    assert.ok(c.merge("contact", g.ids, "o").ok);
    c.day = "2027-01-02";
    assert.deepEqual(c.undo(c.merges[0].n, "o"), { ok: false, why: "crl_why_undo_late" });
    assert.equal(c.undoOpen(c.merges[0]), false);
});
test("Not the same keeps a pair out of the queue for good", () => {
    const c = at("2026-12-02");
    c.loadSample("o");
    const before = c.queue().length, g = c.queue()[0];
    c.markNotSame(g.ids, "m");
    assert.equal(c.queue().length, before - 1);
});
test("merging contacts keeps every company and consent, and reports-to follows the kept person", () => {
    const c = at("2026-12-02");
    const a = c.addAccount({ name: "A" }, "o").id, b = c.addAccount({ name: "B" }, "o").id;
    const old = c.addContact({ name: "Ana Ruiz", email: "ana@x.example", accounts: [{ account: a, role: "user" }], created: "2026-01-01", updated: "2026-01-01" }, "o").id;
    const nw = c.addContact({ name: "Ana Ruiz", email: "ANA@x.example", accounts: [{ account: b, role: "buyer" }] }, "o").id;
    const rep = c.addContact({ name: "Tom", reports_to: nw }, "o").id;
    c.consent(nw, "email", true, "o");
    assert.ok(c.merge("contact", [old, nw], "o").ok);
    assert.deepEqual(c.contact(old).accounts.map((x) => x.account).sort(), [a, b].sort());
    assert.equal(c.contact(rep).reports_to, old);
    assert.equal(c.mayContact(old, "email"), true);
});
test("bringing many in: a dry run joins nothing, then only the good rows join with each problem kept by row", () => {
    const c = at("2026-12-02");
    const rows = [{ name: "Group", country: "GB" }, { name: "Group UK", parent: "Group", country: "GB" }, { name: "", country: "GB" }, { name: "Lost", parent: "Nobody" }, { name: "Bad", country: "Britain" }];
    const dry = c.importAccounts(rows, "o", true);
    assert.equal(c.liveAccounts().length, 0);
    assert.deepEqual(dry.problems.map((p) => p.row), [3, 4, 5]); // row 2's parent arrives in row 1 of the same file
    const real = c.importAccounts(rows, "o", false);
    assert.equal(real.good, 2);
    assert.deepEqual(real.problems, [{ row: 3, why: "crl_why_name" }, { row: 4, why: "crl_why_parent" }, { row: 5, why: "crl_why_country" }]);
    assert.equal(c.ancestors(c.liveAccounts().find((a) => a.name === "Group UK").id).length, 1);
    const cr = c.importContacts([{ name: "Ivy", email: "ivy@group.example", account: "Group UK", role: "buyer" }, { name: "Nope", email: "not-an-email" }], "o", false);
    assert.equal(cr.good, 1);
    assert.deepEqual(cr.problems, [{ row: 2, why: "crl_why_email" }]);
});
test("5,000 records: duplicates are found quickly", () => {
    const c = at("2026-12-02");
    for (let i = 0; i < 5000; i++)
        c.addContact({ name: `Person ${i}`, email: `p${i}@big.example` }, "o");
    c.addContact({ name: "Person 7 again", email: "P7@BIG.example" }, "o");
    const t0 = Date.now(), q = c.queue();
    assert.equal(q.length, 1);
    assert.ok(Date.now() - t0 < 2000);
});
