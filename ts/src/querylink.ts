/** LynkQuery's side of the door to the cloud (services/query_door.py): sends what changed on this device and what was asked for, takes the
 *  page back, and keeps the last figures with everything that still waits, so LynkQuery opens and works without a connection.
 *
 *  The host gives the way to post and the place to keep (one value, its own on the person's own device; none on a shared one). A page is
 *  only replaced when nothing on this device still waits for its answer, so no work disappears from the screen. */
import { QUERY_REG } from "./query.generated.js";
import type { LiveQuery, QyChange, QyDoors } from "./querylive.js";
import { qyDump, qyLean, qyWorld } from "./queryload.js";
import type { QyScreen } from "./queryload.js";
import type { QsWorld } from "./querysample.js";
import type { QyTwoPages, QyTableRow } from "./querysee.js";

/** What holds a password never waits on a device: when the line breaks it is typed again. */
export const qlSecret = (a: { kind: string; data: Record<string, unknown> }): boolean => a.kind === "gate" || "word" in a.data;
export interface QyAsk { id: number; kind: "check" | "outline" | "draft" | "log_key" | "gate" | "page_list" | "everything" | "reviews" | "invite" | "show" | "pass" | "page_text" | "again" | "table" | "pair"; data: Record<string, unknown> }
export interface QyCall { visit: string; site: string | null; changes: Pick<QyChange, "seq" | "at" | "kind" | "data">[]; asks: QyAsk[]; have: string | null }
/** LynkQuery's switch stands on look only or off (services/query_rest.py): why, when it is expected back, and when to ask again. */
export interface QyRest { position: "look" | "off"; why: string; /** Seconds since 1970; null when nobody can say. */ back_at: number | null; late: boolean; try_again_s: number }
export interface QyReply {
  rest?: QyRest; state: "ok" | "closed" | "rest"; changes: { seq: number; state: "accepted" | "failed"; why: string | null }[]; asks: { id: number; state: "accepted" | "failed"; why: string | null; key?: string; list?: string; reviews?: string[]; table?: QyTableRow[]; pair?: QyTwoPages; ticket?: string; invite?: { client: string; code: string }; show?: string; pass?: string; page_text?: { path: string; text: string }; again?: { path: string; gone: number; left: number } }[];
  site: string | null; version: string | null; screen: QyScreen | null;
}
/** The one value kept on the device; null forgets it. */
export interface QyStore { read(): string | null; write(v: string | null): void }
interface QyKeptHere { v: 1; me: string; visit: string; seq: number; ask: number; at: number; version: string | null; screen: QyScreen; changes: QyChange[]; asks: QyAsk[] }
export type QyRound = "fresh" | "same" | "offline" | "closed" | "waits" | "rests";
const qlAnswer = (x: unknown): x is QyReply => { const r = x as QyReply | null; return !!r && (r.state === "ok" || r.state === "closed" || (r.state === "rest" && !!r.rest)) && Array.isArray(r.changes) && Array.isArray(r.asks); };

export class QyLink {
  world: QsWorld | null = null; /** When the figures on the screen came from the cloud; null before the first answer. */ at: number | null = null;
  /** What the cloud did not do of what was asked for, and a key that is shown once. */ refused: { kind: QyAsk["kind"]; why: string | null }[] = []; key = ""; private list = "";
  /** Set while LynkQuery is switched off or can only be looked at: the host shows the maintenance page or line from it. */ rest: QyRest | null = null;
  private visit: string; private version: string | null = null; private asks: QyAsk[] = []; private lastAsk = 0; private busy = false; private again = false; private tried = 0; private wanted: string | null = null;
  constructor(private me: string, private post: (c: QyCall) => Promise<unknown>, private store: QyStore, private now: () => number, random: () => string, private other: QyDoors = {}) { this.visit = random(); }

  private ask(kind: QyAsk["kind"], data: Record<string, unknown>): boolean { if (this.asks.length >= QUERY_REG.door.asks_most) return false; if (!this.asks.some((a) => a.kind === kind && JSON.stringify(a.data) === JSON.stringify(data))) this.asks.push({ id: ++this.lastAsk, kind, data }); return true; }
  private doors(): QyDoors {
    return { ...this.other, keeps: true, check: (site) => this.ask("check", { site }), outline: (site, word, addresses, country = "") => this.ask("outline", { site, word, addresses, ...(country ? { country } : {}) }), draftText: (site, plan) => this.ask("draft", { site, plan }),
      everything: (site) => this.ask("everything", { site }), pageList: (site) => this.ask("page_list", { site }), reviews: (site) => this.ask("reviews", { site }), table: (site, lines) => this.ask("table", { site, lines }), pair: (site, mine, other) => this.ask("pair", { site, mine, other }), pass: (site, sheet) => (this.ask("pass", { site, ...sheet }) ? "" : null), again: (site, path) => this.ask("again", { site, path }), pageText: (site, path) => this.ask("page_text", { site, path }), show: (site, sheet) => (this.ask("show", { site, ...sheet }) ? "" : null), invite: (client, site) => (this.ask("invite", { site, client }) ? "" : null), connectGate: (site, login) => this.ask("gate", { site, ...login, consent: true }), logKey: (site) => (this.ask("log_key", { site }) ? "" : null), page: this.other.page ?? ((address) => { const s = [...(this.world?.live.sites.values() ?? [])].find((x) => address.startsWith(x.address)); return !!s?.counter; }) };
  }
  /** What this device kept for this very person; anything else, or anything broken, is forgotten. */
  open(): QsWorld | null {
    const raw = this.store.read(); if (raw === null) return null;
    try {
      const k = JSON.parse(raw) as QyKeptHere; if (k.v !== 1 || k.me !== this.me || !Array.isArray(k.changes) || !Array.isArray(k.asks) || !Number.isSafeInteger(k.seq)) throw new Error("not_mine");
      const w = qyWorld(k.screen, this.now, this.doors()); w.live.changes.push(...k.changes); w.live.lastSeq = k.seq; w.live.online = false;
      this.visit = k.visit; this.asks = k.asks; this.lastAsk = k.ask; this.version = k.version; this.at = k.at; return (this.world = w);
    } catch { this.store.write(null); return null; }
  }
  /** Keeps the page as it is now, with all that waits. Figures too big to keep are left out, the waiting work never. */
  keep(): boolean {
    const w = this.world; if (!w || this.at === null) return false; const live = w.live, wait = live.changes.filter((c) => c.state !== "accepted");
    const s = JSON.stringify({ v: 1, me: this.me, visit: this.visit, seq: live.lastSeq, ask: this.lastAsk, at: this.at, version: this.version, screen: qyDump(w, this.who(live)), changes: wait, asks: this.asks.filter((a) => !qlSecret(a)) } satisfies QyKeptHere);
    if (new TextEncoder().encode(s).length > QUERY_REG.door.kept_bytes) { const lean = JSON.stringify({ ...(JSON.parse(s) as QyKeptHere), version: null, screen: qyLean(qyDump(w, this.who(live))) }); if (new TextEncoder().encode(lean).length > QUERY_REG.door.kept_bytes) return false; this.store.write(lean); return true; } this.store.write(s); return true;
  }
  private who(live: LiveQuery): string { return live.me; }
  get waits(): number { return this.asks.length + (this.world?.live.changes.filter((c) => c.state === "queued" || c.state === "sent").length ?? 0); }

  /** One round with the cloud, or several while new work keeps coming. A website by name opens that one. */
  async sync(site: string | null = null): Promise<QyRound> {
    if (site) this.wanted = site; if (this.busy) { this.again = true; return "waits"; } this.busy = true; this.tried = this.now();
    try {
      let reviews: string[] | null = null, table: QyTableRow[] | null = null, pair: QyTwoPages | null = null, invite: { client: string; code: string } | null = null, key = "", show = "", pass = "", page_text: { path: string; text: string } | null = null, again: { path: string; gone: number; left: number } | null = null; const was = this.world?.site;
      for (let i = 0; i < QUERY_REG.door.rounds; i++) {
        this.again = false; const live = this.world?.live; if (live) live.online = true;
        const changes = (live?.send() ?? []).slice(0, QUERY_REG.door.changes_most), asks = this.asks.slice(), whole = this.wanted === null && !changes.length && !asks.length;
        let r: unknown; try { r = await this.post({ visit: this.visit, site: this.wanted ?? this.world?.site ?? null, changes: changes.map(({ seq, at, kind, data }) => ({ seq, at, kind, data })), asks, have: whole ? this.version : null }); } catch { r = null; }
        if (!qlAnswer(r)) { if (live) live.online = false; this.asks = this.asks.filter((a) => !qlSecret(a));                      // a login never waits on a device: it is typed again
          this.keep(); return "offline"; }
        this.rest = r.state === "rest" ? r.rest ?? null : null;
        if (this.rest) {                                                                                     // nothing was taken: all that waits stays here, and what can be seen is seen
          if (r.screen && !this.waits) { const w = qyWorld(r.screen, this.now, this.doors()); w.live.lastSeq = live?.lastSeq ?? 0; w.live.changes.push(...(live?.changes.filter((c) => c.state === "failed") ?? [])); this.world = w; this.version = r.version; this.at = this.now(); this.wanted = null; }
          if (this.world) this.world.live.online = false; this.keep(); return "rests";
        }
        if (r.state === "closed") { this.world = null; this.asks = []; this.version = this.at = null; this.wanted = null; this.store.write(null); return "closed"; }
        live?.answered(r.changes); for (const a of r.asks) { const x = this.asks.find((y) => y.id === a.id); if (!x) continue; if (a.state === "failed") this.refused.push({ kind: x.kind, why: a.why }); if (a.key) this.key = key = a.key; if (a.invite) invite = a.invite; if (a.show) show = a.show; if (a.pass) pass = a.pass; if (a.page_text) page_text = a.page_text; if (a.again) again = a.again; if (a.list) this.list = a.list; if (a.reviews) reviews = a.reviews; if (a.table) table = a.table; if (a.pair) pair = a.pair; if (a.ticket) this.other.take?.(a.ticket); this.asks = this.asks.filter((y) => y !== x); }
        if (this.waits || this.again) continue;                                                             // more was done meanwhile: that goes first
        this.at = this.now(); this.wanted = null; if (!r.screen) { if (this.world && this.list) this.world.list = this.list; if (this.world && reviews) this.world.brought = reviews; if (this.world && table) this.world.table = table; if (this.world && pair) this.world.pair = pair; if (this.world) this.world.once = { key, invite, ...(show ? { show } : {}), ...(pass ? { pass } : {}), ...(page_text ? { page_text } : {}), ...(again ? { again } : {}) }; this.keep(); return "same"; }
        const failed = live?.changes.filter((c) => c.state === "failed") ?? [], w = qyWorld(r.screen, this.now, this.doors()); w.live.lastSeq = live?.lastSeq ?? 0; w.live.changes.push(...failed);
        if (w.site === this.world?.site) w.list = this.list; else this.list = ""; if (reviews && w.site === was) w.brought = reviews; if (table && w.site === was) w.table = table; if (pair && w.site === was) w.pair = pair; w.once = { key, invite, ...(show ? { show } : {}), ...(pass ? { pass } : {}), ...(page_text ? { page_text } : {}), ...(again ? { again } : {}) }; this.world = w; this.version = r.version; this.keep(); return "fresh";
      }
      this.keep(); return "waits";
    } finally { this.busy = false; }
  }
  /** Called often by the page; asks the cloud only when it is time, or when something waits. */
  due(): boolean { return !this.busy && this.now() - this.tried >= (this.rest ? Math.min(this.rest.try_again_s, 300) + this.lastAsk % 30 : this.waits ? 5 : QUERY_REG.door.every_s); }
}
