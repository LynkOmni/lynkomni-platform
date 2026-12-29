/** The counter interpreter (CONNECT UPDATE 71.6 and 71.9; catalog/interpreter.v1.json): a staff member and a customer who share no language
 *  talk through fixed sentences that are already in every language on this device, so it works without the internet. Typed words go to
 *  LynkOmni's own translation (services/interpreter.py), only online, always marked as made by a machine. Nothing said is kept: End, Lock
 *  and a quiet screen clear it, and no event carries a word of it. Drawn for the staff member and for the customer, each in their own
 *  language. Words: ip_ (web/shell). Acts: `ip:...`; typed boxes: data-in `ip:...`. */
import { INTERPRETER } from "./interpret.generated.js";
import { noticeHtml } from "./errorbox.js";
import { ReadAloud, readAloudHtml, readAloudNote, type RaVoice } from "./readaloud.js";

type IpT = (k: string, v?: Record<string, string | number>) => string;
type IpStaff = (typeof INTERPRETER.staff)[number];
/** One thing said. A fixed sentence keeps its id and is read in either language; typed words keep both texts. */
export interface IpTurn { from: "staff" | "customer"; phrase?: string; answer?: string; amount?: string; typed?: { own: string; other: string } }
export interface IpHost {
  /** The words of one language; the staff member's own when no code is given. */
  t: (lang?: string) => IpT; esc: (s: string) => string; icon: (id: string) => string;
  /** The staff member's language, and every language the device carries, each in its own name. */
  lang: () => string; languages: () => readonly { code: string; native: string; dir: string }[];
  online: () => boolean; now: () => number; redraw: () => void;
  /** An amount written the way that language writes it. */
  money: (minor: number, lang: string) => string;
  /** How many decimals the business's currency has. */
  decimals: () => number;
  /** LynkOmni's own translation; it answers later through heard(). */
  translate: (text: string, from: string, to: string) => void;
  voice?: RaVoice;
}
/** An amount as people type it, in any digits, as whole minor units; null when it is not one. Never rounded. */
export function ipMinor(text: string, decimals: number): number | null {
  const s = [...text.trim()].map((ch) => { const z = "٠۰०০๐௦".split("").find((q) => ch >= q && ch.charCodeAt(0) <= q.charCodeAt(0) + 9); return z ? String(ch.charCodeAt(0) - z.charCodeAt(0)) : ch; }).join("").replace(/[\s\u00a0\u202f٬']/g, "").replace(/[٫,]/g, "."), m = /^(\d{1,12})(?:\.(\d+))?$/.exec(s);
  return !m || (m[2] ?? "").length > decimals ? null : Number(m[1]! + (m[2] ?? "").padEnd(decimals, "0"));
}
export class Interpreter {
  /** The customer's language; empty until one is chosen. */
  other = ""; facing = false; turns: IpTurn[] = []; note = ""; typing = false;
  f: Record<string, string> = {};
  private at = 0; private asked: { own: string; from: IpTurn["from"]; other: string } | null = null;
  readonly read: ReadAloud;
  constructor(private readonly h: IpHost) { this.read = new ReadAloud(() => h.redraw(), h.voice); }
  get open(): boolean { return this.other !== ""; }
  /** Everything said is gone, also a translation still on its way. */
  clear(): void { this.read.stop(); this.other = ""; this.facing = false; this.turns = []; this.f = {}; this.note = ""; this.typing = false; this.asked = null; }
  /** Called by the page's clock: a quiet screen clears itself. */
  tick(): boolean { if (!this.open || this.h.now() - this.at < INTERPRETER.quiet_seconds * 1000) return false; this.clear(); return true; }
  touch(): void { this.at = this.h.now(); }
  private add(x: IpTurn): void { this.turns = [...this.turns, x].slice(-INTERPRETER.kept_turns); this.read.stop(); this.note = ""; }
  /** The question the customer can answer now: the last sentence, when it asks for an answer. */
  waiting(): IpStaff | null { const last = this.turns.at(-1); if (!last || last.from !== "staff" || !last.phrase) return null; const p = INTERPRETER.staff.find((x) => x.id === last.phrase)!; return p.reply === "none" ? null : p; }
  input(key: string, value: string): void { this.touch(); this.f[key] = key === "typed" || key === "theirs" ? value.slice(0, INTERPRETER.typed_most) : value; }
  act(a: string): boolean {
    if (a.startsWith("ra:ip")) { this.touch(); const them = a.startsWith("ra:ipc"), turn = this.turns[Number(a.slice(them ? 6 : 5))]; if (turn) { const l = them ? this.other : this.h.lang(); this.read.press(a.slice(3), this.text(turn, l), l); } return true; }
    if (!a.startsWith("ip:")) return false;
    const [, k = "", v = ""] = a.split(":"); this.touch();
    if (k === "lang") { if (this.h.languages().some((l) => l.code === v)) { this.clear(); this.other = v; } }
    else if (k === "end") this.clear();
    else if (k === "turn") { this.facing = !this.facing; this.typing = false; this.read.stop(); }
    else if (!this.open) return true;
    else if (k === "say") {
      const p = INTERPRETER.staff.find((x) => x.id === v); if (!p) return true;
      if ("amount" in p) { const n = ipMinor(this.f["amount"] ?? "", this.h.decimals()); if (n === null || n <= 0) { this.note = "ip_why_number"; return true; } this.add({ from: "staff", phrase: v, amount: String(n) }); delete this.f["amount"]; }
      else this.add({ from: "staff", phrase: v });
    } else if (k === "tell") { if (INTERPRETER.customer.some((x) => x.id === v)) this.add({ from: "customer", phrase: v }); }
    else if (k === "answer") {
      const p = this.waiting(); if (!p) return true;
      const n = (this.f["count"] ?? "").trim(), ok = p.reply === "yes_no" ? v === "yes" || v === "no" : p.reply === "number" ? /^\p{Nd}{1,4}$/u.test(n) : "choices" in p && (p.choices as readonly string[]).includes(v);
      if (!ok) { this.note = "ip_why_number"; return true; }
      this.add({ from: "customer", answer: p.reply === "number" ? n : v }); delete this.f["count"];
    } else if (k === "type") {
      const them = v === "them", from = them ? "customer" : "staff", key = them ? "theirs" : "typed", text = (this.f[key] ?? "").trim();
      if (!text || !this.h.online()) return true;                              // the box says it needs the internet; nothing waits for it
      const [a1, b1] = them ? [this.other, this.h.lang()] : [this.h.lang(), this.other];
      this.asked = { own: text, from, other: this.other }; this.typing = true; delete this.f[key]; this.h.translate(text, a1, b1);
    }
    return true;
  }
  /** The cloud's translation; nothing when it could not be made well enough. Too late for a talk that ended. */
  heard(text: string | null): void {
    const q = this.asked; this.asked = null; this.typing = false; if (!q || q.other !== this.other) return;
    if (text === null) { this.note = "ip_not_translated"; return; } this.add({ from: q.from, typed: { own: q.own, other: text } });
  }
  /** A turn in this language. */
  text(x: IpTurn, lang: string): string {
    const t = this.h.t(lang);
    if (x.typed) return (x.from === "staff") === (lang === this.h.lang()) ? x.typed.own : x.typed.other;
    if (x.phrase) return t(x.from === "staff" ? `ip_s_${x.phrase}` : `ip_c_${x.phrase}`, x.amount ? { amount: this.h.money(Number(x.amount), lang) } : {});
    const n = x.answer ?? "", w = ({ yes: "ln_yes", no: "ln_no", card: "ip_card", cash: "ip_cash" } as Record<string, string>)[n]; return w ? t(w) : n;
  }
  html(): string { return !this.open ? this.pickHtml() : this.facing ? this.customerHtml() : this.staffHtml(); }
  private btn(t: IpT, act: string, word: string, cls = "secondary"): string { return `<button type="button" class="${cls}" data-act="ip:${this.h.esc(act)}">${this.h.esc(t(word))}</button>`; }
  private pickHtml(): string {
    const t = this.h.t(), { esc } = this.h, mine = this.h.lang(), all = this.h.languages().filter((l) => l.code !== mine);
    return `<div class="ip"><p>${esc(t("ip_pick"))}</p><div class="ip-langs" data-order="fixed" data-why="steps">${all.map((l) => `<button type="button" class="secondary" lang="${esc(l.code)}" dir="${esc(l.dir)}" data-act="ip:lang:${esc(l.code)}">${esc(l.native)}</button>`).join("")}</div></div>`;
  }
  private saidHtml(lang: string, them: boolean, touch = true): string {
    const t = this.h.t(lang), { esc } = this.h, last = this.turns.at(-1); if (!last) return "";
    const id = `ip${them ? "c" : ""}${this.turns.length - 1}`, own = last.from === (them ? "customer" : "staff");
    return `<div class="ip-said" role="status">${them || own ? "" : `<p class="ip-who">${esc(t("ip_they_said"))}</p>`}<p class="ip-big" dir="auto">${esc(this.text(last, lang))}</p>${last.typed && !own ? `<p class="ip-note">${esc(t("ip_by_machine"))}</p>` : ""}${own || !touch ? "" : `<div class="ip-row">${readAloudHtml(t, esc, this.read, id)}</div>${readAloudNote(t, this.read, id)}`}</div>`;
  }
  private typeHtml(t: IpT, key: "typed" | "theirs"): string {
    const { esc } = this.h; if (!this.h.online()) return `<p class="ip-note">${esc(t("ip_typed_off"))}</p>`;
    return `<label class="ip-f" for="ipBox_${key}"><span>${esc(t("ip_type"))}</span><input id="ipBox_${key}" data-in="ip:${key}" maxlength="${INTERPRETER.typed_most}" autocomplete="off" value="${esc(this.f[key] ?? "")}" placeholder="${esc(t(key === "typed" ? "ip_type_eg" : "ip_c_help"))}"></label><div class="ip-row">${this.typing ? `<p role="status">${esc(t("ip_working"))}</p>` : this.btn(t, key === "typed" ? "type" : "type:them", "ppl_sv_send")}</div>`;
  }
  private why(t: IpT): string { return this.note ? noticeHtml(t, { level: "warning", text: t(this.note), how: t("fd_check_retry") }) : ""; }
  /** turns: the same screen can be turned to the customer; false where the customer has a screen of their own. */
  staffHtml(turns = true): string {
    const t = this.h.t(), { esc } = this.h, l = this.h.languages().find((x) => x.code === this.other)!, q = this.waiting();
    const says = INTERPRETER.staff.map((p) => ("amount" in p ? "" : `<button type="button" class="secondary" data-act="ip:say:${p.id}">${esc(t(`ip_s_${p.id}`))}</button>`)).join("");
    const total = `<label class="ip-f" for="ipAmount"><span>${esc(t("ip_s_total", { amount: "…" }))}</span><input id="ipAmount" data-in="ip:amount" inputmode="decimal" autocomplete="off" value="${esc(this.f["amount"] ?? "")}" placeholder="12.50"></label><div class="ip-row">${this.btn(t, "say:total", "ppl_sv_send")}</div>`;
    return `<div class="ip"><div class="ip-row"><strong lang="${esc(l.code)}" dir="${esc(l.dir)}">${esc(l.native)}</strong>${turns ? this.btn(t, "turn", "ip_turn", "primary") : ""}${this.btn(t, "end", "ip_end")}</div>${this.why(t)}${this.saidHtml(this.h.lang(), false)}${q ? `<p class="ip-note" role="status">${esc(t("ip_waiting"))}</p>` : ""}<p class="ip-note">${esc(t("ip_rule"))}</p><div class="ip-says" data-order="fixed" data-why="steps">${says}</div>${total}${this.typeHtml(t, "typed")}<p class="ip-note">${esc(t("ip_careful"))}</p></div>`;
  }
  /** The customer's side, all of it in the customer's language, also on a screen of its own (alone: without the way back to the staff member; without touch only the sentence). */
  customerHtml(alone = false, touch = true): string {
    const l = this.h.languages().find((x) => x.code === this.other); if (!l) return "";
    const t = this.h.t(l.code), { esc } = this.h, q = this.waiting(); if (!touch) return `<div class="ip ip-them" lang="${esc(l.code)}" dir="${esc(l.dir)}">${this.saidHtml(l.code, true, false)}</div>`;   // a screen nobody can touch only shows
    const ans = (v: string, w: string): string => `<button type="button" class="primary" data-act="ip:answer:${v}">${esc(t(w))}</button>`;
    const reply = !q ? "" : q.reply === "yes_no" ? `<div class="ip-row">${ans("yes", "ln_yes")}${ans("no", "ln_no")}</div>` : q.reply === "choice" ? `<div class="ip-row">${ans("card", "ip_card")}${ans("cash", "ip_cash")}</div>`
      : `<label class="ip-f" for="ipCount"><span>${esc(t("ip_s_how_many"))}</span><input id="ipCount" data-in="ip:count" inputmode="numeric" autocomplete="off" value="${esc(this.f["count"] ?? "")}" placeholder="2"></label><div class="ip-row">${ans("number", "ppl_sv_send")}</div>`;
    const tells = INTERPRETER.customer.map((p) => `<button type="button" class="secondary" data-act="ip:tell:${p.id}">${esc(t(`ip_c_${p.id}`))}</button>`).join("");
    return `<div class="ip ip-them" lang="${esc(l.code)}" dir="${esc(l.dir)}">${this.why(t)}${this.saidHtml(l.code, true)}${reply}<p class="ip-note">${esc(t("ip_tap"))}</p><div class="ip-says" data-order="fixed" data-why="steps">${tells}</div>${this.typeHtml(t, "theirs")}${alone ? "" : `<div class="ip-row"><button type="button" class="secondary" data-act="ip:turn" lang="${esc(this.h.lang())}">${esc(this.h.t()("ip_back"))}</button></div>`}</div>`;
  }
}
