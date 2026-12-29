/** LynkProperty joined with LynkInv, LynkFiles, LynkCheck and LynkMap, with other property sites and with a licensed insurer. Every
 *  expected figure is worked by hand beside it. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { LiveInvoices } from "../src/invlive.js";
import { LiveAhead } from "../src/propertyahead.js";
import { LivePropertyLinks, LkSandboxInsurer, LkSandboxSites, lkInvoicerFor } from "../src/propertylinks.js";
import { LiveProperty } from "../src/propertylive.js";
import { ALPHABET } from "../src/queue.js";
import { PROPERTY } from "../src/property.generated.js";
import { LiveSign } from "../src/signlive.js";
const make = () => {
    const c = { day: "2026-01-01", t: Date.parse("2026-01-01T08:00:00Z") / 1000 }, h = new LiveProperty([["own", "owner"], ["man", "manager"], ["bea", "accountant"], ["leo", "letting"], ["car", "caretaker"]].map(([id, role]) => ({ id: id, name: id, role: role })), () => c.day), ahead = new LiveAhead(h, () => c.t);
    const inv = new LiveInvoices([{ id: "bea", name: "bea", role: "accountant" }, { id: "own", name: "own", role: "owner" }], () => c.day), sign = new LiveSign(() => c.day), sites = new LkSandboxSites(), insurer = new LkSandboxInsurer(), on = { sites: true, insurer: true };
    const place = h.addPlace("man", { name: "River House", kind: "building", currency: "USD", country: "US", owners: [{ owner: "ann", bp: 10000 }], from: c.day }).id, unit = (n) => h.addUnit("man", { place, name: n, kind: "home", area: 5000 }).id;
    const L = new LivePropertyLinks(h, ahead, { inv: lkInvoicerFor(inv), sign, sites, insurer, sitesOn: () => on.sites, insurerOn: () => on.insurer, now: () => c.t });
    const write = (u, tenants, over = {}) => { const id = h.write("leo", { unit: u, tenants, kind: "home", from: c.day, to: null, rent: 100_000, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: null, late: null, words: "", ...over }).id; h.agree(id, "man"); return id; }, signed = (id) => { for (const x of h.lease(id).tenants)
        h.sign(id, x, h.hash(h.lease(id))); return id; };
    return { c, h, ahead, inv, sign, sites, insurer, on, place, unit, L, write, signed };
};
test("rent becomes invoices once, payments follow once, and rent let go becomes a credit note", () => {
    const { c, h, inv, L, unit, write, signed } = make(), l = signed(write(unit("1"), ["Nadia", "Tom"]));
    h.billAll("bea");
    assert.equal(L.toInv("car").why, "not_allowed");
    let r = L.toInv("bea");
    assert.deepEqual([r.bills, r.pays, r.left.length], [1, 0, 0]);
    r = L.toInv("bea");
    assert.deepEqual([r.bills, r.pays], [0, 0]);
    const i = inv.invoices[0];
    assert.equal(i.total, 100_000);
    assert.equal(inv.customers[0].name, "Nadia, Tom");
    assert.ok(i.no);
    const p = h.pay("Nadia", l, 60_000, "link").id;
    assert.equal(L.toInv("bea").pays, 0, "sent is not paid");
    h.answer(p, true);
    assert.equal(L.toInv("bea").pays, 1);
    assert.equal(L.toInv("bea").pays, 0);
    assert.equal(inv.open(i), 40_000); // 100,000 - 60,000
    h.pay("bea", l, 50_000, "cash");
    assert.equal(L.toInv("bea").pays, 1);
    assert.equal(inv.open(i), 0);
    assert.equal(inv.creditOf(i.customer, "USD"), 10_000); // 60,000 + 50,000 - 100,000
    c.day = "2026-02-01";
    h.billAll("bea");
    assert.equal(L.toInv("bea").bills, 1);
    const f = inv.invoices.filter((x) => x.kind === "invoice")[1];
    assert.equal(inv.open(f), 90_000);
    assert.equal(h.open(h.bills[1]), 90_000, "the two agree"); // the 10,000 is used at once on both sides
    h.bills[1].off = 30_000;
    L.toInv("bea");
    assert.equal(inv.open(f), 60_000);
    L.toInv("bea");
    assert.equal(inv.open(f), 60_000);
});
test("another currency waits for a rate and nothing is guessed", () => {
    const { h, inv, L, c, signed } = make(), p = h.addPlace("man", { name: "Mill Lane", kind: "building", currency: "EUR", country: "FR", owners: [{ owner: "ann", bp: 10000 }], from: c.day }).id, u = h.addUnit("man", { place: p, name: "1", kind: "home", area: 5000 }).id;
    const id = h.write("leo", { unit: u, tenants: ["Lena"], kind: "home", from: c.day, to: null, rent: 80_000, every: "month", align: "calendar", due_in: 4, extras: [], steps: [], free: [], deposit: 0, notice_days: 30, rise: null, late: null, words: "" }).id;
    h.agree(id, "man");
    signed(id);
    h.billAll("bea");
    const r = L.toInv("bea");
    assert.deepEqual([r.bills, r.left[0].why], [0, "iv_why_rate"]);
    assert.equal(inv.invoices.length, 0);
    assert.equal(L.toInv("bea", { EUR: { num: 11, den: 10, source: "Typed", date: c.day } }).bills, 1);
    assert.equal(inv.invoices[0].base.total, 88_000); // 80,000 x 1.1
});
test("tenants sign through LynkFiles, for the exact words only", () => {
    const { h, sign, L, unit, write } = make(), l = write(unit("1"), ["Nadia", "Tom"]);
    assert.equal(L.askSign("car", l).why, "not_allowed");
    const q = L.askSign("leo", l).id;
    assert.equal(L.askSign("leo", l).why, "already");
    const print = h.hash(h.lease(l));
    sign.see(q, "Nadia", print);
    sign.sign(q, "Nadia", print);
    assert.equal(L.takeSigned(l), 1);
    assert.ok(!h.signedAll(h.lease(l)));
    h.lease(l).words = "changed";
    sign.see(q, "Tom", print);
    sign.sign(q, "Tom", print);
    assert.equal(L.takeSigned(l), 0, "signed on other words");
    const q2 = L.askSign("leo", l).id;
    assert.notEqual(q2, q);
});
test("a check code says whether it is real and running, and nothing about anybody", () => {
    const { c, h, L, unit, write, signed } = make(), l = write(unit("1"), ["Nadia"], { to: "2026-06-30" });
    assert.equal(L.code("leo", l).why, "not_signed");
    signed(l);
    assert.equal(L.code("Tom", l).why, "not_allowed");
    const k = L.code("Nadia", l);
    assert.match(k.code, /^[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    assert.equal(PROPERTY.links.code.letters, ALPHABET);
    assert.ok(!JSON.stringify(L.codes).includes(k.code));
    const a = L.look(k.code.toLowerCase().replace(/-/g, " "));
    assert.deepEqual(a, { answer: "running", from: "2026-01-01", to: "2026-06-30" });
    c.day = "2026-07-01";
    assert.equal(L.look(k.code).answer, "over");
    assert.equal(L.look("2222-2222-2222").answer, "not_real");
    assert.equal(L.endCode("Nadia", k.id, "").why, "reason");
    assert.ok(L.endCode("Nadia", k.id, "Moved").ok);
    assert.equal(L.look(k.code).answer, "not_real");
    void h;
});
test("people see the neighbourhood, and the exact door only for their own agreed viewing while it lasts", () => {
    const { c, L, ahead, place, unit } = make(), u = unit("1");
    assert.equal(L.where(u, "Lucy"), null);
    assert.equal(L.setSpot("car", place, { lat: 1, lon: 1 }).why, "not_allowed");
    assert.equal(L.setSpot("leo", place, { lat: 91_000_000, lon: 0 }).why, "where");
    L.setSpot("leo", place, { lat: 3_848_013, lon: 11_502_117 });
    assert.deepEqual(L.where(u, "Lucy"), { lat: 3_847_500, lon: 11_502_500, exact: false }); // squares of 5,000: 3,845,000 to 3,850,000 and 11,500,000 to 11,505,000
    assert.deepEqual(LivePropertyLinks.near({ lat: -3_848_013, lon: -1 }), { lat: -3_847_500, lon: -2500 });
    assert.deepEqual(LivePropertyLinks.near({ lat: 60_000_001, lon: 10_001 }), { lat: 60_002_500, lon: 15_000 }); // north of 45 degrees the square is 10,000 wide
    const v = ahead.addView("leo", u, c.t + 3600, c.t + 4500).id;
    ahead.takeView(v, "Lucy");
    assert.deepEqual(L.where(u, "Lucy"), { lat: 3_848_013, lon: 11_502_117, exact: true });
    assert.equal(L.where(u, "Max").exact, false);
    c.t += 4500;
    assert.equal(L.where(u, "Lucy").exact, false, "over");
});
test("one advert for one home; a site counts only when it says so; a home that is let comes down everywhere", () => {
    const { h, L, on, sites, place, unit, write, signed } = make(), u = unit("1"), d = { unit: u, rent: 100_000, from: "2026-02-01", words: "Bright home by the river" };
    assert.equal(L.advert("car", d).why, "not_allowed");
    const a = L.advert("leo", d).id;
    assert.equal(L.advert("leo", d).why, "already");
    L.setSpot("leo", place, { lat: 3_848_013, lon: 11_502_117 });
    const s = L.shown(a);
    assert.deepEqual(s.near, { lat: 3_847_500, lon: 11_502_500 });
    assert.ok(!JSON.stringify(s).includes("River House"));
    on.sites = false;
    assert.equal(L.toSite("leo", a, "Site A").why, "soon");
    on.sites = true;
    assert.ok(L.toSite("leo", a, "Site A").ok);
    assert.ok(L.toSite("leo", a, "Site B").ok);
    assert.equal(L.toSite("leo", a, "Site A").why, "already");
    assert.equal(L.adverts[0].sites["Site A"].state, "asked");
    L.siteSays(a, "Site A", 1, true);
    L.siteSays(a, "Site B", 1, false, "Photo missing");
    assert.equal(L.advert("leo", { ...d, rent: 95_000 }).id, a);
    assert.equal(L.adverts[0].sites["Site A"].state, "asked", "the new version waits for the site again");
    assert.equal(L.siteSays(a, "Site A", 1, true).why, "nothing_waiting");
    L.siteSays(a, "Site A", 2, true);
    assert.equal(L.adverts.length, 1);
    signed(write(u, ["Nadia"], { from: "2026-02-01" }));
    assert.deepEqual(L.tidy(), [a]);
    assert.equal(L.adverts[0].sites["Site A"].state, "down");
    assert.deepEqual(sites.log.filter((x) => x.startsWith("down")), [`down:${a}:Site A`]);
    assert.deepEqual(L.tidy(), []);
    assert.equal(L.advert("leo", d).why, "taken");
    const u2 = unit("2");
    signed(write(u2, ["Marta"], { to: "2026-01-31" }));
    assert.equal(L.advert("leo", { ...d, unit: u2, words: "Marta leaves in January" }).why, "a_name");
    void h;
});
test("cover counts only when the insurer confirms it, and a claim is never more than what is late", () => {
    const { c, h, L, on, insurer, unit, write, signed } = make(), l = signed(write(unit("1"), ["Nadia"]));
    on.insurer = false;
    assert.equal(L.askCover("own", "rent", l).why, "soon");
    on.insurer = true;
    assert.equal(L.askCover("Nadia", "rent", l).why, "not_allowed");
    assert.equal(L.askCover("own", "things", l).why, "not_allowed");
    assert.ok(L.askCover("Nadia", "things", l).ok);
    const id = L.askCover("own", "rent", l).id;
    assert.equal(L.askCover("man", "rent", l).why, "already");
    L.offered(id, { price: 2500, every: "month", covers: "Rent unpaid for up to 6 months", insurer: "Sample insurer", until: "2026-01-15" });
    assert.equal(L.takeCover("own", id, "x").why, "changed");
    assert.ok(L.takeCover("own", id, L.print(id)).ok);
    assert.equal(L.covered(id), false, "a yes is not cover");
    L.confirmed(id, "2026-01-01", "2026-12-31");
    assert.ok(L.covered(id));
    h.billAll("bea");
    assert.equal(L.claim("own", id, 1).why, "more_than_late");
    c.day = "2026-01-20";
    h.pay("bea", l, 30_000, "cash");
    assert.equal(L.claim("own", id, 70_001).why, "more_than_late");
    assert.ok(L.claim("own", id, 70_000).ok); // 100,000 - 30,000 late since the 5th
    assert.equal(L.claim("own", id, 1).why, "already");
    L.claimSays(id, true);
    assert.equal(L.claim("own", id, 1).why, "more_than_late");
    assert.equal(insurer.log.filter((x) => x.startsWith("claim")).length, 1);
    c.day = "2027-01-01";
    assert.equal(L.claim("own", id, 1).why, "no_cover");
    assert.ok(L.askCover("man", "rent", l).ok, "a new year, a new cover");
});
