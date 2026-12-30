/** LynkChat's page "On every screen" (catalog/chat-world.v1.json 65): pick a screen and see the newest chat exactly as it shows there, with
 *  answers by one tap or by voice. It adds to ts/src/cwfirst.ts and uses only ts/src/chatscreens.ts. */
import { CG_SCREENS, CgVisit, CgVoice, cgSee } from "./chatscreens.js";
import type { CgMsg, CgScreen } from "./chatscreens.js";
import { CwFirst } from "./cwfirst.js";
import { CW_CUSTOMER, cwEsc } from "./cwview.js";

const CG_WORD: Readonly<Record<CgScreen, string>> = { car: "ex_vh_car", computer: "bd_crop_computer", kiosk: "ppl_qu_kiosk", tablet: "cw_sc_tablet", tv: "cw_sc_tv", watch: "iface_watch_touch" }, CG_QUICK = ["cw_sc_way", "cw_sc_later", "cw_sc_thanks"], CG_ACTS = ["scquick", "schear", "scyes", "scno", "scend"];

export class CwScreens extends CwFirst {
  private voice = new CgVoice(); private visit: CgVisit | null = null; private replied: CgMsg[] = [];
  protected override more(page: string): string { return page === "cht_screens" ? this.screensPage() : super.more(page); }
  /** The practice chat: one plain question and one that needs a payment. */
  private talk(): CgMsg[] { const who = CW_CUSTOMER; return [{ who, text: this.t("cw_sc_s1"), fresh: true }, { who, text: this.t("cw_sc_s2"), fresh: true, act: true }, ...this.replied]; }
  private screensPage(): string {
    const at = (CG_SCREENS as readonly string[]).includes(this.f["scat"] ?? "") ? (this.f["scat"] as CgScreen) : "car", visit = at === "kiosk", v = cgSee(at, this.visit && !this.visit.open && visit ? [] : this.talk(), { visit }), line = (who: string, text: string): string => `<p dir="auto">${cwEsc(this.t("cw_sc_from", { name: who, text }))}</p>`;
    const words = v.aloud.length ? `<p class="note">${cwEsc(this.t("cw_sc_drive"))}</p>${v.aloud.map((m) => line(m.who, m.text)).join("")}` : v.shown.map((m) => line(m.mine ? this.c.business() : m.who, m.text)).join(""), shared = at === "tv" ? `<p>${cwEsc(this.t("cw_sc_shared"))}</p>` : "", over = visit && this.visit && !this.visit.open ? `<p>${cwEsc(this.t("cw_sc_over"))}</p>` : "";
    const quick = v.quick ? `<div class="acl-acts">${CG_QUICK.slice(0, v.quick).map((w, i) => this.btn(`scquick:${i}`, w)).join("")}</div>` : "", say = v.voice && (at === "car" || at === "watch") ? this.section("cw_sc_say", this.voice.at === "back" ? `<p dir="auto"><strong>${cwEsc(this.t("cw_sc_back", { text: this.voice.text }))}</strong></p><div class="acl-acts">${this.btn("scyes", "cw_sc_send", "primary")}${this.btn("scno", "cw_sc_again")}</div>` : `<div class="acl-form">${this.field("scsay", "cw_sc_say", this.t("cw_sc_later"))}</div><div class="acl-acts">${this.btn("schear", "of_send_open", "primary")}</div>`) : "";
    return `${this.top("cht_screens")}<div class="acl-form">${this.select("scat", "cw_sc_screen", CG_SCREENS.map((s) => [s, this.t(CG_WORD[s])]))}</div>${this.section(CG_WORD[at], `<p><strong>${cwEsc(this.t("cw_sc_count", { count: v.count }))}</strong></p>${shared}${words}${over}${v.phone ? `<p class="note">${cwEsc(this.t("cw_sc_phone"))}</p>` : ""}${quick}${visit && !over ? `<div class="acl-acts">${this.btn("scend", "cw_sc_end")}</div>` : ""}`)}${say}`;
  }
  override act(a: string): boolean {
    const [, , k = "", v = ""] = a.split(":"); if (!a.startsWith("of:cw:") || !CG_ACTS.includes(k)) return super.act(a); const tell = (ok: boolean, word: string): boolean => { this.note = { ok, text: this.t(word) }; return true; }, send = (text: string): boolean => { this.replied = [{ who: this.c.business(), text, fresh: false, mine: true }]; return tell(true, "cw_sc_sent"); };
    this.note = null; if (k === "scquick") return send(this.t(CG_QUICK[Number(v)] ?? "cw_sc_later")); if (k === "scend") { this.visit = new CgVisit(0); this.visit.end(); return true; }
    if (this.voice.at === "sent" || this.voice.at === "kept") this.voice = new CgVoice(); if (k === "schear") { const s = this.voice.hear(this.f["scsay"] ?? ""); this.f["scsay"] = ""; return s === "back" ? true : tell(false, s === "kept" ? "cw_sc_kept" : "cw_sc_unclear"); }
    const text = this.voice.answer(k === "scyes"); return text === null ? true : send(text);
  }
  override input(key: string, value: string): boolean { if (key === "of:cw:f:scat") { this.visit = null; this.voice = new CgVoice(); } return super.input(key, value); }
}
