/** Creators in ads (LynkAds, ADS-35; build section 12): asking for the creator's own yes to exactly these terms, making the ad inside them, and what is still
 *  to be paid. In real use services/ad_creators.py asks the creator's own account and stops each ad before the right ends. Words adp_cp_. */
export interface AcpLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: string; btn: { primary: string; secondary: string }; money: (cents: number) => string; day: (day: number) => string }
export interface AcpDeal { n: number; name: string; last: number; fee: number; label: string; state: "asked" | "yes" | "no"; used: boolean; paid: boolean }
export interface AcpHost { today: () => number; cents: (v: string) => number; log: (type: string, payload: Record<string, unknown>) => void; ask: (fn: () => void) => void; start: (d: AcpDeal) => void }

export class AdCreatorsPage {
  known: string[] = []; deals: AcpDeal[] = []; who = ""; last = ""; pay = ""; label = ""; private n = 0;
  constructor(private h: AcpHost) {}
  static day(iso: string): number { const m = Date.parse(`${iso}T00:00:00Z`); return Number.isFinite(m) ? Math.floor(m / 86_400_000) : -1; }
  /** What an ad of this deal still breaks: its words, and its last day. */
  static wrong(d: AcpDeal, texts: readonly string[], end: number): ("label" | "end" | "yes")[] { return [...(d.state === "yes" ? [] : ["yes" as const]), ...(texts.every((x) => x.includes(d.label)) ? [] : ["label" as const]), ...(end > d.last ? ["end" as const] : [])]; }

  html(L: AcpLook): string {
    for (const d of this.deals) d.label ||= L.t("adp_cp_x");                             // the sample ones, in the language of the page
    const { t, esc } = L, today = this.h.today(), over = (d: AcpDeal): boolean => d.last < today, say = (d: AcpDeal): string => (over(d) && d.state !== "no" ? t("adp_s_ended") : d.state === "asked" ? t("adp_st_waits", { name: d.name }) : t(d.state === "yes" ? "adp_sc_yes" : "adp_cp_no"));
    const field = (id: string, word: string, k: string, v: string, hint: string, more = ""): string => `<label class="sv-field" for="${id}"><span>${esc(t(word))}${k === "pay" ? " ($)" : ""}</span><input class="text" id="${id}" data-in="adp:o_q_${k}" placeholder="${esc(hint)}" value="${esc(v)}" autocomplete="off"${more}></label>`;
    return `<h2>${esc(t("adp_fam_creators"))}</h2><p class="sv-note">${esc(t("adp_cp_note"))}</p>${this.deals.length ? `<ul class="sv-rows">${this.deals.map((d) => `<li><span class="sv-main"><span class="sv-nm" dir="auto" data-names="off">${esc(d.name)}</span><span class="sv-sub">${esc(say(d))} · ${esc(L.day(d.last))} · <bdi data-names="off">${esc(d.label)}</bdi></span>${d.used && d.fee ? `<span class="sv-sub">${esc(d.paid ? t("adp_b_paid") : t("adp_cp_due", { n: L.money(d.fee), name: d.name }))}</span>` : ""}</span>${d.state === "yes" && !over(d) ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_q_make:${d.n}" aria-label="${esc(`${t("adp_cp_make")}: ${d.name}`)}">${esc(t("adp_cp_make"))}</button>` : ""}${d.used && d.fee && !d.paid ? `<button type="button" class="${L.btn.secondary}" data-act="adp:o_q_paid:${d.n}" aria-label="${esc(`${t("adp_cp_mark")}: ${d.name}`)}">${esc(t("adp_cp_mark"))}</button>` : ""}</li>`).join("")}</ul>` : ""}
      <label class="sv-field" for="acpWho"><span>${esc(t("adp_cp_who"))}</span><select id="acpWho" data-in="adp:o_q_who">${this.known.map((k) => `<option value="${esc(k)}"${k === this.who ? " selected" : ""}>${esc(k)}</option>`).join("")}</select></label>
      ${field("acpLast", "adp_last", "last", this.last, "", ' type="date"')}${field("acpPay", "adp_cp_pay", "pay", this.pay, "40.00", ' inputmode="decimal"')}${field("acpLabel", "adp_cp_label", "label", this.label, t("adp_cp_x"))}<p class="sv-btns"><button type="button" class="${L.btn.primary}" data-act="adp:o_q_ask">${esc(t("adp_cp_ask"))}</button></p>`;
  }
  input(w: string, v: string): void { if (w === "o_q_who") this.who = v; else if (w === "o_q_last") this.last = v; else if (w === "o_q_pay") this.pay = v; else if (w === "o_q_label") this.label = v; }
  /** null when it is not ours; else what is wrong as [field, word]. */
  act(w: string, v: string): [string, string][] | null {
    const d = this.deals.find((x) => String(x.n) === v); if (w === "o_q_make") { if (d && d.state === "yes" && d.last >= this.h.today()) this.h.start(d); return []; } if (w === "o_q_paid") { if (d) { d.paid = true; this.h.log("adcreator.paid", { deal: d.n }); } return []; }
    if (w !== "o_q_ask") return null; const bad: [string, string][] = [], last = AdCreatorsPage.day(this.last), fee = this.pay.trim() ? this.h.cents(this.pay) : 0;
    if (last < this.h.today()) bad.push(["acpLast", "adp_e_past"]); if (fee < 0) bad.push(["acpPay", "adp_e_number"]); if (!this.label.trim()) bad.push(["acpLabel", "adp_e_words"]); if (bad.length) return bad;
    const one: AcpDeal = { n: ++this.n, name: this.who || this.known[0]!, last, fee, label: this.label.trim(), state: "asked", used: false, paid: false }; this.deals.unshift(one); this.last = this.pay = this.label = ""; this.h.log("adcreator.asked", { deal: one.n, last }); this.h.ask(() => { one.state = "yes"; }); return bad;
  }
}
