/** The sample a person's own account shows on its supplier portal page (account.lynkomni.com/buyers) until the cloud sends theirs:
 *  made by the real supplier portal engine (ts/src/supportal.ts) over LynkStock's real sourcing engine, never typed by hand.
 *  `node tools/supplier_sample.mjs` writes ts/src/supsample.generated.ts from it after the TypeScript build, and
 *  ts/test/supsample.test.ts fails while the two differ. Sample companies and figures, labelled Sample on the page. */
import { LiveSourcing, SandboxScreening } from "./sourcelive.js";
import { LiveSupplierPortal } from "./supportal.js";
import type { SuView } from "./supportal.js";
import { LiveSupplierAccount } from "./supacclive.js";
import type { AcSupplierView } from "./supacclive.js";
import { LiveFinder } from "./supfind.js";
import type { FiSupplier } from "./supfind.js";
import { FAIR, LiveFair, type FrSupplierView } from "./fairlive.js";

export function suSample(): { today: string; role: "supplier_admin"; view: SuView; account: AcSupplierView; fair: FrSupplierView; find: FiSupplier } {
  const clock = { day: "2026-11-02" }, today = (): string => clock.day;
  const S = new LiveSourcing(today); S.people = [{ id: "u-owner", role: "owner" }, { id: "u-buyer", role: "manager" }, { id: "u-staff", role: "staff" }]; S.screening = new SandboxScreening();
  const IBAN = "GB33 BUKB 2020 1555 5555 55", co = (name: string, tax: string) => ({ name, legal_name: `${name} Ltd`, tax_id: tax, country: "GB", currency: "GBP", terms: 30, bank: { iban: IBAN, holder: `${name} Ltd` }, categories: ["packaging"] });
  const P = new LiveSupplierPortal(S);
  const me = P.signUp("acct-sample", co("Lakeside Packaging", "GB1000071")).id!, reg = P.supplierOf(me)!;
  for (const id of [P.sendEvidence(me, reg, "tax_registration", "LODOC-2001-0001-1002").id!, P.sendEvidence(me, reg, "bank_letter", "LODOC-2001-0001-2000").id!,
    P.sendCertificate(me, reg, { kind: "quality", number: "ISO-9001-2041", expires: "2026-12-20" }, "LODOC-2001-0001-3008").id!]) P.decide("u-buyer", id, true);
  P.sendEvidence(me, reg, "insurance", "LODOC-2001-0001-4006");
  S.register(co("Northgate Supplies", "GB1000081"), "u-staff"); S.tick("Northgate Supplies", "tax_registration", "LODOC-3001", "u-staff"); S.tick("Northgate Supplies", "bank_letter", "LODOC-3002", "u-staff");
  for (const r of [reg, "Northgate Supplies"]) { S.screen(r); S.screeningAnswer(S.reg(r)!.screeningTicket!, "clear"); }
  S.approve(reg, "u-owner"); S.approve("Northgate Supplies", "u-buyer");
  // An RFQ won earlier, with its agreement and a release order to confirm; an RFQ open now with the sample's sealed bid.
  const e1 = S.createEvent({ title: "Boxes 2027", kind: "rfq", lines: [{ sku: "BOX-40", qty: 2_000_000, unit: "each" }], closes: "2026-11-10", priceWeight: 10000, criteria: [] }, "u-staff").id!;
  S.invite(e1, reg); S.invite(e1, "Northgate Supplies"); S.publish(e1, "u-staff"); P.bid(me, reg, e1, [85]); S.bid(e1, "Northgate Supplies", [{ price: 90 }]);
  clock.day = "2026-11-11"; S.open(e1, "u-staff", "u-buyer"); S.recommend(e1, reg, "u-staff"); S.award(e1, "u-buyer", { kind: "framework", from: "2026-11-12", to: "2027-11-11", cap: 500_000 });
  clock.day = "2026-11-15"; const ag = S.events[0]!.agreement!; const r1 = S.release(ag, [{ sku: "BOX-40", qty: 1_000_000 }], "2026-11-25", "u-staff").id!;
  P.confirmRelease(me, reg, r1, "2026-11-24"); S.receiveRelease(r1, "2026-11-24", 990_000, 10_000);
  clock.day = "2026-12-01"; S.release(ag, [{ sku: "BOX-40", qty: 500_000 }], "2026-12-10", "u-staff");
  const e2 = S.createEvent({ title: "Tape 2027", kind: "rfq", lines: [{ sku: "TAPE-50", qty: 300_000, unit: "roll" }, { sku: "WRAP-1", qty: 50_000, unit: "roll" }], closes: "2026-12-12", priceWeight: 7000, criteria: [{ key: "delivery", weight: 3000 }] }, "u-staff").id!;
  S.invite(e2, reg); S.invite(e2, "Northgate Supplies"); S.publish(e2, "u-staff"); P.bid(me, reg, e2, [210, 1_450], "Delivery in 5 days");
  // The supplier account: a catalogue in use and a new one waiting, half of the last order shipped and invoiced, and an auction under way.
  let time = "2026-12-01T09:00"; const A = new LiveSupplierAccount(S, P, () => time), r2 = S.releases[S.releases.length - 1]!.id;
  const row = (item: string, name: string, price: number) => ({ item, name, unit: "each", price, lead_days: 5, min_qty: 100_000 });
  A.decideCatalogue("u-owner", A.upload(me, reg, ag, [row("BOX-40", "Box 40 cm", 85)]).id!, true); A.upload(me, reg, ag, [row("BOX-40", "Box 40 cm", 82), row("BOX-60", "Box 60 cm", 120)]);
  A.shipNotice(me, reg, r2, { day: "2026-12-01", arrives: "2026-12-04", ref: "TRK-204", lines: [{ sku: "BOX-40", qty: 250_000 }] }); A.invoice(me, reg, r2, { number: "INV-204", date: "2026-12-01", taxBp: 2000 });
  const other = P.invite("u-owner", "acct-other", S.reg("Northgate Supplies")!.id, "bidder").id!; P.join(other, "acct-other");
  const au = A.createAuction({ title: "Pallets 2027", lines: [{ sku: "PAL-1", qty: 200_000, unit: "each" }], starts: "2026-12-01T10:00", ends: "2026-12-01T11:00", ceiling: 300_000, step: 5_000, target: 250_000, shows: "rank_and_best", near: 5, extend: 5, maxExtensions: 3, invited: [reg, "Northgate Supplies"] }, "u-staff").id!;
  time = "2026-12-01T10:20"; A.auctionBid(me, reg, au, [1_400]); A.auctionBid(other, S.reg("Northgate Supplies")!.id, au, [1_350]);
  // The questions about people and planet: answered in part, one with a plan.
  const F = new LiveFair(S); F.ask(reg, "u-buyer"); for (const { id } of FAIR.questions) if (id !== "energy" && id !== "water") F.answer(reg, id, { answer: id === "waste" ? "no" : "yes", ref: id === "waste" ? "" : "LODOC-2001-0001-5003" }, me);
  F.plan(reg, "waste", "Separate cardboard and film", "2027-02-01", "u-buyer");
  // Buyers can find it: its profile, one question waiting and one answered.
  const D = new LiveFinder(P, today); D.show(me, reg, { about: "Boxes and packing for shops", items: "Boxes, Tape", countries: "GB, FR" });
  D.answer(me, D.ask("Contoso", reg, { what: "Boxes 40 cm", qty: "5000", needed: "2027-01-15" }).id!, "Yes, 0.85 GBP each, ready in 5 days"); D.ask("Adventure Works", reg, { what: "Tape 50 mm", qty: "200", needed: "2026-12-20" });
  return { today: clock.day, role: "supplier_admin", view: P.view(me, reg) as SuView, account: A.viewFor(me, reg) as AcSupplierView, fair: F.forSupplier(reg), find: D.forSupplier(me, reg)! };
}
