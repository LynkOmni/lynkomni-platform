// The website's chat (CHAT IDENTITY, blueprint 119; build table 119.10): a button in the header with LynkAssist's picture, and a first
// screen that opens as LynkAssist, marked "Assistant, not a person". LynkAssist answers product questions on the visitor's own device
// with the same answers as the question box (ts/src/site.ts askAnswer, automation sales-questions). Nothing typed is sent or kept, and
// a person is one tap away on the support page. The conversation is drawn only by the shared chat part (ts/src/chatview.ts).
import { chatPictureHtml, prepareSend, threadHtml, type ChatLook, type ChatMsg } from "./chatview.js";
import type { ChatRegister } from "./chat.js";
import { esc } from "./emulator.js";
import { askAnswer, link, type SiteData, type SiteLook } from "./site.js";

export const SITE_CHAT_MAX = 40;                                    // what one visit keeps on the page
export class SiteChat {
  open = false;
  draft = "";
  warning: string[] = [];
  #msgs: ChatMsg[] = [];
  #n = 0;
  constructor(readonly now: () => number = () => Date.now()) {}
  get msgs(): readonly ChatMsg[] { return this.#msgs; }
  #add(m: Pick<ChatMsg, "author" | "out" | "text"> & Partial<ChatMsg>): void {
    this.#msgs.push({ id: `w${++this.#n}`, at: this.now(), state: "confirmed", ...m });
    if (this.#msgs.length > SITE_CHAT_MAX) this.#msgs.splice(1, this.#msgs.length - SITE_CHAT_MAX);   // the greeting stays
  }
  #say(lines: string[], note = "", choices?: ChatMsg["choices"]): void {
    this.#add({ author: "assistant", out: false, text: lines.join(" "), ...(note ? { noteHtml: `<span class="ws-cbgo">${note}</span>` } : {}), ...(choices ? { choices } : {}) });
  }
  /** Opens or closes it. The first time, LynkAssist says what it can do. */
  toggle(L: SiteLook): void {
    this.open = !this.open;
    if (this.open && !this.#msgs.length) this.#say([L.t("ws_cb_hello")], "", [{ id: "plan", label: L.t("ws_cb_plan") }, { id: "person", label: L.t("ch_talk_person") }]);
  }
  /** A question typed by the visitor. A card number or a code in it is pointed out first, and only ever shown masked. */
  send(d: SiteData, L: SiteLook, reg: ChatRegister, masked = false): boolean {
    const s = prepareSend(reg, L.t, this.draft.slice(0, 400)); if (!s.text) return false;
    if (s.found.length && !masked) { this.warning = s.found; return true; }
    this.#add({ author: "customer", out: true, text: s.text }); this.warning = []; this.draft = "";
    const a = askAnswer(d, L, s.text);
    this.#say(a.lines, link(a.path, esc(a.label), "ws-textlink"));
    return true;
  }
  /** One of the greeting's two choices: which plan fits, or a person. */
  choose(L: SiteLook, id: string): void {
    if (id !== "plan" && id !== "person") return;
    this.#add({ author: "customer", out: true, text: L.t(id === "plan" ? "ws_cb_plan" : "ch_talk_person") });
    if (id === "plan") this.#say([L.t("ws_cb_plan_text")], link("/pricing", esc(L.t("ws_pricing")), "ws-textlink"));
    else this.#say([L.t("ws_cb_person")], link("/support", esc(L.t("ws_ct_help")), "ws-textlink"));
  }
  /** Another language starts a new conversation: a chat is never half in one language and half in another. */
  restart(): void { this.#msgs = []; this.draft = ""; this.warning = []; }
}
export function siteChatButton(c: SiteChat, L: SiteLook, reg: ChatRegister): string {
  const name = esc(L.t("ws_cb_open"));
  return `<button type="button" class="ws-ghost ws-chatbtn" data-act="site:chat" aria-expanded="${c.open}" aria-controls="wsChat" aria-label="${name}">${chatPictureHtml(reg, "assistant", "message")}<span class="ws-chatword" data-names="off">${name}</span></button>`;
}
export function siteChatPanel(c: SiteChat, L: SiteLook, look: ChatLook, reg: ChatRegister, online: boolean): string {
  if (!c.open) return "";
  const t = L.t;
  return `<section class="ws-set ws-chat" id="wsChat" aria-label="${esc(t("ws_cb_open"))}">${threadHtml(reg, look, { id: "site", kind: "support", title: t("ws_cb_open"), side: "internal", msgs: c.msgs, online, local: true,
    draft: c.draft, draftHint: t("ws_ask_hint"), warning: c.warning, act: "site:cb", identity: { who: "assistant" }, beforeCompose: `<p class="ws-cbnote">${esc(t("ws_cb_here"))}</p>` })}
    <button type="button" class="ws-ghost ws-cbclose" data-act="site:chat">${esc(t("ws_close"))}</button></section>`;
}
