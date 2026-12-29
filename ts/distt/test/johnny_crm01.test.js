/** Johnny's task CRM-01 (catalog/requirements.v1.json): "Clean customer master". Johnny runs customer operations at Microsoft
 *  with invented sample figures and companies. He brings in 5,000 accounts and 5,000 contacts with planted duplicates, a parent with
 *  12 subsidiaries and conflicting addresses; finds the duplicates, previews each merge, keeps the relations, makes one wrong merge
 *  and undoes it, and checks that every step is audited. Passes when: duplicates found, preview shown, relations kept, undo works,
 *  all audited. Proves C360-001, C360-002, C360-004 and MDM-001, and the billing part of C360-003 (LynkAcc's balance, with its
 *  source and date, on the customer page). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LiveCRM } from "../src/crmlive.js";
import { OfficeView } from "../src/officeview.js";
import { NAV } from "../src/navigation.generated.js";
const PEOPLE = [{ id: "johnny", role: "manager" }, { id: "ana", role: "staff" }, { id: "owner", role: "owner" }];
const DAY = "2026-12-02";
const root = new URL("../../..", import.meta.url).pathname;
const EN = JSON.parse(readFileSync(`${root}web/office/strings.en.json`, "utf8"));
/** The import file Johnny receives: 5,000 accounts (the group first), 5,000 contacts, the planted problems listed beside it. */
function files() {
    const accounts = [{ name: "Northwind Global", country: "US", address: "1 Lake Drive, Redmond", territory: "Americas", industry: "Retail" }];
    const regions = [["GB", "EMEA"], ["DE", "EMEA"], ["FR", "EMEA"], ["KE", "EMEA"], ["RW", "EMEA"], ["IN", "APAC"], ["JP", "APAC"], ["SG", "APAC"], ["AU", "APAC"], ["BR", "Americas"], ["MX", "Americas"], ["CA", "Americas"]];
    regions.forEach(([c, t], i) => accounts.push({ name: `Northwind ${c} ${i + 1}`, parent: "Northwind Global", kind: "subsidiary", country: c, territory: t, address: `${i + 10} Main Road` }));
    for (let i = accounts.length; i < 4975; i++)
        accounts.push({ name: `Customer ${String(i).padStart(4, "0")} Trading`, country: regions[i % 12][0], territory: regions[i % 12][1], address: `${i} Commerce Street` });
    for (let i = 0; i < 25; i++)
        accounts.push({ name: `Customer ${String(100 + i).padStart(4, "0")} Trading Ltd`, country: regions[(100 + i) % 12][0], territory: regions[(100 + i) % 12][1], address: `${900 + i} New Avenue` }); // planted: same company, newer address
    const contacts = [];
    for (let i = 0; i < 4930; i++)
        contacts.push({ name: `Person ${i}`, email: `person${i}@customer${i % 4900}.example`, phone: `+1 425 555 ${String(i).padStart(4, "0")}`, account: accounts[i % 4975].name, role: "buyer", tz: "America/Los_Angeles" });
    for (let i = 0; i < 40; i++)
        contacts.push({ name: `Person ${i} again`, email: `PERSON${i}@CUSTOMER${i}.example`, account: accounts[i].name, role: "buyer" }); // planted: same email, other case
    for (let i = 0; i < 20; i++)
        contacts.push({ name: `P. ${200 + i}`, phone: `(+1) 425-555-${String(200 + i).padStart(4, "0")}`, account: accounts[200 + i].name, role: "buyer" }); // planted: same phone, other format
    for (let i = 0; i < 9; i++)
        contacts.push({ name: `Person ${300 + i}`, email: `other${i}@elsewhere.example`, account: accounts[4000 + i].name, role: "user" }); // same name, other company: never flagged
    contacts.push({ name: "Chris Lee", email: "chris.lee@northwind.example", account: "Northwind GB 1", role: "buyer", tz: "Europe/London" });
    contacts.push({ name: "Chris Lee", email: "c.lee.ops@northwind.example", account: "Northwind GB 1", role: "user", tz: "Europe/London" }); // two real people, same name, same company
    return { accounts, contacts };
}
test("CRM-01: Johnny cleans a 10,000-record customer master", () => {
    const crm = new LiveCRM(PEOPLE, () => DAY), f = files();
    assert.equal(f.accounts.length, 5000);
    assert.equal(f.contacts.length, 5001);
    // 1. A dry run checks everything first and changes nothing; three bad rows are reported by row with their reason.
    const bad = [...f.accounts, { name: "" }, { name: "Orphan Ltd", parent: "Nobody Inc" }, { name: "Bad Country", country: "USA" }];
    const dry = crm.importAccounts(bad, "johnny", true);
    assert.equal(crm.liveAccounts().length, 0, "a dry run joins nothing");
    assert.deepEqual(dry.problems, [{ row: 5001, why: "crl_why_name" }, { row: 5002, why: "crl_why_parent" }, { row: 5003, why: "crl_why_country" }]);
    const a = crm.importAccounts(f.accounts, "johnny", false), c = crm.importContacts(f.contacts, "johnny", false);
    assert.deepEqual([a.good, a.problems.length, c.good, c.problems.length], [5000, 0, 5001, 0]);
    // 2. The group: one parent with 12 subsidiaries, each under it.
    const top = crm.liveAccounts().find((x) => x.name === "Northwind Global");
    assert.equal(crm.children(top.id).length, 12);
    assert.ok(crm.children(top.id).every((s) => s.kind === "subsidiary" && crm.ancestors(s.id)[0] === top.id));
    // 3. Duplicates found: 25 accounts, 40 by email, 20 by phone and the two Chris Lees; never the 9 look-alikes at other companies.
    const t0 = Date.now(), q = crm.queue(), took = Date.now() - t0;
    assert.ok(took < 3000, `the queue over 10,001 records took ${took} ms`);
    assert.equal(q.filter((g) => g.kind === "account").length, 25);
    assert.equal(q.filter((g) => g.kind === "contact").length, 61);
    assert.ok(!q.some((g) => g.ids.some((id) => crm.contact(id)?.email.startsWith("other"))), "same name at another company is not a duplicate");
    // 4. Preview: the conflicting address is shown; the oldest record is kept; the newest address wins unless Johnny picks.
    const g0 = q.find((g) => g.kind === "account"), p = crm.preview("account", g0.ids);
    const addr = p.rows.find((r) => r.field === "address");
    assert.equal(addr.why, "newest");
    assert.equal(new Set(addr.values.map((v) => v.value)).size, 2);
    assert.ok(addr.chosen.endsWith("New Avenue"));
    assert.equal(crm.liveAccounts().length, 5000, "a preview changes nothing");
    assert.equal(crm.merge("account", g0.ids, "ana").why, "crl_why_merge_role", "staff cannot merge");
    // 5. Johnny merges every account pair, keeping the address he checked (the newest), and moving their contacts.
    for (const g of q.filter((x) => x.kind === "account")) {
        const pv = crm.preview("account", g.ids), keepContacts = crm.contactsAt(pv.keep).length + pv.gone.reduce((s, id) => s + crm.contactsAt(id).length, 0);
        assert.ok(crm.merge("account", g.ids, "johnny").ok);
        assert.equal(crm.contactsAt(pv.keep).length, keepContacts, "every contact follows the kept account");
    }
    assert.equal(crm.liveAccounts().length, 4975);
    // 6. Contacts by email and phone are merged; consent and companies are kept.
    for (const g of crm.queue().filter((x) => x.kind === "contact" && !x.ids.every((id) => crm.contact(id)?.name === "Chris Lee")))
        assert.ok(crm.merge("contact", g.ids, "johnny").ok);
    assert.equal(crm.liveContacts().length, 5001 - 60);
    // 7. One wrong merge: the two Chris Lees are different people. Johnny merges, sees it is wrong, undoes it, and keeps them apart.
    const chris = crm.queue().find((x) => x.ids.every((id) => crm.contact(id)?.name === "Chris Lee"));
    const before = chris.ids.map((id) => JSON.stringify(crm.contact(id)));
    assert.ok(crm.merge("contact", chris.ids, "johnny").ok);
    const wrong = crm.merges[crm.merges.length - 1];
    assert.equal(crm.liveContacts().filter((x) => x.name === "Chris Lee").length, 1);
    assert.ok(crm.undo(wrong.n, "johnny").ok);
    assert.deepEqual(chris.ids.map((id) => JSON.stringify(crm.contact(id))), before, "undo puts both records back exactly");
    crm.markNotSame(chris.ids, "johnny");
    assert.equal(crm.queue().length, 0, "nothing left to check");
    // 8. Relations kept: the group is whole, every contact's company exists, every time zone is a real one.
    assert.equal(crm.children(top.id).length, 12);
    assert.ok(crm.liveContacts().every((x) => x.accounts.every((r) => crm.account(r.account))));
    assert.ok(crm.liveContacts().filter((x) => x.tz).every((x) => ["America/Los_Angeles", "Europe/London"].includes(x.tz)));
    // 9. All audited: every merge, the undo and Not the same are in the trail with who did them, and on the kept record's timeline.
    const merged = crm.log.filter((e) => e.kind === "merged");
    assert.equal(merged.length, 25 + 60 + 1);
    assert.ok(merged.every((e) => e.who === "johnny"));
    assert.equal(crm.log.filter((e) => e.kind === "unmerged" && e.who === "johnny").length, 1);
    assert.equal(crm.log.filter((e) => e.kind === "not_same").length, 2);
    assert.ok(crm.timeline(crm.merges[0].keep).some((e) => e.kind === "merged"));
    assert.ok(crm.timeline(crm.merges[0].keep).some((e) => e.kind === "merged_into"), "the merged-away record's history stays on the kept record");
});
test("CRM-01: the customer page shows LynkAcc's balance with where it comes from", () => {
    const t = (k, v) => Object.entries(v ?? {}).reduce((s, [a, b]) => s.replaceAll(`{${a}}`, String(b)), EN[k] ?? `MISSING:${k}`);
    const v = new OfficeView({ t, money: (n) => `$${(n / 100).toFixed(2)}`, icon: () => "", chip: (s) => `[${s}]`, nav: NAV, role: "owner", user: "u-owner", today: DAY, taxBp: () => 0 });
    v.input("of:crm:grid:ga:0:name", "Northwind Global");
    v.input("of:crm:grid:ga:0:country", "US");
    v.input("of:crm:grid:ga:1:name", "Northwind GB");
    v.input("of:crm:grid:ga:1:parent", "Northwind Global");
    v.act("of:crm:saveaccounts");
    const top = v.crm.crm.liveAccounts().find((a) => a.name === "Northwind Global");
    v.act("of:acc:kind:sale");
    v.draw("lynkacc", "acc_record");
    v.input("of:acc:grid:sl:0:customer", "Northwind Global");
    v.input("of:acc:grid:sl:0:net", "42,500");
    v.input("of:acc:grid:sl:0:tax", "0");
    v.input("of:acc:grid:sl:0:due", "2026-12-31");
    v.input("of:acc:grid:sl:0:way", "credit");
    v.act("of:acc:save");
    v.act(`of:crm:open:${top.id}`);
    const html = v.draw("lynkcrm", "crm_list");
    assert.ok(html.includes("$42500.00"), "the balance is LynkAcc's own figure");
    assert.ok(html.includes(t("crl_owed_from", { date: DAY })), "with its source and date");
    assert.ok(html.includes("Northwind GB"), "and the group under it");
    assert.ok(!html.includes("MISSING:"));
});
