/** The team's side of LynkChat's second walk (contact_centre.work; the rules live in ts/src/inboxlive.ts): the big screen, working hours, the status
 *  of several people at once, labels proposed from the business's own words, and the customer's orders beside the chat. Drawn inside ts/src/ccview.ts,
 *  which hands in its own parts; words cc_ in web/office. */
import { SERVICE } from "./service.generated.js";
import { bizZone } from "./bizcal.js";
import type { BizCalendar } from "./bizcal.js";
import type { CcAgent, CcStatus, Conversation, InRes, LiveInbox } from "./inboxlive.js";

/** What stands beside the chat, read from the service that owns it. */
export interface CkOrders { from: string; rows: { no: string; state: string }[] }
export interface CkHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: unknown) => string; X: () => LiveInbox; who: () => string; now: () => number; f: Record<string, string>; lang: () => string; zone: () => string;
  title: () => string; name: (id: string) => string; at: (m: number) => string; group: (name: string) => string;
  btn: (act: string, word: string, cls?: string, vars?: Record<string, string | number>) => string; table: (head: string[], rows: string[][], num?: number[]) => string; section: (title: string, body: string, rule?: string) => string;
  select: (id: string, key: string, label: string, opts: readonly [string, string][]) => string; field: (id: string, key: string, label: string, hint: string) => string;
  /** The orders of a customer the business knows; null for a visitor nobody knows for certain. */ orders?: (c: Conversation) => CkOrders | null;
  /** LynkHR's shifts of a person by name, null when the business has none for them. */ shifts?: (name: string) => { day: string; start: number; end: number }[] | null;
}
const CK_WORK = SERVICE.contact_centre.work;
const ckTwo = (n: number): string => `${String(Math.floor(n / 60) % 24).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
const ckMins = (x: string): number => { const m = /^(\d{2}):(\d{2})$/.exec(x); return m ? Number(m[1]) * 60 + Number(m[2]) : -1; };

export class CkWork {
  big = false; private person = ""; private days: number[] = [1, 2, 3, 4, 5]; private many = new Set<string>();
  constructor(private h: CkHost) {}
  private me(): CcAgent | undefined { return this.h.X().agent(this.h.who()); }
  private lead(): boolean { const r = this.me()?.role; return r === "lead" || r === "admin"; }
  private clock(): Pick<BizCalendar, "offset" | "changes"> { const z = this.h.zone(), c = this.h.X().calendars[0]!; return z ? bizZone(z, this.h.now()) : { offset: c.offset, changes: c.changes ?? [] }; }

  /** The live board for a big screen: large numbers, nobody by name. */
  bigHtml(): string {
    const { t, esc } = this.h, b = this.h.X().big(this.h.now()), tile = (word: string, n: string, bad = false): string => `<div class="cc-tile"${bad ? ' data-bad="yes"' : ""}><strong>${esc(n)}</strong><span>${esc(t(word))}</span></div>`;
    const rows = b.queues.map((q) => [esc(q.id === "standard" ? t("cc_queue_standard") : this.h.group(q.name)), esc(q.waiting), esc(t("sd_minutes", { n: q.longest })), q.state === "ok" ? "" : `<strong>${esc(t(`sd_sla_${q.state}`))}</strong>`]);
    return `<div class="cc-big"><h1>${esc(this.h.title())}</h1><div class="cc-tiles">${tile("cc_col_waiting", String(b.waiting))}${tile("cc_col_longest", t("sd_minutes", { n: b.longest }))}${tile("sd_sla_at_risk", String(b.atRisk), b.atRisk > 0)}${tile("sd_sla_missed", String(b.missed), b.missed > 0)}${tile("cc_status_online", String(b.online))}${tile("cc_status_away", String(b.away))}</div>${rows.length ? this.h.table(["cc_col_queue", "cc_col_waiting", "cc_col_longest", "of_col_state"], rows, [1, 2]) : ""}<p class="note">${esc(t("cc_big_rule"))}</p><div class="acl-acts">${this.h.btn("ck:big", "gr_close")}</div></div>`;
  }
  bigButton(): string { return this.h.btn("ck:big", "cc_big_open"); }

  /** Said once to the person whose status somebody else changed. */
  told(): string {
    const { t, esc } = this.h, x = this.me()?.told; if (!x) return "";
    return `<div class="of-form cc-told" role="status"><p>${esc(t("cc_told", { name: this.h.name(x.by), status: x.custom ?? t(`cc_status_${x.status}`) }))}<br><span class="note">${esc(this.h.at(x.at))}</span></p><div class="acl-acts">${this.h.btn("ck:read", "vt_read_it")}</div></div>`;
  }

  // ---- people: hours and several at once
  private hoursOf(a: CcAgent): string {
    const { t, esc } = this.h, l = this.h.lang(), day = new Intl.DateTimeFormat(l, { weekday: "short", timeZone: "UTC" }), end = a.ending ? `<br><strong>${esc(t("cc_wk_last"))}</strong>` : "";
    if (a.shifts) return `${esc(t("cc_wk_hr"))}${end}`; if (!a.hours) return `<span class="note">${esc(t("cc_wk_none"))}</span>`;
    return `${esc(a.hours.days.map((d) => day.format(new Date(Date.UTC(2024, 0, d)))).join(", "))}<br><span dir="ltr">${ckTwo(a.hours.open)}–${a.hours.close === 1440 ? "24:00" : ckTwo(a.hours.close)}</span>${end}`;
  }
  people(): string {
    const { t, esc, btn } = this.h, X = this.h.X(), lead = this.lead(), all = X.agents.filter((a) => !a.gone && a.role !== "observer");
    const rows = all.map((a) => [esc(this.h.name(a.id)), this.hoursOf(a), ...(lead ? [a.shifts ? "" : `<span class="acl-acts">${btn(`ck:person:${a.id}`, "bu_change", "link")}${a.hours ? btn(`ck:nohours:${a.id}`, "of_grid_remove_short", "link") : ""}</span>`] : [])]);
    const l = this.h.lang(), time = (id: string, key: string, word: string, v: string): string => `<label class="of-field" for="${id}"><span>${esc(t(word))}</span><input type="time" id="${id}" placeholder="08:00" data-in="of:cc:f:${key}" value="${esc(this.h.f[key] ?? v)}"></label>`;
    const form = lead && this.person ? `<h3>${esc(this.h.name(this.person))}</h3><div class="acl-acts" role="group" aria-label="${esc(t("cc_wk"))}">${[1, 2, 3, 4, 5, 6, 7].map((d) => `<button class="secondary" aria-pressed="${this.days.includes(d)}" data-act="of:cc:ck:day:${d}">${esc(new Intl.DateTimeFormat(l, { weekday: "long", timeZone: "UTC" }).format(new Date(Date.UTC(2024, 0, d))))}</button>`).join("")}</div><div class="acl-form">${time("ckFrom", "wkfrom", "sk_f_starts", "08:00")}${time("ckTo", "wkto", "sk_f_ends", "17:00")}</div><div class="acl-acts">${btn("ck:hours", "acl_save", "primary")}${btn("ck:person:", "of_cancel", "link")}</div>` : "";
    const status: [string, string][] = [...(SERVICE.contact_centre.statuses as readonly string[]).map((s) => [s, t(`cc_status_${s}`)] as [string, string]), ...X.customStatuses.map((s) => [`+${s}`, s] as [string, string])];
    const many = lead ? this.h.section("cc_mny", `<div class="acl-acts" role="group" aria-label="${esc(t("cc_people"))}">${all.map((a) => `<button class="secondary" aria-pressed="${this.many.has(a.id)}" data-act="of:cc:ck:who:${esc(a.id)}">${esc(this.h.name(a.id))}</button>`).join("")}</div><div class="acl-form">${this.h.select("ckStatus", "manyto", "cc_col_status", status)}</div><div class="acl-acts">${btn("ck:many", "acl_save", "primary")}</div>`, "cc_mny_rule") : "";
    return `${this.h.section("cc_wk", `${this.h.table(["sd_col_agent", "cc_wk", ...(lead ? ["of_col_action"] : [])], rows)}${form}`, "cc_wk_rule")}${many}`;
  }
  /** From the clock: LynkHR's shifts stand in the inbox before anybody's hours are looked at. */
  fromHr(): void {
    const X = this.h.X(), z = this.clock(); if (!this.h.shifts) return;
    for (const a of X.agents) {
      const s = this.h.shifts(this.h.name(a.id)); if (!s && !a.shifts) continue; const off = (m: number): number => { let o = z.offset; for (const c of z.changes ?? []) if (m - c.offset >= c.from) o = c.offset; return o; };
      const now = this.h.now(), l = s?.map((x): [number, number] => { const d = Date.parse(`${x.day}T00:00:00Z`) / 60_000, a0 = d + x.start, b = d + (x.end <= x.start ? x.end + 1440 : x.end); return [a0 - off(a0), b - off(b)]; }).filter(([, y]) => y > now - 1440).slice(0, CK_WORK.shifts_max) ?? null; X.workShifts(a.id, l);
    }
  }

  // ---- labels
  proposed(c: Conversation): string {
    const { t, esc } = this.h, l = this.h.X().proposed(c.id);
    return l.length ? `<div class="cc-prop"><p class="note">${esc(t("cc_prop"))}</p>${l.map((x) => `<div class="acl-acts"><button class="secondary" data-act="of:cc:ck:add:${esc(encodeURIComponent(x))}">+ <bdi>${esc(x)}</bdi></button><button class="link" data-act="of:cc:ck:no:${esc(encodeURIComponent(x))}" aria-label="${esc(`${t("cc_prop_no")}: ${x}`)}">${esc(t("cc_prop_no"))}</button></div>`).join("")}</div>` : "";
  }
  labelWords(): string {
    const { t, esc, btn } = this.h, lead = this.lead(), rows = this.h.X().labelWords.map((x, i) => [`<bdi>${esc(x.label)}</bdi>`, x.words.map((w) => `<bdi>${esc(w)}</bdi>`).join(" · "), ...(lead ? [btn(`ck:unword:${i}`, "of_grid_remove_short", "link")] : [])]);
    const form = lead ? `<div class="acl-form">${this.h.field("ckLabel", "lwlabel", "cc_label_add", "cc_label_eg")}${this.h.field("ckWords", "lwwords", "cc_lw_f", "cc_lw_eg")}</div><div class="acl-acts">${btn("ck:words", "acl_save", "primary")}</div>` : `<p class="note">${esc(t("cc_sr_lead"))}</p>`;
    return this.h.section("cc_lw", `${rows.length ? this.h.table(["cw_label", "fb_f_text", ...(lead ? ["of_col_action"] : [])], rows) : ""}${form}`, "cc_lw_rule");
  }

  /** The customer's orders, read each time from their own service; never copied, and never for a visitor nobody knows for certain. */
  orders(c: Conversation): string {
    const { t, esc } = this.h, o = this.h.orders?.(c); if (!o?.rows.length) return "";
    return `<h3>${esc(t("of_fig_orders"))}</h3>${this.h.table(["bu_k_order", "of_col_state"], o.rows.slice(0, 5).map((x) => [`<span dir="ltr">${esc(x.no)}</span>`, esc(x.state)]))}<p class="note">${esc(t("cc_ord_from", { name: o.from, time: this.h.at(this.h.now()) }))}</p>`;
  }

  /** An act without "ck:"; the answer to say, or null when nothing needs saying. */
  act(a: string, conv: string): { r: InRes; ok: string; vars?: Record<string, string | number>; text?: string } | null {
    const [k = "", ...rest] = a.split(":"), v = rest.join(":"), X = this.h.X(), me = this.h.who(), f = this.h.f, now = this.h.now();
    if (k === "big") this.big = !this.big; else if (k === "read") X.toldRead(me);
    else if (k === "person") { this.person = v; const h = X.agent(v)?.hours; this.days = [...(h?.days ?? [1, 2, 3, 4, 5])]; f["wkfrom"] = ckTwo(h?.open ?? 480); f["wkto"] = h?.close === 1440 ? "00:00" : ckTwo(h?.close ?? 1020); }
    else if (k === "day") { const d = Number(v); this.days = (this.days.includes(d) ? this.days.filter((x) => x !== d) : [...this.days, d]).sort((x, y) => x - y); }
    else if (k === "hours") { const r = X.workHours(me, this.person, { days: this.days, open: ckMins(f["wkfrom"] ?? "08:00"), close: ckMins(f["wkto"] ?? "17:00") || 1440, ...this.clock() }); if (r.ok) this.person = ""; return { r, ok: "fw_ok_saved" }; }
    else if (k === "nohours") return { r: X.workHours(me, v, null), ok: "fw_ok_saved" };
    else if (k === "who") { if (!this.many.delete(v)) this.many.add(v); }
    else if (k === "many") {
      const to = f["manyto"] ?? "online", r = X.statusMany(me, [...this.many], (to.startsWith("+") ? "away" : to) as CcStatus, now, to.startsWith("+") ? to.slice(1) : null); if (r.ok) this.many.clear(); return { r, ok: "cc_mny_ok", vars: { n: r.done?.length ?? 0 } };
    }
    else if (k === "add") return { r: X.addLabel(conv, decodeURIComponent(v), me), ok: "fw_ok_saved" }; else if (k === "no") { X.notLabel(conv, decodeURIComponent(v), me); }
    else if (k === "words" || k === "unword") {
      const had = X.labelWords[Number(v)], r = k === "unword" ? X.setLabelWords(me, had?.label ?? "", []) : X.setLabelWords(me, f["lwlabel"] ?? "", (f["lwwords"] ?? "").split(/[,،、，;]/)); if (k === "words" && r.ok && !(f["lwwords"] ?? "").trim()) return { r: { ok: false, why: "empty" }, ok: "" };
      if (r.ok && k === "words") f["lwlabel"] = f["lwwords"] = ""; return { r, ok: "fw_ok_saved", ...(r.why === "words" ? { text: this.h.t("cc_lw_why", { n: CK_WORK.words_max, m: CK_WORK.word_chars }) } : {}) };
    }
    return null;
  }
}
