/** The switches on LynkOmni's own staff screen (owner, 29 December 2026; staff.lynkomni.com/switches): one row for each service A to Z, the
 *  website and all of LynkOmni above them. Every rule is ts/src/switches.ts. Off or look only is asked for with a reason and a length; a
 *  second person agrees from their own sign-in, or confirms afterwards in an emergency. Opening goes staff, one country, everyone, and
 *  only once the checks passed. Words: web/switches (prefix sw_). Styles: web/shell/switches.css. Acts: sx:<what>:<id>. */
import { LiveSwitches, type SwAsk, type SwRes, type SwRow } from "./switches.js";
import { SWITCHES } from "./switches.generated.js";
import { noticeHtml } from "./errorbox.js";
import { nameById, plainOf } from "./names.js";
import { menuOrder } from "./navigation.js";

export interface SxLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; lang: string; /** This minute. */ now: () => number; num: (n: number) => string; /** Work under way now, which ends first (services/switches.py running). */ running: () => { payments: number; deliveries: number }; me: () => string; who: (id: string) => string; time: (minute: number) => string; minutes: (n: number) => string; countries: readonly (readonly [string, string])[]; /** The services a service is joined to (catalog/connections.v1.json). */ joined: (id: string) => readonly string[]; mark: (id: string) => string }
const SX_WHY: Record<string, string> = { right: "sw_role", second_same: "sw_second_why", second_right: "sw_role", open_votes: "sw_e_votes", checks: "sw_e_checks", too_long: "sw_long", why: "sw_say_why", until: "sw_long", nothing: "sw_done_already", step: "sw_done_already" };
const SX_LONG = [30, 60, 120, 240, 480] as const;
export class SwitchView {
  open = ""; tab: "switches" | "log" = "switches"; private f: Record<string, string> = {}; private note: { ok: boolean; text: string } | null = null;
  /** An act that waits until the person has proved again that it is them (the step-up card service_switch, shown by the screen). */
  pending = "";
  constructor(readonly X: LiveSwitches, private readonly c: () => SxLook) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c().t(k, v);
  /** The name of a switch: a service, the website, or all of LynkOmni. */
  name(id: string): string { return id === "everything" ? this.t("sw_all") : id === "website" ? this.t("sw_site") : nameById(id) ?? id; }
  private btn(act: string, word: string, cls = "secondary", more = ""): string { const { esc } = this.c(); return `<button type="button" class="${cls}" data-act="sx:${esc(act)}"${more}>${esc(this.t(word))}</button>`; }
  private state(id: string): { word: string; cls: string; row: SwRow | undefined; asked: SwRow | undefined } {
    const row = this.X.now.get(id), asked = this.X.waiting(this.c().now()).includes(id) ? this.X.asked.get(id) : undefined;
    return { row, asked, word: row ? (row.to === "look" ? "sw_p_look" : "sw_p_off") : "sw_p_on", cls: row ? row.to : "on" };
  }
  private rowHtml(id: string, how = ""): string {
    const c = this.c(), s = this.state(id), on = !s.row, name = this.name(id);
    const plain = nameById(id) ? plainOf(name, this.t) : ""; return `<li data-item="${c.esc(id)}" data-label="${c.esc(name)}"><div class="sx-row">${c.mark(id)}<div class="sx-nm"><strong data-names="off">${c.esc(name)}</strong>${how || plain ? `<span class="sx-sub">${c.esc(how ? this.t(how) : plain)}</span>` : ""}<span class="sx-st sx-${s.cls}">${c.esc(this.t(s.word))}${s.row ? ` · ${c.esc(this.t("sw_back"))} ${c.esc(c.time(s.row.until))}` : ""}</span>${s.asked ? `<span class="sx-sub">${c.esc(this.t("sw_waits"))}</span>` : ""}</div><button type="button" class="sx-sw" role="switch" aria-checked="${on}" aria-label="${c.esc(name)}" aria-expanded="${this.open === id}" data-act="sx:open:${c.esc(id)}"><span></span></button></div>${this.open === id ? `<div class="sx-in">${s.asked ? this.askedHtml(s.asked) : s.row ? this.offHtml(id, s.row) : this.formHtml(id)}</div>` : ""}</li>`;
  }
  private said(): string { const n = this.note; return n ? noticeHtml(this.t, n.ok ? { level: "success", text: n.text } : { level: "error", text: n.text, how: this.t("fd_check_retry") }) : ""; }
  /** Asking for off or look only. */
  private formHtml(id: string): string {
    const c = this.c(), e = c.esc, master = id === "everything", parts = c.joined(id), how = this.f["to"] ?? "look";
    const pick = (v: string, word: string, say: string): string => `<label class="sx-pick"><input type="radio" name="sxTo" data-in="sx:to" value="${v}"${how === v ? " checked" : ""}><span><strong>${e(this.t(word))}</strong><span>${e(this.t(say))}</span></span></label>`;
    return `<div class="sx-form" data-form><h3>${e(this.t("sw_switch_off"))}: ${e(this.name(id))}</h3>${this.said()}${noticeHtml(this.t, { level: "warning", text: this.t(master ? "sw_stays" : id === "website" ? "sw_site_how" : "sw_parts", { n: parts.length }), ...(parts.length && !master ? { how: parts.map((p) => this.name(p)).join(", ") } : {}) })}
      ${id === "website" ? "" : `<p class="sx-run">${e(this.t("sw_r_pay", { n: c.num(c.running().payments) }))} · ${e(this.t("sw_r_way", { n: c.num(c.running().deliveries) }))}</p>`}
      <fieldset class="sx-to"><legend class="sx-hide">${e(this.t("sw_switch_off"))}</legend>${pick("look", "sw_p_look", "sw_look")}${pick("off", "sw_p_off", "sw_off_how")}</fieldset>
      <label class="sx-f" for="sxWhy"><span>${e(this.t("sw_why"))}</span><input id="sxWhy" data-in="sx:why" data-must data-must-say="${e(this.t("sw_say_why"))}" maxlength="120" value="${e(this.f["why"] ?? "")}" placeholder="${e(this.t("sw_why_hint"))}"></label>
      <label class="sx-f" for="sxLong"><span>${e(this.t("sw_long"))}</span><select id="sxLong" data-in="sx:minutes" data-must data-order="fixed" data-why="time_size"><option value=""></option>${SX_LONG.map((n) => `<option value="${n}"${this.f["minutes"] === String(n) ? " selected" : ""}>${e(c.minutes(n))}</option>`).join("")}</select></label>
      <label class="sx-f" for="sxLand"><span>${e(this.t("sw_where"))}</span><select id="sxLand" data-in="sx:land"><option value="" data-place="first">${e(this.t("sw_everywhere"))}</option>${c.countries.map(([k, w]) => `<option value="${e(k)}"${this.f["land"] === k ? " selected" : ""}>${e(w)}</option>`).join("")}</select></label>
      <div class="sx-acts">${this.btn(`ask:${id}`, "sw_ask", "primary", " data-send")}${this.btn("shut", "sw_cancel")}</div><details class="sx-more"><summary>${e(this.t("sw_emergency"))}</summary><p>${e(this.t("sw_emergency_how", { n: SWITCHES.confirm_minutes }))}</p>${this.btn(`now:${id}`, "sw_emergency", "danger", " data-send")}</details></div>`;
  }
  private factsHtml(r: SwRow): string { const c = this.c(), e = c.esc, land = r.countries.map((k) => c.countries.find(([x]) => x === k)?.[1] ?? k).join(", "); return `<dl class="sx-dl"><dt>${e(this.t("sw_why"))}</dt><dd dir="auto">${e(r.why)}</dd><dt>${e(this.t("sw_where"))}</dt><dd>${e(land || this.t("sw_everywhere"))}</dd><dt>${e(this.t("sw_asked"))}</dt><dd>${e(c.who(r.by))}</dd>${r.second ? `<dt>${e(this.t("sw_agree"))}</dt><dd>${e(c.who(r.second))}</dd>` : ""}</dl>`; }
  /** The person who asked never sees Agree: it is for someone else. */
  private mine(r: SwRow): boolean { return r.by === this.c().me(); }
  private askedHtml(r: SwRow): string { return `<div class="sx-form"><h3>${this.c().esc(this.t(r.to === "look" ? "sw_p_look" : "sw_p_off"))}: ${this.c().esc(this.name(r.what))}</h3>${this.said()}${this.factsHtml(r)}${this.mine(r) ? noticeHtml(this.t, { level: "info", text: this.t("sw_waits") }) + `<div class="sx-acts">${this.btn(`no:${r.what}`, "sw_cancel")}</div>` : `<p>${this.c().esc(this.t("sw_second_why"))}</p><div class="sx-acts">${this.btn(`yes:${r.what}`, "sw_agree", "primary")}${this.btn(`no:${r.what}`, "sw_decline")}</div>`}</div>`; }
  /** Off now: the second person after an emergency, and the way back on. */
  private offHtml(id: string, r: SwRow): string {
    const c = this.c(), e = c.esc, late = this.X.ownerToTell(c.now()).includes(id), step = r.countries.length ? 2 : r.open ? SWITCHES.opens.indexOf(r.open) + 1 : 0;
    return `<div class="sx-form"><h3>${e(this.t(r.to === "look" ? "sw_p_look" : "sw_p_off"))}: ${e(this.name(id))}</h3>${this.said()}${r.second === null ? noticeHtml(this.t, { level: "warning", text: this.t("sw_waits"), ...(late ? { how: this.t("sw_owner_told") } : {}) }) : ""}${this.factsHtml(r)}${r.second === null && !this.mine(r) ? `<div class="sx-acts">${this.btn(`confirm:${id}`, "sw_confirm", "primary")}</div>` : ""}
      <h4>${e(this.t("sw_again"))}</h4><label class="sx-tick"><input type="checkbox" data-in="sx:checks"${this.f["checks"] === "yes" ? " checked" : ""}><span>${e(this.t("sw_checks"))}</span></label>
      <label class="sx-f" for="sxFirst"><span>${e(this.t("sw_country"))}</span><select id="sxFirst" data-in="sx:first">${c.countries.map(([k, w]) => `<option value="${e(k)}"${(this.f["first"] ?? c.countries[0]?.[0]) === k ? " selected" : ""}>${e(w)}</option>`).join("")}</select></label>
      <div class="sx-acts" data-order="fixed" data-why="steps">${(["sw_staff", "sw_country", "sw_everyone"] as const).map((w, i) => this.btn(`back:${SWITCHES.opens[i]}:${id}`, w, i === Math.min(step, 2) ? "primary" : "secondary", r.open === SWITCHES.opens[i] ? ' aria-current="step"' : "")).join("")}</div></div>`;
  }
  private logHtml(): string { const c = this.c(), e = c.esc, word: Record<string, string> = { asked: "sw_asked", switched: "sw_agree", declined: "sw_declined", emergency: "sw_emergency", confirmed: "sw_confirmed", open_staff: "sw_staff", open_country: "sw_country", open_everyone: "sw_again" };
    return this.X.log.length ? `<ol class="sx-log">${[...this.X.log].reverse().map((l) => `<li><span>${e(c.time(l.at))}</span><strong>${e(this.name(l.what))}</strong><span>${e(this.t(word[l.act]!))} · ${e(this.t(l.to === "look" ? "sw_p_look" : "sw_p_off"))}</span><span dir="auto">${e(c.who(l.by))}</span></li>`).join("")}</ol>` : `<p>${e(this.t("sw_every_on"))}</p>`; }
  html(): string {
    const c = this.c(), e = c.esc, off = [...this.X.now.keys()], order = menuOrder(this.X.services.map((id) => ({ id, label: this.name(id) })), c.lang);
    return `<div class="sx"><h1>${e(this.t("sw_title"))}</h1><div class="sx-tabs" role="tablist" data-order="fixed" data-why="most_used">${(["switches", "log"] as const).map((k) => `<button type="button" role="tab" aria-selected="${this.tab === k}" data-act="sx:tab:${k}">${e(this.t(k === "log" ? "sw_history" : "sw_title"))}</button>`).join("")}</div>
      ${this.open ? "" : this.said()}${this.tab === "log" ? this.logHtml() : this.open ? `<ul class="sx-list" data-order="fixed" data-why="steps">${this.rowHtml(this.open, this.open === "everything" ? "sw_stays" : this.open === "website" ? "sw_site_how" : "")}</ul>` : `<ul class="sx-list sx-all" data-order="fixed" data-why="anchors">${this.rowHtml("everything", "sw_stays")}${this.rowHtml("website", "sw_site_how")}</ul><h2>${e(off.length ? this.t("sw_some", { n: off.length }) : this.t("sw_every_on"))}</h2><div class="sx-find"><ul class="sx-list" data-order="alpha" data-menu="switches">${order.map((x) => this.rowHtml(x.id)).join("")}</ul></div>`}</div>`;
  }
  private say(r: SwRes, word: string): void { this.note = r.ok ? { ok: true, text: this.t(word) } : { ok: false, text: r.why.map((w) => this.t(SX_WHY[w] ?? "sw_done_already")).join(" ") }; }
  private asking(what: string, emergency: boolean): SwAsk { const f = this.f; return { by: this.c().me(), what, to: f["to"] ?? "look", why: f["why"] ?? "", minutes: Number(f["minutes"] ?? 0), ...(f["land"] ? { countries: [f["land"]] } : {}), ...(emergency ? { emergency: true } : {}) } as SwAsk; }
  /** The person proved it is them: the waiting act goes on. */
  proved(): void { if (this.pending) this.act(this.pending); }
  act(a: string): boolean {
    if (!a.startsWith("sx:")) return false; const [, k = "", v = "", w = ""] = a.split(":"), c = this.c(), me = c.me(), at = c.now(), f = this.f; if (k !== "open") this.note = null;
    if (["ask", "now", "yes", "confirm", "back"].includes(k) && this.pending !== a) {
      const wrong = k === "ask" || k === "now" ? this.X.missing(this.asking(v, k === "now")) : k === "back" && f["checks"] !== "yes" ? ["checks"] : [];
      if (wrong.length) this.say({ ok: false, why: wrong }, ""); else this.pending = a; return true;
    }
    this.pending = "";
    if (k === "tab") { this.tab = v === "log" ? "log" : "switches"; this.open = ""; }
    else if (k === "open") { this.open = this.open === v ? "" : v; this.f = {}; this.note = null; }
    else if (k === "shut") this.open = "";
    else if (k === "ask" || k === "now") { const r = this.X.switch(this.asking(v, k === "now"), at); this.say(r, k === "now" ? "sw_ok" : "sw_prepared"); if (r.ok) this.f = {}; }
    else if (k === "yes" || k === "no") { const r = this.X.answer(v, me, k === "yes", at); this.say(r, k === "yes" ? "sw_ok" : "sw_declined"); if (r.ok && k === "no") this.open = ""; }
    else if (k === "confirm") this.say(this.X.confirm(v, me, at), "sw_confirmed");
    else if (k === "back") { const r = this.X.open(w, me, v, at, f["checks"] === "yes", v === "country" ? f["first"] ?? c.countries[0]?.[0] ?? "" : ""); this.say(r, "sw_ok"); if (r.ok && v === "everyone") this.open = ""; }
    else return false;
    return true;
  }
  /** true: draw again. */
  input(key: string, value: string, checked: boolean): boolean { const k = key.replace(/^sx:/, ""); this.f[k] = k === "checks" ? (checked ? "yes" : "") : value; return false; }
}
