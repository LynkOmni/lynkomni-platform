/** Signs an owner prints for a place with cameras or a gate (LynkCCTV and LynkGate; claude/lynkomni-cctv-and-gate.md A6.6 and A8.10; words
 *  sn_ in web/sitesign). A sign is offered only while what it says is true at that place, in up to three languages at once, on a sheet
 *  or as stickers. What the owner typed is printed as it was typed. The code on it opens the page that says who films and why
 *  (ts/src/camvisitor.ts). Every screen draws this part only here; acts and boxes sn:…. */
import { noticeHtml } from "./errorbox.js";
import { printPage } from "./outputs.js";
import { qrSvg } from "./qr.js";

export type SnT = (k: string, v?: Record<string, string | number>) => string;
/** One language's words and numbers. */
export interface SnTongue { lang: string; dir: "ltr" | "rtl"; t: SnT; num: (n: number) => string; money: (minor: number) => string; clock: (minutes: number) => string; day: (weekday: number) => string; kilos: (grams: number) => string }
export interface SnSign { id: string; /** Its name in the list and its heading on the sheet. */ title: string; picture: string; lines: (x: SnTongue) => string[]; /** The page the code opens, or null when there is none. */ page: string | null; /** What the code is for, in one line. */ scan: string }
export interface SnNotice { who: string; why: string; contact: string }
export const SN_LANGS = 3, SN_SIZES = ["a4", "a3", "small"] as const, SN_ON_SHEET = 8;
export type SnSize = (typeof SN_SIZES)[number];
export interface SnHost {
  t: SnT; esc: (s: string) => string; icon: (id: string) => string; num: (n: number) => string; lang: () => string;
  /** Every language this page speaks, in its own name. */ tongues: () => readonly { lang: string; native: string }[];
  tongue: (lang: string) => SnTongue; /** The languages of the country the place is in. */ local: () => readonly string[];
  btn: { primary: string; secondary: string };
}

/** The hours of a gate in words: the days that share the same hours together, in the order of the week. */
export function snHours(hours: readonly { days: readonly number[]; from_min: number; to_min: number }[], x: SnTongue): string {
  return hours.map((h) => { const d = [...new Set(h.days)].sort((a, b) => a - b), run = d.length > 2 && d.every((v, i) => !i || v === d[i - 1]! + 1), when = `${x.clock(h.from_min)} – ${x.clock(h.to_min)}`; return d.length === 7 ? when : `${run ? `${x.day(d[0]!)} – ${x.day(d.at(-1)!)}` : d.map(x.day).join(", ")}: ${when}`; }).join("; ");
}
/** What a gate's own settings say to a driver. Nothing is written that the gate does not do. */
export function snGateLines(s: { kind: string; parking?: { free_s: number; day_max: number }; hours?: readonly { days: readonly number[]; from_min: number; to_min: number }[]; max_grams?: number }, x: SnTongue): string[] {
  const { t } = x, l: string[] = []; if (s.kind === "private") l.push(t("sn_private")); if (s.kind === "parking" && s.parking) { if (s.parking.free_s >= 60) l.push(t("sn_free", { n: x.num(Math.floor(s.parking.free_s / 60)) })); l.push(t("sn_pay_out"), t("sn_lost", { x: x.money(s.parking.day_max) })); }
  if (["toll", "road", "zone"].includes(s.kind)) l.push(t("sn_price")); if (s.hours?.length) l.push(t("sn_hours", { x: snHours(s.hours, x) })); if (s.max_grams) l.push(t("sn_heavy", { x: x.kilos(s.max_grams) })); l.push(t("sn_wait")); return l;
}

/** How wide a text is, in letters' own height: a careful guess for every script, so a sheet is laid out before a printer sees it. */
export function snWide(s: string): number { let w = 0; for (const c of s) w += /\p{Mn}/u.test(c) ? 0 : /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/u.test(c) ? 1.05 : /[\u0b80-\u0bff\u1200-\u139f]/u.test(c) ? 0.95 : /[\p{Lu}mwMWжшщюмфыЖШЩЮМФЫ@%]/u.test(c) ? 0.85 : /[\s.,:;'|!ilj]/u.test(c) ? 0.33 : 0.58; return w; }
/** The largest of a few sizes at which every line of every language still fits the room there is. */
export function snFits(blocks: readonly { title: string; lines: readonly string[] }[], wide: number, high: number, title: number, line: number, gap: number): number {
  const rows = (x: string, size: number): number => { let n = 1, at = 0; for (const w of x.split(/\s+/)) { const a = snWide(w) * size; if (at && at + a + size * 0.33 > wide) { n++; at = 0; } at += a + (at ? size * 0.33 : 0); while (at > wide) { n++; at -= wide; } } return n; };
  for (let k = 1; k > 0.36; k -= 0.03) { const h = blocks.reduce((a, b) => a + rows(b.title, title * k) * title * k * 1.21 + b.lines.reduce((m, l) => m + rows(l, line * k) * line * k * 1.36 + 1, 0), 0) + gap * (blocks.length - 1); if (h <= high) return k; } return 0.36;
}

/** One printed page. Every length is a share of the sheet's width, so A4, A3 and a sticker look the same. */
export function snPrintHtml(sign: SnSign, tongues: readonly SnTongue[], notice: SnNotice, size: SnSize, esc: (s: string) => string, shown = false): string {
  const small = size === "small", mm = size === "a3" ? 2.97 : small ? 0.92 : 2.1, u = (n: number): string => (shown ? `${n.toFixed(2)}vw` : `${(n * mm).toFixed(2)}mm`), many = tongues.length, first = tongues[0]!;
  const blocks = tongues.map((x) => ({ x, title: x.t(sign.title), lines: small ? [] : [...sign.lines(x), ...(sign.page ? [x.t(sign.scan)] : [])] })), most = Math.max(...blocks.map((b) => b.lines.length)), pic = small ? 20 : many === 1 ? 44 : many === 2 ? 28 : most > 4 ? 11 : 20, gap = many === 1 ? 5 : 3, foot = small ? 0 : 27 + (snWide(notice.who) > 32 ? 5 : 0) + (snWide(notice.contact) > 46 ? 4 : 0);
  const big = small ? (many === 1 ? 10 : many === 2 ? 7.5 : 6) : many === 1 ? 10 : many === 2 ? 7 : 5.4, text = many === 1 ? 3.8 : many === 2 ? 3 : 2.5, k = snFits(blocks, 86, small ? 60 - 24 - gap : 129 - pic - foot - gap * 2, big, text, gap);
  const name = (b: (typeof blocks)[number]): string => `<h1 lang="${esc(b.x.lang)}" dir="${b.x.dir}">${esc(b.title)}</h1>`, code = sign.page ? `<div class="q">${qrSvg(["https:", "", sign.page].join("/"), first.t(sign.scan), esc)}</div>` : "";
  const one = small ? `<main><div class="r"><div class="p">${sign.picture}</div>${code}</div>${blocks.map(name).join("")}</main>` : `<main><div class="p">${sign.picture}</div>${blocks.map((b) => `<section lang="${esc(b.x.lang)}" dir="${b.x.dir}">${name(b)}${b.lines.map((l) => `<p>${esc(l)}</p>`).join("")}</section>`).join("")}<footer>${code}<div class="f">${notice.who ? `<strong dir="auto">${esc(notice.who)}</strong>` : ""}${notice.contact ? `<span dir="auto">${esc(notice.contact)}</span>` : ""}${sign.page ? `<span dir="ltr">${esc(sign.page)}</span>` : ""}</div></footer></main>`;
  return `<!DOCTYPE html><html lang="${esc(first.lang)}" dir="${first.dir}"><head><meta charset="utf-8"><title>${esc(first.t(sign.title))}</title><style>
@page { size: ${size === "a3" ? "A3" : "A4"}; margin: 0; } :root { color-scheme: light; } * { box-sizing: border-box; } body { margin: 0; background: Canvas; color: CanvasText; font-family: Inter, "Noto Sans", system-ui, sans-serif; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
main { display: flex; flex-direction: column; align-items: center; ${small ? "justify-content: center; " : ""}gap: ${u(gap)}; inline-size: ${u(100)}; block-size: ${u(small ? 72 : 141)}; padding: ${u(6)}; text-align: center; overflow: hidden; }
.r { display: flex; align-items: center; justify-content: center; gap: ${u(10)}; } .p { flex: none; inline-size: ${u(pic)}; line-height: 0; } svg { display: block; inline-size: 100%; block-size: auto; fill: currentColor; } svg .qr-bg { fill: Canvas; }
h1 { margin: 0; font-size: ${u(big * k)}; line-height: 1.2; overflow-wrap: anywhere; } section { inline-size: 100%; } p { margin: ${u(1)} 0 0; font-size: ${u(text * k)}; line-height: 1.35; overflow-wrap: anywhere; }
footer { display: flex; align-items: center; gap: ${u(4)}; margin-block-start: auto; inline-size: 100%; } .q { flex: none; inline-size: ${u(24)}; } .f { display: grid; gap: ${u(1)}; min-inline-size: 0; text-align: start; font-size: ${u(2.6)}; overflow-wrap: anywhere; } .f strong { font-size: ${u(3.4)}; }
.s { display: grid; grid-template-columns: repeat(2, ${u(100)}); justify-content: center; gap: 4mm; padding: 5mm; } .s main { border: 0.3mm dashed; break-inside: avoid; }
</style></head><body>${small && !shown ? `<div class="s">${one.repeat(SN_ON_SHEET)}</div>` : one}</body></html>`;
}

/** The pictures of the signs LynkOmni has no icon for: a number plate. */
export const SN_PLATE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" d="M3 7h18v10H3z"/><path stroke="currentColor" stroke-width="1.6" stroke-linecap="round" d="M7 10v4M10 10v4M14 10v4M17 10v4"/></svg>';

export class SignDesk {
  kind = ""; size: SnSize = "a4"; langs: string[] = []; writing = false; bad = ""; private typed: SnNotice = { who: "", why: "", contact: "" };
  constructor(private readonly h: SnHost) {}
  reset(): void { this.kind = ""; this.size = "a4"; this.langs = []; this.writing = false; this.bad = ""; }
  /** The languages on the sign: the ones chosen, else the reader's own and the place's. */
  chosen(): string[] { const all = this.h.tongues().map((x) => x.lang); if (!this.langs.length) this.langs = [...new Set([this.h.lang(), ...this.h.local()])].filter((l) => all.includes(l)).slice(0, SN_LANGS); if (!this.langs.length) this.langs = [all.includes("en") ? "en" : all[0]!]; return this.langs; }
  /** The page as it will be printed. */
  sheet(signs: readonly SnSign[], notice: SnNotice, shown = false): string { const s = signs.find((x) => x.id === this.kind) ?? signs[0]!; return snPrintHtml(s, this.chosen().map((l) => this.h.tongue(l)), notice, this.size, this.h.esc, shown); }

  html(signs: readonly SnSign[], notice: SnNotice | null): string {
    const { t, esc } = this.h; if (!signs.length) return "";
    const b = (a: string, w: string, main = false): string => `<button type="button" class="${main ? this.h.btn.primary : this.h.btn.secondary}" data-act="sn:${a}">${esc(t(w))}</button>`;
    const head = `<section class="card sn" aria-labelledby="c_sn"><h3 id="c_sn">${esc(t("sn_t"))}</h3>`, field = (id: string, key: keyof SnNotice, word: string, hint: string): string => `<label class="field" for="${id}"><span>${esc(t(word))}</span><input id="${id}" data-field="sn:${key}" value="${esc(this.typed[key])}" placeholder="${esc(t(hint))}" maxlength="120" autocomplete="off"></label>`;
    if (!notice || this.writing) return `${head}<p class="sub">${esc(t("sn_first"))}</p>${this.bad ? noticeHtml(t, { level: "error", text: t("sn_need"), field: this.bad, how: t("ga_need_how") }) : ""}${field("snWho", "who", "sn_who", "sn_who_eg")}${field("snWhy", "why", "sn_why", "sn_why_eg")}${field("snAt", "contact", "sn_reach", "sn_reach_eg")}<div class="acts">${b("save", "save", true)}${notice ? b("close", "cancel") : ""}</div></section>`;
    const now = signs.find((x) => x.id === this.kind) ?? signs[0]!, on = this.chosen(), all = this.h.tongues();
    return `${head}<p class="sub">${esc(t("sn_how"))}</p><label class="field" for="snKind"><span>${esc(t("sn_which"))}</span><select id="snKind" data-pick="sn:kind" data-order="fixed" data-why="most_used">${signs.map((x) => `<option value="${x.id}"${x === now ? " selected" : ""}>${esc(t(x.title))}</option>`).join("")}</select></label>
      <div role="group" aria-labelledby="snL"><p id="snL"><strong>${esc(t("sn_langs"))}</strong></p><p class="sub">${esc(t("sn_langs_how", { n: this.h.num(SN_LANGS) }))}</p><div class="acts">${on.map((l) => (on.length === 1 ? `<strong lang="${l}">${esc(all.find((x) => x.lang === l)?.native ?? l)}</strong>` : `<button type="button" class="${this.h.btn.secondary}" aria-pressed="true" data-act="sn:off:${l}">${this.h.icon("ui-check")}<span lang="${l}">${esc(all.find((x) => x.lang === l)?.native ?? l)}</span></button>`)).join("")}</div></div>
      ${on.length < SN_LANGS ? `<label class="field" for="snLang"><span>${esc(t("sn_add"))}</span><select id="snLang" data-pick="sn:add" data-order="alpha" data-own-from="languages" data-own-word="mo_your_languages"><option value="" data-place="first">${esc(t("sn_add"))}</option>${all.filter((x) => !on.includes(x.lang)).map((x) => `<option value="${x.lang}" lang="${x.lang}">${esc(x.native)}</option>`).join("")}</select></label>` : ""}
      <div class="acts" role="group" aria-labelledby="c_sn" data-order="fixed" data-why="time_size">${SN_SIZES.map((z) => `<button type="button" class="${this.h.btn.secondary}" aria-pressed="${this.size === z}" data-act="sn:size:${z}">${esc(z === "small" ? t("sn_small", { n: this.h.num(SN_ON_SHEET) }) : z.toUpperCase())}</button>`).join("")}</div>
      <iframe class="sn-look${this.size === "small" ? " sn-one" : ""}" title="${esc(t("sn_t"))}" tabindex="-1" srcdoc="${esc(this.sheet(signs, notice, true))}"></iframe><p class="sub">${esc(t("sn_law"))}</p><div class="acts">${b("print", "sn_print", true)}${b("write", "sn_change")}</div></section>`;
  }
  /** Does what a button says; true when it was one of these. `save` keeps what the owner wrote and says whether it could. */
  act(a: string, signs: readonly SnSign[], notice: SnNotice | null, save: (x: SnNotice) => boolean): boolean {
    const [p, k = "", v = ""] = a.split(":"); if (p !== "sn") return false; this.bad = "";
    if (k === "off") { if (this.langs.length > 1) this.langs = this.langs.filter((l) => l !== v); } else if (k === "size") this.size = SN_SIZES.find((z) => z === v) ?? "a4";
    else if (k === "write") { this.writing = true; if (notice) this.typed = { ...notice }; } else if (k === "close") this.writing = false; else if (k === "print" && signs.length && notice) printPage(this.sheet(signs, notice));
    else if (k === "save") { const x = { who: this.typed.who.trim(), why: this.typed.why.trim(), contact: this.typed.contact.trim() }; this.bad = !x.who ? "snWho" : !x.why ? "snWhy" : !x.contact ? "snAt" : ""; if (!this.bad) { if (save(x)) this.writing = false; else this.bad = "snWho"; } } return true;
  }
  /** The part in one of its states, for the review panel beside a screen. */
  show(k: string, act: (a: string) => void): void {
    if (k === "sign_plates") { this.input("sn:kind", "plates"); this.input("sn:add", "ar"); this.input("sn:add", "fr"); } else if (k === "sign_stickers") { this.input("sn:kind", "guarded"); act("sn:size:small"); }
    else if (k === "sign_write" || k === "sign_empty") { act("sn:write"); if (k === "sign_empty") { this.input("sn:why", ""); act("sn:save"); } }
  }
  /** A box or a choice; true when the part is drawn again. */
  input(f: string, v: string): boolean {
    const k = f.slice(3); if (k === "who" || k === "why" || k === "contact") { this.typed[k] = v.slice(0, 120); return false; } if (k === "kind") this.kind = v; else if (k === "add" && v && !this.langs.includes(v) && this.langs.length < SN_LANGS) this.langs.push(v); else return false; return true;
  }
}
/** A page's words and formats in any language it carries, for the signs. */
export function snTongue(lang: string, zone: { country: string; currency: string }, dir: "ltr" | "rtl", t: SnT, money: (minor: number, currency: string, locale: string) => string): SnTongue {
  const at = `${lang}-${zone.country}`, f = <T>(make: (l: string) => T): T => { try { return make(at); } catch { return make("en"); } };
  return { lang, dir, t, num: (n) => f((l) => new Intl.NumberFormat(l).format(n)), money: (m) => f((l) => money(m, zone.currency, l)), clock: (m) => f((l) => new Intl.DateTimeFormat(l, { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format((m % 1440) * 60_000)), day: (d) => f((l) => new Intl.DateTimeFormat(l, { weekday: "short", timeZone: "UTC" }).format(Date.UTC(2024, 0, 7 + d))), kilos: (g) => f((l) => new Intl.NumberFormat(l, { style: "unit", unit: "kilogram" }).format(Math.floor(g / 1000))) };
}
/** What a page hands the signs: its own language packs and the country it stands in. */
export function snHost(x: { t: SnT; esc: (s: string) => string; icon: (id: string) => string; num: (n: number) => string; lang: () => string; packs: Readonly<Record<string, { native: string; dir: "ltr" | "rtl"; texts: Record<string, string> }>>; zone: () => { country: string; currency: string }; local: () => readonly string[]; money: (minor: number, currency: string, locale: string) => string }): SnHost {
  const word = (lang: string): SnT => (k, v = {}) => (x.packs[lang]?.texts[k] ?? x.packs["en"]?.texts[k] ?? k).replace(/\{(\w+)\}/g, (m, n: string) => (n in v ? String(v[n]) : m));
  return { t: x.t, esc: x.esc, icon: x.icon, num: x.num, lang: x.lang, local: x.local, btn: { primary: "primary", secondary: "secondary" }, tongues: () => Object.entries(x.packs).map(([lang, p]) => ({ lang, native: p.native })), tongue: (lang) => snTongue(lang, x.zone(), x.packs[lang]?.dir ?? "ltr", word(lang), x.money) };
}
