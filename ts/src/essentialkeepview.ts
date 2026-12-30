/** Keeping track on screen for LynkEssential, drawn only for ts/src/essentialview.ts from ts/src/essentialkeep.ts: purchases by month and kind
 *  with their sum and as a file, what one number cost, regular purchases left out or changed, reminders, plans that end, and bills paid
 *  together. Words: web/essential (es_). */
import { ESSENTIAL } from "./essential.generated.js";
import type { EsEvery, EsServiceId, EsSign } from "./essential.js";
import type { EsPurchase, EsQuote, EsRegular } from "./essentiallive.js";
import type { EssentialKeep } from "./essentialkeep.js";
import { noticeHtml } from "./errorbox.js";
import { outputsHtml } from "./outputs.js";
import type { OutDoc, OutputKind } from "./outputs.js";

type EkT = (k: string, v?: Record<string, string | number>) => string;
const ekEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export interface EkLook {
  t: EkT; lang: () => string; prefix: string; icon: (id: string) => string; online: () => boolean; today: () => number; K: EssentialKeep; service: (id: EsServiceId) => string; every: (e: EsEvery) => string; provider: (id: string) => string; sign: (s: EsSign) => string;
  day: (d: number) => string; money: (n: number, cur: string) => string; parse: (text: string, cur: string) => number | null; decimals: (cur: string) => number; row: (b: EsPurchase) => string; state: (b: EsPurchase) => string;
  /** The person's own currency, for bills of one's own. */ mine: () => string | undefined; pay: (ids: readonly string[]) => void; keep: ((d: OutDoc, kind: OutputKind) => void) | null; rtl: () => boolean; /** Opens the one Scan. */ scan: (() => void) | null;
}

export class EssentialKeepView {
  private month = ""; private kind = ""; private f: Record<string, string> = {}; private open = ""; private bad = ""; private picked = new Set<string>(); private quotes: EsQuote[] = []; private agreed = new Set<EsSign>(); private key = 0; private said = "";
  constructor(private readonly c: EkLook) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn = (act: string, word: string, cls = "secondary", more = "", v?: Record<string, string | number>): string => `<button type="button" class="${cls}" data-act="${ekEsc(`${this.c.prefix}k:${act}`)}"${more}><span>${ekEsc(this.t(word, v))}</span></button>`;
  private card = (title: string, body: string, form = false): string => `<section class="card rw-card"${form ? " data-form" : ""}><h2>${ekEsc(title)}</h2>${body}</section>`;
  private list = (rows: string): string => `<ul class="rw-list es-list" role="list" data-order="fixed" data-why="time_size">${rows}</ul>`;
  private pick(id: string, word: string, opts: readonly (readonly [string, string])[], now: string, fixed = false): string { return `<label class="field es-find" for="esk-${id}"><span>${ekEsc(this.t(word))}</span><select id="esk-${id}" data-in="${ekEsc(this.c.prefix)}k-${id}"${fixed ? ' data-order="fixed" data-why="time_size"' : ' data-order="alpha"'}>${opts.map(([a, b]) => `<option value="${ekEsc(a)}"${a === now ? " selected" : ""}>${ekEsc(b)}</option>`).join("")}</select></label>`; }
  private box(id: string, word: string, eg: string, was = "", num = false): string { return `<label class="field" for="esk-${id}"><span>${ekEsc(this.t(word))}</span><input id="esk-${id}" type="text" data-must autocomplete="off" data-in="${ekEsc(this.c.prefix)}k-${id}" value="${ekEsc(this.f[id] ?? was)}" placeholder="${ekEsc(eg)}"${num ? ' inputmode="decimal" dir="ltr"' : ""}></label>`; }
  private wrong(how: string): string { return this.bad ? noticeHtml(this.t, { level: "error", text: this.t(this.bad), how }) : ""; }
  private monthName(m: string): string { return new Intl.DateTimeFormat(this.c.lang(), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01T00:00:00Z`)); }

  // ---- looking back
  mine(): string {
    const K = this.c.K, months = K.months(), kinds = [...new Set(K.back(null, null).rows.map((b) => b.quote.ask.service))].map((s) => [s, this.c.service(s)] as const).sort((a, b) => a[1].localeCompare(b[1], this.c.lang())), r = K.back(this.month || null, this.kind || null);
    if (!months.length) return ""; const sums = r.sums.map(([c, n]) => this.c.money(n, c)).join(" + ");
    return this.card(this.t("es_mine"), `<div class="es-top">${this.pick("month", "es_look_month", [["", this.t("es_look_all")], ...months.map((m) => [m, this.monthName(m)] as const)], this.month, true)}${this.pick("kind", "es_look_kind", [["", this.t("es_look_any")], ...kinds], this.kind)}</div>
      <p><strong>${ekEsc(this.t("es_spent", { amount: sums || "0" }))}</strong></p><p class="note">${ekEsc(this.t("es_spent_rule"))}</p>${r.rows.length ? this.list(r.rows.map((b) => this.c.row(b)).join("")) : `<p>${ekEsc(this.t("es_none"))}</p>`}${this.c.keep && r.rows.length ? outputsHtml(this.c.t, ekEsc, `${this.c.prefix}k:out`) : ""}`);
  }
  private doc(): OutDoc {
    const r = this.c.K.back(this.month || null, this.kind || null), cell = (n: number, cur: string): { text: string; minor: number; decimals: number } => ({ text: this.c.money(n, cur), minor: n, decimals: this.c.decimals(cur) });
    return { title: this.t("es_mine"), about: [...(this.month ? [this.monthName(this.month)] : []), ...(this.kind ? [this.c.service(this.kind as EsServiceId)] : []), this.t("es_not_tax")], sections: [{ heading: "", table: { head: [this.t("es_look_day"), this.t("es_look_kind"), this.t("es_provider"), this.t("es_total"), this.t("es_look_state")], num: [3], rows: r.rows.map((b) => [this.c.day(Math.floor(b.at / 86400)), this.c.service(b.quote.ask.service), this.c.provider(b.quote.ask.provider), cell(b.quote.total, b.quote.currency), this.c.state(b)]) } }, { heading: "", lines: [this.t("es_spent", { amount: r.sums.map(([c, n]) => this.c.money(n, c)).join(" + ") || "0" }), this.t("es_spent_rule")] }], lang: this.c.lang(), dir: this.c.rtl() ? "rtl" : "ltr", file: this.t("es_mine") };
  }
  /** What one saved number or meter cost in each of the last months, under its own row. */
  cost(id: string): string {
    if (this.open !== `cost:${id}`) return ""; const r = this.c.K.cost(id); if (!r) return `<div class="es-more kd-full"><p class="note">${ekEsc(this.t("es_mine_none"))}</p></div>`; const top = Math.max(...r.months.map(([, n]) => n), 1);
    return `<div class="es-more kd-full"><ul class="es-cost" role="list" data-order="fixed" data-why="time_size">${r.months.map(([m, n]) => `<li><span>${ekEsc(this.monthName(m))}</span><i aria-hidden="true"><b style="inline-size:${Math.floor((n * 100) / top)}%"></b></i><strong>${ekEsc(this.c.money(n, r.currency))}</strong></li>`).join("")}</ul></div>`;
  }
  costBtn(id: string): string { return this.btn(`cost:${id}`, "es_cost", "secondary", ` aria-expanded="${this.open === `cost:${id}`}"`); }

  // ---- regular purchases
  regular(r: EsRegular): string {
    const cur = this.c.mine() ?? this.c.K.k.providers.find((p) => p.id === r.ask.provider)!.currency, form = this.open === `reg:${r.id}` ? `<div class="es-more kd-full" data-form>${this.pick("every", "es_how_often", ESSENTIAL.regular.every.map((e) => [e, this.c.every(e)] as const), this.f["every"] ?? r.every, true)}${this.box("most", "es_most", "100", new Intl.NumberFormat(this.c.lang(), { useGrouping: false }).format(r.most / 10 ** this.c.decimals(cur)), true)}${this.wrong(this.t("es_f_most"))}${this.btn(`doreg:${r.id}`, "es_save", "primary")}</div>` : "";
    return `<li><strong>${ekEsc(this.c.service(r.ask.service))}</strong><span class="note"><bdi>${ekEsc(this.c.provider(r.ask.provider))}</bdi> · ${ekEsc(this.c.every(r.every))} · ${ekEsc(this.t("es_next", { day: this.c.day(this.c.K.next(r)) }))}</span><span class="es-two">${this.btn(`skip:${r.id}`, "es_skip")}${this.btn(`reg:${r.id}`, "change", "secondary", ` aria-expanded="${!!form}"`)}<button type="button" class="secondary" data-act="${ekEsc(this.c.prefix)}stopreg:${ekEsc(r.id)}"><span>${ekEsc(this.t("es_stop"))}</span></button></span>${form}</li>`;
  }

  // ---- today and soon
  home(): string {
    const K = this.c.K, due = K.due().map((r) => `<li><strong data-names="off">${ekEsc(r.name)}</strong><span class="note">${ekEsc(this.c.day(K.day(r)!))}</span>${this.btn(`remdone:${r.id}`, "es_rem_done", "primary")}</li>`).join("");
    const ends = K.ends().map((x) => `<li><strong>${ekEsc(this.t("es_ends_on", { service: this.c.service(x.purchase.quote.ask.service), day: this.c.day(x.day) }))}</strong><span class="note" data-names="off">${ekEsc(x.purchase.for)}</span><button type="button" class="primary" data-act="${ekEsc(this.c.prefix)}again:${ekEsc(x.purchase.id)}"><span>${ekEsc(this.t("es_again"))}</span></button></li>`).join("");
    return `${this.said ? noticeHtml(this.t, { level: "success", text: this.said }) : ""}${due ? this.card(this.t("es_rem_today"), this.list(due)) : ""}${ends ? this.card(this.t("es_ends"), this.list(ends)) : ""}`;
  }
  /** Bills that are due: each can be paid alone, chosen to be paid with others, or marked as paid elsewhere. */
  bills(payOne: (id: string) => string): string {
    const l = this.c.K.bills(); if (!l.length) return ""; const many = l.length > 1;
    return this.card(this.t("es_bills"), `${this.list(l.map((d) => `<li>${many ? `<label class="es-agree"><input type="checkbox" data-act="${ekEsc(this.c.prefix)}k:pick:${ekEsc(d.saved.id)}"${this.picked.has(d.saved.id) ? " checked" : ""}><span data-names="off">${ekEsc(d.saved.name)}</span></label>` : `<strong data-names="off">${ekEsc(d.saved.name)}</strong>`}<span class="note">${ekEsc(this.t("es_due", { amount: this.c.money(d.total, d.currency), day: this.c.day(d.day) }))}</span><span class="es-two">${payOne(d.saved.id)}${this.btn(`else:${d.saved.id}:${d.day}`, "es_elsewhere")}</span></li>`).join(""))}${many ? `<div class="actions">${this.btn("many", "es_pay_chosen", "secondary", this.picked.size > 1 ? "" : ` disabled data-why="${ekEsc(this.t("es_choose_two"))}"`)}</div>` : ""}`);
  }
  reminders(): string {
    const K = this.c.K, rows = K.reminders.map((r) => `<li><strong data-names="off">${ekEsc(r.name)}</strong><span class="note">${ekEsc(r.every === "once" ? this.t("es_e_once") : this.c.every(r.every))} · ${ekEsc(this.t("es_next", { day: this.c.day(K.day(r)!) }))}</span>${this.btn(`remoff:${r.id}`, "es_remove")}</li>`).join("");
    const eg = new Date((this.c.today() + 7) * 86400000).toISOString().slice(0, 10), form = this.open === "rem" ? `<div class="es-more" data-form>${this.box("name", "es_rem_name", this.t("es_s_rent_dues"))}${this.box("first", "es_rem_first", eg)}${this.pick("rem", "es_how_often", [["once", this.t("es_e_once")], ...ESSENTIAL.regular.every.map((e) => [e, this.c.every(e)] as const)], this.f["rem"] ?? "month", true)}${this.wrong(this.bad === "es_name_first" ? this.t("es_f_name") : this.bad === "es_rem_full" ? this.t("es_f_full") : this.t("es_f_date", { eg }))}${this.btn("dorem", "es_save", "primary")}</div>` : this.btn("rem", "es_rem_add");
    return this.card(this.t("es_rem"), `<p class="note">${ekEsc(this.t("es_rem_rule"))}</p>${rows ? this.list(rows) : ""}${form}`);
  }

  // ---- bills together
  many(): string {
    const must = [...new Set(this.quotes.flatMap((q) => q.must))], left = must.filter((s) => !this.agreed.has(s)), cur = this.quotes[0]!.currency, sum = this.quotes.reduce((s, q) => s + q.total, 0);
    return this.card(this.t("es_review"), `<p class="note">${ekEsc(this.t("es_many_rule"))}</p><dl class="es-sums">${this.quotes.map((q) => `<div><dt>${ekEsc(this.c.service(q.ask.service))} · <bdi data-names="off">${ekEsc(this.c.K.k.saved.find((s) => s.service === q.ask.service && s.detail === q.ask.detail)?.name ?? q.ask.detail)}</bdi></dt><dd>${ekEsc(this.c.money(q.total, q.currency))}</dd></div>`).join("")}<div class="es-total"><dt>${ekEsc(this.t("es_total"))}</dt><dd>${ekEsc(this.c.money(sum, cur))}</dd></div></dl>${must.map((s) => `<label class="es-agree"><input type="checkbox" data-act="${ekEsc(this.c.prefix)}k:agree:${s}"${this.agreed.has(s) ? " checked" : ""}><span>${ekEsc(this.c.sign(s))}</span></label>`).join("")}${this.wrong(this.t("es_f_later"))}${this.btn("paymany", "es_pay", "primary", ` data-wait${left.length ? ` disabled data-why="${ekEsc(this.t("es_n_confirm"))}"` : this.c.online() ? "" : ` disabled data-why="${ekEsc(this.t("es_offline"))}"`}`, { amount: this.c.money(sum, cur) })}`);
  }

  /** A press here. Answers the step to go to, "stay", or null when it was not one of these. */
  act(a: string): "stay" | "many" | "mine" | null {
    const [k = "", v = "", y = ""] = a.split(":"), K = this.c.K; this.bad = ""; this.said = "";
    if (k === "out") { this.c.keep?.(this.doc(), v as OutputKind); return "stay"; } if (k === "cost" || k === "reg" || k === "rem") { const x = k === "rem" ? "rem" : a; this.open = this.open === x ? "" : x; this.f = {}; return "stay"; }
    if (k === "skip") { const d = K.leaveOut(v); if (d !== null) this.said = this.t("es_skip_ok", { day: this.c.day(d) }); return "stay"; }
    if (k === "doreg") { const r = K.k.regular.find((x) => x.id === v)!, cur = this.c.mine() ?? K.k.providers.find((p) => p.id === r.ask.provider)!.currency, n = this.f["most"] === undefined ? r.most : this.c.parse(this.f["most"], cur); if (K.change(v, (this.f["every"] ?? r.every) as EsEvery, n)) { this.open = ""; this.f = {}; } else this.bad = "es_e_most"; return "stay"; }
    if (k === "dorem") { const x = (this.f["first"] ?? "").trim(), at = /^\d{4}-\d{2}-\d{2}$/.test(x) ? Date.parse(x) / 86400000 : NaN, day = Number.isInteger(at) && new Date(at * 86400000).toISOString().slice(0, 10) === x ? at : null, r = K.remind(this.f["name"] ?? "", (this.f["rem"] ?? "month") as EsEvery, day); if (r === "ok") { this.open = ""; this.f = {}; } else this.bad = { name: "es_name_first", day: "es_e_day", full: "es_rem_full" }[r]; return "stay"; }
    if (k === "remdone") { K.done(v); return "stay"; } if (k === "remoff") { K.forget(v); return "stay"; } if (k === "else") { K.paidElsewhere(v, Number(y)); this.picked.delete(v); return "stay"; }
    if (k === "pick") { if (this.picked.has(v)) this.picked.delete(v); else this.picked.add(v); return "stay"; } if (k === "agree") { if (this.agreed.has(v as EsSign)) this.agreed.delete(v as EsSign); else this.agreed.add(v as EsSign); return "stay"; }
    if (k === "many") { const l = K.bills().filter((d) => this.picked.has(d.saved.id)), mine = this.c.mine(); this.quotes = l.flatMap((d) => { const q = K.k.quote({ provider: d.saved.provider, service: d.saved.service, country: d.saved.country, detail: d.saved.detail, ...(mine ? { mine } : {}) }); return "refused" in q ? [] : [q]; }); this.agreed.clear(); if (this.quotes.length < 2 || new Set(this.quotes.map((q) => q.currency)).size > 1) return "stay"; return "many"; }
    if (k === "paymany") { const r = K.together(this.quotes, `m${++this.key}`, [...this.agreed]); if ("refused" in r) { this.bad = "es_changed"; return "stay"; } this.picked.clear(); this.month = ""; this.kind = ""; this.c.pay(r.flatMap((x) => ("purchase" in x ? [x.purchase] : []))); return "mine"; }
    if (k === "scan") { this.c.scan?.(); return "stay"; }
    return null;
  }
  input(k: string, v: string): boolean { if (k === "month") { this.month = v; return true; } if (k === "kind") { this.kind = v; return true; } this.f[k] = v; return false; }
}
