/** LynkProperty joined with the other services (build section 9B; connections property-inv, property-files, check-property and
 *  property-map; rules in catalog/property.v1.json links): rent becomes invoices, agreements are signed through LynkFiles, a check
 *  code says whether an agreement is real, homes on the map show only their neighbourhood, adverts go to other sites, and cover comes
 *  from a licensed insurer. Every other service is a door handed in, so LynkProperty works in full without any of them. */
import { PROPERTY } from "./property.generated.js";
import type { LiveInvoices } from "./invlive.js";
import type { LiveSign } from "./signlive.js";
import type { LiveAhead } from "./propertyahead.js";
import { letAdd } from "./propertylive.js";
import type { LetRes, LiveProperty } from "./propertylive.js";
import { sha256, shaHex, shaUtf8 } from "./sha256.js";

const LK = PROPERTY.links, lkNo = (why: string): LetRes => ({ ok: false, why }), lkWhole = (n: number, min = 1): boolean => Number.isSafeInteger(n) && n >= min;
const lkDigest = (c: string): string => shaHex(sha256(shaUtf8(`lynkproperty\n${c.toUpperCase().replace(/[^A-Z0-9]/g, "")}`)));
export interface LkRate { num: number; den: number; source: string; date: string }

// ---- LynkInv ------------------------------------------------------------------------------------------------------------------
/** LynkInv as LynkProperty sees it: it never reads or writes anything else there. */
export interface LkInvoicer {
  bill(o: { customer: string; currency: string; text: string; amount: number; ref: string; rate: LkRate | null }, by: string): { ok: boolean; why?: string; id?: string };
  /** The invoice's number once it is issued; null while it waits for somebody's yes. */
  number(id: string): string | null;
  paid(o: { id: string; amount: number; way: "cash" | "bank" | "card"; ref: string; invoices: string[] }, by: string): { ok: boolean; why?: string };
  less(no: string, amount: number, reason: string, by: string): { ok: boolean; why?: string };
}
export function lkInvoicerFor(inv: LiveInvoices): LkInvoicer {
  return {
    bill: (o, by) => {
      let c = inv.customers.find((x) => x.name === o.customer && x.currency === o.currency)?.id;
      if (!c) { const r = inv.addCustomer({ name: o.customer, currency: o.currency, terms: LK.inv.term }); if (!r.ok) return { ok: false, why: r.why }; c = r.id!; }
      const d = inv.draft({ customer: c, ref: o.ref, lines: [{ text: o.text, qty: 1000, unit: o.amount, tax_bp: 0 }], ...(o.rate ? { rate: o.rate } : {}) }, by); if (!d.ok) return { ok: false, why: d.why };
      const s = inv.issue(d.id!, by); if (!s.ok) { inv.dropDraft(d.id!); return { ok: false, why: s.why }; } return { ok: true, id: d.id };
    },
    number: (id) => inv.inv(id)?.no ?? null,
    paid: (o, by) => { const i = inv.inv(o.id); if (!i) return { ok: false, why: "bill" }; const r = inv.receive({ customer: i.customer, currency: i.currency, amount: o.amount, way: o.way, ref: o.ref, invoices: o.invoices }, by); return r.ok && o.way !== "cash" ? inv.confirmReceipt(r.id!, true, by) : r; },
    less: (no, amount, reason, by) => inv.creditNote(no, amount, reason, by),
  };
}

// ---- partners -----------------------------------------------------------------------------------------------------------------
/** Another property site, or a licensed insurer (ledger six_property_sites and six_rent_insurance). They only take a request; what
 *  they answer is written by the cloud. */
export interface LkSites { names: readonly string[]; publish(advert: string, version: number, site: string): boolean; remove(advert: string, site: string): void }
export interface LkInsurer { ask(id: string, kind: string, amount: number, currency: string): boolean; take(id: string, print: string): boolean; claim(id: string, amount: number): boolean }
export class LkSandboxSites implements LkSites { names = ["Site A", "Site B"]; log: string[] = []; publish(a: string, v: number, s: string): boolean { this.log.push(`up:${a}:${v}:${s}`); return true; } remove(a: string, s: string): void { this.log.push(`down:${a}:${s}`); } }
export class LkSandboxInsurer implements LkInsurer { log: string[] = []; ask(id: string): boolean { this.log.push(`ask:${id}`); return true; } take(id: string): boolean { this.log.push(`take:${id}`); return true; } claim(id: string, amount: number): boolean { this.log.push(`claim:${id}:${amount}`); return true; } }

export interface LkCode { id: string; lease: string; digest: string; by: string; made: string; ended: { by: string; reason: string; day: string } | null }
export interface LkAdvert { id: string; unit: string; words: string; rent: number; /** Every other cost that must be paid each month. */ costs: { name: string; amount: number }[]; deposit: number; from: string; version: number; by: string; state: "up" | "down"; why: string; sites: Record<string, { state: "asked" | "live" | "refused" | "down"; version: number; why: string }> }
export interface LkCover { id: string; kind: (typeof LK.cover.kinds)[number]; lease: string; for: string; state: (typeof LK.cover.states)[number]; offer: { price: number; every: "month" | "year"; covers: string; insurer: string; until: string } | null; from: string | null; to: string | null; why: string; claims: { amount: number; day: string; by: string; state: "sent" | "paid" | "refused"; why: string }[] }
export interface LkSpot { lat: number; lon: number }

export class LivePropertyLinks {
  sent: Record<string, { id: string; amount: number }> = {}; carried: string[] = []; signing: Record<string, string> = {}; codes: LkCode[] = []; spots: Record<string, LkSpot> = {}; hoods: Record<string, string> = {}; adverts: LkAdvert[] = []; covers: LkCover[] = []; private n = 0;
  constructor(readonly h: LiveProperty, readonly ahead: LiveAhead, private d: { inv?: LkInvoicer; sign?: LiveSign; sites?: LkSites; insurer?: LkInsurer; sitesOn?: () => boolean; insurerOn?: () => boolean; now?: () => number; pick?: (n: number) => number } = {}) {}

  // ---- rent becomes invoices ----
  /** Everything not yet in LynkInv goes across: bills, then rent let go, then payments that count. Run twice, nothing happens twice. */
  toInv(by: string, rates: Record<string, LkRate> = {}): { ok: boolean; why?: string; bills: number; pays: number; left: { bill: string; why: string }[] } {
    const out = { ok: true, bills: 0, pays: 0, left: [] as { bill: string; why: string }[] }, h = this.h, inv = this.d.inv;
    if (!inv) return { ...out, ok: false, why: "not_joined" }; if (!h.can(by, LK.inv.set)) return { ...out, ok: false, why: "not_allowed" };
    for (const b of h.bills) {
      const l = h.lease(b.lease)!, cur = h.placeOf(l).currency, was = this.sent[b.id];
      if (!was) { const amount = b.amount - b.off; if (amount <= 0) continue; const r = inv.bill({ customer: l.tenants.join(", "), currency: cur, text: `${h.placeOf(l).name} · ${h.unit(l.unit)!.name} · ${b.name || b.kind} · ${b.from} – ${b.to}`, amount, ref: b.id, rate: rates[cur] ?? null }, by); if (r.ok) { this.sent[b.id] = { id: r.id!, amount }; out.bills++; } else out.left.push({ bill: b.id, why: r.why ?? "" }); continue; }
      const less = was.amount - (b.amount - b.off), no = inv.number(was.id); if (less > 0 && no && inv.less(no, less, b.id, by).ok) was.amount -= less;
    }
    for (const p of h.pays) {
      if (p.state !== "confirmed" || this.carried.includes(p.id)) continue; const bills = h.bills.filter((b) => b.lease === p.lease && this.sent[b.id]), named = p.put.map((x) => this.sent[x.bill]).filter((x) => x !== undefined).map((x) => inv.number(x.id));
      if (!bills.length || named.some((x) => !x) || p.put.some((x) => !this.sent[x.bill])) continue;
      if (inv.paid({ id: this.sent[bills[0]!.id]!.id, amount: p.amount, way: LK.inv.ways[p.way] as "cash", ref: `${p.id}`, invoices: named as string[] }, by).ok) { this.carried.push(p.id); out.pays++; }
    }
    return out;
  }

  // ---- signed through LynkFiles ----
  askSign(by: string, lease: string): LetRes {
    const l = this.h.lease(lease), S = this.d.sign; if (!S) return lkNo("not_joined"); if (!this.h.can(by, LK.sign.set)) return lkNo("not_allowed"); if (!l?.ok || this.h.signedAll(l)) return lkNo("nothing_waiting");
    const was = this.signing[lease], q = was ? S.req(was) : undefined, print = this.h.hash(l); if (q && S.open(q) && q.hash === print) return lkNo("already"); if (q && S.open(q)) S.cancel(q.id, by);
    const r = S.request({ doc: lease, version: 1, hash: print, signers: l.tenants, level: "simple", order: "together", by }); if (!r.ok) return lkNo(r.why ?? ""); this.signing[lease] = r.id!; return { ok: true, id: r.id };
  }
  /** What LynkFiles says was signed is taken over, for the exact words only. */
  takeSigned(lease: string): number {
    const l = this.h.lease(lease), q = this.signing[lease] ? this.d.sign?.req(this.signing[lease]) : undefined; if (!l || !q || q.cancelled || q.hash !== this.h.hash(l)) return 0; let n = 0;
    for (const w of q.signed) if (!l.signed[w] && this.h.sign(lease, w, q.hash).ok) n++; return n;
  }

  // ---- a check code ----
  private letters(): string { const pick = this.d.pick ?? ((n: number): number => { const top = 256 - (256 % n), b = new Uint8Array(1); do crypto.getRandomValues(b); while (b[0]! >= top); return b[0]! % n; }); let s = ""; for (let i = 0; i < 12; i++) s += (i && i % 4 === 0 ? "-" : "") + LK.code.letters[pick(LK.code.letters.length)]; return s; }
  /** The code is shown once and kept only as a fingerprint. The office makes one, or a tenant for their own agreement. */
  code(by: string, lease: string): LetRes & { code?: string } {
    const l = this.h.lease(lease); if (!l || (!this.h.can(by, LK.code.make) && !l.tenants.includes(by))) return lkNo("not_allowed"); if (!this.h.signedAll(l)) return lkNo("not_signed");
    const code = this.letters(), id = `k${++this.n}`; this.codes.push({ id, lease, digest: lkDigest(code), by, made: this.h.today(), ended: null }); return { ok: true, id, code };
  }
  endCode(by: string, id: string, reason: string): LetRes { const k = this.codes.find((x) => x.id === id), l = k && this.h.lease(k.lease); if (!k || k.ended) return lkNo("nothing_waiting"); if (!this.h.can(by, LK.code.make) && !l?.tenants.includes(by)) return lkNo("not_allowed"); if (!reason.trim()) return lkNo("reason"); k.ended = { by, reason: reason.trim(), day: this.h.today() }; return { ok: true }; }
  /** For anyone with the code: real or not, running or not, and its days. Never a name, the rent or the address. */
  look(code: string): { answer: "running" | "not_yet" | "over" | "not_real"; from?: string; to?: string | null } {
    const k = this.codes.find((x) => x.digest === lkDigest(code)), l = k && !k.ended ? this.h.lease(k.lease) : undefined; if (!l || !this.h.signedAll(l)) return { answer: "not_real" };
    const to = this.h.ends(l), day = this.h.today(); return { answer: day < l.from ? "not_yet" : to && day > to ? "over" : "running", from: l.from, to };
  }

  // ---- on the map ----
  setSpot(by: string, place: string, s: LkSpot): LetRes { if (!this.h.can(by, LK.map.set)) return lkNo("not_allowed"); if (!this.h.place(place)) return lkNo("place"); if (!Number.isSafeInteger(s.lat) || !Number.isSafeInteger(s.lon) || Math.abs(s.lat) > 90_000_000 || Math.abs(s.lon) > 180_000_000) return lkNo("where"); this.spots[place] = { ...s }; return { ok: true }; }
  /** The neighbourhood as an ad names it: never the place's own name. */
  setHood(by: string, place: string, name: string): LetRes { const p = this.h.place(place), w = name.trim(); if (!this.h.can(by, LK.map.set)) return lkNo("not_allowed"); if (!p) return lkNo("place"); if (!w || w.length > 60 || w.toLowerCase().includes(p.name.toLowerCase())) return lkNo("where"); this.hoods[place] = w; return { ok: true }; }
  /** The middle of the square a place stands in: wider in degrees near the poles, where a degree is shorter. */
  static near(s: LkSpot): LkSpot { const a = LK.map.step, far = Math.abs(s.lat), b = far > 75_000_000 ? a * 4 : far > 45_000_000 ? a * 2 : a, mid = (v: number, step: number): number => Math.floor(v / step) * step + step / 2; return { lat: mid(s.lat, a), lon: mid(s.lon, b) }; }
  /** That square itself, which is all an ad shows of where a home is. */
  static square(s: LkSpot): [number, number][] { const m = LivePropertyLinks.near(s), a = LK.map.step / 2, far = Math.abs(s.lat), b = far > 75_000_000 ? a * 4 : far > 45_000_000 ? a * 2 : a; return [[m.lat - a, m.lon - b], [m.lat + a, m.lon - b], [m.lat + a, m.lon + b], [m.lat - a, m.lon + b]]; }
  /** Where a home is, for this person now: the exact door only for an agreed viewing until it ends, its tenants and the office. */
  where(unit: string, person: string): (LkSpot & { exact: boolean }) | null {
    const u = this.h.unit(unit), s = u && this.spots[u.place]; if (!s) return null; const t = (this.d.now ?? ((): number => Math.floor(Date.now() / 1000)))(), day = this.h.today();
    const exact = this.h.can(person, LK.map.set) || this.ahead.views.some((v) => v.unit === unit && v.person === person && !v.video && v.to > t) || this.h.holding(unit, day, day).some((l) => l.tenants.includes(person) && this.h.signedAll(l)); return exact ? { ...s, exact } : { ...LivePropertyLinks.near(s), exact };
  }

  // ---- adverts ----
  private free(unit: string, day: string): boolean { return !this.h.holding(unit, day, null).length; }
  advert(by: string, d: { unit: string; rent: number; from: string; words: string; costs?: readonly { name: string; amount: number }[]; deposit?: number }): LetRes {
    const costs = (d.costs ?? []).map((x) => ({ name: x.name.trim(), amount: x.amount })), deposit = d.deposit ?? 0; if (costs.length > LK.advert.costs_max || costs.some((x) => !x.name || !lkWhole(x.amount)) || !lkWhole(deposit, 0)) return lkNo("amount");
    if (!this.h.can(by, LK.advert.set)) return lkNo("not_allowed"); const u = this.h.unit(d.unit), w = d.words.trim(); if (!u) return lkNo("unit"); if (!lkWhole(d.rent)) return lkNo("amount"); if (!w || w.length > LK.advert.words_max) return lkNo("what");
    if (d.from < this.h.today() || letAdd(d.from, 0) !== d.from) return lkNo("days"); if (!this.free(d.unit, d.from)) return lkNo("taken");
    const names = this.h.leases.filter((l) => l.unit === d.unit).flatMap((l) => l.tenants); if (names.some((x) => x.length > 2 && w.toLowerCase().includes(x.toLowerCase()))) return lkNo("a_name");
    const was = this.adverts.find((a) => a.unit === d.unit && a.state === "up");
    if (was) { if (was.rent === d.rent && was.from === d.from && was.words === w && was.deposit === deposit && JSON.stringify(was.costs) === JSON.stringify(costs)) return lkNo("already"); Object.assign(was, { rent: d.rent, costs, deposit, from: d.from, words: w, by, version: was.version + 1 }); for (const [s, x] of Object.entries(was.sites)) if (x.state === "live" || x.state === "asked") this.send(was, s); return { ok: true, id: was.id }; }
    const id = `a${++this.n}`; this.adverts.push({ id, unit: d.unit, words: w, rent: d.rent, costs, deposit, from: d.from, version: 1, by, state: "up", why: "", sites: {} }); return { ok: true, id };
  }
  /** What people see: never a name or the exact door. */
  shown(id: string): { rent: number; costs: { name: string; amount: number }[]; monthly: number; deposit: number; currency: string; area: number; kind: string; from: string; words: string; hood: string; near: LkSpot | null } | null { const a = this.adverts.find((x) => x.id === id && x.state === "up"), u = a && this.h.unit(a.unit); if (!a || !u) return null; const s = this.spots[u.place]; return { rent: a.rent, costs: a.costs.map((x) => ({ ...x })), monthly: a.rent + a.costs.reduce((n, x) => n + x.amount, 0), deposit: a.deposit, currency: this.h.place(u.place)!.currency, area: u.area, kind: u.kind, from: a.from, words: a.words, hood: this.hoods[u.place] ?? "", near: s ? LivePropertyLinks.near(s) : null }; }
  sitesOn = (): boolean => !!this.d.sites && (this.d.sitesOn ?? ((): boolean => false))();
  siteNames(): readonly string[] { return this.d.sites?.names ?? []; }
  private send(a: LkAdvert, site: string): boolean { if (!this.d.sites!.publish(a.id, a.version, site)) return false; a.sites[site] = { state: "asked", version: a.version, why: "" }; return true; }
  toSite(by: string, id: string, site: string): LetRes { const a = this.adverts.find((x) => x.id === id && x.state === "up"); if (!this.sitesOn()) return lkNo("soon"); if (!this.h.can(by, LK.advert.set)) return lkNo("not_allowed"); if (!a || !this.d.sites!.names.includes(site)) return lkNo("where"); const x = a.sites[site]; if (x && x.version === a.version && (x.state === "asked" || x.state === "live")) return lkNo("already"); return this.send(a, site) ? { ok: true } : lkNo("nothing_waiting"); }
  /** The site's own answer, for the version it was sent; written by the cloud. */
  siteSays(id: string, site: string, version: number, live: boolean, why = ""): LetRes { const x = this.adverts.find((a) => a.id === id)?.sites[site]; if (!x || x.version !== version) return lkNo("nothing_waiting"); if (x.state !== "asked") return { ok: true }; x.state = live ? "live" : "refused"; x.why = live ? "" : why.trim(); return { ok: true }; }
  down(by: string, id: string): LetRes { const a = this.adverts.find((x) => x.id === id && x.state === "up"); if (!this.h.can(by, LK.advert.set)) return lkNo("not_allowed"); if (!a) return lkNo("nothing_waiting"); this.drop(a, "by_hand"); return { ok: true }; }
  private drop(a: LkAdvert, why: string): void { a.state = "down"; a.why = why; for (const [s, x] of Object.entries(a.sites)) if (x.state !== "down" && x.state !== "refused") { this.d.sites!.remove(a.id, s); x.state = "down"; } }
  /** Every advert for a home that has been let comes down, everywhere. */
  tidy(): string[] { const gone = this.adverts.filter((a) => a.state === "up" && !this.free(a.unit, a.from)); for (const a of gone) this.drop(a, "let"); return gone.map((a) => a.id); }

  // ---- cover ----
  coverOn = (): boolean => !!this.d.insurer && (this.d.insurerOn ?? ((): boolean => false))();
  private pays(by: string, c: { kind: string; lease: string; for: string }): boolean { const l = this.h.lease(c.lease); return (LK.cover.office as readonly string[]).includes(c.kind) ? this.h.can(by, LK.cover.set) : by === c.for && !!l?.tenants.includes(by); }
  askCover(by: string, kind: LkCover["kind"], lease: string): LetRes {
    const l = this.h.lease(lease), c = { kind, lease, for: by }; if (!this.coverOn()) return lkNo("soon"); if (!l || !this.pays(by, c)) return lkNo("not_allowed"); if (!this.h.signedAll(l)) return lkNo("not_signed");
    if (this.covers.some((x) => x.kind === kind && x.lease === lease && (kind === "rent" || x.for === by) && !["refused", "ended"].includes(x.state) && !(x.to && this.h.today() > x.to))) return lkNo("already");
    const id = `c${++this.n}`; if (!this.d.insurer!.ask(id, kind, l.rent, this.h.placeOf(l).currency)) return lkNo("nothing_waiting"); this.covers.push({ id, ...c, state: "asked", offer: null, from: null, to: null, why: "", claims: [] }); return { ok: true, id };
  }
  /** The insurer's offer, or its no with a reason; written by the cloud. */
  offered(id: string, o: NonNullable<LkCover["offer"]> | null, why = ""): LetRes { const c = this.covers.find((x) => x.id === id); if (!c || c.state !== "asked") return lkNo("nothing_waiting"); if (!o) { if (!why.trim()) return lkNo("reason"); c.state = "refused"; c.why = why.trim(); return { ok: true }; } if (!lkWhole(o.price) || !o.covers.trim() || !o.insurer.trim()) return lkNo("amount"); c.offer = structuredClone(o); c.state = "offered"; return { ok: true }; }
  print(id: string): string { const c = this.covers.find((x) => x.id === id); return c?.offer ? shaHex(sha256(shaUtf8(JSON.stringify([c.id, c.kind, c.offer.price, c.offer.every, c.offer.covers, c.offer.insurer, c.offer.until])))) : ""; }
  /** Yes to the offer that was seen, by whoever pays it. It is not cover yet. */
  takeCover(by: string, id: string, seen: string): LetRes { const c = this.covers.find((x) => x.id === id); if (!c || c.state !== "offered") return lkNo("nothing_waiting"); if (!this.pays(by, c)) return lkNo("not_allowed"); if (seen !== this.print(id)) return lkNo("changed"); if (this.h.today() > c.offer!.until) return lkNo("too_late"); if (!this.d.insurer!.take(id, seen)) return lkNo("nothing_waiting"); c.state = "taken"; return { ok: true }; }
  /** The insurer's confirmation, with the days; only now is there cover. */
  confirmed(id: string, from: string | null, to: string | null, why = ""): LetRes { const c = this.covers.find((x) => x.id === id); if (!c || c.state !== "taken") return lkNo("nothing_waiting"); if (!from || !to || to < from) { c.state = "refused"; c.why = why.trim(); return { ok: true }; } Object.assign(c, { state: "covered", from, to }); return { ok: true }; }
  covered(id: string, day = this.h.today()): boolean { const c = this.covers.find((x) => x.id === id); return !!c && c.state === "covered" && day >= c.from! && day <= c.to!; }
  /** A claim for rent is at most what is late, and only for days with cover. */
  claim(by: string, id: string, amount: number): LetRes {
    const c = this.covers.find((x) => x.id === id), day = this.h.today(); if (!c || !this.pays(by, c)) return lkNo("not_allowed"); if (!this.covered(id)) return lkNo("no_cover"); if (!lkWhole(amount)) return lkNo("amount"); if (c.claims.some((x) => x.state === "sent")) return lkNo("already");
    if (c.kind === "rent") { const late = this.h.bills.filter((b) => b.lease === c.lease && b.kind === "rent" && b.due < day && b.due >= c.from!).reduce((s, b) => s + this.h.open(b), 0), had = c.claims.filter((x) => x.state === "paid").reduce((s, x) => s + x.amount, 0); if (amount > late - had) return lkNo("more_than_late"); }
    if (!this.d.insurer!.claim(id, amount)) return lkNo("nothing_waiting"); c.claims.push({ amount, day, by, state: "sent", why: "" }); return { ok: true };
  }
  claimSays(id: string, paid: boolean, why = ""): LetRes { const x = this.covers.find((c) => c.id === id)?.claims.find((y) => y.state === "sent"); if (!x) return lkNo("nothing_waiting"); if (!paid && !why.trim()) return lkNo("reason"); x.state = paid ? "paid" : "refused"; x.why = why.trim(); return { ok: true }; }
}
