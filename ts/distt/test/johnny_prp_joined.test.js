/** Johnny's LynkProperty tasks again, now joined with LynkInv, LynkFiles, other property sites and a licensed insurer
 *  (ts/src/propertylinks.ts). Invented companies and figures; every expected figure is worked by hand beside its check. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveInvoices } from "../src/invlive.js";
import { LiveAhead } from "../src/propertyahead.js";
import { LivePropertyLinks, LkSandboxInsurer, LkSandboxSites, lkInvoicerFor } from "../src/propertylinks.js";
import { LiveProperty } from "../src/propertylive.js";
import { PROPERTY } from "../src/property.generated.js";
import { LiveSign } from "../src/signlive.js";
const world = (law = () => null) => {
    const c = { day: "2026-01-01", t: 1_767_225_600 }, h = new LiveProperty([["own", "owner"], ["man", "manager"], ["bea", "accountant"], ["leo", "letting"], ["car", "caretaker"]].map(([id, role]) => ({ id: id, name: id, role: role })), () => c.day, law), ahead = new LiveAhead(h, () => c.t);
    const inv = new LiveInvoices([{ id: "bea", name: "bea", role: "accountant" }, { id: "own", name: "own", role: "owner" }], () => c.day), sign = new LiveSign(() => c.day);
    const L = new LivePropertyLinks(h, ahead, { inv: lkInvoicerFor(inv), sign, sites: new LkSandboxSites(), insurer: new LkSandboxInsurer(), sitesOn: () => true, insurerOn: () => true, now: () => c.t });
    const place = (over = {}) => h.addPlace("man", { name: "River House", kind: "building", currency: "USD", country: "US", owners: [{ owner: "ann", bp: 10000 }], from: "2026-01-01", ...over }).id, unit = (p, n) => h.addUnit("man", { place: p, name: n, kind: "home", area: 5000 }).id;
    const write = (u, tenants, over = {}) => { const id = h.write("leo", { unit: u, tenants, kind: "home", from: "2026-01-01", to: null, rent: 100_000, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: null, late: null, words: "", ...over }).id; assert.ok(h.agree(id, "man").ok); return id; };
    const signed = (l) => { const x = h.lease(l); for (const w of x.tenants)
        h.sign(l, w, h.hash(x)); return l; };
    return { c, h, inv, sign, L, place, unit, write, signed };
};
const sum = (a) => a.reduce((x, y) => x + y, 0), month = (m) => `2026-${String(m).padStart(2, "0")}-01`;
test("PRP-01 joined: signed through LynkFiles, billed through LynkInv for a year, and a code that says it is real until it ends", () => {
    const { c, h, inv, sign, L, place, unit, write } = world(), l = write(unit(place(), "A1"), ["Tom", "Una"], { from: "2026-01-10", to: "2026-12-31" }), q = L.askSign("leo", l).id, print = h.hash(h.lease(l));
    assert.equal(L.code("leo", l).why, "not_signed");
    for (const w of ["Tom", "Una"]) {
        sign.see(q, w, print);
        assert.ok(sign.sign(q, w, print).ok);
    }
    assert.equal(L.takeSigned(l), 2);
    assert.ok(h.signedAll(h.lease(l)));
    for (let m = 1; m <= 12; m++) {
        c.day = `2026-${String(m).padStart(2, "0")}-15`;
        h.billAll("bea");
        h.pay("bea", l, h.owed(l), "cash");
        L.toInv("bea");
    }
    // 22 of 31 days of 1,000.00 = 709.68, then eleven months of 1,000.00
    assert.equal(sum(inv.invoices.map((i) => i.total)), 1_170_968);
    assert.equal(sum(inv.invoices.map((i) => inv.open(i))), 0);
    assert.equal(inv.customers.length, 1);
    assert.equal(inv.customers[0].name, "Tom, Una");
    const k = L.code("leo", l);
    assert.ok(k.code);
    assert.ok(!JSON.stringify(L.codes).includes(k.code), "only its fingerprint is kept");
    assert.ok(!JSON.stringify(L.codes).includes("Tom"));
});
test("PRP-02 joined: 200 homes for a year, sent across twice, and both sides add up to the same", () => {
    const { c, h, inv, L, place, unit, write, signed } = world(), p = place();
    let year = 0;
    for (let i = 0; i < 200; i++) {
        const rent = 80_000 + i * 10;
        year += rent * 12;
        signed(write(unit(p, `U${i}`), [`Tenant ${i}`], { rent }));
    }
    // 200 x 800.00 and 0.10 x (0 + ... + 199 = 19,900) = 161,990.00 a month
    assert.equal(year, 16_199_000 * 12);
    for (let m = 1; m <= 12; m++) {
        c.day = month(m);
        h.billAll("bea");
        assert.equal(L.toInv("bea").bills, 200);
        assert.equal(L.toInv("bea").bills, 0);
    }
    assert.equal(inv.invoices.length, 2400);
    assert.equal(sum(inv.invoices.map((i) => i.total)), year);
    assert.equal(sum(h.bills.map((b) => h.open(b))), year);
    assert.equal(new Set(inv.invoices.map((i) => i.no)).size, 2400, "every number once");
});
test("PRP-05 joined: a late fee held at the country's ceiling is an invoice of its own, and one let go becomes a credit note", () => {
    const { c, h, inv, L, place, unit, write, signed } = world((x) => (x === "US" ? { max_bp: 500 } : null));
    signed(write(unit(place(), "A1"), ["Tom"], { late: { after_days: 5, amount: 7500, bp: null } }));
    h.billAll("bea");
    L.toInv("bea");
    c.day = "2026-01-20";
    assert.equal(h.lateFees("bea").made.length, 1);
    L.toInv("bea");
    // 75.00 asked, 5 percent of 1,000.00 allowed
    assert.deepEqual(inv.invoices.filter((i) => i.kind === "invoice").map((i) => i.total), [100_000, 5_000]);
    h.bills.find((b) => b.kind === "late").off = 5_000;
    L.toInv("bea");
    L.toInv("bea");
    assert.deepEqual(inv.invoices.filter((i) => i.kind === "invoice").map((i) => inv.open(i)), [100_000, 0]);
    assert.equal(inv.invoices.filter((i) => i.kind !== "invoice").length, 1, "one credit note, not two");
});
test("PRP-13 joined: places in four currencies wait for their rate, one by one, and nothing is guessed", () => {
    const { h, inv, L, place, unit, write, signed } = world();
    for (const [i, [currency, country]] of [["USD", "US"], ["EUR", "DE"], ["JPY", "JP"], ["RWF", "RW"]].entries())
        signed(write(unit(place({ name: `P${i}`, currency, country }), "A"), [`T${i}`], { rent: 1000 * (i + 1) }));
    h.billAll("bea");
    let r = L.toInv("bea");
    assert.deepEqual([r.bills, r.left.length], [1, 3]);
    assert.ok(r.left.every((x) => x.why === "iv_why_rate"));
    r = L.toInv("bea", { EUR: { num: 11, den: 10, source: "Typed", date: "2026-01-01" } });
    assert.deepEqual([r.bills, r.left.length], [1, 2]);
    assert.deepEqual(inv.invoices.map((i) => [i.currency, i.total]), [["USD", 1000], ["EUR", 2000]]);
});
test("PRP-14 joined: nobody sends, signs, shows or codes what is not theirs", () => {
    const { h, inv, sign, L, place, unit, write } = world(), l = write(unit(place(), "A1"), ["Tom"]);
    for (const who of ["car", "Tom", "eve"]) {
        assert.equal(L.toInv(who).why, "not_allowed");
        assert.equal(L.askSign(who, l).why, "not_allowed");
        assert.equal(L.code(who === "Tom" ? "eve" : who, l).why, "not_allowed");
    }
    const q = L.askSign("leo", l).id, print = h.hash(h.lease(l));
    assert.ok(!sign.sign(q, "eve", print).ok);
    assert.equal(L.takeSigned(l), 0);
    assert.equal(inv.invoices.length, 0);
    assert.ok(PROPERTY.links);
});
