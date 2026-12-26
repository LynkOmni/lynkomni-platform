/** The help chat of a self-service kiosk (CHAT IDENTITY, blueprint 119; build table 119.10, section 9). LynkAssist answers first: it knows
 *  what this kiosk can do and opens it, with or without internet. A person from LynkSupport is one tap away while the kiosk is online; how
 *  the search stands, who joined, who the chat was passed to and who left all come from the cloud through heard(), never from here.
 *  A kiosk stands in public: nothing is kept for the next person, a card number or a code is hidden before it goes, and a chat nobody
 *  touches asks once, then clears. Drawn only by the shared chat part (ts/src/chatview.ts). */
import type { ChatRegister } from "./chat.js";
import { prepareSend, threadHtml, type ChatLook, type ChatMsg } from "./chatview.js";
import { noticeHtml } from "./errorbox.js";

/** One thing the kiosk does, in the reader's words: `go` is the press that opens it. */
export interface KhJob { go: string; title: string; sub: string }
/** What the cloud says about the search for a person and the conversation (chat register, identity.finding and identity.lines). */
export type KhNews = { finding: "looking" | "next" | "lost" } | { closed: string } | { joined: string; supervisor?: boolean } | { passed: { from: string; to: string; team: string } } | { said: string } | { left: true };
export interface KhDoor { /** Asks for a person, with what was said to LynkAssist so nothing is asked twice. */ ask: (said: readonly string[]) => void; say: (text: string) => void; /** The person at the kiosk went away. */ leave: () => void }
export const KH = { still_s: 60, clear_s: 80, most: 40, letters: 400 } as const;

/** The words of a text; writing without spaces (Chinese, Japanese, Thai) is read two letters at a time. */
const khWords = (s: string): string[] => (s.toLocaleLowerCase().normalize("NFC").match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).filter((w) => w.length > 1)
  .flatMap((w) => (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(w) ? [...w].slice(1).map((c, i) => [...w][i]! + c) : [w]));
/** The job a question is about: the one whose title shares the most words with it, the first on the screen when two agree; null when none does. */
export function khFind(jobs: readonly KhJob[], text: string): KhJob | null {
  const said = khWords(text); let best: KhJob | null = null, most = 0;
  for (const j of jobs) { const own = khWords(`${j.title} ${j.sub}`), n = new Set(said.filter((w) => own.some((o) => o === w || (w.length > 3 && o.length > 3 && (o.startsWith(w) || w.startsWith(o)))))).size; if (n > most) { best = j; most = n; } }
  return best;
}

export class KioskHelp {
  msgs: ChatMsg[] = []; draft = ""; warning: string[] = [];
  /** Who answers now, and how the search for a person stands. */
  who: "assistant" | "support" = "assistant"; state = ""; name = ""; supervisor = false; when = "";
  still = false;
  private n = 0; private touched: number;
  constructor(private readonly o: { reg: ChatRegister; look: () => ChatLook; jobs: () => readonly KhJob[]; online: () => boolean; now: () => number; door: KhDoor }, readonly prefix = "kh") { this.touched = o.now(); }
  private t(k: string, v: Record<string, string | number> = {}): string { return this.o.look().t(k, v); }
  private add(m: Partial<ChatMsg> & Pick<ChatMsg, "author" | "out" | "text">): void { this.msgs.push({ id: `k${++this.n}`, at: this.o.now() * 1000, state: "accepted", ...m }); if (this.msgs.length > KH.most) this.msgs.splice(1, this.msgs.length - KH.most); }
  private line(kind: string, values: Record<string, string>): void { this.add({ author: "system", out: false, text: "", line: { kind, values } }); }
  /** As many of the kiosk's jobs as the chat shows at once; the others are found by their words, and a person stays one tap away under the chat. */
  private choices(): NonNullable<ChatMsg["choices"]> { return this.o.jobs().slice(0, this.o.reg.tools.choices.max).map((j) => ({ id: j.go, label: j.title })); }
  private assist(text: string, choices?: ChatMsg["choices"]): void { this.add({ author: "assistant", out: false, text, ...(choices ? { choices } : {}) }); }
  /** A new visit: nothing of the last one stays. */
  start(): void { this.clear(); this.touched = this.o.now(); this.assist(this.t("kh_hello"), this.choices()); }
  /** The visit ends: everything typed is gone from the kiosk, and a person who was asked for is told. */
  clear(): void { if (this.who === "support" && this.state !== "closed") this.o.door.leave(); this.msgs = []; this.draft = ""; this.warning = []; this.who = "assistant"; this.state = this.name = this.when = ""; this.supervisor = this.still = false; }
  /** Asks once whether somebody is still there, then clears. True when the visit has ended. */
  tick(): boolean {
    if (!this.msgs.length) return false; const quiet = this.o.now() - this.touched;
    if (quiet >= KH.clear_s) { this.clear(); return true; }
    this.still = quiet >= KH.still_s; return false;
  }
  touch(): void { this.touched = this.o.now(); this.still = false; }
  person(): void {
    if (this.who === "support" && this.state !== "closed") return;
    if (!this.o.online()) { this.assist(this.t("kh_offline")); return; }
    const said = this.msgs.filter((m) => m.out).map((m) => m.text); this.who = "support"; this.state = "looking"; this.name = this.when = ""; this.supervisor = false; this.o.door.ask(said);
  }
  send(masked = false): void {
    const s = prepareSend(this.o.reg, (k) => this.t(k), this.draft.slice(0, KH.letters)); if (!s.text) return;
    if (this.who === "support" && this.state !== "closed" && !this.o.online()) return;                                    // the words stay in the box until the internet is back
    if (s.found.length && !masked) { this.warning = s.found; return; }
    if (this.state === "closed") { this.who = "assistant"; this.state = this.when = ""; }                                   // nobody is there now: LynkAssist answers again
    this.warning = []; this.draft = ""; this.add({ author: "customer", out: true, text: s.text });
    if (this.who === "support") { this.o.door.say(s.text); return; }
    const j = khFind(this.o.jobs(), s.text);
    if (j) this.assist(this.t("kh_found", { title: j.title }), [{ id: j.go, label: this.t("kh_open") }]); else this.assist(this.t("kh_none"), this.choices());
  }
  /** The cloud's news about the person's side of the chat. Nobody joins silently: each arrival, passing on and leaving is a line. */
  heard(x: KhNews): void {
    if (this.who !== "support") return;                                                                                  // the visit has ended: news for it is dropped
    if ("finding" in x) { this.state = x.finding; if (x.finding !== "lost") this.name = ""; }
    else if ("closed" in x) { this.state = "closed"; this.when = x.closed; }
    else if ("joined" in x) { this.name = x.joined; this.supervisor = x.supervisor === true; this.state = this.supervisor ? "supervisor" : "online"; this.line(this.supervisor ? "supervisor_joined" : "joined", { name: x.joined }); }
    else if ("passed" in x) { this.line("passed", x.passed); this.name = x.passed.to; this.supervisor = false; this.state = "online"; }
    else if ("said" in x) { if (this.name) this.add({ author: "support", out: false, text: x.said, from: { name: this.name, supervisor: this.supervisor } }); }
    else { if (this.name) this.line("left", { name: this.name }); this.who = "assistant"; this.state = this.name = ""; this.supervisor = false; }
    this.touch();
  }
  /** A press inside the chat. Returns the press that opens one of the kiosk's own jobs, "home" when the person ended it, or "". */
  act(a: string): string {
    this.touch(); const [k = "", ...rest] = a.split(":"), v = rest.join(":");
    if (k === "end") { this.clear(); return "home"; }
    if (k === "send" || k === "sendmasked") this.send(k === "sendmasked");
    if (k === "edit") this.warning = [];
    if (k === "person") this.person();
    if (k === "choice") { const go = v.split(":").slice(1).join(":"); if (this.o.jobs().some((j) => j.go === go)) { this.clear(); return go; } }
    return "";
  }
  html(): string {
    const L = this.o.look(), on = this.o.online(), support = this.who === "support", finding = support && !on && this.state !== "closed" ? "offline" : this.state;
    const values: Record<string, string> = { ...(this.name ? { name: this.name } : {}), ...(this.when ? { when: this.when } : {}) };
    const end = `<div class="kh-foot"><p class="kh-public">${L.icon("ui-lock")}<span>${khEsc(this.t("kh_public"))}</span></p>${support && this.state !== "closed" ? "" : `<button type="button" class="ghost" data-act="${this.prefix}:person">${khEsc(this.t("ch_talk_person"))}</button>`}<button type="button" class="ghost" data-act="${this.prefix}:end">${khEsc(this.t("kh_end"))}</button></div>`;
    return `<div class="kh" data-wait-area data-shape="chat">${this.still ? noticeHtml((k, v) => this.t(k, v), { level: "warning", text: this.t("kh_still"), fix: { label: this.t("kh_here"), act: `${this.prefix}:here` } }) : ""}${threadHtml(this.o.reg, L, { id: "kiosk", kind: "support", title: this.t("kh_title"), side: "internal", msgs: this.msgs, online: on, local: true,
      draft: this.draft, draftHint: this.t("kh_hint"), warning: this.warning, act: this.prefix, identity: support ? { who: "support", state: finding, supervisor: this.supervisor, values, ...(this.name ? { name: this.name } : {}) } : { who: "assistant" }, beforeCompose: end })}</div>`;
  }
}
/** Escapes text for this chat's own few words. */
const khEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
