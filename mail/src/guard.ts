/** What the engine thinks of an email before a person sees it. This is the first layer: proof of the sender, programs in files, and
 * our own names used by strangers. */
import { domainOf } from "./address.js";
import type { Parcel } from "./parcel.js";
export interface Opinion { place: "inbox" | "spam" | "held"; why: string }
/** `ours`: the domains of the company that receives. A reason that begins with "fake" can't be overruled by a person's own rule. */
export function judge(p: Parcel, ours: string[]): Opinion {
  if (p.files.some((f) => f.risk === "program" || f.risk === "hidden_name")) return { place: "held", why: p.files.some((f) => f.risk === "hidden_name") ? "hidden_program" : "program" };
  const own = ours.includes(domainOf(p.from.address));
  // a stranger can prove his own domain and still write our name on top: only a proof for one of our domains counts
  const proven = p.proof.dmarc === "pass" || (p.proof.dmarc !== "fail" && ((p.proof.spf === "pass" && ours.includes(domainOf(p.bounce))) || p.proof.seals.some((d) => ours.includes(d))));
  if (own && !proven) return { place: "spam", why: "fake_ours" };
  if (p.proof.dmarc === "fail" && p.proof.policy !== "none") return { place: "spam", why: "fake_sender" };
  if (p.problems.includes("from_many")) return { place: "spam", why: "fake_two_senders" };
  if (p.proof.listed) return { place: "spam", why: "listed" };
  return { place: "inbox", why: "" };
}
/** Bill, invoice, receipt, statement or payment, in the languages services write to us in. */
const BILL = /\b(invoices?|bills?|billing statement|receipts?|payment (due|failed|received|reminder)|past due|statement of account|factures?|reçus?|facturas?|recibos?|faturas?|rechnung(en)?|quittung|mahnung|fatture?|ricevut[ae]|facturen|bonnetje|faktura|rachunek|fatura|makbuz|hóa đơn|tagihan|ankara|kuitansi)\b|счет|счёт|рахунок|فاتورة|إيصال|חשבונית|चालान|रसीद|বিল|ใบแจ้งหนี้|ใบเสร็จ|发票|發票|账单|請求書|領収書|청구서|영수증|ደረሰኝ/iu;
/** A bill from a service, and not a person asking about one: it comes from a program or carries a document, and it answers nothing. */
export function looksLikeBill(p: Parcel): boolean {
  if (!BILL.test(p.subject) && !p.files.some((f) => BILL.test(f.name.replace(/[_-]+/g, " ")))) return false;
  return (p.machine !== "" && p.machine !== "bounce") || (p.refs.length === 0 && p.files.some((f) => !f.inline && /\.(pdf|xml|docx?|xlsx?|csv)$/i.test(f.name)));
}
