/** Help with writing and reading, where it is needed: in the window of an email being written, above a long talk, and over an email in another
 * language. It only offers words. Nothing is sent, and nothing of the text changes before the person says so. Without a provider, or once it is
 * switched off, no button of it is there. */
import { esc } from "./app.js";
import { languageOf } from "./aloud.js";
import type { Answer, Ask, Conv, Door, Draft, Msg } from "./door.js";
import { plainOf } from "./net.js";
import { skeletonHtml } from "../../ts/src/placeholder.js";
import { LANGS } from "../src/smart.js";
import type { Word } from "./words.js";
interface State { /** Questions to the person's own emails are in the plan. */ asks?: boolean; /** Several people may write one email. */ together?: boolean; /** How many days the time machine goes back; 0 without it. */ past?: number; /** The open cases this person may search. */ cases?: number; paper?: boolean; sees?: boolean; voice?: boolean; hears?: boolean; talk?: boolean; ready: boolean; company: boolean; mine: boolean; used: number; most: number | null; again: number }
interface Short { points: string[]; check: string[]; cut: boolean; count: number }
interface Words { subject: string; text: string; from: string; check: string[] }
export interface AssistHost { t: (w: Word, x?: Record<string, string | number>) => string; i: (n: string) => string; ask: Ask | undefined; door: Door; real(box: string): string; pop(html: string | null, from?: HTMLElement | null): void; toast(text: string, undo?: () => void): void; trouble(a: Answer): void; root(): HTMLElement; /** Whether real answers come; in the preview they are prepared ones, and it says so. */ live: boolean; reading(): void; /** The list of emails, where a question can be asked. */ list(): void; prefs(): void
  /** The email being written in window k, as it stands now; and its new words, shown at once. */ letter(k: number): { d: Draft; id: string } | null; put(id: string, html: string): void
  /** Languages this person reads without help. */ reads(): string[]; read(lang: string): void }
type How = "write" | "reply" | "shorter" | "correct" | "tone";
const TONES = ["friendly", "formal", "plain", "firm"] as const;
/** Written on this device, so the newest words are never lost to a slow answer. */
const paragraphs = (t: string): string => t.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
const halves = (html: string): [string, string] => { const i = html.search(/<blockquote[\s>]/i); return i < 0 ? [html, ""] : [html.slice(0, i), html.slice(i)]; };
const SHAPED = /<(?:img|table|ul|ol|a|b|i|u|strong|em|font|span)\b/i;
const NEVER = new Set(["spam", "held", "trash", "door", "drafts", "scheduled"]);

export class Assist {
  private st: State | null = null; private asked: Promise<void> | null = null; /** An answer that was asked for before something newer happened is not taken any more. */ private lastAsk = 0; private since = 0;
  constructor(private h: AssistHost) {}
  private ui(): string { const l = document.documentElement.lang || "en"; return (LANGS as readonly string[]).includes(l) ? l : (LANGS as readonly string[]).includes(l.split("-")[0]!) ? l.split("-")[0]! : "en"; }
  private name(lang: string): string { try { const n = new Intl.DisplayNames([this.ui(), "en"], { type: "language" }).of(lang) ?? lang; return n; } catch { return lang; } }
  /** Asks once what is there; a screen that is open already shows it then. */
  look(again = false): Promise<void> { if (this.asked && !again) return this.asked; return this.asked = this.fetch(); }
  private async fetch(): Promise<void> { if (!this.h.ask) return; const n = ++this.lastAsk, a = await this.h.ask("smart"); if (n < this.since) return; this.since = n; if (a.error) { this.asked = null; return; } const was = this.on, asked = this.asks; this.st = a.v as State; if (this.on !== was) this.h.reading(); if (this.asks !== asked) this.h.list(); }
  get asks(): boolean { return this.on && this.st?.asks === true; }
  get together(): boolean { return this.st?.together === true; }
  get past(): number { return this.st?.past ?? 0; }
  /** Whether the owner of the mail named this person for an open case. */ get cases(): boolean { return (this.st?.cases ?? 0) > 0; }
  /** Letters on paper are in the plan; a model may read a picture. */ paper(): { on: boolean; sees: boolean } { return { on: this.st?.paper === true, sees: this.on && this.st?.sees === true }; }
  /** Voice messages are in the plan; a model may write down what is said. */ voice(): { voice: boolean; hears: boolean } { return { voice: this.st?.voice === true, hears: this.on && this.st?.hears === true }; }
  get on(): boolean { return !!this.st && this.st.ready && this.st.company && this.st.mine; }
  sample(): string { return this.h.live ? "" : ` ${this.h.t("ht_sample")}`; }
  private left(): string { const s = this.st; return !s || s.most === null ? "" : this.h.t(s.used >= s.most ? "ht_none_left" : "ht_left", { n: s.used, m: s.most, t: new Date(s.again).toLocaleDateString([], { day: "numeric", month: "long", timeZone: "UTC" }) }); }
  /** What the settings say: whether it is there, on, and how much of it is left. */
  row(): { on: boolean; can: boolean; says: string } | null { const s = this.st; return !s ? null : { on: this.on, can: s.ready && s.company, says: !s.ready ? this.h.t("ht_soon") : !s.company ? this.h.t("ht_company_off") : `${this.h.t("ht_say")}${this.left() ? ` ${this.left()}` : ""}` }; }

  // ---- a long talk in a few lines
  private shorts = new Map<string, Short | "busy">();
  private key(c: Conv): string { return `${c.id} ${c.msgs.at(-1)?.id ?? ""}`; }
  above(c: Conv): string {
    this.follow(c); if (!this.on || NEVER.has(c.place) || c.msgs.some((m) => m.full) || c.msgs.some((m) => m.warn === "false_link" || m.money?.state === "changed" || m.money?.state === "bad")) return ""; const t = this.h.t, s = this.shorts.get(this.key(c)); if (!s) return c.msgs.length > 2 || plainOf(c.msgs.at(-1)?.html ?? "").length > 1800 ? `<p class="aidline"><button class="btn" data-act="ht_short">${this.h.i("short")}${t("ht_short")}</button></p>` : "";
    if (s === "busy") return `<section class="aid" aria-busy="true" aria-label="${t("ht_short")}">${skeletonHtml("text", t("ht_reading"), 3)}</section>`;
    return `<section class="aid" aria-label="${t("ht_short")}"><header><h2>${this.h.i("short")}${t("ht_short")}</h2><button class="ib" data-act="ht_shut" aria-label="${t("close")}">${this.h.i("close")}</button></header><ul>${s.points.map((p) => `<li dir="auto">${esc(p)}</li>`).join("")}</ul>${this.check(s.check)}<p class="hint">${t("ht_machine")}${s.cut ? ` ${t("ht_cut")}` : ""}${this.sample()}</p></section>`;
  }
  /** Figures that stand nowhere in what was read are named, so nobody trusts them unseen. */
  check(l: string[]): string { return l.length ? `<p class="note warn">${this.h.i("warning")}<span>${this.h.t(l.length === 1 ? "ht_check_one" : "ht_check", { x: `<b><bdi>${l.map(esc).join("</bdi></b>, <b><bdi>")}</bdi></b>` })}</span></p>` : ""; }
  private async short(c: Conv): Promise<void> {
    const k = this.key(c); if (this.shorts.has(k)) return; this.shorts.set(k, "busy"); this.h.reading(); const a = await this.h.ask!("smart.short", { box: this.h.real(c.box), thread: this.h.door.thread?.(c.id) ?? 0, lang: this.ui() }); if (a.error) { this.shorts.delete(k); this.h.trouble(a); } else { this.shorts.set(k, a.v as Short); void this.look(true); } this.h.reading();
  }

  // ---- an email in another language
  private words = new Map<string, { to: string; w: Words | "busy"; shown: boolean }>(); private spoken = new Map<string, string>();
  private lang(m: Msg): string { let l = this.spoken.get(m.id); if (l === undefined) { const t = plainOf(m.html); l = t.length < 40 ? "" : languageOf(t, ""); this.spoken.set(m.id, l); } return l; }
  /** The line over an email that is written in another language than the reader's, and the words in their place once they are there. */
  over(m: Msg, c: Conv | null): { line: string; html: string } | null {
    if (!this.on || !c || c.place === "drafts" || c.place === "scheduled" || c.place === "door" || c.place === "held" || m.full) return null; const t = this.h.t, x = this.words.get(m.id), own = this.ui(), l = this.lang(m), v = esc(m.id);
    if (x && x.w === "busy") return { line: `<div class="aid" aria-busy="true">${skeletonHtml("text", t("ht_reading"), 3)}</div>`, html: "" };
    if (x && typeof x.w === "object") { const from = x.w.from || l; return { line: `<div class="aidline said"><span>${this.h.i("tongues")}${t(from ? "ht_from" : "ht_from_some", { x: esc(this.name(from)), y: esc(this.name(x.to)) })}</span><button class="linkish" data-act="ht_flip" data-v="${v}">${t(x.shown ? "ht_original" : "ht_again")}</button>${this.talks && !c.tongue && from ? `<button class="linkish" data-act="ht_talk" data-v="${esc(c.id)}">${t("tw_always")}</button>` : ""}</div>${x.shown ? this.check(x.w.check) : ""}`, html: x.shown ? `<div lang="${x.to}" dir="auto">${x.w.subject && x.w.subject !== c.subject ? `<p><b>${esc(x.w.subject)}</b></p>` : ""}${paragraphs(x.w.text)}</div>` : "" }; }
    if (!l || l === own.split("-")[0] || this.h.reads().includes(l)) return null;
    return { line: `<div class="aidline said"><span>${this.h.i("tongues")}${t("ht_in", { x: esc(this.name(l)) })}</span><button class="btn" data-act="ht_words" data-v="${v}">${t("ht_show", { x: esc(this.name(own)) })}</button><button class="ib" data-act="ht_known" data-v="${l}" aria-label="${esc(t("ht_known", { x: this.name(l) }))}" title="${esc(t("ht_known", { x: this.name(l) }))}">${this.h.i("close")}</button></div>`, html: "" };
  }
  private async translate(id: string, to: string): Promise<void> {
    const c = this.h.door.one(this.now); if (!c) return; this.words.set(id, { to, w: "busy", shown: true }); this.h.reading(); const a = await this.h.ask!("smart.words", { box: this.h.real(c.box), id, to }); if (a.error) { this.words.delete(id); this.h.trouble(a); } else { this.words.set(id, { to, w: a.v as Words, shown: true }); void this.look(true); } this.h.reading();
  }
  /** The conversation that is open, for what is pressed in it. */ now = "";
  /** What the menu of an email offers beside the rest. */
  get offers(): boolean { return this.on; }
  tongues(id: string, from: HTMLElement | null): void { const own = this.ui(), l = [...LANGS].map((x): [string, string] => [x, this.name(x)]).sort((a, b) => a[1].localeCompare(b[1], own)); this.h.pop(`<div class="menu sheet" role="dialog" aria-label="${this.h.t("ht_translate")}"><h2>${this.h.t("ht_translate")}</h2><label class="choice"><span>${this.h.t("ht_into")}</span><select id="ht_to" data-own-from="languages">${l.map(([k, n]) => `<option value="${k}" ${k === own ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label><div class="feet"><button class="btn" data-act="shut">${this.h.t("cancel")}</button><button class="btn main" data-act="ht_into" data-v="${esc(id)}">${this.h.t("ht_translate")}</button></div></div>`, from); }

  // ---- one talk in two languages: each side reads and writes its own, and the original always goes along
  get talks(): boolean { return this.on && !!this.st!.talk && !!this.h.door.tongue; }
  private tongue(c: Conv | null | undefined): string { return c?.tongue && this.talks ? c.tongue : ""; }
  private them(c: Conv): Msg | undefined { return c.msgs.filter((m) => m.from.email !== this.h.door.me.email && m.proven !== "own").at(-1); }
  /** The newest email of such a talk is put into the reader's language by itself; older ones on a tap. */
  private follow(c: Conv): void { const m = this.tongue(c) ? this.them(c) : undefined, l = m && this.lang(m); if (m && l && !m.id.includes("#") && l !== this.ui().split("-")[0] && !this.h.reads().includes(l) && !this.words.has(m.id) && !this.tried.has(m.id)) { this.tried.add(m.id); void this.translate(m.id, this.ui()); } }
  private tried = new Set<string>();
  private talkSheet(c: Conv): void {
    const t = this.h.t, own = this.ui(), on = this.tongue(c), m = this.them(c), guess = on || (m ? this.lang(m) : ""), l = LANGS.filter((x) => x !== own).map((x): [string, string] => [x, this.name(x)]).sort((a, b) => a[1].localeCompare(b[1], own)), name = esc(m?.from.name.split(" ")[0] || m?.from.email || t("tw_them"));
    this.h.pop(`<div class="menu sheet lockup" role="dialog" aria-label="${t("tw_title")}"><h2>${t("tw_title")}</h2><p>${t("tw_say", { x: name, y: esc(this.name(own)) })}</p><label class="choice"><span>${t("tw_theirs", { x: name })}</span><select id="tw_to" data-own-from="languages">${l.map(([k, n]) => `<option value="${k}" ${k === guess ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label><p class="hint">${t("tw_first")}${this.sample()}</p><div class="feet">${on ? `<button class="btn" data-act="ht_talk_off" data-v="${esc(c.id)}">${t("tw_off")}</button><span class="gap"></span>` : ""}<button class="btn" data-act="shut">${t("cancel")}</button><button class="btn main" data-act="ht_talk_on" data-v="${esc(c.id)}">${t(on ? "tw_change" : "tw_on")}</button></div></div>`);
  }
  private async setTalk(id: string, to: string): Promise<void> { const a = await this.h.door.tongue!(id, to); if (a.error) { this.h.trouble(a); return; } this.h.pop(null); this.h.reading(); this.h.toast(to ? this.h.t("tw_is_on", { x: esc(this.name(to)) }) : this.h.t("tw_is_off")); }
  /** Over the buttons of an answer in such a talk. */
  strip(d: Draft): string { const c = d.reply ? this.h.door.one(d.reply) : null, to = this.tongue(c), m = c && this.them(c); return !to || d.crowd || d.full ? "" : `<div class="locks">${this.h.i("tongues")}<span>${this.h.t("tw_strip", { x: esc(m?.from.name.split(" ")[0] || this.h.t("tw_them")), y: esc(this.name(to)) })}</span><button class="btn" data-act="ht_talk" data-v="${esc(c!.id)}">${this.h.t("lx_change_short")}</button></div>`; }
  private s: { d: Draft; to: string; own: string; got: { text: string; note: string; check: string[] } | null; error: string; go: () => void } | null = null;
  /** Whether this answer first has to be put into the reader's language; then it shows what goes out, and `go` comes when the person said yes. */
  speaks(d: Draft, go: () => void): boolean {
    const to = d.reply && !d.crowd && !d.spoken && !d.full ? this.tongue(this.h.door.one(d.reply)) : ""; if (!to) return false; const own = plainOf(halves(d.html)[0]).trim(); if (!own || languageOf(own, "") === to.split("-")[0]) return false; this.s = { d, to, own, got: null, error: "", go }; void this.speak(); return true;
  }
  private async speak(): Promise<void> { const s = this.s!; s.got = null; s.error = ""; this.speakSheet(); const a = await this.h.ask!("smart.speak", { box: this.h.real(s.d.box), to: s.to, text: s.own }); if (this.s !== s || !this.h.root().querySelector(".pop .spoken")) return; if (a.error) s.error = this.said(a); else s.got = a.v as NonNullable<typeof s.got>; void this.look(true); this.speakSheet(); }
  private speakSheet(): void {
    const s = this.s!, t = this.h.t, y = esc(this.name(s.to)), g = s.got;
    this.h.pop(`<div class="sheet settings tools2 helps spoken" role="dialog" aria-label="${t("tw_goes", { x: y })}"><header><h2>${t("tw_goes", { x: y })}</h2><button type="button" class="ib" data-act="shut" aria-label="${t("close")}">${this.h.i("close")}</button></header><div class="in">${s.error ? `<p class="note bad" role="alert">${this.h.i("warning")}<span>${s.error}</span></p>` : !g ? `<div class="aid" aria-busy="true">${skeletonHtml("text", t("ht_writing"), 5)}</div>` : `<div class="aid got"><div class="text" lang="${s.to}" dir="auto" tabindex="0">${paragraphs(g.text)}<p><small>${esc(g.note)}</small></p></div></div>${this.check(g.check)}`}<h3>${t("tw_below")}</h3><div class="aid"><div class="text" dir="auto">${paragraphs(s.own)}</div></div><p class="hint">${t("tw_machine")}${this.sample()}</p><div class="feet"><button class="btn" data-act="tw_plain">${t("tw_plain")}</button><span class="gap"></span>${s.error ? `<button class="btn main" data-act="tw_again">${t("tw_again")}</button>` : `<button class="btn main" data-first data-act="tw_send" ${g ? "" : "disabled"}>${t("tw_send", { x: y })}</button>`}</div></div></div>`);
  }
  private speakGo(both: boolean): void { const s = this.s!, [own, quote] = halves(s.d.html); this.s = null; s.d.before = s.d.html; s.d.spoken = both ? s.to : "no"; if (both) s.d.html = `<div lang="${s.to}" dir="auto">${paragraphs(s.got!.text)}<p><small>${esc(s.got!.note)}</small></p></div><hr><div dir="auto">${own}</div>${quote}`; this.h.pop(null); s.go(); }
  /** Taken back before it left: the person's own words are there again, as they wrote them. */
  back(d: Draft): void { if (d.before !== undefined) d.html = d.before; delete d.before; delete d.spoken; }

  // ---- while writing
  private w: { id: string; k: number; box: string; reply: string; own: string; shaped: boolean; told: string; tone: string; how: How; got: { text: string; check: string[] } | null; busy: number; error: string } | null = null; private turn = 0;
  /** The button in the row of tools under an email. */
  button(): string { return this.on ? `<button class="ib" data-act="ht_open" aria-label="${this.h.t("ht_help")}" title="${this.h.t("ht_help")}">${this.h.i("quill")}</button>` : ""; }
  private open(k: number): void {
    const l = this.h.letter(k); if (!l) return; const own = halves(l.d.html)[0], reply = l.d.reply ? this.h.door.one(l.d.reply) : null; this.w = { id: l.id, k, box: l.d.box, reply: reply?.msgs.at(-1)?.id ?? "", own: plainOf(own), shaped: SHAPED.test(own), told: "", tone: "", how: "write", got: null, busy: 0, error: "" }; this.draw(); void this.look(true).then(() => { if (this.w && !this.w.busy && !this.w.got && !this.typing()) this.draw(); });
  }
  private typing(): boolean { return document.activeElement?.id === "ht_told" || !!this.w?.told; }
  private draw(): void {
    const w = this.w, t = this.h.t; if (!w) return; const chip = (v: string, word: Word): string => `<button type="button" class="wd" role="radio" aria-checked="${w.tone === v}" data-act="ht_tone" data-v="${v}">${t(word)}</button>`, full = this.st?.most != null && this.st.used >= this.st.most;
    const body = w.busy ? `<div class="aid" aria-busy="true">${skeletonHtml("text", t("ht_writing"), 5)}</div><div class="feet"><button class="btn" data-act="ht_back">${t("ht_stop")}</button></div>`
      : w.got ? `<div class="aid got"><div class="text" dir="auto" tabindex="0">${paragraphs(w.got.text)}</div></div>${this.check(w.got.check)}${w.shaped && w.how !== "write" && w.how !== "reply" ? `<p class="hint">${t("ht_shaped")}</p>` : ""}<p class="hint">${t("ht_read_first")}${this.sample()}</p><div class="feet"><button class="btn" data-act="ht_back">${t("back")}</button><span class="gap"></span><button class="btn" data-act="ht_more">${t("ht_other")}</button><button class="btn main" data-first data-act="ht_use">${t("ht_use")}</button></div>`
      : `${w.error ? `<p class="note bad" role="alert">${this.h.i("warning")}<span>${w.error}</span></p>` : ""}${w.own ? `<h3>${t("ht_yours")}</h3><div class="aids" data-order="fixed" data-why="most_used"><button class="btn" data-act="ht_do" data-v="correct" ${full ? "disabled" : ""}>${t("ht_correct")}</button><button class="btn" data-act="ht_do" data-v="shorter" ${full ? "disabled" : ""}>${t("ht_shorter")}</button>${TONES.map((x) => `<button class="btn" data-act="ht_do" data-v="tone ${x}" ${full ? "disabled" : ""}>${t(`ht_to_${x}`)}</button>`).join("")}</div>` : ""}
<h3>${t(w.reply ? "ht_answer" : "ht_new")}</h3><div class="lf-field"><label for="ht_told">${t("ht_told")}</label><textarea id="ht_told" rows="3" maxlength="4000" placeholder="${esc(t(w.reply ? "ht_told_reply" : "ht_told_new"))}">${esc(w.told)}</textarea></div><div class="wds" role="radiogroup" aria-label="${t("ht_tone")}" data-order="fixed" data-why="most_used">${chip("", "ht_as")}${TONES.map((x) => chip(x, `ht_${x}`)).join("")}</div>${this.left() ? `<p class="hint">${this.left()}</p>` : ""}<p class="hint">${t("ht_private")}</p><div class="feet"><button class="btn" data-act="shut">${t("cancel")}</button><button class="btn main" data-act="ht_do" data-v="${w.reply ? "reply" : "write"}" ${full ? "disabled" : ""}>${t(w.reply ? "ht_answer_go" : "ht_go")}</button></div>`;
    this.h.pop(`<div class="sheet settings tools2 helps" role="dialog" aria-label="${t("ht_help")}"><header><h2>${t("ht_help")}</h2><button type="button" class="ib" data-act="shut" aria-label="${t("close")}">${this.h.i("close")}</button></header><div class="in">${body}</div></div>`);
  }
  private async go(how: How, tone: string): Promise<void> {
    const w = this.w!, told = (document.getElementById("ht_told") as HTMLTextAreaElement | null)?.value.trim() ?? w.told; Object.assign(w, { told, how, error: "" }); if (how === "write" && !told) { w.error = this.h.t("ht_need"); this.draw(); document.getElementById("ht_told")?.focus(); return; }
    const n = w.busy = ++this.turn; this.last = [how, tone]; this.draw(); const a = await this.h.ask!("smart.write", { box: this.h.real(w.box), how, told, text: how === "write" || how === "reply" ? "" : w.own, ...(tone ? { tone } : {}), ...(how === "reply" ? { id: w.reply } : {}) }); if (this.w !== w || w.busy !== n || !this.here()) return; w.busy = 0;
    if (a.error) { const x = this.said(a); w.error = x; } else w.got = a.v as { text: string; check: string[] }; void this.look(true); this.draw();
  }
  private last: [How, string] = ["write", ""];
  private here(): boolean { return !!this.h.root().querySelector(".pop .helps"); }
  private said(a: Answer): string { const k = `x_${a.error}` as Word, s = this.h.t(k, { x: esc(a.detail ?? "") }); return s === "undefined" || !s ? this.h.t("x_smart_later") : s; }
  private use(): void {
    const w = this.w, g = w?.got, l = w && this.h.letter(w.k); if (!w || !g || !l || l.id !== w.id) { this.h.pop(null); return; } const was = l.d.html, [own, quote] = halves(was), fresh = w.how === "write" || w.how === "reply", keep = fresh && plainOf(own) ? own : ""; this.h.pop(null); this.h.put(w.id, `${paragraphs(g.text)}${keep}${quote ? `<p><br></p>${quote}` : ""}`); this.w = null; this.h.toast(this.h.t("ht_used"), () => this.h.put(w.id, was));
  }

  act(a: string, v: string, el: HTMLElement): boolean {
    if (a === "tw_plain" || a === "tw_send") { this.speakGo(a === "tw_send"); return true; } if (a === "tw_again") { void this.speak(); return true; } if (!a.startsWith("ht_")) return false; const c = this.now ? this.h.door.one(this.now) : null, x = this.words.get(v);
    switch (a) {
      case "ht_short": if (c) void this.short(c); return true; case "ht_shut": if (c) { this.shorts.delete(this.key(c)); this.h.reading(); } return true;
      case "ht_words": void this.translate(v, this.ui()); return true; case "ht_flip": if (x) x.shown = !x.shown; this.h.reading(); return true; case "ht_known": this.h.read(v); this.h.reading(); this.h.toast(this.h.t("ht_known_ok", { x: esc(this.name(v)) })); return true;
      case "ht_talk": { const y = this.h.door.one(v); if (y) this.talkSheet(y); return true; } case "ht_talk_on": void this.setTalk(v, (document.getElementById("tw_to") as HTMLSelectElement).value); return true; case "ht_talk_off": void this.setTalk(v, ""); return true;
      case "ht_translate": this.tongues(v, el); return true; case "ht_into": { const to = (document.getElementById("ht_to") as HTMLSelectElement).value; this.h.pop(null); void this.translate(v, to); return true; }
      case "ht_open": this.open(Number(el.closest<HTMLElement>(".win")?.dataset["k"] ?? 0)); return true; case "ht_tone": { const w = this.w!; w.told = (document.getElementById("ht_told") as HTMLTextAreaElement).value; w.tone = v; this.draw(); this.h.root().querySelector<HTMLElement>(`.helps [data-act=ht_tone][data-v="${v}"]`)?.focus(); return true; }
      case "ht_do": { const [how = "write", tone = ""] = v.split(" "); void this.go(how as How, tone || (how === "write" || how === "reply" ? this.w!.tone : "")); return true; } case "ht_more": this.w!.got = null; void this.go(...this.last); return true; case "ht_back": { const w = this.w!; w.busy = 0; w.got = null; this.draw(); return true; } case "ht_use": this.use(); return true;
      case "ht_set": { const on = v === "1", s = this.st; this.since = ++this.lastAsk; if (s) { s.mine = on; this.h.reading(); this.h.list(); this.h.prefs(); }      // the switch turns under the finger; it goes back when the server says no
        void this.h.ask!("smart.set", { on }).then(async (r) => { if (r.error) { if (s) s.mine = !on; this.h.reading(); this.h.list(); this.h.prefs(); this.h.trouble(r); return; } await this.look(true); this.h.prefs(); }); return true; }
    }
    return false;
  }
}
