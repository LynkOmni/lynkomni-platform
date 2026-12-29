/** The owner's page for a business's own computer (LynkRian improvements 1, 24 and 25): the computer answers for the shop's own devices, the
 *  owner lets each device in once, other computers may share the hard questions, and the owner says when those run. The computer's program
 *  (services/rian_host.py) decides; this page only shows and asks. Prefix rn:own:. Words: web/rian (rn_own_), only on pages that import it. */
import { qrSvg } from "./qr.js";
import { esc } from "./shell.js";
import { RIAN_EYE } from "./rianeye.generated.js";
import { RIAN_NEAR } from "./riannear.generated.js";
import { RIAN_SPEECH } from "./rianspeech.generated.js";
import type { Icon, T } from "./shell.js";

export interface RnOwnState { on: boolean; weak: boolean; used: number; devices: readonly { key: string; name: string; people: readonly string[] }[]; computers: readonly { key: string; name: string }[]; hours: readonly [string, string] | null;
  /** The speech models this computer can have (services/rian_ears.py rows); absent when the program offers none. */
  speech?: readonly RnOwnEar[] }
export interface RnOwnEar { model: string; languages: readonly string[]; size: number; left: number; state: "none" | "coming" | "ready" | "newer"; busy: boolean }
export type RnOwnTicket = { ok: true; ticket: string } | { ok: false; why: "plan" | "off" };
/** The sample answers at once, the computer's program a moment later. */
type RnSoon<X> = X | Promise<X>;
export interface RnOwnPlace {
  state: () => RnOwnState; turn: (on: boolean) => RnSoon<boolean>; device: (name: string, people: readonly string[]) => RnSoon<RnOwnTicket>; computer: (name: string) => RnSoon<RnOwnTicket>;
  remove: (key: string) => void; hours: (h: readonly [string, string] | null) => void;
  /** Starts or stops a speech model's download, or takes the model away. false: there is not enough free space. */
  ear?: (model: string, what: "get" | "stop" | "remove") => RnSoon<boolean>;
}
export interface RnOwnHost { t: T; icon: Icon; place: RnOwnPlace; people: () => readonly { id: string; name: string }[]; /** The reader's language, for the names of languages and for sizes. */ lang?: () => string; /** Draws again when an answer came later. */ changed?: () => void; keep?: (name: string, text: string) => void }
const RN_TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

/** Hands the code to this computer as a small file, for a computer without a camera; nothing is sent anywhere. */
function rnOwnKeep(name: string, text: string): void { const u = URL.createObjectURL(new Blob([text], { type: "text/plain" })), a = document.createElement("a"); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000); }

export class RnOwnView {
  readonly title: string; private form: "" | "device" | "computer" = ""; private name = ""; private who: string[] = []; private ticket = ""; private sure = ""; private why = ""; private time: [string, string] | null = null;
  constructor(private readonly h: RnOwnHost) { this.title = h.t("rn_own_title"); }
  private soon<X>(r: RnSoon<X>, then: (x: X) => void): void { if (r instanceof Promise) void r.then((x) => { then(x); this.h.changed?.(); }); else then(r); }
  leave(): void { this.form = ""; this.ticket = ""; this.sure = ""; this.why = ""; this.time = null; }
  act(a: string): void {
    const [, k, x = ""] = /^(\w+)(?::(.*))?$/s.exec(a) ?? [], p = this.h.place, was = this.time; this.why = "";
    if (k === "on") { this.form = ""; this.ticket = ""; this.soon(p.turn(!p.state().on), (ok) => { if (!ok) this.why = "rn_own_full"; }); }
    else if (k === "add") { this.leave(); this.time = was; this.form = x === "computer" ? "computer" : "device"; this.name = ""; this.who = []; }
    else if (k === "who") this.who = this.who.includes(x) ? this.who.filter((w) => w !== x) : [...this.who, x];
    else if (k === "show") {
      if (!this.name.trim() || this.form === "device" && !this.who.length) { this.why = "rn_why_empty"; return; }
      this.soon(this.form === "device" ? p.device(this.name.trim(), this.who) : p.computer(this.name.trim()), (r) => { if (r.ok) this.ticket = r.ticket; else this.why = "rn_own_full"; });
    }
    else if (k === "file") (this.h.keep ?? rnOwnKeep)(`${this.name.trim().replace(/[^\p{L}\p{N} ._-]/gu, "")}.txt`, this.ticket);
    else if (k === "close") { this.form = ""; this.ticket = ""; }
    else if (k === "sure") this.sure = this.sure === x ? "" : x;
    else if (k === "remove") { p.remove(x); this.sure = ""; }
    else if (k === "get" || k === "halt" || k === "unload") { this.sure = ""; this.soon(p.ear?.(x, k === "get" ? "get" : k === "halt" ? "stop" : "remove"), (ok) => { if (ok === false) this.why = `room:${x}`; }); }
    else if (k === "hours") {
      const [from, to] = (this.time ?? p.state().hours ?? ["", ""]).map((v) => v.trim()) as [string, string];
      if (!from && !to) { p.hours(null); this.time = null; } else if (RN_TIME.test(from) && RN_TIME.test(to)) { p.hours([from, to]); this.time = null; } else this.why = "rn_own_bad";
    }
  }
  input(name: string, value: string): void {
    if (name === "name") this.name = Array.from(value).slice(0, 40).join(""); else if (name === "from" || name === "to") { const t = this.time ?? [...(this.h.place.state().hours ?? ["", ""])] as [string, string]; t[name === "from" ? 0 : 1] = value; this.time = t; }
  }
  private b(act: string, word: string, cls = "", icon = "", off = false): string { return `<button type="button" class="${cls}" data-act="rn:own:${esc(act)}"${off ? " disabled" : ""}>${icon ? `<span class="ic" aria-hidden="true">${this.h.icon(icon)}</span>` : ""}<span>${esc(this.h.t(word))}</span></button>`; }
  private field(name: string, word: string, hint: string, value: string, time = false): string { return `<div class="rn-field"><label for="rn-own-${name}">${esc(this.h.t(word))}</label><input id="rn-own-${name}" data-in="rn:own:${name}" autocomplete="off" placeholder="${esc(hint)}" value="${esc(value)}"${time ? ' dir="ltr"' : ""}></div>`; }
  private note(word: string): string { return `<p class="rn-note warn" role="status"><span class="ic" aria-hidden="true">${this.h.icon("ui-warning")}</span><span>${esc(this.h.t(word))}</span></p>`; }
  private formHtml(): string {
    const t = this.h.t; if (this.ticket) return `<div class="rn-own-code">${qrSvg(this.ticket, t("rn_own_scan"), esc)}<div class="rn-field"><strong>${esc(this.name)}</strong><p>${esc(t("rn_own_scan"))}</p><div class="rn-row">${this.b("file", "rn_own_file")}${this.b("close", "rn_back", "rn-plain")}</div></div></div>`;
    return `${this.field("name", "rn_own_name", t("rn_own_hint"), this.name)}${this.form === "device" ? `<fieldset class="rn-own-who"><legend class="rn-lab">${esc(t("rn_own_who"))}</legend><div class="rn-ticks">${this.h.people().map((p, i) => `<label class="rn-tick" for="rn-own-p${i}"><input type="checkbox" id="rn-own-p${i}" data-act="rn:own:who:${esc(p.id)}"${this.who.includes(p.id) ? " checked" : ""}><span dir="auto">${esc(p.name)}</span></label>`).join("")}</div></fieldset>` : ""}${this.why ? this.note(this.why) : ""}<div class="rn-row">${this.b("show", "rn_own_show", "rn-go")}${this.b("close", "rn_back", "rn-plain")}</div>`;
  }
  private rows(list: readonly { key: string; name: string; people?: readonly string[] }[]): string {
    const names = new Map(this.h.people().map((p) => [p.id, p.name])); if (!list.length) return `<p class="rn-dim">${esc(this.h.t("rn_own_none"))}</p>`;
    return `<ul class="rn-figs" data-order="fixed" data-why="time_size">${list.map((d) => `<li><strong dir="auto">${esc(d.name)}</strong>${this.sure === d.key ? "" : this.b(`sure:${d.key}`, "rn_ts_remove", "rn-plain")}${d.people ? `<span dir="auto">${esc(d.people.map((p) => names.get(p) ?? "").filter(Boolean).join(" · "))}</span>` : ""}${this.sure === d.key ? `<div class="rn-row"><span>${esc(this.h.t("rn_own_sure"))}</span>${this.b(`remove:${d.key}`, "rn_ts_remove", "rn-go")}${this.b(`sure:${d.key}`, "rn_back", "rn-plain")}</div>` : ""}</li>`).join("")}</ul>`;
  }
  /** One row for each speech model: its languages by name, its size, and one button. Nothing is downloaded without a tap. */
  private ears(list: readonly RnOwnEar[]): string {
    const t = this.h.t, lang = this.h.lang?.() ?? "en", names = new Intl.DisplayNames([lang], { type: "language" }), size = (n: number): string => (n < 1e9 ? new Intl.NumberFormat(lang, { style: "unit", unit: "megabyte", maximumFractionDigits: 0 }).format(Math.max(1, n / 1e6)) : new Intl.NumberFormat(lang, { style: "unit", unit: "gigabyte", maximumFractionDigits: 1 }).format(n / 1e9));
    const row = (e: RnOwnEar): string => {
      const known = e.languages.map((l) => names.of(l) ?? l).sort((a, b) => a.localeCompare(b, lang)), done = e.size - e.left, sure = this.sure === e.model, here = e.state === "ready" || e.state === "newer";
      const how = e.busy ? `<progress max="100" value="${Math.floor((done * 100) / e.size)}" aria-label="${esc(t("rn_own_get"))}"></progress>${this.b(`halt:${e.model}`, "rn_stop")}` : here ? `${e.state === "newer" ? this.b(`get:${e.model}`, "rn_own_get") : ""}${sure ? "" : this.b(`sure:${e.model}`, "rn_ts_remove", "rn-plain")}` : this.b(`get:${e.model}`, "rn_own_get");
      return `<li>${known.length ? `<strong dir="auto">${esc(known.join(" · "))}</strong>` : ""}<span>${esc(size(e.busy || e.state === "coming" || e.state === "newer" ? e.left : e.size))}</span><div class="rn-row">${how}</div>${sure ? `<div class="rn-row"><span>${esc(t(known.length ? "rn_own_deaf" : e.model === RIAN_NEAR.id ? "rn_own_near_no" : "rn_own_blind"))}</span>${this.b(`unload:${e.model}`, "rn_ts_remove")}${this.b(`sure:${e.model}`, "rn_back", "rn-plain")}</div>` : ""}${this.why === `room:${e.model}` ? this.note("rn_own_room") : ""}</li>`;
    };
    // a model without languages is the finder of ready answers by meaning or the second reader of photographed bills
    return [["rn_own_ear", list.filter((e) => e.languages.length)] as const, ["rn_own_near", list.filter((e) => e.model === RIAN_NEAR.id)] as const, ["rn_own_eye", list.filter((e) => !e.languages.length && e.model !== RIAN_NEAR.id)] as const].map(([head, some]) => (some.length ? `<section class="rn-card"><h3>${esc(t(head))}</h3><p class="rn-dim">${esc(t("rn_own_ear_l"))}</p><ul class="rn-figs" data-order="fixed" data-why="time_size">${some.map(row).join("")}</ul></section>` : "")).join("");
  }
  /** used and limit: the plan's own words for how many computers it holds ("2 of 3 used"), empty without a limit. */
  html(counted: string): string {
    const t = this.h.t, s = this.h.place.state(), time = this.time ?? s.hours ?? ["", ""];
    if (s.weak && !s.speech?.length) return `<p class="rn-dim">${esc(t("rn_own_lead"))}</p>${this.note("rn_own_weak")}`;
    // too weak for a chat model, but not for the small parts: it still lets devices in, and offers what fits
    return `<p class="rn-dim">${esc(t("rn_own_lead"))}</p>${s.weak ? this.note("rn_own_weak") : ""}<section class="rn-card"><label class="rn-tick" for="rn-own-on"><input type="checkbox" id="rn-own-on" data-act="rn:own:on"${s.on ? " checked" : ""}><span>${esc(t("rn_own_on"))}</span></label>${counted ? `<p class="rn-dim">${esc(counted)}</p>` : ""}${this.why === "rn_own_full" && !this.form ? this.note(this.why) : ""}</section>${s.on ? `<section class="rn-card"><h3>${esc(t("rn_own_devices"))}</h3>${this.rows(s.devices)}${this.form === "device" ? this.formHtml() : `<div class="rn-row">${this.b("add:device", "rn_own_let", "", "ui-plus")}</div>`}</section>
      ${s.weak ? "" : `<section class="rn-card"><h3>${esc(t("rn_own_help"))}</h3>${this.rows(s.computers)}${this.form === "computer" ? this.formHtml() : `<div class="rn-row">${this.b("add:computer", "rn_own_add", "", "ui-plus")}</div>`}</section>`}
      ${s.speech?.length ? this.ears(s.speech) : ""}${s.weak ? "" : `<section class="rn-card"><h3>${esc(t("rn_own_hours"))}</h3><p class="rn-dim">${esc(t("rn_own_any"))}</p><div class="rn-own-time">${this.field("from", "rn_own_from", "19:00", time[0]!, true)}${this.field("to", "rn_own_to", "07:00", time[1]!, true)}</div>${this.why === "rn_own_bad" ? this.note(this.why) : ""}<div class="rn-row">${this.b("hours", "rn_own_save", "rn-go")}</div></section>`}` : ""}`;
  }
}

/** The page on sample data: the same rules as the computer's program, with nothing running behind it. */
export class RnOwnSample implements RnOwnPlace {
  private n = 2; private on = true; private times: readonly [string, string] | null = ["19:00", "07:00"]; private readonly got = new Set<string>(); private readonly devices: { key: string; name: string; people: readonly string[] }[]; private readonly computers: { key: string; name: string }[] = [];
  constructor(private readonly limit: () => number | null, first: string, people: readonly string[]) { this.devices = [{ key: "d1", name: first, people }]; }
  state(): RnOwnState { return { on: this.on, weak: false, used: (this.on ? 1 : 0) + this.computers.length, devices: this.devices, computers: this.computers, hours: this.times, speech: [[RIAN_SPEECH.first.id, RIAN_SPEECH.open, RIAN_SPEECH.first.megabytes] as const, [RIAN_EYE.id, [], RIAN_EYE.megabytes] as const, [RIAN_NEAR.id, [], RIAN_NEAR.megabytes] as const].map(([model, languages, mb]) => ({ model, languages, size: mb * 1e6, left: this.got.has(model) ? 0 : mb * 1e6, state: this.got.has(model) ? "ready" as const : "none" as const, busy: false })) }; }
  ear(model: string, what: "get" | "stop" | "remove"): boolean { if (what === "get") this.got.add(model); else this.got.delete(model); return true; }
  private room(): boolean { const l = this.limit(); return l === null || this.state().used < l; }
  turn(on: boolean): boolean { if (on && !this.room()) return false; this.on = on; return true; }
  device(name: string, people: readonly string[]): RnOwnTicket { if (!this.on) return { ok: false, why: "off" }; const key = `d${this.n++}`; this.devices.push({ key, name, people }); return { ok: true, ticket: `SAMPLE.${key}` }; }
  computer(name: string): RnOwnTicket { if (!this.on) return { ok: false, why: "off" }; if (!this.room()) return { ok: false, why: "plan" }; const key = `c${this.n++}`; this.computers.push({ key, name }); return { ok: true, ticket: `SAMPLE.${key}` }; }
  remove(key: string): void { for (const l of [this.devices, this.computers]) { const i = l.findIndex((d) => d.key === key); if (i >= 0) l.splice(i, 1); } }
  hours(h: readonly [string, string] | null): void { this.times = h; }
}
