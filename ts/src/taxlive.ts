/** LynkAcc's tax engine (enterprise step 3; catalog/requirements.v1.json TAX-001 and TAX-002; rules in catalog/o2c.v1.json tax).
 *  The business sets its own tax codes: a kind, rates by the date each starts, compound or not, the account the tax posts to and the
 *  box of the return it goes in. The engine picks the code by where the supply happens, uses the rate in force on the document's
 *  date, works prices with or without tax, rounds each line half away from zero in minor units, and adds a document's lines.
 *  No country, rate or authority is written here: codes and countries come from the business and its country pack. */
import { O2C } from "./o2c.generated.js";
import { mulDiv } from "./books.js";

export type TaxKind = typeof O2C.tax.kinds[number];
export interface TaxRate { from: string; rate_bp: number }
export interface TaxCode { code: string; kind: TaxKind; rates: TaxRate[]; compound: boolean; account: string; box: string }
export interface TaxedLine { net: number; tax: number; gross: number; code: string; kind: TaxKind; rate_bp: number; account: string; box: string; buyer_accounts: boolean }
export interface Party { country: string; business: boolean; taxNumber?: string }
export interface Res { ok: boolean; why?: string }

const dayOk = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
const CHARGES: readonly TaxKind[] = ["standard", "reduced"];

export class TaxBook {
  codes: TaxCode[] = [];
  /** Adds or replaces a code. A rate's start date and basis points are checked; a charging kind needs an account and a box. */
  setCode(c: TaxCode): Res {
    if (!/^[A-Z0-9_-]{1,12}$/.test(c.code)) return { ok: false, why: "tx_why_code" };
    if (!(O2C.tax.kinds as readonly string[]).includes(c.kind)) return { ok: false, why: "tx_why_kind" };
    if (c.rates.some((r) => !dayOk(r.from) || !Number.isInteger(r.rate_bp) || r.rate_bp < 0 || r.rate_bp > 10000)) return { ok: false, why: "tx_why_rate" };
    if (CHARGES.includes(c.kind) && (!c.rates.length || !c.account.trim() || !c.box.trim())) return { ok: false, why: "tx_why_mapping" };
    const rates = [...c.rates].sort((a, b) => a.from.localeCompare(b.from));
    if (rates.some((r, i) => i && r.from === rates[i - 1]!.from)) return { ok: false, why: "tx_why_rate" };
    this.codes = [...this.codes.filter((x) => x.code !== c.code), { ...c, rates }];
    return { ok: true };
  }
  code = (code: string): TaxCode | undefined => this.codes.find((c) => c.code === code);
  /** The rate in force on a day (the latest start on or before it); null before the first. */
  rateOn(code: string, day: string): number | null {
    const c = this.code(code);
    if (!c) return null;
    if (!CHARGES.includes(c.kind)) return 0;
    let r: number | null = null;
    for (const x of c.rates) if (x.from <= day) r = x.rate_bp;
    return r;
  }
  /** Which kind of supply this is, by the register's place-of-supply rules: home, goods leaving, services to a business abroad
   *  with a tax number, services to a person abroad. Returns a code of that kind (the item's own code at home). */
  determine(itemCode: string, seller: Party, buyer: Party, goods: boolean): string {
    if (buyer.country === seller.country) return itemCode;
    if (goods) return this.codes.find((c) => c.kind === "zero")?.code ?? itemCode;
    if (buyer.business && (buyer.taxNumber ?? "").trim()) return this.codes.find((c) => c.kind === "reverse_charge")?.code ?? itemCode;
    return itemCode;
  }
  /** One line's tax. Exclusive: tax on the net. Inclusive: the gross holds the tax. Compound codes are worked on the net plus the
   *  tax of the codes before them (codes listed in order). */
  line(amount: number, codes: readonly string[], day: string, mode: "exclusive" | "inclusive" = "exclusive"): { net: number; parts: TaxedLine[]; why?: string } {
    const found = codes.map((c) => this.code(c));
    if (found.some((c) => !c)) return { net: 0, parts: [], why: "tx_why_code" };
    const rates = found.map((c) => this.rateOn(c!.code, day));
    if (rates.some((r) => r === null)) return { net: 0, parts: [], why: "tx_why_no_rate" };
    // the total factor (in ten-thousandths) of tax on net, with compounding, so an inclusive price can be split exactly
    const taxOn = (net: number): number[] => {
      const out: number[] = []; let base = net;
      found.forEach((c, i) => { const t = mulDiv(c!.compound ? base : net, rates[i]!, 10000); out.push(t); base += t; });
      return out;
    };
    let net = amount, tax = taxOn(amount);
    if (mode === "inclusive") {
      // the price holds the tax: take the net out by the combined factor, work the tax on it, and let the net take any last
      // minor unit so net plus tax is exactly what the customer pays
      let factor = 10000;
      for (let i = 0; i < found.length; i++) factor = found[i]!.compound ? factor + mulDiv(factor, rates[i]!, 10000) : factor + rates[i]!;
      tax = taxOn(mulDiv(amount, 10000, factor));
      net = amount - tax.reduce((a, b) => a + b, 0);
    }
    const parts = found.map((c, i) => ({ net, tax: tax[i]!, gross: net + tax[i]!, code: c!.code, kind: c!.kind, rate_bp: rates[i]!, account: c!.account, box: c!.box, buyer_accounts: c!.kind === "reverse_charge" }));
    return { net, parts };
  }
  /** What a set of posted documents puts in each return box (net and tax), for a period. */
  boxes(lines: readonly { day: string; parts: readonly TaxedLine[]; sign: 1 | -1 }[], from: string, to: string): Record<string, { net: number; tax: number }> {
    const out: Record<string, { net: number; tax: number }> = {};
    for (const l of lines) {
      if (l.day < from || l.day > to) continue;
      for (const p of l.parts) { const b = (out[p.box || p.kind] ??= { net: 0, tax: 0 }); b.net += l.sign * p.net; b.tax += l.sign * p.tax; }
    }
    return out;
  }
}
