/** LynkEssential beside buying, on screen (blueprint 85), drawn only for ts/src/essentialview.ts from ts/src/essentialmore.ts: the network
 *  behind a number, a bill added before anything is paid, asking somebody to pay, opening such a link, a voucher as a present, how to use a
 *  code, and words to send. LynkOmni sends nothing here: the person copies or shares it themselves. Words: web/essential (es_). */
import { copyFieldHtml } from "./copyfield.js";
import { ESSENTIAL } from "./essential.generated.js";
import { esMoreNow, esService } from "./essential.js";
import type { EsOffer, EsServiceId } from "./essential.js";
import type { EsPurchase } from "./essentiallive.js";
import type { EsLink, EsLinkWhy, EssentialLinks } from "./essentialmore.js";
import { noticeHtml } from "./errorbox.js";

type EmT = (k: string, v?: Record<string, string | number>) => string;
const emEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Where a link opens; its code stands after the #, which never reaches a server's log. */
export const EM_AT = "https://account.lynkomni.com/essential#";
const EM_HOW: Record<string, readonly string[]> = { token: ["es_how_token_1", "es_how_token_2"], voucher: ["es_how_voucher_1", "es_how_voucher_2"], esim: ["es_how_esim_1", "es_how_esim_2"], ticket: ["es_how_ticket_1"] };
export interface EmLook {
  t: EmT; lang: () => string; prefix: string; icon: (id: string) => string; online: () => boolean; today: () => number; country: () => string; L: EssentialLinks;
  service: (id: EsServiceId) => string; label: (id: EsServiceId) => string; why: (w: EsLinkWhy) => readonly [string, string]; phone: (label: string) => string; number: () => string | null; day: (d: number) => string; money: (n: number, cur: string) => string; size: (o: EsOffer) => string;
  /** Shares words through the person's own apps, where the device can. */ share: ((text: string) => void) | null; /** One contact, chosen in the device's own list; the number goes into the field. */ contact: () => (() => void) | null;
}
export type EmStep = "add" | "ask" | "links" | "open";

export class EssentialMoreView {
  private f: Record<string, string> = {}; private remind = true; private bad: EsLinkWhy | null = null; made = ""; gift = false; tell = false;
  constructor(private readonly c: EmLook) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn = (act: string, word: string, cls = "secondary", icon = "", more = ""): string => `<button type="button" class="${cls}" data-act="${emEsc(`${this.c.prefix}x:${act}`)}"${more}>${icon ? this.c.icon(icon) : ""}<span>${emEsc(this.t(word))}</span></button>`;
  private box(id: string, word: string, eg: string, o: { must?: boolean; ltr?: boolean; was?: string; long?: boolean } = {}): string {
    const v = emEsc(this.f[id] ?? o.was ?? ""), at = `${emEsc(this.c.prefix)}x-${id}`;
    return `<label class="field" for="esx-${id}"><span>${emEsc(this.t(word))}</span>${o.long ? `<textarea id="esx-${id}" rows="3" data-draft autocomplete="off" data-in="${at}" placeholder="${emEsc(eg)}">${v}</textarea>` : `<input id="esx-${id}" type="text" autocomplete="off" data-in="${at}" placeholder="${emEsc(eg)}"${o.must ? " data-must" : ""}${o.ltr ? ' dir="ltr" spellcheck="false"' : ""} value="${v}">`}</label>`;
  }
  private card = (title: string, body: string, form = false): string => `<section class="card rw-card"${form ? " data-form" : ""}><h2>${emEsc(this.t(title))}</h2>${body}</section>`;
  private wrong(): string { if (!this.bad) return ""; const [text, how] = this.c.why(this.bad); return noticeHtml(this.t, { level: "error", text, how }); }
  private pick(id: string, word: string, opts: readonly (readonly [string, string])[]): string { return `<label class="field es-find" for="esx-${id}"><span>${emEsc(this.t(word))}</span><select id="esx-${id}" data-in="${emEsc(this.c.prefix)}x-${id}" data-order="alpha">${opts.map(([a, b]) => `<option value="${emEsc(a)}"${a === this.f[id] ? " selected" : ""}>${emEsc(b)}</option>`).join("")}</select></label>`; }
  reset(): void { this.f = {}; this.bad = null; this.made = ""; this.gift = false; this.tell = false; this.remind = true; }

  /** What stands under an offer: what the operator adds just now, with its last day, and what really arrives. */
  offerLines(o: EsOffer): string { const more = esMoreNow(o, this.c.today()), l = [...(more ? [this.t("es_more", { p: new Intl.NumberFormat(this.c.lang(), { maximumFractionDigits: 2 }).format(more / 100), day: this.c.day(o.more!.until) })] : []), ...(o.gets ? [this.t("es_gets", { amount: this.c.money(o.gets, o.currency) })] : [])]; return l.map((x) => `<span class="note es-extra">${emEsc(x)}</span>`).join(""); }

  private services(ask: boolean): (readonly [string, string])[] { return ESSENTIAL.services.filter((s) => { const x = esService(s.id); return !["none", "passengers", "device", "receiver"].includes(x.detail) && !x.partner_decides && !(ask && x.step_up) && this.c.L.k.find(s.id, this.c.country()).length > 0; }).map((s) => [s.id, this.c.service(s.id)] as const).sort((a, b) => a[1].localeCompare(b[1], this.c.lang())); }
  private get chosen(): EsServiceId { return this.f["service"] as EsServiceId; }
  private fields(ask: boolean): string {
    const s = this.services(ask); if (!s.length) return `<p>${emEsc(this.t("coming_soon"))}</p>`; if (!s.some(([a]) => a === this.f["service"])) this.f["service"] = s[0]![0];
    const id = this.chosen, ps = this.c.L.k.find(id, this.c.country()); if (!ps.some((p) => p.id === this.f["provider"])) this.f["provider"] = ps[0]!.id; const r = ps.find((p) => p.id === this.f["provider"])!.rule(id), phone = esService(id).detail === "phone";
    return `${this.pick("service", "es_first", s)}${ask ? "" : this.pick("provider", "es_provider", ps.map((p) => [p.id, p.name] as const))}${phone ? this.c.phone(this.c.label(id)) + this.contactBtn() : this.box("detail", this.c.label(id), r.lengths?.[0] ? "0".repeat(r.lengths[0]) : "S-1042", { must: true, ltr: true })}`;
  }
  contactBtn(): string { return this.c.contact() ? this.btn("contact", "es_contact", "link", "ui-user") : ""; }
  private get detail(): string { return esService(this.chosen).detail === "phone" ? this.c.number() ?? "" : (this.f["detail"] ?? "").trim(); }

  page(step: EmStep): string {
    if (step === "links") return this.linksHtml(); const off = this.c.online() ? "" : ` disabled data-why="${emEsc(this.t("es_offline"))}"`;
    if (step === "add") return this.card("es_add", `<p class="note">${emEsc(this.t("es_add_rule"))}</p>${this.fields(false)}${this.box("name", "es_name", this.t("es_name_hint"), { must: true })}<label class="es-agree"><input type="checkbox" data-act="${emEsc(this.c.prefix)}x:remind"${this.remind ? " checked" : ""}><span>${emEsc(this.t("es_remind"))}</span></label>${this.wrong()}${this.btn("doadd", "es_add_do", "primary", "", off)}`, true);
    const l = this.c.L.links.find((x) => x.id === this.made);
    return `${l ? this.linkCard(l) : this.card("es_ask", `<p class="note">${emEsc(this.t("es_ask_rule", { n: ESSENTIAL.links.ask.days }))}</p>${this.fields(true)}${this.box("from", "es_ask_name", "Amina", { must: true })}${this.box("note", "es_note", this.t("es_note_hint"))}${this.wrong()}${this.btn("doask", "es_ask_make", "primary", "", off)}`, true)}${this.linksHtml()}`;
  }
  /** A link just made, ready to copy or share. */
  private linkCard(l: EsLink): string { return this.card("es_link", `${this.sendHtml(`${EM_AT}${l.code}`, "es_link", l.id)}<p class="note">${emEsc(this.t(l.kind === "ask" ? "es_ask_rule" : "es_gift_rule", { n: ESSENTIAL.links.ask.days }))}</p>`); }
  private sendHtml(text: string, word: string, id: string): string { return `<div class="es-send">${copyFieldHtml(this.t, { name: this.t(word), value: text, long: true })}${this.c.share ? this.btn(`share:${id}`, "es_share", "secondary", "ui-share") : ""}</div>`; }
  private linksHtml(): string {
    const L = this.c.L, rows = L.links.map((x) => { const s = L.state(x); return `<li><strong>${emEsc(this.t(x.kind === "gift" ? "es_gift" : "es_ask"))}</strong><span class="note">${emEsc(this.c.service(x.service))} · ${emEsc(s === "waits" ? this.t("es_opens_on", { day: this.c.day(x.day!) }) : this.t(`es_l_${s}`))}</span>${s === "open" || s === "waits" ? `<span class="es-two">${this.btn(`show:${x.id}`, "es_see")}${this.btn(`stoplink:${x.id}`, "es_stop")}</span>` : ""}</li>`; }).join("");
    return rows ? this.card("es_links", `<ul class="rw-list es-list" role="list" data-order="fixed" data-why="time_size">${rows}</ul>`) : "";
  }

  // ---- after a purchase
  how(b: EsPurchase): string { const l = EM_HOW[esService(b.quote.ask.service).result] ?? []; return b.state === "delivered" && b.result && l.length ? `<details class="es-how"><summary>${emEsc(this.t("es_how"))}</summary><ol data-order="fixed" data-why="steps">${l.map((x) => `<li>${emEsc(this.t(x))}</li>`).join("")}</ol></details>` : ""; }
  /** The words a person sends themselves once a number was topped up, and a voucher as a present. */
  after(b: EsPurchase): string {
    if (b.state !== "delivered") return ""; const s = b.quote.ask.service, d = esService(s).detail;
    if (d === "phone") { if (!this.tell) return this.btn("tell", "es_tell"); this.f["words"] ??= this.t("es_tell_words", { service: this.c.service(s) }); return `<div class="es-more" data-form><h3>${emEsc(this.t("es_tell"))}</h3><p class="note">${emEsc(this.t("es_tell_rule"))}</p>${this.box("words", "es_note", this.t("es_note_hint"), { long: true })}${this.sendHtml(this.f["words"], "es_tell", "words")}</div>`; }
    if (s !== "voucher") return ""; const l = this.c.L.giftOf(b.id); if (l) return `<div class="es-more"><h3>${emEsc(this.t("es_gift"))}</h3>${this.sendHtml(`${EM_AT}${l.code}`, "es_link", l.id)}<p class="note">${emEsc(this.t("es_gift_rule"))}</p>${this.btn(`stoplink:${l.id}`, "es_stop")}</div>`;
    return this.gift ? `<div class="es-more" data-form><h3>${emEsc(this.t("es_gift"))}</h3><p class="note">${emEsc(this.t("es_gift_rule"))}</p>${this.box("from", "es_ask_name", "Amina", { must: true })}${this.box("note", "es_note", this.t("es_note_hint"), { long: true })}${this.box("day", "es_gift_day", new Date(this.c.today() * 86400000).toISOString().slice(0, 10), { ltr: true })}${this.wrong()}${this.btn(`dogift:${b.id}`, "es_ask_make", "primary")}</div>` : this.btn("gift", "es_gift");
  }
  /** A present, opened by whoever has its link. */
  present(name: string, note: string, b: EsPurchase, what: string): string { return `<section class="card rw-card es-present"><h2>${this.c.icon("ui-commission")}<span>${emEsc(this.t("es_gift_from", { name }))}</span></h2>${note ? `<p data-names="off">${emEsc(note)}</p>` : ""}<p><strong>${emEsc(what)}</strong></p>${copyFieldHtml(this.t, { name: this.t("es_code"), value: b.result!.text })}${this.how(b).replace("<details", "<details open")}</section>`; }

  /** A press here. Answers the step to go to, "stay", or null when it was not one of these. */
  act(a: string): EmStep | "stay" | "home" | null {
    const [k = "", v = ""] = a.split(":"), L = this.c.L; this.bad = null;
    if (k === "add" || k === "ask") { this.reset(); return k; } if (k === "links") return "links"; if (k === "remind") { this.remind = !this.remind; return "stay"; } if (k === "contact") { this.c.contact()?.(); return "stay"; }
    if (k === "doadd") { const r = L.add(this.f["name"] ?? "", this.chosen, this.f["provider"] ?? "", this.c.country(), this.detail, this.remind); if ("refused" in r) { this.bad = r.refused; return "stay"; } this.reset(); return "home"; }
    if (k === "doask") { const r = L.ask(this.f["from"] ?? "", this.chosen, this.c.country(), this.detail, this.f["note"] ?? ""); if ("refused" in r) { this.bad = r.refused; return "stay"; } this.f = {}; this.made = r.link.id; return "stay"; }
    if (k === "gift") { this.gift = !this.gift; return "stay"; } if (k === "tell") { this.tell = true; return "stay"; } if (k === "show") { this.made = v; return "ask"; }
    if (k === "dogift") { const x = (this.f["day"] ?? "").trim(), at = /^\d{4}-\d{2}-\d{2}$/.test(x) ? Date.parse(x) / 86400000 : NaN, day = x ? (Number.isInteger(at) && new Date(at * 86400000).toISOString().slice(0, 10) === x ? at : -1) : null, r = L.gift(v, this.f["from"] ?? "", this.f["note"] ?? "", day); if ("refused" in r) this.bad = r.refused; else { this.f = {}; this.gift = false; } return "stay"; }
    if (k === "stoplink") { L.stop(v); if (this.made === v) this.made = ""; return "stay"; }
    if (k === "share") { const l = L.links.find((x) => x.id === v); this.c.share?.(l ? `${EM_AT}${l.code}` : this.f["words"] ?? ""); return "stay"; }
    return null;
  }
  /** Typing here. True when the page should be drawn again. */
  input(k: string, v: string): boolean { this.f[k] = v; return k === "service" || k === "provider" || k === "words"; }
}
