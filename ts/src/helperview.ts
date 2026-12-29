/** Software helpers of a business (LynkCheck, build section 11): who acts for it, what each may do, and one tap to stop it, on ts/src/helperproof.ts.
 *  In use the cloud signs the proof (services/helper_proofs.py); here a practice key does. Words khp_ in web/office; acts of:kd:hh:, inputs hh:. */
import { copyFieldHtml } from "./copyfield.js";
import { noticeHtml } from "./errorbox.js";
import { parseAmount } from "./enterprise.js";
import { hpKeys, hpMake } from "./helperproof.js";
import type { HpMost, HpWord } from "./helperproof.js";
import { glDecimals } from "./glcore.js";
import { formatMoney } from "./pos.js";
import { HELPER_PROOF } from "./helperproof.generated.js";
import type { KdSaid } from "./checklive.js";

export interface HhUse { at: number; act: string; to: string; minor?: number; currency?: string; word: HpWord }
export interface HhHelper { id: string; name: string; does: string[]; most: HpMost | null; a_day: number; until: number; stopped: boolean; today: number; uses: HhUse[] }
/** The business's helpers, the same rules as the cloud. */
export class LiveHelpers {
  list: HhHelper[] = []; private n = 0;
  constructor(private readonly now: () => number, private readonly room: () => number | null) {}
  on(h: HhHelper): boolean { return !h.stopped && h.until > this.now(); }
  cannot(role: string, name: string, does: readonly string[], aDay: number, days: number): string | null {
    if (role !== "owner" && role !== "manager") return "kd_err_role"; if (!name.trim() || !Number.isInteger(aDay) || aDay < 1 || aDay > HELPER_PROOF.most_a_day || !Number.isInteger(days) || days < 1 || days > HELPER_PROOF.most_days) return "khp_bad_number";
    if (!does.length || does.some((x) => !(HELPER_PROOF.does as readonly string[]).includes(x))) return "khp_bad_does"; const r = this.room(); return r !== null && this.list.filter((h) => this.on(h)).length >= r ? "khp_bad_plan" : null;
  }
  add(h: Omit<HhHelper, "id" | "stopped" | "today" | "uses">): HhHelper { const x: HhHelper = { ...h, id: (++this.n).toString(16).padStart(12, "0"), stopped: false, today: 0, uses: [] }; this.list.unshift(x); return x; }
  stop(role: string, id: string): KdSaid { if (role !== "owner" && role !== "manager") return { ok: false, why: "kd_err_role" }; for (const h of this.list) if (id === "all" || h.id === id) h.stopped = h.stopped || h.until > this.now(); return { ok: true, word: "khp_said_stop" }; }
}
export interface HhLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; lang: () => string; now: () => number; redraw: () => void; currency: () => string; room: () => number | null }
const hhEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const HH_KEY = /^[A-Za-z0-9_-]{87}$/;

export class HhDesk {
  readonly H: LiveHelpers; note: KdSaid | null = null; private f: Record<string, string> = {}; private does = new Set<string>(["ask"]); private fresh = ""; private open = "";
  constructor(private readonly l: HhLook) { this.H = new LiveHelpers(l.now, l.room); }
  reset(): void { this.note = null; this.fresh = ""; }
  private lang = (): string => (/^[a-z]{2,3}(-|$)/.test(this.l.lang()) && !/^xx/.test(this.l.lang()) ? this.l.lang() : "en");
  private num = (n: number): string => new Intl.NumberFormat(this.lang()).format(n);
  private day = (s: number): string => new Intl.DateTimeFormat(this.lang(), { dateStyle: "medium", timeZone: "UTC" }).format(s * 1000);
  private time = (s: number): string => new Intl.DateTimeFormat(this.lang(), { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(s * 1000);
  private act2 = (x: string): string => this.l.t(`khp_d_${x}`);
  private btn(act: string, word: string, cls = "secondary", more = ""): string { return `<button type="button" class="${cls}" data-act="of:kd:hh:${hhEsc(act)}"${more}>${hhEsc(this.l.t(word))}</button>`; }
  private field(id: string, label: string, hint: string, more = "", how = ""): string { return `<label class="of-field" for="hh-${id}"><span>${hhEsc(this.l.t(label))}</span><input id="hh-${id}" data-in="of:kd:hh:${id}" autocomplete="off" value="${hhEsc(this.f[id] ?? "")}" placeholder="${hhEsc(hint)}"${more}>${how ? `<small class="note">${hhEsc(this.l.t(how))}</small>` : ""}</label>`; }
  private decimals = (): number => glDecimals(this.l.currency()) ?? 2;
  private card(h: HhHelper): string {
    const { t } = this.l, on = this.H.on(h), most = h.most ? ` · ${t("khp_up_to", { sum: formatMoney(h.most.minor, h.most.currency, this.lang()) })}` : "";
    const uses = this.open !== h.id ? "" : h.uses.length ? `<ul class="kt-marks">${h.uses.map((u) => `<li>${this.l.icon(u.word === "acts_for" ? "ui-check" : "ui-close")}<span><strong>${hhEsc(this.act2(u.act))}</strong> · <bdi>${hhEsc(u.to)}</bdi>${u.minor === undefined ? "" : ` · ${hhEsc(formatMoney(u.minor, u.currency!, this.lang()))}`}<span class="kt-when">${hhEsc(this.time(u.at))} · ${hhEsc(t(u.word === "acts_for" ? "khp_w_yes" : `khp_y_${u.word}`))}</span></span></li>`).join("")}</ul>` : `<p class="note">${hhEsc(t("khp_no_use"))}</p>`;
    return `<section class="of-form" data-item="helper"><h3><bdi>${hhEsc(h.name)}</bdi></h3><p>${this.l.icon(on ? "ui-check" : "ui-close")} <strong>${hhEsc(t(h.stopped ? "khp_stopped" : on ? "khp_on" : "khp_ended"))}</strong></p><p>${hhEsc(h.does.map(this.act2).join(" · ") + most)}</p>
      <p class="note">${hhEsc(t("khp_until", { day: this.day(h.until) }))} · ${hhEsc(t("khp_today", { n: this.num(h.today), all: this.num(h.a_day) }))}</p><div class="acl-acts">${on ? this.btn(`stop:${h.id}`, "khp_stop", "secondary", ` aria-label="${hhEsc(`${t("khp_stop")}: ${h.name}`)}"`) : ""}${this.btn(`open:${h.id}`, "khp_record", "secondary", ` aria-expanded="${this.open === h.id}"`)}</div>${uses}</section>`;
  }
  html(may: boolean, sample: boolean): string {
    const { t } = this.l, n = this.note, room = this.l.room(), on = this.H.list.filter((h) => this.H.on(h)).length, money = [...this.does].some((x) => (HELPER_PROOF.with_money as readonly string[]).includes(x));
    const told = !n ? "" : n.ok ? noticeHtml(t, { level: "success", text: t(n.word) }) : noticeHtml(t, { level: "error", text: t(n.why, { n: this.num(HELPER_PROOF.most_days) }), how: t(n.why === "kd_err_role" ? "fd_ask_manager" : n.why === "khp_bad_plan" ? "khp_plan_how" : "acl_fix_and_save") });
    const given = this.fresh ? `<section class="of-form"><h2>${hhEsc(t("khp_once"))}</h2>${copyFieldHtml(t, { name: t("khp_proof"), value: this.fresh, long: true, ltr: true })}<div class="acl-acts">${this.btn("done", "khp_done")}</div></section>` : "";
    const form = !may ? "" : `<section class="of-form" data-form><h2>${hhEsc(t("khp_new"))}</h2><div class="acl-form">${this.field("name", "khp_name", t("khp_name_eg"), " data-must maxlength=\"60\"")}${this.field("pub", "khp_key", "BG3p…", " data-must dir=\"ltr\"", "khp_key_how")}</div>
      <div class="hh-does" role="group" aria-label="${hhEsc(t("khp_does"))}"><p><strong>${hhEsc(t("khp_does"))}</strong></p>${HELPER_PROOF.does.map((x) => `<button type="button" class="secondary${this.does.has(x) ? " on" : ""}" aria-pressed="${this.does.has(x)}" data-act="of:kd:hh:does:${x}">${this.does.has(x) ? this.l.icon("ui-check") : ""}<span>${hhEsc(this.act2(x))}</span></button>`).join("")}</div>
      <div class="acl-form">${money ? this.field("most", "khp_most", new Intl.NumberFormat(this.lang()).format(100), " inputmode=\"decimal\" dir=\"ltr\"") : ""}${this.field("aday", "khp_a_day", this.num(20), " data-must inputmode=\"numeric\" dir=\"ltr\"")}${this.field("days", "khp_days", this.num(30), " data-must inputmode=\"numeric\" dir=\"ltr\"")}</div><div class="acl-acts">${this.btn("make", "khp_make", "primary", " data-send")}</div></section>`;
    return `${told}<p class="note">${hhEsc(t("khp_rule"))}</p>${given}${this.H.list.length ? this.H.list.map((h) => this.card(h)).join("") : `<div class="of-empty"><p>${hhEsc(t("khp_none"))}</p>${sample ? "" : `<div class="acl-acts">${this.btn("sample", "so_load_sample")}</div>`}</div>`}${may && on > 1 ? `<div class="acl-acts">${this.btn("stop:all", "khp_stop_all")}</div>` : ""}${form}${room === null ? "" : `<p class="note">${hhEsc(t("khp_room", { n: this.num(on), all: this.num(room) }))}</p>`}`;
  }
  private make(role: string): void {
    const whole = (k: string): number => (/^\d{1,5}$/.test((this.f[k] ?? "").trim()) ? Number(this.f[k]) : NaN), does = (HELPER_PROOF.does as readonly string[]).filter((x) => this.does.has(x)), pub = (this.f["pub"] ?? "").trim(), typed = (this.f["most"] ?? "").trim(), minor = typed ? parseAmount(typed, this.decimals()) : null;
    const why = this.H.cannot(role, this.f["name"] ?? "", does, whole("aday"), whole("days")) ?? (!HH_KEY.test(pub) ? "khp_bad_key" : typed && (minor === null || minor < 0) ? "khp_bad_most" : null); if (why) { this.note = { ok: false, why }; return; }
    const now = this.l.now(), h = this.H.add({ name: this.f["name"]!.trim(), does, most: minor === null ? null : { minor, currency: this.l.currency() }, a_day: whole("aday"), until: now + whole("days") * 86400 }); this.f = {}; this.does = new Set(["ask"]); this.note = null;
    void (async () => { try { const root = await hpKeys(); this.fresh = await hpMake(root.key, { v: 1, id: h.id, for: "mamas.kitchen", does, ...(h.most ? { most: h.most } : {}), a_day: h.a_day, since: now, until: h.until, pub }); } catch { this.H.list = this.H.list.filter((x) => x !== h); this.note = { ok: false, why: "khp_bad_key" }; } this.l.redraw(); })();
  }
  loadSample(): void {
    const now = this.l.now(), c = this.l.currency(), u = 10 ** this.decimals(), d = 86400;
    this.H.list = []; const old = this.H.add({ name: this.l.t("khp_s_travel"), does: ["ask", "book"], most: { minor: 300 * u, currency: c }, a_day: 10, until: now + 20 * d }); old.stopped = true; old.uses = [{ at: now - 2 * d, act: "book", to: "hotel.sol", minor: 900 * u, currency: c, word: "over_limit" }];
    const h = this.H.add({ name: this.l.t("khp_name_eg"), does: ["ask", "order", "receive"], most: { minor: 100 * u, currency: c }, a_day: 20, until: now + 60 * d }); h.today = 2; h.uses = [{ at: now - 4000, act: "cancel", to: "fresh.foods", word: "not_allowed" }, { at: now - 5000, act: "order", to: "fresh.foods", minor: 80 * u, currency: c, word: "acts_for" }, { at: now - 9000, act: "ask", to: "fresh.foods", word: "acts_for" }];
  }
  act(role: string, a: string): void {
    const [k = "", v = ""] = a.split(":"); this.note = null;
    if (k === "does") { if (this.does.has(v)) this.does.delete(v); else this.does.add(v); } else if (k === "make") this.make(role); else if (k === "done") this.fresh = ""; else if (k === "stop") this.note = this.H.stop(role, v); else if (k === "open") this.open = this.open === v ? "" : v; else if (k === "sample") this.loadSample();
  }
  input(k: string, v: string): void { this.f[k] = v.slice(0, 200); }
}
