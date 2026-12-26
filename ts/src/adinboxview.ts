/** One inbox for what people write under the adverts (LynkAds; build section 12): comments and messages of every platform in one list, what
 *  needs a person first. The cloud reads and judges them (services/ad_inbox.py) and gives the reasons; this page only shows them and asks. A
 *  hidden, shown or answered comment is called so only after the platform's yes. Drawn only here. Words adp_i_. */
import { AD_FORMATS } from "./adformats.generated.js";
import { draftSafe } from "./placeholder.js";

export interface AdTalk { id: string; kind: "comment" | "message"; who: string; text: string; at: number; platform: string; campaign: string; why: string[]; hidden: boolean; looked: boolean; answered: boolean; done: boolean; waits: string[] }
export interface AdiLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; lang: string; locale: string; btn: { primary: string; secondary: string } }
export interface AdiHost { now: () => number; platform: (k: string) => string; campaign: (id: string) => string; ask: (fn: () => void) => void; log: (type: string, payload: Record<string, unknown>) => void }
const ADI = AD_FORMATS.inbox;
const ADI_WHY: Readonly<Record<string, string>> = { card: "adp_i_card", person: "adp_i_person", link: "adp_i_link", same: "adp_i_same", word: "adp_i_word" };

const adiNeed = (m: AdTalk): number => (m.why.length && !m.looked ? 0 : !m.answered && !m.done && !m.hidden ? 1 : 2);
/** The TypeScript twin of core/ad_inbox.py ordered. */
export function adInboxOrder(items: readonly AdTalk[]): AdTalk[] { return [...items].sort((a, b) => { const x = adiNeed(a), y = adiNeed(b); return x - y || (x < 2 ? a.at - b.at : b.at - a.at) || (a.id < b.id ? -1 : 1); }); }
/** Why an answer cannot go: nothing written, too long, or a card number in it. */
export const adReplyWrong = (text: string): "" | "words" | "long" | "card" => { const v = text.trim(); return !v ? "words" : v.length > ADI.longest ? "long" : draftSafe(v) !== v ? "card" : ""; };

export class AdInboxPage {
  items: AdTalk[] = []; open = ""; text = ""; on = false; first = ""; hold = "";
  constructor(private h: AdiHost) {}
  need(): number { return this.items.filter((m) => adiNeed(m) < 2).length; }
  private ago(L: AdiLook, at: number): string { const m = Math.max(0, Math.round((this.h.now() - at) / 60)), f = new Intl.RelativeTimeFormat(L.locale, { numeric: "auto", style: "short" }); return m < 60 ? f.format(-m, "minute") : m < 2880 ? f.format(-Math.round(m / 60), "hour") : f.format(-Math.round(m / 1440), "day"); }
  html(L: AdiLook): string {
    const { t, esc } = L, btn = (act: string, word: string, main = false): string => `<button type="button" class="${main ? L.btn.primary : L.btn.secondary}" data-act="adp:${esc(act)}">${esc(t(word))}</button>`;
    const rows = adInboxOrder(this.items).map((m) => {
      const held = m.why.length > 0 && !m.looked, state = m.waits.length ? t("adp_o_wait", { name: this.h.platform(m.platform) }) : held ? t("adp_i_held") : m.hidden ? t("adp_i_hidden") : m.answered ? t("adp_i_answered") : "";
      return `<li class="ad-talk"><div class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(m.who)}</span><span class="sv-sub" data-names="off">${esc(this.h.platform(m.platform))} · ${esc(this.h.campaign(m.campaign))} · ${esc(this.ago(L, m.at))}</span><p class="ad-text" dir="auto" data-names="off">${esc(m.text)}</p>${state ? `<span class="sv-sub"><strong>${esc(state)}</strong></span>` : ""}${held ? m.why.map((w) => `<span class="sv-sub">${esc(t(ADI_WHY[w]!))}</span>`).join("") : ""}</div>
        ${this.open === m.id ? `<label class="sv-field" for="adiText"><span>${esc(t("adp_i_reply"))}</span><textarea id="adiText" rows="2" maxlength="${ADI.longest}" data-in="adp:o_i_text" data-draft="adp:o_i_text" placeholder="${esc(t("adp_x_bread"))}">${esc(this.text)}</textarea></label>` : ""}
        <p class="sv-btns">${held ? `${btn(`o_i_show:${m.id}`, "adp_resume")}${btn(`o_i_keep:${m.id}`, "adp_i_keep")}` : this.open === m.id ? btn(`o_i_send:${m.id}`, "adp_send", true) : `${btn(`o_i_open:${m.id}`, "adp_i_answer")}${m.kind === "message" ? "" : m.hidden ? btn(`o_i_show:${m.id}`, "adp_resume") : btn(`o_i_keep:${m.id}`, "adp_i_hide")}${m.answered || m.done || m.hidden ? "" : btn(`o_i_done:${m.id}`, "adp_i_done")}`}</p></li>`; }).join("");
    return `<h2>${esc(t("adp_i_title"))}</h2>${rows ? `<ul class="sv-rows">${rows}</ul>` : `<p class="sv-note">${esc(t("adp_i_none"))}</p>`}
      <label class="ad-tick" for="adiOn"><input type="checkbox" id="adiOn" data-act="adp:o_i_on"${this.on ? " checked" : ""}><span class="sv-main"><span class="sv-nm">${esc(t("adp_i_first"))}</span><span class="sv-sub">${esc(t("adp_i_first_h"))}</span></span></label>${this.on ? `<label class="sv-field" for="adiFirst"><span>${esc(t("adp_words"))}</span><textarea id="adiFirst" rows="2" maxlength="${ADI.longest}" data-in="adp:o_i_first" data-draft="adp:o_i_first" placeholder="${esc(t("adp_x_bread"))}">${esc(this.first)}</textarea></label>` : ""}
      <label class="sv-field" for="adiHold"><span>${esc(t("adp_i_hold"))}</span><input class="text" id="adiHold" data-in="adp:o_i_hold" placeholder="abc, xyz" value="${esc(this.hold)}" autocomplete="off"></label><p class="sv-note">${esc(t("adp_i_hold_h"))}</p><p class="sv-btns">${btn("o_i_keepset", "adp_save")}</p>`;
  }
  input(w: string, v: string): void { if (w === "o_i_text") this.text = v; else if (w === "o_i_first") this.first = v; else if (w === "o_i_hold") this.hold = v; }
  /** What is wrong as [field, word], [] when it was done, null when this act is not the inbox's own. */
  act(w: string, id: string): [string, string][] | null {
    const m = this.items.find((x) => x.id === id), bad = (field: string, v: string): [string, string][] => { const r = adReplyWrong(v); return r ? [[field, r === "card" ? "adp_e_card" : "adp_e_words"]] : []; };
    if (w === "o_i_on") { this.on = !this.on; return []; }
    if (w === "o_i_keepset") { if (this.on) { const r = bad("adiFirst", this.first); if (r.length) return r; } this.h.log("adinbox.settings", { first: this.on, hold: this.hold.split(/[,،、,]/).filter((x) => x.trim()).length }); return []; }
    if (!m) return null;
    if (w === "o_i_open") { this.open = id; this.text = ""; return []; }
    if (w === "o_i_done") { m.done = m.looked = true; return []; }
    if (w === "o_i_show" || w === "o_i_keep") { m.looked = true; const on = w === "o_i_keep"; if (m.hidden !== on) this.ask(m, "hide", () => { m.hidden = on; }); return []; }
    if (w === "o_i_send") { const r = bad("adiText", this.text); if (r.length) return r; this.open = this.text = ""; this.ask(m, "reply", () => { m.answered = true; }); return []; }
    return null;
  }
  private ask(m: AdTalk, what: string, yes: () => void): void { m.waits = [what]; this.h.log("adinbox.asked", { platform: m.platform, what }); this.h.ask(() => { m.waits = []; yes(); }); }
}
