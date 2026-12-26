/** Booking for work in LynkBooking (section 8; master blueprint 64.9): a company's own rules for the trips of its people. The rules are those of services/booking_work.py, which
 *  decides on a real page; on samples this engine answers. Inside the rules a trip is approved at once, above them somebody else says yes, and beyond the most it never is.
 *  Two currencies are never compared: such a trip always waits for a person. It brings in no other service. */
export interface WkRules { free_to: number | null; most: number | null; currency: string }
export interface WkTrip { booking: string; who: string; name: string; from: number; total: number; currency: string; state: "asked" | "approved" | "refused"; why: string; what?: string; booked?: string }
export type WkRes = { ok: boolean; why?: string; state?: WkTrip["state"] };
const wkNo = (why: string): WkRes => ({ ok: false, why }), wkWhole = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;
export function wkAnswer(c: WkRules, total: number, currency: string, why: string): WkRes {
  const ask: WkRes = why.trim() ? { ok: true, state: "asked" } : wkNo("reason"); if (currency !== c.currency) return ask;
  if (c.most !== null && total > c.most) return wkNo("too_much"); return c.free_to !== null && total <= c.free_to ? { ok: true, state: "approved" } : ask;
}
export class WorkTrips {
  rules: WkRules | null = null; trips: WkTrip[] = [];
  /** `role` says who somebody is in the company; `stop` cancels the booking of a trip that was refused. */
  constructor(private role: (who: string) => string, private stop: (booking: string) => void = () => undefined) {}
  private leads(who: string): boolean { return ["owner", "manager"].includes(this.role(who)); }
  setRules(r: WkRules, by: string): WkRes {
    if (!this.leads(by)) return wkNo("not_allowed"); if ([r.free_to, r.most].some((n) => n !== null && !wkWhole(n)) || (r.most !== null && r.free_to !== null && r.free_to > r.most) || !r.currency) return wkNo("work_rules"); this.rules = { ...r }; return { ok: true };
  }
  ask(x: Omit<WkTrip, "state">): WkRes {
    if (!this.rules || !this.role(x.who)) return wkNo("not_allowed"); if (this.trips.some((t) => t.booking === x.booking)) return wkNo("already");
    const r = wkAnswer(this.rules, x.total, x.currency, x.why); if (r.ok) this.trips.push({ ...x, state: r.state! }); return r;
  }
  decide(booking: string, yes: boolean, by: string): WkRes {
    const t = this.trips.find((x) => x.booking === booking); if (!t || t.state !== "asked") return wkNo("state"); if (!this.leads(by)) return wkNo("not_allowed"); if (t.who === by) return wkNo("someone_else");
    t.state = yes ? "approved" : "refused"; if (!yes) this.stop(booking); return { ok: true };
  }
}

type Wt = (k: string, v?: Record<string, string | number>) => string;
/** What the page needs of ts/src/bookview.ts. */
export interface WkHost { t: Wt; e: (s: unknown) => string; f: () => Record<string, string>; who: () => string; money: (n: number, cur: string) => string; minor: (s: string) => number | null; cur: () => string; day: (t: number) => string; today: () => string; month: (m: string) => string;
  btn: (a: string, w: string, c?: string) => string; acts: (...b: string[]) => string; field: (k: string, l: string, eg: string) => string; select: (k: string, l: string, o: readonly [string, string][]) => string; sel: (k: string, o: readonly string[]) => string; table: (h: string[], r: string[][], n?: number[]) => string; section: (t: string, b: string, rule?: string) => string; said: (r: WkRes, word?: string) => boolean;
  role: (who: string) => string; /** The door of a real business (services/booking_work.py). */ call?: WkCall; draw: () => void }
export type WkCall = (op: string, a: Record<string, unknown>) => Promise<{ ok: boolean; why?: string } & Record<string, unknown>>;
export class WorkPages {
  T: WorkTrips; private seen: { rules: WkRules | null; waits: WkTrip[]; month: string; rows: WkTrip[] } | null = null; private busy = false; private lost = false;
  constructor(private h: WkHost) { this.T = new WorkTrips(h.role); }
  sample(l: readonly Omit<WkTrip, "state">[], r: WkRules, by: string): void { this.T = new WorkTrips(this.h.role); this.T.setRules(r, by); for (const x of l) this.T.ask(x); }
  private months(): string[] { const [y, m] = this.h.today().split("-").map(Number) as [number, number]; return [0, 1, 2].map((i) => { const k = y * 12 + m - 1 - i; return `${Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, "0")}`; }); }
  /** On a real business: what the cloud says, asked once and again after each step. */
  private load(month: string): void {
    const c = this.h.call; if (!c || this.busy || (this.seen?.month === month && !this.lost)) return; this.busy = true;
    void Promise.all([c("waits", {}), c("month", { month })]).then(([w, m]) => { this.lost = !w.ok; if (w.ok) this.seen = { rules: (w["rules"] ?? null) as WkRules | null, waits: w["trips"] as WkTrip[], month, rows: (m.ok ? m["trips"] : []) as WkTrip[] }; }, () => { this.lost = true; }).finally(() => { this.busy = false; if (this.seen || this.lost) { const l = this.lost; this.h.draw(); this.lost = l; } });
  }
  html(): string {
    const { t, e, money, btn, acts, section, table } = this.h, ms = this.months(), month = this.h.sel("wm", ms), real = !!this.h.call; if (real && !this.lost) this.load(month);
    if (real && !this.seen) return this.lost ? `<p class="note">${e(t("bo_w_lost"))}</p>${acts(btn("wkagain", "fd_try_again", "primary"))}` : `<p class="note" role="status">${e(t("loading"))}</p>`;
    const R = real ? this.seen!.rules : this.T.rules, waits = real ? this.seen!.waits : this.T.trips.filter((x) => x.state === "asked"), rows = real ? this.seen!.rows : this.T.trips.filter((x) => x.state === "approved" && new Date(x.from * 1000).toISOString().startsWith(month));
    const now = R ? table(["bo_w_free", "bo_w_most"], [[R.free_to, R.most].map((n) => e(n === null ? t("so_no_limit") : money(n, R.currency)))]) : "";
    const rules = section(t("bo_w_rules"), `${now}<div class="acl-form">${this.h.field("wf", "bo_w_free", "100")}${this.h.field("wx", "bo_w_most", "400")}</div>${acts(btn("wkrules", "acl_save", "primary"))}`, "bo_w_rules_how");
    const ask = section(t("bo_w_ask"), waits.length ? table(["of_col_who", "bo_what", "of_price", "of_col_action"], waits.map((x) => [`<strong data-names="off">${e(x.name || x.who)}</strong><br><span class="note">${e(x.why)}</span>`, e([x.what ?? "", this.h.day(x.from)].filter(Boolean).join(" · ")), e(money(x.total, x.currency)), `${btn(`wkyes:${x.booking}`, "so_approve", "primary")} ${btn(`wkno:${x.booking}`, "co_refuse")}`]), [2]) : `<p class="note">${e(t("bo_w_nothing"))}</p>`);
    const sums = new Map<string, number>(); for (const x of rows) sums.set(x.currency, (sums.get(x.currency) ?? 0) + x.total);
    const cost = section(t("bo_w_month"), `<div class="acl-form">${this.h.select("wm", "gl_col_month", ms.map((m) => [m, this.h.month(m)]))}</div>${rows.length ? table(["of_col_who", "bo_what", "of_price"], [...rows.map((x) => [`<span data-names="off">${e(x.name || x.who)}</span>`, e([x.what ?? "", this.h.day(x.from)].filter(Boolean).join(" · ")), e(money(x.total, x.currency))]), ...[...sums].map(([c, n]) => [`<strong>${e(t("bo_total"))}</strong>`, "", `<strong>${e(money(n, c))}</strong>`])], [2]) : `<p class="note">${e(t("bo_w_no_trips"))}</p>`}`);
    return `${ask}${rules}${cost}`;
  }
  act(k: string, v: string): boolean {
    const h = this.h, f = h.f(); if (!["wkrules", "wkyes", "wkno", "wkagain"].includes(k)) return false; if (k === "wkagain") { this.lost = false; return true; }
    const read = (s: string | undefined): number | null | undefined => (s?.trim() ? (h.minor(s) ?? undefined) : null), a = read(f["wf"]), z = read(f["wx"]); if (k === "wkrules" && (a === undefined || z === undefined)) { h.said({ ok: false, why: "not_whole" }); return true; }
    const word = k === "wkrules" ? "bo_w_ok_rules" : k === "wkyes" ? "bo_w_ok_yes" : "bo_w_ok_no", done = (r: WkRes): void => { if (h.said(r, word) && k === "wkrules") { delete f["wf"]; delete f["wx"]; } };
    if (h.call) { if (!this.busy) { this.busy = true; void h.call(k === "wkrules" ? "rules" : "decide", k === "wkrules" ? { free_to: a, most: z, currency: h.cur() } : { booking: v, yes: k === "wkyes" }).then((r) => { done(r); this.seen = null; }, () => h.said({ ok: false, why: "offline" })).finally(() => { this.busy = false; h.draw(); }); } return true; }
    done(k === "wkrules" ? this.T.setRules({ free_to: a!, most: z!, currency: h.cur() }, h.who()) : this.T.decide(v, k === "wkyes", h.who())); return true;
  }
}
