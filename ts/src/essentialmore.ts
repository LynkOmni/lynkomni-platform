/** What LynkEssential does beside buying (blueprint 85; catalog/essential.v1.json plans and links), on ts/src/essentiallive.ts: the network
 *  behind a number, a bill added before anything is paid, somebody asked to pay with a link, and a voucher given as a present. The same
 *  steps as services/essential_links.py; in use the cloud keeps a link's code only scrambled and writes every answer. */
import { ESSENTIAL } from "./essential.generated.js";
import { esDetailProblem, esHide, esLinkEnds, esLinkProblem, esLinkState, esService } from "./essential.js";
import type { EsLinkKind, EsServiceId, EsSign } from "./essential.js";
import type { EsBought, EsProvider, EsPurchase, EsQuote, EsRefusal, LiveEssential } from "./essentiallive.js";

export interface EsLink { id: string; code: string; kind: EsLinkKind; name: string; note: string; service: EsServiceId; country: string; detail: string; providers: string[]; purchase: string; day: number | null; made: number; ends: number; used: string | null; stopped: boolean }
export type EsLinkWhy = EsRefusal | "name" | "long" | "day" | "full" | "service" | "link";
export type EsOpened = { state: "ended" } | { state: "used" } | { state: "waits"; kind: EsLinkKind; name: string; service: EsServiceId; day: number } | { state: "open"; kind: EsLinkKind; name: string; service: EsServiceId; note: string; country: string; end: string; providers: string[]; purchase: EsPurchase | null };
type EsMade = { link: EsLink } | { refused: EsLinkWhy };
const ES_BACK = ["payment_failed", "stopped", "refunded"];

export class EssentialLinks {
  links: EsLink[] = []; private readonly via = new Map<string, string>(); private n = 0;
  constructor(readonly k: LiveEssential, private readonly now: () => number, private readonly code: () => string) {}
  private get today(): number { return Math.floor(this.now() / 86400); }
  private free(x: EsLink): void { const b = x.used ? this.k.buys.get(x.used) : undefined; if (b && ES_BACK.includes(b.state)) x.used = null; }
  state(x: EsLink): ReturnType<typeof esLinkState> { this.free(x); return esLinkState(x, this.today); }

  /** Whose number this is, only from the providers' own answers; empty when nobody says. */
  network(service: EsServiceId, country: string, detail: string): string[] { return this.k.find(service, country).filter((p) => !esDetailProblem(esService(service).detail, detail, p.rule(service)) && p.owns?.(service, detail) === true).map((p) => p.id); }
  /** A bill, meter or number joins the saved ones once the provider knows it; nothing is paid. */
  add(name: string, service: EsServiceId, provider: string, country: string, detail: string, remind: boolean): { saved: string; holder: string | null } | { refused: EsLinkWhy } {
    const p = this.k.find(service, country).find((x) => x.id === provider); if (!name.trim()) return { refused: "name" }; if (!p) return { refused: "coming_soon" };
    const w = this.known(p, service, detail); return w.why ? { refused: w.why } : { saved: this.k.save(name, { service, provider, country, detail }, remind), holder: w.holder };
  }
  private known(p: EsProvider, service: EsServiceId, detail: string): { why: EsRefusal | null; holder: string | null } { const bad = esDetailProblem(esService(service).detail, detail, p.rule(service)); if (bad) return { why: bad, holder: null }; const c = p.check(service, detail); return { why: c.ok ? null : (c.why as EsRefusal | undefined) ?? "not_known", holder: c.holder ?? null }; }

  private put(x: Pick<EsLink, "kind" | "name" | "note" | "service"> & Partial<EsLink>): EsMade {
    if (this.links.filter((y) => ["open", "waits"].includes(this.state(y))).length >= ESSENTIAL.links.most_open) return { refused: "full" };
    const day = x.day ?? null, l: EsLink = { country: "", detail: "", providers: [], purchase: "", ...x, id: `l${++this.n}`, code: this.code(), day, made: this.today, ends: esLinkEnds(x.kind, day ?? this.today), used: null, stopped: false, name: x.name.trim(), note: x.note.trim() }; this.links.unshift(l); return { link: l };
  }
  ask(name: string, service: EsServiceId, country: string, detail: string, note = ""): EsMade {
    const why = esLinkProblem("ask", name, note), s = esService(service); if (why) return { refused: why }; if (s.partner_decides || s.step_up || ["none", "passengers", "device"].includes(s.detail)) return { refused: "service" };
    const ps = this.k.find(service, country); if (!ps.length) return { refused: "coming_soon" }; const ok = ps.filter((p) => !this.known(p, service, detail).why).map((p) => p.id);
    return ok.length ? this.put({ kind: "ask", name, note, service, country, detail, providers: ok }) : { refused: this.known(ps[0]!, service, detail).why! };
  }
  /** A voucher already bought becomes a present for whoever has its link; one present for each voucher. */
  gift(purchase: string, name: string, note = "", day: number | null = null): EsMade {
    const b = this.k.buys.get(purchase), why = esLinkProblem("gift", name, note, day, this.today); if (why) return { refused: why };
    if (b?.quote.ask.service !== "voucher" || b.state !== "delivered" || this.giftOf(purchase)) return { refused: "service" }; return this.put({ kind: "gift", name, note, service: "voucher", purchase, day });
  }
  giftOf(purchase: string): EsLink | undefined { return this.links.find((x) => x.kind === "gift" && x.purchase === purchase && !x.stopped); }
  stop(id: string): void { const x = this.links.find((y) => y.id === id); if (x) x.stopped = true; }

  /** What whoever has the link sees; an unknown code and one that ended look the same. */
  open(code: string): EsOpened {
    const x = this.links.find((y) => y.code === code), st = x ? this.state(x) : "ended"; if (!x || st === "ended" || st === "used") return st === "used" ? { state: "used" } : { state: "ended" };
    if (st === "waits") return { state: "waits", kind: x.kind, name: x.name, service: x.service, day: x.day! }; const b = x.kind === "gift" ? this.k.buys.get(x.purchase)! : null; if (b && b.state !== "delivered") return { state: "ended" };
    return { state: "open", kind: x.kind, name: x.name, service: x.service, note: x.note, country: x.country, end: esHide(x.detail), providers: x.providers, purchase: b };
  }
  /** The one who pays gets their own quote; the number stays hidden in it. */
  quote(code: string, provider: string, offer: string | null, amount: number | null, mine?: string): EsQuote | { refused: EsLinkWhy } {
    const x = this.links.find((y) => y.code === code); if (!x || x.kind !== "ask" || this.state(x) !== "open") return { refused: "link" }; if (!x.providers.includes(provider)) return { refused: "coming_soon" };
    const q = this.k.quote({ provider, service: x.service, country: x.country, detail: x.detail, offer, amount, ...(mine ? { mine } : {}) }); if (!("refused" in q)) this.via.set(q.id, x.id); return q;
  }
  /** An ordinary purchase; the request is taken while the payment is on its way, so it is never paid twice. */
  buy(quote: string, key: string, confirmed: readonly EsSign[], by?: string): EsBought | { refused: "link" } {
    const x = this.links.find((y) => y.id === this.via.get(quote)); if (!x || x.stopped) return { refused: "link" }; this.free(x); if (x.used) return { refused: "link" };
    const r = this.k.buy(quote, key, { confirmed, for: x.name, ...(by ? { by } : {}) }); if ("purchase" in r) x.used = r.purchase; else if ("changed" in r) this.via.set(r.changed.id, x.id); return r;
  }
  hidden(b: EsPurchase): boolean { return this.links.some((x) => x.used === b.id); }
}
