/** This device (LITE UPDATE 96 L5, L7, L10 and L11 with COOKIE UPDATE 99, build section 7; account.lynkomni.com/device): the space
 *  LynkOmni uses here, the services downloaded, light LynkOmni and the month's mobile data with the person's own limit. The rules are
 *  catalog/lite.v1.json (core/lite.py is the reference; `python3 tools/lite_vectors.py` after a change) and what is kept is
 *  catalog/storage.v1.json. Clear my settings never touches what waits to be sent. Words dv_; acts and typing carry the host's prefix. */
import { LITE } from "./lite.generated.js";
import { STORAGE } from "./storage.generated.js";
import { noticeHtml } from "./errorbox.js";

const DV_MB = 1_000_000;
export type DvKind = (typeof LITE.meter.kinds)[number];
export type DvState = (typeof LITE.modules.states)[number];
export interface DvMeter { month: string; by: Partial<Record<DvKind, number>>; wifi: number }
export type DvLevel = "fine" | "near" | "reached";
export interface DvService { id: string; name: string; plain: string; bytes: number; state: DvState; unsent: number }

export function dvMove(state: DvState, action: string, unsent = 0): [DvState, string | null] {
  if (action === "remove" && unsent > 0) return [state, "unsent"];
  const to = (LITE.modules.moves as Record<string, Record<string, DvState>>)[state]?.[action]; return to ? [to, null] : [state, "state"];
}
export function dvAdd(kept: DvMeter | null, month: string, kind: string, size: number, wifi = false): DvMeter {
  const same = kept?.month === month, by: Partial<Record<DvKind, number>> = same ? { ...kept!.by } : {}; let far = same ? kept!.wifi : 0;
  if ((LITE.meter.kinds as readonly string[]).includes(kind) && Number.isInteger(size) && size > 0) { if (wifi) far += size; else by[kind as DvKind] = (by[kind as DvKind] ?? 0) + size; }
  return { month, by, wifi: far };
}
export function dvState(kept: DvMeter | null, month: string, limitMb = 0): { used: number; limit: number; level: DvLevel } {
  const used = kept?.month === month ? Object.values(kept.by).reduce((s, n) => s + n, 0) : 0, limit = limitMb * DV_MB;
  return { used, limit, level: !limit ? "fine" : used >= limit ? "reached" : used * 10_000 >= limit * LITE.meter.near_bp ? "near" : "fine" };
}
export const dvMayUse = (what: string, level: DvLevel, wifi = false): boolean => wifi || level !== "reached" || (LITE.meter.past_limit as readonly string[]).includes(what);

export interface DvLook {
  t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; lang: () => string; today: () => string; prefix: string; online: () => boolean; light: () => string; setLight: (v: string) => void;
  /** Bytes kept here of each kind of the storage register, and how many things wait to be sent. */ kept: () => { essential: number; your_choice: number; files: number }; waiting: () => number;
  clear: () => void; keep: (v: string) => void; read: () => string | null; later: (fn: () => void) => void; draw: () => void;
}
const dvEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export class MyDevice {
  meter: DvMeter | null = null; limit = 0; private note: { level: "success" | "warning"; text: string } | null = null;
  constructor(private readonly c: DvLook, readonly services: DvService[], sample: DvMeter | null) {
    this.meter = sample;
    try { const k = JSON.parse(c.read() ?? "null") as { meter?: DvMeter; limit?: number } | null; if (k && typeof k.limit === "number" && (LITE.meter.limits_mb as readonly number[]).includes(k.limit)) this.limit = k.limit; if (k?.meter?.month && k.meter.by) this.meter = k.meter; } catch { /* a damaged value counts as none */ }
  }
  private save(): void { this.c.keep(JSON.stringify({ meter: this.meter, limit: this.limit })); }
  size(n: number): string {
    const [v, unit] = n >= 1_000_000_000 ? [n / 1_000_000_000, "gigabyte"] : n >= DV_MB ? [n / DV_MB, "megabyte"] : [n / 1000, "kilobyte"];
    try { return new Intl.NumberFormat(this.c.lang(), { style: "unit", unit, unitDisplay: "short", maximumFractionDigits: n >= DV_MB && v < 100 ? 1 : 0 }).format(v); } catch { return `${Math.round(v)} ${unit === "gigabyte" ? "GB" : unit === "megabyte" ? "MB" : "KB"}`; }
  }
  private month(): string { return this.c.today().slice(0, 7); }
  /** Something came over the network. */
  count(kind: DvKind, size: number, wifi: boolean): void { this.meter = dvAdd(this.meter, this.month(), kind, size, wifi); this.save(); }
  level(): DvLevel { return dvState(this.meter, this.month(), this.limit).level; }

  html(): string {
    const t = this.c.t, p = this.c.prefix, k = this.c.kept(), here = this.services.filter((s) => s.state === "here"), got = here.reduce((s, x) => s + x.bytes, 0), n = this.c.waiting(), m = dvState(this.meter, this.month(), this.limit);
    const btn = (act: string, word: string, cls = "secondary", v?: Record<string, string | number>, why = ""): string => `<button type="button" class="${cls}" data-act="${dvEsc(p + act)}"${why ? ` disabled data-why="${dvEsc(why)}"` : ""}><span>${dvEsc(t(word, v))}</span></button>`;
    const row = (word: string, right: string): string => `<li><span>${dvEsc(t(word))}</span><strong>${dvEsc(right)}</strong></li>`;
    const list = (rows: string, why: string): string => `<ul class="rw-list dv-list" role="list" data-order="fixed" data-why="${why}">${rows}</ul>`;
    const next = ((d) => { d.setUTCMonth(d.getUTCMonth() + 1); return new Intl.DateTimeFormat(this.c.lang(), { day: "numeric", month: "long", timeZone: "UTC" }).format(d); })(new Date(`${this.month()}-01T00:00:00Z`));
    const by = LITE.meter.kinds.map((x) => row(`dv_d_${x}`, this.size(this.meter?.month === this.month() ? this.meter.by[x] ?? 0 : 0))).join("");
    const told = this.note ? noticeHtml(t, this.note) : "", bar = m.limit ? `<progress max="100" value="${Math.min(100, Math.floor((m.used * 100) / m.limit))}" aria-label="${dvEsc(t("dv_data"))}"></progress>` : "";
    return `<div class="rw dv">${told}<div class="rw-cards"><section class="card rw-card"><h2>${dvEsc(t("dv_space"))}</h2><p class="dv-big">${dvEsc(this.size(k.essential + k.your_choice + k.files + got))}</p>
        ${list(row("dv_k_files", this.size(k.files)) + row("dv_services", this.size(got)) + row("dv_k_choice", this.size(k.your_choice)) + row("dv_k_essential", this.size(k.essential)), "anchors")}
        <p class="note">${dvEsc(n ? t("dv_unsent", { n }) : t("dv_nothing_waits"))}</p><div class="actions">${btn("clear", "dv_clear")}</div></section>
      <section class="card rw-card"><h2>${dvEsc(t("dv_data"))}</h2><p class="dv-big">${dvEsc(this.size(m.used))}</p>${bar}${m.level === "fine" ? "" : noticeHtml(t, { level: "warning", text: t(m.level === "near" ? "dv_near" : "dv_reached", { used: this.size(m.used), limit: this.size(m.limit), day: next }) })}${list(by, "anchors")}
        <label class="field" for="dv-limit"><span>${dvEsc(t("dv_limit"))}</span><select id="dv-limit" data-in="${dvEsc(p)}limit"><option value="0"${this.limit ? "" : " selected"}>${dvEsc(t("dv_no_limit"))}</option>${LITE.meter.limits_mb.map((x) => `<option value="${x}"${x === this.limit ? " selected" : ""}>${dvEsc(this.size(x * DV_MB))}</option>`).join("")}</select></label><p class="note">${dvEsc(t("dv_data_rule"))}</p></section>
      <section class="card rw-card"><h2>${dvEsc(t("dv_services"))}</h2><p class="note">${dvEsc(t("dv_services_rule"))}</p><ul class="rw-list dv-list" role="list" data-order="alpha">${this.services.map((s) => `<li data-label="${dvEsc(s.name)}"><span><strong>${dvEsc(s.name)}</strong><span class="note">${dvEsc(s.plain)} · ${dvEsc(this.size(s.bytes))}</span></span>${s.state === "here" ? btn(`remove:${s.id}`, "remove", "link", undefined, s.unsent ? t("dv_unsent", { n: s.unsent }) : "") : s.state === "coming" ? `<span class="note" role="status">${dvEsc(t("loading"))}</span>` : btn(`open:${s.id}`, "dv_download")}</li>`).join("")}</ul></section>
      <section class="card rw-card"><h2>${dvEsc(t("dv_light"))}</h2><p class="note">${dvEsc(t("dv_light_rule"))}</p><div class="kd-pick" role="group" aria-label="${dvEsc(t("dv_light"))}">${LITE.choices.map((x) => `<button type="button" class="secondary${x === this.c.light() ? " on" : ""}" data-act="${dvEsc(p)}light:${x}" aria-pressed="${x === this.c.light()}">${dvEsc(t(`dv_l_${x}`))}</button>`).join("")}</div></section></div></div>`;
  }
  act(a: string): boolean {
    if (!a.startsWith(this.c.prefix)) return false; const [k = "", v = ""] = a.slice(this.c.prefix.length).split(":"), s = this.services.find((x) => x.id === v), t = this.c.t; this.note = null;
    if (k === "clear") { this.c.clear(); this.limit = 0; this.save(); this.note = { level: "success", text: t("dv_cleared") }; }
    if (k === "light") this.c.setLight(v);
    if (s && k === "remove") s.state = dvMove(s.state, "remove", s.unsent)[0];
    if (s && k === "open") {
      if (!this.c.online() || !dvMayUse("pages", this.level())) this.note = { level: "warning", text: t(this.c.online() ? "dv_waits_wifi" : "state_offline_body") };
      else { s.state = dvMove(s.state, "open")[0]; this.c.later(() => { s.state = dvMove(s.state, this.c.online() ? "arrived" : "stopped")[0]; if (s.state === "here") this.count("pages", s.bytes, false); this.c.draw(); }); }
    }
    return true;
  }
  input(name: string, value: string): boolean { if (name !== `${this.c.prefix}limit`) return false; this.limit = Number(value) || 0; this.save(); return true; }
}
/** How many bytes this device keeps of one kind of the storage register (only what the page can read). */
export function dvKept(kind: string, read: () => [string, string][]): number {
  const items = (STORAGE.items as readonly { place: string; key: string; kind: string }[]).filter((i) => i.place === "local_storage" && i.kind === kind), enc = new TextEncoder();
  return read().filter(([k]) => items.some((i) => (i.key.endsWith("*") ? k.startsWith(i.key.slice(0, -1)) : i.key === k))).reduce((s, [k, v]) => s + enc.encode(k + v).length, 0);
}
