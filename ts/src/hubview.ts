/** LynkHub on screen (build section 11): a business finds an app, sees what it may do and what was looked at, joins with a yes for each
 *  permission, tries it, reviews it and leaves it; a developer writes the app's page and sends it to be checked. Drawn only here, inside
 *  LynkDev's view (ts/src/devview.ts), on ts/src/hublive.ts. Addresses of others are shown as text. Words live in web/office (prefix hb_). */
import { DEVELOPERS } from "./developers.generated.js";
import { devWrites } from "./devrules.js";
import { LiveHub, hbMore, hbPersonal, hbWords } from "./hublive.js";
import { markedPictureHtml, pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import { pfFix, pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";
import type { HbDone, HbMore, HbPage, HbShown } from "./hublive.js";
import type { DpView } from "./devview.js";
import type { DevApp } from "./devlive.js";
import { copyFieldHtml } from "./copyfield.js";
import { noticeHtml } from "./errorbox.js";
import type { HcAsk } from "./hubcare.js";
import { HubCare, hcApis, hcNext, hcSeek, hcSpread } from "./hubcare.js";
import { devApi } from "./devrules.js";
import { HubCopy } from "./hubcopy.js";

const HVR = DEVELOPERS.hub;
const hvEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hvWeb = (...x: string[]): string => ["https:", "", ...x].join("/");
/** Sample apps of other developers, so there is something to find; their names and texts are samples and never translated. */
const HV_SAMPLES: { who: string; name: string; short: string; long: string; kind: string; group: string; scopes: [string, string, boolean][]; cents: number; stars: number[]; more?: Partial<HbMore> }[] = [
  { who: "studio.sample", name: "Busy Hours", short: "Shows which hours are busy.", long: "It reads the sales of the day and draws them by the hour, so the owner sees when one more person is needed.", kind: "app", group: "sell", scopes: [["pos:sales.read", "It counts the sales of each hour.", true]], cents: 0, stars: [5, 4, 4, 5, 3], more: { langs: ["en", "fr", "rw", "sw"], plans: [{ name: "Team", cents: 5000, period: "year" }], terms: hvWeb("example.com", "terms"), texts: { fr: { short: "Montre les heures chargées.", long: "Elle lit les ventes du jour et les dessine heure par heure, pour que le patron voie quand il faut une personne de plus." } } } },
  { who: "studio.sample", name: "Shelf Helper", short: "Says what to order before it runs out.", long: "It reads the stock and the sales, works out how many days are left, and prepares an order that a person sends.", kind: "agent", group: "sell", scopes: [["pos:sales.read", "It learns how fast things sell.", false], ["stock:stock.read", "It needs to know what is left.", true]], cents: 500, stars: [4, 5] },
  { who: "bridge.sample", name: "Ledger Bridge", short: "Copies invoices to another program.", long: "It reads each new invoice and sends it to the accounting program that the business already uses.", kind: "connection", group: "run_the_office", scopes: [["invoicing:invoices.read", "It copies the invoices.", true], ["crm:contacts.read", "It writes the customer's name on the copy.", false]], cents: 900, stars: [] }];

const HV_LEFT: Record<string, string> = { price: "of_price", no_need: "dl_r_no_need", does_not_work: "hb_r_does_not_work", too_much_data: "hb_r_too_much_data", other: "hb_r_other" };
const HV_SAID: Record<number, string> = { 5: "It saves me an hour a day.", 4: "Good, and easy to start.", 3: "It works, but it is slow." };      // samples, never translated

export class HbView {
  private L: LiveHub | null = null; private open = ""; private ticks = new Set<string>(); private sure = ""; private made = false; private filled = ""; private C: HubCare | null = null; private Y: HubCopy | null = null; private terms = false; private asBusiness = false; private more: HbMore = hbMore(); private sent = ""; private refused: { kind: "logo" | "app_screen"; r: PfRead; asked: boolean } | null = null;
  constructor(private v: DpView) {}
  get hub(): LiveHub { if (!this.L) { this.L = new LiveHub(this.v.X); this.L.langs = HVR.languages; } return this.L; }
  get copies(): HubCopy { return (this.Y ??= new HubCopy(this.v.X, this.hub)); }
  get care(): HubCare { return (this.C ??= new HubCare(this.v.X, this.hub)); }
  private t(k: string, x?: Record<string, string | number>): string { return this.v.t(k, x); }
  private day(at: number): string { return new Date(at * 1000).toISOString().slice(0, 10); }
  private get shop(): string { return this.v.f["shop"] || this.v.shops[0]!.id; }
  private shopName(): string { return this.v.shops.find((s) => s.id === this.shop)?.name ?? ""; }
  /** The apps of others are there from the first look; each went through the same check, by practice reviewers. */
  private samples(): void {
    if (this.made) return; this.made = true; const X = this.v.X, h = this.hub;
    for (const s of HV_SAMPLES) {
      const r = X.create(s.who, s.name, s.scopes.map((x) => x[0])); if (!r.ok) continue; const id = r.app.id, hk = X.addHook(id, s.who, "live", hvWeb("apps.example.com", id), X.eventsFor(r.app).slice(0, 1)); if (!hk.ok) continue;
      const p: HbPage = { name: s.name, short: s.short, long: s.long, notes: "The first version.", kind: s.kind, group: s.group, seen_by: "everyone", privacy: hvWeb("example.com", "privacy"), help: hvWeb("example.com", "help"), permissions: Object.fromEntries(s.scopes.map(([k, why, needed]) => [k, { why, needed }])), price: s.cents ? { cents: s.cents, period: "month" } : null, leave_hook: hk.hook.id, ...(s.more ? { more: { ...hbMore(), ...s.more } } : {}) };
      h.write(id, s.who, p); const w = h.row(id)!; w.sent = X.now(); for (let i = 0; i < 2 && w.sent !== null; i++) h.look(id, true); s.stars.forEach((n, i) => { h.joined.push({ app: id, business: `other-${i}`, at: X.now() - (30 + i * 40) * 86400, ends: null, left: null, price: p.price }); h.reviews.push({ app: id, business: `other-${i}`, stars: n, words: HV_SAID[n] ?? "", at: X.now() - i * 86400, ...(n < 4 ? { answer: "Thank you. The next version is faster." } : {}) }); });
    }
  }
  /** The developer's own sample app is already checked, and one practice shop has joined it. */
  joinSample(a: DevApp, who: string, shop: string, scopes: readonly string[]): void {
    const hk = a.hooks.find((x) => x.env === "live"); if (!hk) return; const p: HbPage = { ...this.blank(a), short: "Each day's sales in one picture.", long: "It reads the sales of the day and draws them, so the owner sees at once which hours are busy and which are quiet.", notes: "The first version.", privacy: hvWeb("example.com", "privacy"), help: hvWeb("example.com", "help"), leave_hook: hk.id };
    a.scopes.forEach((s) => { p.permissions[s] = { why: devWrites(s) ? "It makes an invoice when you ask for one." : "It draws this in the picture of the day.", needed: s === scopes[0] }; });
    this.hub.write(a.id, who, p); const r = this.hub.row(a.id)!; r.sent = this.v.X.now(); r.test = { id: "sample", answered: true }; for (let i = 0; i < 2 && r.sent !== null; i++) this.hub.look(a.id, true); this.hub.join(shop, a.id, scopes);
  }
  private blank(a: DevApp): HbPage { return { name: a.name, short: "", long: "", notes: "", kind: "app", group: "sell", seen_by: "everyone", privacy: "", help: "", permissions: {}, price: null, leave_hook: a.hooks.find((h) => h.env === "live")?.id ?? a.hooks[0]?.id ?? "" }; }
  private lang(): string { return this.v.c.lang?.() || (typeof document === "undefined" ? "en" : document.documentElement.lang || "en"); }
  private langName(l: string): string { try { return new Intl.DisplayNames([this.lang()], { type: "language" }).of(l) ?? l; } catch { return l; } }
  private words(p: HbPage): { short: string; long: string } { return hbWords(p, this.lang()); }
  private logo(p: HbPage, name: string): string { return p.more?.logo ? `<span class="hv-logo">${pictureHtml(p.more.logo, name, "1 / 1")}</span>` : ""; }

  // ---- the business
  private shopPick(): string { return `<div class="acl-form">${this.v.pick("hbShop", "shop", "of_entity_business", this.v.shops.map((s) => [s.id, s.name] as const))}</div>`; }
  private price(p: HbPage["price"]): string { return p ? this.t(p.period === "year" ? "pp_s_a_year" : "hb_month", { x: this.v.c.money(p.cents, "USD"), amount: this.v.c.money(p.cents, "USD") }) : this.t("hb_free"); }
  private stars(s: HbShown): string { return s.stars.tenths === null ? this.t("hb_few") : this.t("hb_stars", { x: (s.stars.tenths / 10).toLocaleString(this.lang(), { minimumFractionDigits: 1 }), n: s.stars.reviews }); }
  /** A button that stays pressed until it is pressed again. */
  private flip(act: string, word: string, on: boolean): string { return `<button type="button" class="secondary" data-act="of:dp:hub:${hvEsc(act)}" aria-pressed="${on}">${on ? "✓ " : ""}${hvEsc(this.t(word))}</button>`; }
  /** An app in a list: what it is, what it may do, its stars and price, and what a business can do with it. */
  private row(x: HbShown, acts = ""): string {
    const kept = (this.care.saved.get(this.shop) ?? []).includes(x.app), side = this.care.beside.includes(x.app), inside = this.hub.inside(x.app, this.shop);
    return `<li><div class="ddk-row">${this.logo(x.page, x.name)}<div><p data-out><strong data-names="off">${hvEsc(x.name)}</strong>${x.quality ? ` <strong>${hvEsc(this.t("hb_quality"))}</strong>` : ""}</p><p data-names="off">${hvEsc(this.words(x.page).short)}</p><p class="of-why" data-out>${hvEsc([this.t(`hb_kind_${x.kind}`), this.t(`hb_risk_${x.risk}`), this.stars(x)].join(" · "))}</p><p class="of-why" data-out>${hvEsc(this.price(x.page.price))}${inside ? ` · ${hvEsc(this.t("hb_since", { day: this.day(inside.at) }))}` : ""}</p></div><div class="acl-acts">${this.v.btn(`hub:show:${x.app}`, "dp_open")}${acts || `${this.flip(`keep:${x.app}`, "hb_keep", kept)}${this.flip(`beside:${x.app}`, "ln_compare", side)}`}</div></div></li>`;
  }
  private rows(l: readonly HbShown[]): string { return `<ul class="ddk-list" data-order="fixed" data-why="most_used" data-out-head="${hvEsc([this.t("dp_app"), this.t("dp_permissions"), this.t("of_price")].join("|"))}">${l.map((x) => this.row(x)).join("")}</ul>`; }
  private apiName(id: string): string { return devApi(id)?.name ?? id; }
  /** Two or three apps beside each other, line by line. */
  private besideBox(): string {
    const l = this.care.beside.map((a) => this.hub.show(a)).filter((x): x is HbShown => !!x); if (l.length < 2) return "";
    const line = (w: string, f: (x: HbShown) => string): string => `<tr><th scope="row">${hvEsc(this.t(w))}</th>${l.map((x) => `<td>${f(x)}</td>`).join("")}</tr>`;
    return this.v.box("ln_compare", `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table hv-side"><thead><tr><th></th>${l.map((x) => `<th scope="col" data-names="off">${hvEsc(x.name)}</th>`).join("")}</tr></thead><tbody>${line("of_price", (x) => hvEsc(this.price(x.page.price)))}${line("hb_reviews", (x) => hvEsc(this.stars(x)))}${line("crl_f_kind", (x) => hvEsc(this.t(`hb_kind_${x.kind}`)))}${line("dp_permissions", (x) => hvEsc(this.t(`hb_risk_${x.risk}`)))}${line("hb_works", (x) => hvEsc(hcApis(x).map((a) => this.apiName(a)).join(", ")))}${line("hb_quality", (x) => hvEsc(this.t(x.quality ? "acl_yes" : "acl_no")))}${line("hb_looked", (x) => hvEsc(this.day(x.looked)))}</tbody></table></div><div class="acl-acts">${this.v.btn("hub:besidenone", "gr_close")}</div>`);
  }
  findPage(): string {
    this.samples(); const f = this.v.f, one = this.open ? this.hub.show(this.open) : null; if (one) return `${this.v.top("hub_find", false)}${this.shopPick()}${this.appPage(one)}`;
    const base = this.hub.find(this.shop, f["hb_words"] ?? "", f["hb_group"] || "", f["hb_kind"] || ""), l = hcSeek(base, { works: f["hb_works"] ?? "", risk: f["hb_risk"] ?? "", price: f["hb_pay"] ?? "", stars: f["hb_star"] === "yes", quality: f["hb_good"] === "yes", sort: f["hb_sort"] ?? "" });
    const all = (w: string, o: [string, string][]): [string, string][] => [["", this.t(w)], ...o], apis = [...new Set(this.hub.find(this.shop).flatMap(hcApis))].sort(), kept = this.care.kept(this.shop), fits = this.care.suits(this.shop), pick = this.v.pick.bind(this.v);
    for (const x of l) this.care.count("list", x.app);
    return `${this.v.top("hub_find", false)}${this.shopPick()}<section class="of-form"><div class="acl-form">${this.v.field("hbWords", "hb_words", "hb_words", this.t("of_grid_eg", { x: "sales" }))}</div><div class="acl-form ddk-seek">${pick("hbGroup", "hb_group", "acl_f_category", all("of_filter_all", HVR.groups.map((g) => [g, this.t(`hb_g_${g}`)])))}${pick("hbKind", "hb_kind", "crl_f_kind", all("of_filter_all", HVR.kinds.map((g) => [g, this.t(`hb_kind_${g}`)])))}${pick("hbWorks", "hb_works", "hb_works", all("cc_any", apis.map((a) => [a, this.apiName(a)])))}${pick("hbRisk", "hb_risk", "dp_permissions", all("cc_any", ["low", "middle", "high"].map((r) => [r, this.t(`hb_risk_${r}`)])))}${pick("hbPay", "hb_pay", "of_price", all("cc_any", [["free", this.t("hb_free")], ["paid", this.t("of_state_paid")]]))}${pick("hbStar", "hb_star", "prp_stars", all("cc_any", [["yes", "4 / 5 +"]]))}${pick("hbGood", "hb_good", "hb_quality", all("cc_any", [["yes", this.t("acl_yes")]]))}${pick("hbSort", "hb_sort", "hb_sort", [["", this.t("hb_fit")], ["newest", this.t("crl_newest")], ["stars", this.t("prp_stars")], ["name", this.t("crl_f_name")]], true)}</div><div class="acl-acts">${this.v.btn("hub:search", "hb_search", "primary")}</div>${this.collections()}
      ${l.length ? this.rows(l) : `<p class="note">${hvEsc(this.t("hb_none"))}</p>`}<p class="note">${hvEsc(this.t("hb_order"))}</p></section>${this.besideBox()}${fits.length ? this.v.box("hb_suits", this.rows(fits)) : ""}${kept.length ? this.v.box("acl_ok_kept", this.rows(kept)) : ""}`;
  }
  private offersBox(): string {
    const l = this.hub.offers.filter((o) => o.business === this.shop && o.state === "open"); if (!l.length) return "";
    return this.v.box("hb_offers", this.v.table(["dp_app", "of_price", "of_col_action"], l.map((o) => [`<strong data-names="off">${hvEsc(this.hub.row(o.app)?.live?.name)}</strong>`, hvEsc(this.price(o.price)), `<div class="acl-acts">${this.v.btn(`hub:take:${o.id}`, "acl_yes", "primary")}${this.v.btn(`hub:refuse:${o.id}`, "acl_no")}</div>`])));
  }
  private appPage(x: HbShown): string {
    const p = x.page, inside = this.hub.inside(x.app, this.shop), was = this.hub.joined.some((j) => j.app === x.app && j.business === this.shop), text = (s: string): string => `<span data-names="off">${hvEsc(s)}</span>`;
    const asks = Object.entries(p.permissions).sort(([a], [b]) => (a < b ? -1 : 1)).map(([s, a]) => `<li data-label="${hvEsc(s)}"><label class="dp-tick"><input type="checkbox" data-act="of:dp:hub:tick:${hvEsc(s)}"${this.ticks.has(s) ? " checked" : ""}>${this.v.scope(s)}</label><p class="note">${text(a.why)} <strong>${hvEsc(this.t(a.needed ? "hb_needed" : "hb_choice"))}</strong>${hbPersonal(s) ? ` · ${hvEsc(this.t("hb_risk_middle"))}` : ""}</p></li>`).join("");
    const addr = (s: string): string => `<code dir="ltr" data-names="off" class="dp-url">${hvEsc(s)}</code>`, by = this.v.X.app(x.app)?.team.find((m) => m.role === "owner")?.person ?? "", others = this.hub.find(this.shop).filter((o) => o.app !== x.app && this.v.X.app(o.app)?.team.some((m) => m.role === "owner" && m.person === by));
    const kept = (this.care.saved.get(this.shop) ?? []).includes(x.app), mine = this.care.asks.filter((q) => q.app === x.app && q.business === this.shop);
    const m = p.more, w = this.words(p);
    return `<section class="of-form">${this.logo(p, x.name)}<h2 data-names="off">${hvEsc(x.name)}</h2><p class="hv-p">${text(w.short)}</p>${m?.shots.length ? `<div class="hv-shots" tabindex="0" role="group" aria-label="${hvEsc(this.t("hb_screens"))}">${m.shots.map((s) => pictureHtml(s.src, s.alt, "16 / 10")).join("")}</div>` : ""}<p class="hv-p">${text(w.long)}</p>${m?.langs.length ? `<p class="of-why">${hvEsc(this.t("hb_app_langs"))}: ${hvEsc(m.langs.map((l) => this.langName(l)).join(", "))}</p>` : ""}<p class="hv-p"><strong>${hvEsc(this.price(this.hub.priceFor(x.app, this.shop)))}</strong> · ${hvEsc(this.stars(x))} · ${hvEsc(this.t(`hb_risk_${x.risk}`))}</p>${x.quality ? `<p><strong>${hvEsc(this.t("hb_quality"))}</strong> ${hvEsc(this.t("hb_quality_rule"))}</p>` : ""}${p.price ? `<p class="note">${hvEsc(this.t("hb_charge"))}</p>` : ""}<p class="of-why">${hvEsc(this.t("dp_role_developer"))}: <span data-names="off">@${hvEsc(by)}</span> · ${hvEsc(this.t("hb_works"))}: ${hvEsc(hcApis(x).map((a) => this.apiName(a)).join(", "))}</p>${copyFieldHtml((k) => this.t(k), { name: this.t("gl_col_link"), value: hvWeb("app.lynkomni.com", "developers", "apps", x.app) })}<div class="acl-acts">${this.v.btn("hub:list", "dp_all")}${this.flip(`keep:${x.app}`, "hb_keep", kept)}</div></section>
      ${this.v.box("dp_permissions", `<ul class="rows dp-list" data-order="alpha">${asks}</ul>${m?.plans.length && !inside && !this.hub.offers.some((o) => o.app === x.app && o.business === this.shop && o.state === "accepted") ? `<div class="acl-form">${this.v.pick("hbPlan", "hb_plan", "hb_which_plan", [["", this.price(p.price)], ...m.plans.map((q) => [q.name, `${q.name} · ${this.price(q)}`] as [string, string])], true)}</div>` : ""}${m?.terms && !inside ? `<label class="dp-tick"><input type="checkbox" data-act="of:dp:hub:terms"${this.terms ? " checked" : ""}>${hvEsc(this.t("hb_terms_yes"))}</label><p class="hv-p">${addr(m.terms)}</p>` : ""}<div class="acl-acts">${inside ? `${this.v.btn("hub:change", "acl_save", "primary")}${this.v.btn("hub:mine", "of_page_hub_mine")}` : `${this.v.btn("hub:join", "hb_join", "primary")}${this.v.btn("hub:joinall", "hb_join_all")}${was ? "" : `<button type="button" class="secondary" data-act="of:dp:hub:try">${hvEsc(this.t("hb_try", { n: HVR.trial.days }))}</button>`}`}</div>${inside || was ? "" : `<p class="note">${hvEsc(this.t("hb_try_rule"))}</p>`}${inside ? "" : this.copyOffer(x)}`)}
      ${this.v.box("hb_looked", `<p class="hv-p">${hvEsc(this.t("hb_checked", { day: this.day(x.looked) }))}</p><ul class="rows" data-order="fixed" data-why="steps">${HVR.people.questions.map((q) => `<li>${hvEsc(this.t(`hb_q_${q}`))}</li>`).join("")}</ul>`)}
      ${this.v.box("hb_f_notes", `<ul class="rows" data-order="fixed" data-why="time_size">${x.news.map((n) => `<li><strong>${hvEsc(this.day(n.at))}</strong> ${text(n.notes)}</li>`).join("")}</ul><p class="hv-p">${hvEsc(this.t("hb_f_privacy"))}: ${addr(p.privacy)}</p><p class="hv-p">${hvEsc(this.t("hb_f_help"))}: ${addr(p.help)}</p>${m?.terms ? `<p class="hv-p">${hvEsc(this.t("hb_f_terms"))}: ${addr(m.terms)}</p>` : ""}${m?.demo ? `<p class="hv-p">${hvEsc(this.t("hb_f_demo"))}: ${addr(m.demo)}</p>` : ""}${m?.video ? `<p class="hv-p">${hvEsc(this.t("hb_f_video"))}: ${addr(m.video)}</p>` : ""}`)}
      ${this.reviewsBox(x, inside !== undefined || was)}
      ${this.v.box("hb_ask_dev", `${mine.length ? this.talk(mine, false) : ""}<p class="note">${hvEsc(this.t("hb_q_private"))}</p><div class="acl-form">${this.v.field("hbAsk", "hb_ask", "bd_ask_title", this.t("of_grid_eg", { x: "Does it work with two tills?" }))}</div><div class="acl-acts">${this.v.btn("hub:ask", "bd_ask")}</div>`)}${others.length ? this.v.box("hb_more_by", this.rows(others)) : ""}
      ${this.v.box("hb_report", `<div class="acl-form">${this.v.pick("hbWhy", "hb_why", "of_credit_reason", HVR.reports.map((r) => [r, this.t(`hb_r_${r}`)] as const))}</div><div class="acl-acts">${this.v.btn("hub:report", "of_send_open")}</div>`)}`;
  }
  private copyOffer(x: HbShown): string { return this.copies.on(this.shop, x.app) ? `<div class="acl-acts">${this.v.btn("hub:mine", "hb_copy_on")}</div>` : `<div class="acl-acts">${this.v.btn("hub:copy", "hb_copy_try")}</div><p class="note">${hvEsc(this.t("hb_copy_rule", { n: HVR.copy.days }))}</p>`; }
  /** Each app on a practice copy: how long still, what it asked for, and every record it made or changed. */
  private copyBox(): string {
    const l = this.copies.of(this.shop); if (!l.length) return "";
    return this.v.box("hb_copy_on", l.map((c) => { const did = this.copies.did(c); return `<section class="of-form"><h3 data-names="off">${hvEsc(this.hub.row(c.app)?.live?.name)}</h3><p class="of-why">${hvEsc(this.t("hb_trial_ends", { day: this.day(c.ends) }))}</p><ul class="rows" data-order="alpha">${this.copies.asked(c).map((a) => `<li data-label="${hvEsc(a.scope)}">${this.v.scope(a.scope)} <strong>${hvEsc(a.times)} ×</strong></li>`).join("")}</ul>${did.length ? this.v.table(["sc_f_day", "khp_record", "cm_details"], did.map((d) => [hvEsc(this.day(d.at)), `<strong>${hvEsc(this.t(d.did === "made" ? "gl_col_made" : "fw_log_edited"))}</strong> <code data-names="off" dir="ltr">${hvEsc(d.kind)}</code>`, `<span data-names="off" dir="ltr">${d.fields.map(hvEsc).join("<br>")}</span>`])) : ""}<div class="acl-acts">${this.v.btn(`hub:show:${c.app}`, "hb_join", "primary")}${this.v.btn(`hub:copyend:${c.app}`, "ag_stop")}</div></section>`; }).join(""));
  }
  /** Stars by number, a choice of them, each review with how long the app was in use, who it helped and the developer's answer. */
  private reviewsBox(x: HbShown, was: boolean): string {
    const all = this.hub.reviews.filter((r) => r.app === x.app), only = Number(this.v.f["hb_only"] || 0), own = all.find((r) => r.business === this.shop), text = (s: string): string => `<span data-names="off">${hvEsc(s)}</span>`;
    const l = this.care.of(x.app, only).map((r) => { const d = this.care.usedDays(r), n = this.care.helps(r).length; return `<li><p><strong>${hvEsc(r.stars)} / 5</strong> ${text(r.words)}</p><p class="of-why">${hvEsc([this.day(r.at), d === null ? "" : this.t("hb_used_for", { n: d }), n ? `${this.t("hb_helps")}: ${n}` : ""].filter(Boolean).join(" · "))}</p>${r.answer ? `<p class="ddk-unused"><strong>${hvEsc(this.t("dp_role_developer"))}</strong> ${text(r.answer)}</p>` : ""}<div class="acl-acts">${r.business === this.shop ? this.v.btn("hub:unreview", "gl_delete_record") : `${this.flip(`help:${r.business}`, "hb_helps", this.care.helps(r).includes(this.shop))}${this.v.btn("hub:badreview", "mkd_report")}`}</div></li>`; }).join("");
    return this.v.box("hb_reviews", `${all.length ? `<p class="hv-p">${hvEsc(hcSpread(all).map((s) => `${s.stars}/5: ${s.n}`).join(" · "))}</p><div class="acl-form">${this.v.pick("hbOnly", "hb_only", "prp_stars", [["", this.t("of_filter_all")], ...["5", "4", "3", "2", "1"].map((n) => [n, `${n} / 5`] as [string, string])])}</div><ul class="ddk-list" data-order="fixed" data-why="most_used">${l}</ul>` : `<p class="note">${hvEsc(this.t("hb_few"))}</p>`}${was ? `<div class="acl-form">${this.v.pick("hbStarsIn", "hb_give", "hb_review", ["5", "4", "3", "2", "1"].map((n) => [n, `${n} / 5`] as const), true)}${this.v.field("hbSay", "hb_say", "hb_your_words", this.t("of_grid_eg", { x: "It saves me an hour a day." }))}</div><div class="acl-acts">${this.v.btn("hub:review", own ? "acl_save" : "of_send_open")}</div>` : `<p class="note">${hvEsc(this.t("hb_w_early"))}</p>`}`);
  }
  /** Questions with their answers; the developer answers where one is still open. */
  private talk(l: readonly HcAsk[], dev: boolean): string {
    return `<ul class="ddk-list" data-order="fixed" data-why="time_size">${l.map((q) => `<li${q.answered === null ? ' class="plain"' : ""}><p>${dev ? `<strong data-names="off">${hvEsc(this.v.shops.find((s) => s.id === q.business)?.name ?? q.business)}</strong> ` : ""}<span data-names="off">${hvEsc(q.text)}</span></p>${q.answered !== null ? `<p class="ddk-unused"><strong>${hvEsc(this.t("dp_answer"))}</strong> <span data-names="off">${hvEsc(q.answer)}</span></p>` : dev ? `<div class="acl-form">${this.v.field(`hbA${q.id}`, `ha_${q.id}`, "dp_answer", this.t("of_grid_eg", { x: "Yes, as many as you have." }))}</div><div class="acl-acts">${this.v.btn(`hub:qanswer:${q.id}`, "of_send_open")}</div>` : `<p class="of-why">${hvEsc(this.t("bu_run_sent"))}</p>`}</li>`).join("")}</ul>`;
  }
  minePage(): string {
    this.samples(); const h = this.hub, l = h.joined.filter((j) => j.business === this.shop && j.left === null), name = (id: string): string => hvEsc(h.row(id)?.live?.name ?? "");
    const rows = l.map((j) => [`<strong data-names="off">${name(j.app)}</strong>`, hvEsc(j.ends === null ? this.t("hb_since", { day: this.day(j.at) }) : this.t("hb_trial_ends", { day: this.day(j.ends) })), `${hvEsc(this.price(j.price))}${j.price ? `<br><span class="of-why">${hvEsc(this.t("iv_col_next"))}: ${hvEsc(this.day(hcNext(j.at, j.price.period, this.v.X.now())))}</span>` : ""}`, `<div class="acl-acts">${this.v.btn(`hub:show:${j.app}`, "cm_details")}${this.v.btn(`hub:leave:${j.app}`, "hb_leave")}</div>`]);
    const sure = this.sure ? `<section class="of-form" role="group"><p class="hv-p">${hvEsc(this.t("hb_leave_sure", { name: h.row(this.sure)?.live?.name ?? "" }))}</p><div class="acl-form">${this.v.pick("hbLeft", "hb_left_why", "hb_why_leave", [["", "–"], ...HVR.care.left_because.map((r) => [r, this.t(HV_LEFT[r]!)] as const)])}</div><div class="acl-acts">${this.v.btn(`hub:gone:${this.sure}`, "hb_leave", "primary")}${this.v.btn("hub:stay", "dp_cancel")}</div></section>` : "";
    const left = h.gone.filter((g) => g.business === this.shop).map((g) => [`<strong data-names="off">${name(g.app)}</strong>`, hvEsc(g.done !== null ? this.t("hb_lf_deleted", { day: this.day(g.done) }) : g.late ? this.t("hb_lf_late") : this.t("hb_lf_waiting", { day: this.day(h.deleteBy(g)) })), g.done === null ? this.v.btn(`hub:answers:${g.id}`, "dp_answer") : ""]);
    return `${this.v.top("hub_mine", false)}${this.shopPick()}${this.offersBox()}${sure}${rows.length ? this.v.box("of_page_hub_mine", this.v.table(["dp_app", "of_col_state", "of_price", "of_col_action"], rows)) : `<div class="of-empty"><p class="hv-p">${hvEsc(this.t("hb_no_apps"))}</p><div class="acl-acts">${this.v.btn("hub:list", "of_page_hub_find", "primary")}</div></div>`}${this.copyBox()}${left.length ? this.v.box("hb_left", this.v.table(["dp_app", "of_col_state", "of_col_action"], left)) : ""}`;
  }

  // ---- the developer
  private fill(a: DevApp): void {
    if (this.filled === a.id) return; this.filled = a.id; const r = this.hub.row(a.id), p = r?.draft ?? r?.live ?? this.blank(a), f = this.v.f;
    for (const k of ["name", "short", "long", "notes", "kind", "group", "seen_by", "privacy", "help", "leave_hook"] as const) f[`hs_${k}`] = p[k]; f["hs_price"] = p.price ? (p.price.cents / 100).toFixed(2).replace(/\.00$/, "") : "";
    this.more = p.more ? JSON.parse(JSON.stringify(p.more)) as HbMore : hbMore(); f["hs_terms"] = this.more.terms; f["hs_video"] = this.more.video; this.sent = ""; f["hs_demo"] = this.more.demo ?? ""; this.refused = null;
    for (const s of a.scopes) { f[`hs_why_${s}`] = p.permissions[s]?.why ?? ""; f[`hs_need_${s}`] = p.permissions[s]?.needed === false ? "no" : "yes"; }
  }
  private typed(a: DevApp): HbPage {
    const f = this.v.f, g = (k: string): string => (f[`hs_${k}`] ?? "").trim(), m = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(g("price"));
    return { name: g("name"), short: g("short"), long: g("long"), notes: g("notes"), kind: g("kind"), group: g("group"), seen_by: g("seen_by"), privacy: g("privacy"), help: g("help"), leave_hook: g("leave_hook"), more: { ...(JSON.parse(JSON.stringify(this.more)) as HbMore), terms: g("terms"), video: g("video"), demo: g("demo") }, price: g("price") ? { cents: m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : 0, period: "month" } : null,
      permissions: Object.fromEntries(a.scopes.map((s) => [s, { why: (f[`hs_why_${s}`] ?? "").trim(), needed: f[`hs_need_${s}`] !== "no" }])) };
  }
  /** A problem in the reader's words. */
  private problem(at: string, why: string): string {
    const k = at as "name", len = why.startsWith("length:") ? (why === "length:plan" ? HVR.more.plan_name : why === "length:alt" ? HVR.more.alt : HVR.listing[why.slice(7) as "short"]) : HVR.listing[k] as readonly number[] | undefined, [w = "", more = ""] = why.split(":");
    return w === "too_many" ? this.t("dp_why_many") : w === "length" && len ? this.t("hb_p_length", { a: len[0]!, b: len[1]! }) : w === "never_say" ? this.t("hb_p_never_say", { word: more }) : w === "address" ? this.t("dp_why_url_bad") : w === "why" ? this.t("hb_p_length", { a: HVR.listing.why[0], b: HVR.listing.why[1] }) : w === "price" ? this.t("dp_why_cents") : w === "choose" || w === "not_asked" ? this.t("of_issue_required_empty") : w === "none_needed" ? this.t("dp_why_last_scope") : w === "not_answered" ? this.t("hb_test_leave") : this.t(`hb_p_${w}`, { n: HVR.automatic.good_calls });
  }
  private where(at: string): string {
    if (at.startsWith("permissions.")) return `<code dir="ltr" data-names="off">${hvEsc(at.slice(12))}</code>`;
    if (at.startsWith("texts.")) return hvEsc(`${this.t("hb_own_lang")}: ${this.langName(at.slice(6))}`);
    const w: Record<string, string> = { name: "crl_f_name", kind: "crl_f_kind", group: "acl_f_category", privacy: "hb_f_privacy", help: "hb_f_help", permissions: "dp_permissions", price: "of_price", leave_hook: "hb_f_leave", leave: "hb_f_leave", langs: "hb_app_langs", plans: "cm_plans", shots: "hb_screens", terms: "hb_f_terms", video: "hb_f_video", demo: "hb_f_demo", practice: "dp_env_test", seen_by: "hb_f_seen" }; return hvEsc(this.t(w[at] ?? `hb_f_${at}`));
  }
  showPage(a: DevApp): string {
    this.samples(); this.fill(a); if (this.asBusiness) { const r = this.hub.row(a.id), was = r?.live ?? null; if (r) { r.live = this.typed(a); this.open = a.id; const x = this.hub.show(a.id)!; r.live = was; return `${this.v.top("hub_show")}<div class="acl-acts">${this.v.btn("hub:mineagain", "gr_close", "primary")}</div><div class="hv-look" inert>${this.appPage(x)}</div>`; } this.asBusiness = false; }
    const h = this.hub, r = h.row(a.id), v = this.v, st = r ? `hb_st_${r.state}` : "", n = h.figures(a.id), web = ' dir="ltr" inputmode="url"', bad = r?.draft ? h.problems(a.id) : [];
    const word: Record<string, string> = { hb_st_draft: "of_state_draft", hb_st_checking: "hb_st_sent", hb_st_removed: "acl_col_eliminated" }, state = r ? `<p><strong>${hvEsc(this.t(word[st] ?? st))}</strong>${r.live ? ` · ${hvEsc(this.t("hb_checked", { day: this.day(r.looked) }))}` : ""}</p>${r.live ? `<p class="hv-p">${hvEsc(this.t("hb_figures", { a: n.inside, b: n.trying, c: n.left }))}</p>` : ""}${r.note ? noticeHtml(this.t.bind(this), { level: "warning", text: r.note, how: this.t("dp_fix") }) : ""}` : "";
    const mend = r?.draft && r.sent === null && bad.length ? v.box("hb_mend", v.table(["of_col_what", "of_col_problem"], bad.map(([at, why]) => [this.where(at), hvEsc(this.problem(at, why))]))) : "";
    const play = r?.sent != null ? v.box("dp_play", `<div class="acl-acts">${v.btn("hub:lookyes", "fw_approve", "primary")}${v.btn("hub:lookno", "fw_send_back")}</div>`) : "";
    const hooks = a.hooks.map((x) => [x.id, x.url] as const), asks = a.scopes.map((s) => `<fieldset class="dp-ticks"><legend>${v.scope(s)}</legend><div class="acl-form">${v.field(`hbY_${s.replace(/\W/g, "_")}`, `hs_why_${s}`, "hb_f_why", this.t("of_grid_eg", { x: "It counts the sales of each hour." }))}${v.pick(`hbN_${s.replace(/\W/g, "_")}`, `hs_need_${s}`, "of_col_what", [["yes", this.t("hb_needed")], ["no", this.t("hb_choice")]])}</div></fieldset>`).join("");
    return `${v.top("hub_show")}${state ? `<section class="of-form">${state}</section>` : ""}${play}${mend}${v.box("of_page_hub_show", `<div class="acl-form">${v.field("hbName", "hs_name", "crl_f_name", this.t("of_grid_eg", { x: "Till Reports" }))}${v.pick("hbKindIn", "hs_kind", "crl_f_kind", HVR.kinds.map((k) => [k, this.t(`hb_kind_${k}`)] as const))}${v.pick("hbGroupIn", "hs_group", "acl_f_category", HVR.groups.map((k) => [k, this.t(`hb_g_${k}`)] as const))}${v.pick("hbSeen", "hs_seen_by", "hb_f_seen", [["everyone", this.t("sd_aud_public")], ["invited", this.t("hb_invited")]])}</div>
      <div class="acl-form">${v.field("hbShort", "hs_short", "hb_f_short", this.t("of_grid_eg", { x: "Shows which hours are busy." }))}</div><div class="acl-form">${v.area("hbLong", "hs_long", "hb_f_long", this.t("of_grid_eg", { x: "It reads the sales of the day and draws them by the hour." })).replace('dir="ltr"', 'dir="auto"')}</div><div class="acl-form">${v.field("hbNotes", "hs_notes", "hb_f_notes", this.t("of_grid_eg", { x: "Faster on small phones." }))}</div>
      <div class="acl-form">${v.field("hbPriv", "hs_privacy", "hb_f_privacy", hvWeb("example.com", "privacy"), web)}${v.field("hbHelp", "hs_help", "hb_f_help", hvWeb("example.com", "help"), web)}${v.field("hbPrice", "hs_price", "hb_f_price", this.t("of_grid_eg", { x: "5" }), ' inputmode="decimal"')}${hooks.length ? v.pick("hbHook", "hs_leave_hook", "hb_f_leave", hooks) : ""}</div>${hooks.length ? "" : `<p class="note">${hvEsc(this.t("dp_add_hook"))}</p>`}<div class="acl-form">${v.field("hbTerms", "hs_terms", "hb_f_terms", hvWeb("example.com", "terms"), web)}${v.field("hbVideo", "hs_video", "hb_f_video", hvWeb("example.com", "film"), web)}${v.field("hbDemo", "hs_demo", "hb_f_demo", hvWeb("example.com", "demo"), web)}</div>${this.besides()}${asks}
      <div class="acl-acts">${v.btn("hub:save", "acl_save", bad.length || !r?.draft ? "primary" : "secondary")}${v.btn("hub:test", "hb_test_leave")}${v.btn("hub:preview", "cw_preview")}${v.btn("hub:send", "hb_send", r?.draft && !bad.length && r.sent === null ? "primary" : "secondary")}</div><p class="note">${hvEsc(this.t("hb_identity"))}</p>`)}${r?.live ? v.box("hb_offer", `<div class="acl-form">${v.pick("hbOffTo", "hs_offer_to", "of_entity_business", v.shops.map((s) => [s.id, s.name] as const))}${v.field("hbOffP", "hs_offer", "hb_f_price", this.t("of_grid_eg", { x: "5" }), ' inputmode="decimal"')}</div><div class="acl-acts">${v.btn("hub:offer", "of_send_open")}</div>`) : ""}${r?.live ? this.after(a) : ""}`;
  }
  /** The app's pictures, languages, words in other languages and further plans: each added and taken away where it stands. */
  private besides(): string {
    const v = this.v, m = this.more, M = HVR.more, t = this.t.bind(this), langs = HVR.languages.map((l) => [l, this.langName(l)] as [string, string]).sort((a, b) => a[1].localeCompare(b[1], this.lang())), pic = (kind: "logo" | "app_screen", word: string): string => `<label class="of-field" for="hbPic_${kind}"><span>${hvEsc(this.t(word))}</span><input id="hbPic_${kind}" type="file" data-file="of:hb:${kind}" accept="image/png,image/jpeg,image/webp" aria-describedby="hbPic_${kind}-msg"></label>`;
    const why = (kind: string): string => (this.refused?.kind !== kind ? "" : this.refused.asked ? noticeHtml(t, { level: "info", text: this.t("bd_asked") }) : `${markedPictureHtml(t, this.refused.r.src, this.refused.r.problems)}${pictureProblemsHtml(t, this.refused.r.problems, "of:dp:hub:pic", `hbPic_${kind}`)}`);
    const chips = (l: [string, string][], act: string): string => (l.length ? `<ul class="ddk-list" data-order="fixed" data-why="time_size">${l.map(([k, w]) => `<li><div class="ddk-row"><p>${w}</p>${v.btn(`hub:${act}:${k}`, "of_grid_remove_short")}</div></li>`).join("")}</ul>` : "");
    const picked = v.f["hs_text_lang"] ?? "";
    return `<h3>${hvEsc(this.t("hb_screens"))}</h3>${this.sent ? uploadHtml(this.sent, 100, "sent", t) : ""}${m.logo ? `<div class="ddk-row"><span class="hv-logo">${pictureHtml(m.logo, v.f["hs_name"] ?? "", "1 / 1")}</span>${v.btn("hub:logooff", "pp_under_off")}</div>` : ""}${why("logo")}<div class="acl-form">${pic("logo", "hb_logo")}</div>${pictureRulesHtml(t, "logo")}
      ${chips(m.shots.map((s, i) => [String(i), `${pictureHtml(s.src, s.alt, "16 / 10")}<span data-names="off">${hvEsc(s.alt)}</span>`]), "shotoff")}${why("app_screen")}${m.shots.length < M.pictures ? `<div class="acl-form">${v.field("hbAlt", "hs_alt", "hb_pic_says", this.t("of_grid_eg", { x: "Sales by the hour" }))}${pic("app_screen", "bd_add")}</div>${pictureRulesHtml(t, "app_screen")}` : ""}
      <h3>${hvEsc(this.t("hb_app_langs"))}</h3>${chips(m.langs.map((l) => [l, hvEsc(this.langName(l))]), "langoff")}<div class="acl-form">${v.pick("hbLang", "hs_lang", "crl_f_lang", langs.filter(([l]) => !m.langs.includes(l)), true)}</div><div class="acl-acts">${v.btn("hub:langadd", "ex_add_line")}</div>
      <h3>${hvEsc(this.t("hb_own_lang"))}</h3>${chips(Object.keys(m.texts).sort().map((l) => [l, `<strong>${hvEsc(this.langName(l))}</strong> <span data-names="off" lang="${hvEsc(l)}" dir="auto">${hvEsc(m.texts[l]!.short)}</span>`]), "textoff")}<div class="acl-form">${v.pick("hbTextLang", "hs_text_lang", "crl_f_lang", langs, true)}${v.field("hbTShort", "hs_t_short", "hb_f_short", this.t("of_grid_eg", { x: "Montre les heures chargées." }), ` dir="auto" lang="${hvEsc(picked)}"`)}</div><div class="acl-form">${v.area("hbTLong", "hs_t_long", "hb_f_long", this.t("of_grid_eg", { x: "Elle lit les ventes du jour." })).replace('dir="ltr"', 'dir="auto"')}</div><div class="acl-acts">${v.btn("hub:textadd", "ex_add_line")}</div>
      <h3>${hvEsc(this.t("cm_plans"))}</h3>${chips(m.plans.map((p, i) => [String(i), `<strong data-names="off">${hvEsc(p.name)}</strong> ${hvEsc(this.price(p))}`]), "planoff")}${m.plans.length < M.plans ? `<div class="acl-form">${v.field("hbPlanN", "hs_plan_name", "crl_f_name", this.t("of_grid_eg", { x: "Team" }))}${v.field("hbPlanP", "hs_plan_price", "of_price", this.t("of_grid_eg", { x: "50" }), ' inputmode="decimal"')}${v.pick("hbPlanT", "hs_plan_period", "gl_col_period", [["month", this.t("gl_col_month")], ["year", this.t("of_col_year")]], true)}</div><div class="acl-acts">${v.btn("hub:planadd", "ex_add_line")}</div>` : ""}`;
  }
  /** A picture chosen on the device: checked here first; the cloud checks it again before anyone sees it. */
  file(act: string, f: Blob, name: string, done: () => void): void { const kind = act.endsWith("logo") ? "logo" as const : "app_screen" as const; pfRead(kind, f, name, [], (r) => { this.took(kind, r); done(); }); }
  private took(kind: "logo" | "app_screen", r: PfRead): void {
    if (r.problems.length) { this.refused = { kind, r, asked: false }; return; } this.refused = null; this.sent = r.name; if (kind === "logo") { this.more.logo = r.src; return; }
    const alt = (this.v.f["hs_alt"] ?? "").trim(), n = [...alt].length; if (n < HVR.more.alt[0] || n > HVR.more.alt[1]) { this.v.note = { ok: false, text: this.t("gw_why_page_alt") }; return; } this.more.shots.push({ src: r.src, alt }); this.v.f["hs_alt"] = "";
  }
  /** Seen and opened, day by day: the whole bar was seen in a list, the darker part was opened. */
  private bars(app: string, over: number): string {
    const l = this.care.days(app, over), top = Math.max(1, ...l.map((x) => Math.max(x.list, x.open))), said = this.t("hb_saw", { a: l.reduce((n, x) => n + x.list, 0), b: l.reduce((n, x) => n + x.open, 0) });
    return `<div class="ddk-bars" role="img" aria-label="${hvEsc(said)}">${l.map((x) => { const o = Math.min(x.open, x.list); return `<span title="${hvEsc(`${x.from} · ${this.t("hb_saw", { a: x.list, b: x.open })}`)}"><i class="soft" style="block-size:${Math.round(((x.list - o) * 100) / top)}%"></i><i style="block-size:${Math.round((Math.max(o, x.open) * 100) / top)}%"></i></span>`; }).join("")}</div><p class="ddk-ends"><span>${hvEsc(l[0]!.from)}</span><span>${hvEsc(this.day(this.v.X.now()))}</span></p>`;
  }
  /** Ready collections: each only sets the choices above, so a person sees why an app is in it. */
  private collections(): string {
    const f = this.v.f, on = (k: string): boolean => (k === "newest" ? f["hb_sort"] === "newest" : k === "good" ? f["hb_good"] === "yes" : k === "free" ? f["hb_pay"] === "free" : f["hb_risk"] === "low");
    return `<div class="acl-acts">${([["good", "hb_quality"], ["free", "hb_free"], ["newest", "crl_newest"], ["safe", "hb_risk_low"]] as const).map(([k, w]) => this.flip(`set:${k}`, w, on(k))).join("")}</div>`;
  }
  /** Once the page is there: how it does, who is inside, invitations, questions, reviews, and resting the app. */
  private after(a: DevApp): string {
    const v = this.v, h = this.hub, r = h.row(a.id)!, over = Number(v.f["hs_over"] || HVR.care.figures_days), g = this.care.figures(a.id, over), n = h.figures(a.id), name = (b: string): string => `<strong data-names="off">${hvEsc(v.shops.find((s) => s.id === b)?.name ?? b)}</strong>`, inside = h.joined.filter((j) => j.app === a.id && j.left === null), qs = this.care.asks.filter((q) => q.app === a.id), rev = h.reviews.filter((x) => x.app === a.id);
    const list = (l: [string, number][]): string => `<ul class="rows" data-order="fixed" data-why="most_used">${l.map(([w, k]) => `<li><span data-names="off">${hvEsc(w)}</span>: ${hvEsc(k)}</li>`).join("")}</ul>`;
    const sum = (c: number, p: string): string => (c ? `<p class="hv-p">${hvEsc(this.price({ cents: c, period: p }))}</p>` : "");
    return `${v.box("of_page_stat_overview", `<div class="acl-form">${v.pick("hbOver", "hs_over", "gl_col_period", HVR.care.periods.map((d) => [String(d), this.t("so_days", { n: d })] as const), true)}</div>${this.bars(a.id, over)}<p class="hv-p">${hvEsc(this.t("hb_saw", { a: g.list, b: g.open }))} ${hvEsc(this.t("hb_figures", { a: n.inside, b: n.trying, c: n.left }))}</p>${sum(g.month, "month")}${sum(g.year, "year")}${g.month + g.year ? `<p class="note">${hvEsc(this.t("hb_charge"))}</p>` : ""}<h3>${hvEsc(this.t("hb_searched"))}</h3>${g.words.length ? list(g.words.map((x) => [x.word, x.n])) : `<p class="note">${hvEsc(this.t("hb_from", { n: HVR.care.words_from }))}</p>`}${g.reasons.length ? `<h3>${hvEsc(this.t("hb_why_leave"))}</h3>${list(g.reasons.map((x) => [this.t(HV_LEFT[x.reason]!), x.n]))}` : ""}`)}
      ${inside.length ? v.box("hb_apps_in", v.table(["of_entity_business", "of_col_state", "of_price"], inside.map((j) => [name(j.business), hvEsc(j.ends === null ? this.t("hb_since", { day: this.day(j.at) }) : this.t("hb_trial_ends", { day: this.day(j.ends) })), hvEsc(this.price(j.price))]))) : ""}
      ${v.box("pa_state_invited", `${r.invited.length ? v.table(["of_entity_business", "of_col_action"], r.invited.map((b) => [name(b), v.btn(`hub:uninvite:${b}`, "of_grid_remove_short")])) : ""}<div class="acl-form">${v.pick("hbInv", "hs_invite", "of_entity_business", v.shops.map((s) => [s.id, s.name] as const), true)}</div><div class="acl-acts">${v.btn("hub:invite", "pa_invite")}</div>`)}
      ${qs.length ? v.box("pl_col_questions", this.talk(qs, true)) : ""}${rev.length ? v.box("hb_reviews", `<ul class="ddk-list" data-order="fixed" data-why="time_size">${rev.map((x) => `<li><p><strong>${hvEsc(x.stars)} / 5</strong> <span data-names="off">${hvEsc(x.words)}</span></p>${x.answer ? `<p class="ddk-unused"><strong>${hvEsc(this.t("dp_answer"))}</strong> <span data-names="off">${hvEsc(x.answer)}</span></p>` : `<div class="acl-form">${v.field(`hbR${x.business.replace(/\W/g, "_")}`, `hr_${x.business}`, "dp_answer", this.t("of_grid_eg", { x: "Thank you." }))}</div><div class="acl-acts">${v.btn(`hub:ranswer:${x.business}`, "of_send_open")}</div>`}</li>`).join("")}</ul>`) : ""}
      ${r.state === "removed" ? v.box("hb_was_closed", r.appeal ? `<p>${hvEsc(this.t("bu_run_sent"))}</p>` : `<div class="acl-form">${v.field("hbAppeal", "hs_appeal", "hb_second_look", this.t("of_grid_eg", { x: "We repaired it on Monday." }))}</div><div class="acl-acts">${v.btn("hub:appeal", "of_send_open", "primary")}</div>`) : `<div class="acl-acts">${r.state === "listed" ? v.btn("hub:rest", "fw_pause") : r.rest ? v.btn("hub:unrest", "fw_resume", "primary") : ""}</div>${v.box("dp_play", `<div class="acl-acts">${v.btn("hub:playclose", "hb_was_closed")}</div>`)}`}`;
  }

  private cents(text: string): number { const m = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text.trim()); return m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : 0; }

  // ---- what a person does
  private said(r: HbDone<object>, ok: string, x?: Record<string, string | number>): boolean { this.v.note = r.ok ? { ok: true, text: this.t(ok, x) } : { ok: false, text: this.t(r.why === "mend" ? "hb_mend" : r.why === "closed" ? "hb_st_paused" : r.why === "gone" ? "dp_why_gone" : r.why === "owner" ? "dp_why_rights" : r.why === "nothing" ? "of_issue_required_empty" : r.why === "trial_reads" ? "hb_try_rule" : `hb_w_${r.why}`) }; return r.ok; }
  act(k: string, x: string, who: string): string | null {
    const h = this.hub, app = this.v.app, open = this.open, name = h.row(open)?.live?.name ?? "";
    switch (k) {
      case "show": { this.open = x; this.terms = false; this.care.count("open", x); this.v.f["hb_only"] = this.v.f["hb_plan"] = ""; const p = h.row(x)?.live, j = h.inside(x, this.shop); this.ticks = new Set(j ? [...this.v.X.gives(this.shop, x)] : Object.entries(p?.permissions ?? {}).filter(([, a]) => a.needed).map(([s]) => s)); return "hub_find"; }
      case "list": this.open = ""; return "hub_find";
      case "mine": this.open = ""; return "hub_mine";
      case "search": this.care.searched(this.v.f["hb_words"] ?? "", h.find(this.shop, this.v.f["hb_words"] ?? "")); break;
      case "pic": if (this.refused) { const k = this.refused.kind; if (x === "ask") this.refused.asked = true; else pfFix(k, x, this.refused.r, [], (r) => { this.took(k, r); this.v.c.redraw?.(); }); } break;
      case "logooff": this.more.logo = ""; break;
      case "shotoff": this.more.shots.splice(Number(x), 1); break;
      case "langadd": { const l = this.v.f["hs_lang"] ?? ""; if (l && !this.more.langs.includes(l)) this.more.langs.push(l); this.v.f["hs_lang"] = ""; break; }
      case "langoff": this.more.langs = this.more.langs.filter((l) => l !== x); break;
      case "textadd": { const f = this.v.f, l = f["hs_text_lang"] ?? "", a = (f["hs_t_short"] ?? "").trim(), b = (f["hs_t_long"] ?? "").trim(); if (!l || !a || !b) { this.v.note = { ok: false, text: this.t("of_issue_required_empty") }; break; } this.more.texts[l] = { short: a, long: b }; f["hs_t_short"] = f["hs_t_long"] = ""; break; }
      case "textoff": delete this.more.texts[x]; break;
      case "planadd": { const f = this.v.f, name = (f["hs_plan_name"] ?? "").trim(), cents = this.cents(f["hs_plan_price"] ?? ""); if (!name) { this.v.note = { ok: false, text: this.t("of_issue_required_empty") }; break; } if (!cents) { this.v.note = { ok: false, text: this.t("dp_why_cents") }; break; } this.more.plans.push({ name, cents, period: f["hs_plan_period"] || "month" }); f["hs_plan_name"] = f["hs_plan_price"] = ""; break; }
      case "planoff": this.more.plans.splice(Number(x), 1); break;
      case "set": { const f = this.v.f, put = (n: string, w: string): void => { f[n] = f[n] === w ? "" : w; }; if (x === "newest") put("hb_sort", "newest"); else if (x === "good") put("hb_good", "yes"); else if (x === "free") put("hb_pay", "free"); else put("hb_risk", "low"); break; }
      case "keep": this.care.keep(this.shop, x); break;
      case "beside": this.care.put(x); break;
      case "besidenone": this.care.beside = []; break;
      case "change": this.said(this.care.change(this.shop, open, [...this.ticks]), "dp_saved"); break;
      case "ask": if (this.said(this.care.ask(this.shop, open, this.v.f["hb_ask"] ?? ""), "bu_run_sent")) this.v.f["hb_ask"] = ""; else if (this.v.note!.text === this.t("hb_mend")) this.v.note = { ok: false, text: this.t("hb_p_length", { a: HVR.care.questions.words[0], b: HVR.care.questions.words[1] }) }; break;
      case "help": this.said(this.care.help(this.shop, open, x), "dp_saved"); break;
      case "badreview": this.said(h.report(this.shop, open, "misleads", "review"), "hb_reported"); break;
      case "unreview": this.said(this.care.takeAway(this.shop, open), "gl_ok_deleted"); break;
      case "preview": if (app) { h.write(app.id, who, this.typed(app)); this.asBusiness = true; } break;
      case "mineagain": this.asBusiness = false; this.open = ""; break;
      case "invite": if (app) this.said(this.care.invite(app.id, who, this.v.f["hs_invite"] || this.v.shops[0]!.id, true), "pa_did_invite"); break;
      case "uninvite": if (app) this.said(this.care.invite(app.id, who, x, false), "gl_ok_removed"); break;
      case "qanswer": this.answered(this.care.answer(x, who, this.v.f[`ha_${x}`] ?? "")); break;
      case "ranswer": if (app) this.answered(this.care.answerReview(app.id, who, x, this.v.f[`hr_${x}`] ?? "")); break;
      case "rest": case "unrest": if (app) this.said(this.care.rest(app.id, who, k === "rest"), "dp_saved"); break;
      case "playclose": if (app) h.remove(app.id); break;
      case "appeal": if (app) this.said(this.care.appeal(app.id, who, this.v.f["hs_appeal"] ?? ""), "bu_run_sent"); break;
      case "tick": if (this.ticks.has(x)) this.ticks.delete(x); else this.ticks.add(x); break;
      case "join": this.said(h.join(this.shop, open, [...this.ticks], false, this.v.f["hb_plan"] ?? "", this.agreed(open)), "hb_joined", { name }); if (h.inside(open, this.shop)) this.copies.end(this.shop, open); break;
      case "terms": this.terms = !this.terms; break;
      case "copy": { const r = this.copies.start(this.shop, open, [...this.ticks]); if (this.said(r, "hb_copy_ready", { name }) && r.ok) { this.copies.work(r.copy); this.open = ""; return "hub_mine"; } break; }
      case "copyend": this.copies.end(this.shop, x); this.v.note = { ok: true, text: this.t("gl_ok_removed") }; break;
      case "joinall": this.said(h.joinAll(this.v.shops.map((s) => s.id), open, [...this.ticks], this.agreed(open)), "hb_joined", { name }); break;
      case "take": case "refuse": this.said(h.answer(x, k === "take"), "dp_saved"); break;
      case "offer": if (app) { const m = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec((this.v.f["hs_offer"] ?? "").trim()), r = h.offer(app.id, who, this.v.f["hs_offer_to"] ?? "", { cents: m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : 0, period: "month" }); if (this.said(r, "hb_offer_sent")) this.v.f["hs_offer"] = ""; else this.v.note = { ok: false, text: this.t("dp_why_cents") }; } break;
      case "try": { const r = h.join(this.shop, open, [...this.ticks], true, "", this.agreed(open)); this.said(r, "hb_trial_ends", { day: r.ok && r.ends ? this.day(r.ends) : "" }); break; }
      case "review": if (this.said(h.review(this.shop, open, Number(this.v.f["hb_give"] ?? 5), this.v.f["hb_say"] ?? ""), "dp_saved")) this.v.f["hb_say"] = ""; else if (this.v.note!.text === this.t("hb_mend")) this.v.note = { ok: false, text: this.t("hb_p_reach_outside") }; break;
      case "report": this.said(h.report(this.shop, open, this.v.f["hb_why"] ?? "other", ""), "hb_reported"); break;
      case "leave": this.sure = x; break;
      case "stay": this.sure = ""; break;
      case "gone": this.sure = ""; this.care.because(x, this.v.f["hb_left_why"] ?? ""); this.v.f["hb_left_why"] = ""; this.said(h.leave(this.shop, x), "dp_denied"); break;
      case "answers": h.deleted(x); this.v.note = { ok: true, text: this.t("hb_lf_deleted", { day: this.day(this.v.X.now()) }) }; break;
      case "save": if (app) this.said(h.write(app.id, who, this.typed(app)), "dp_saved"); break;
      case "test": if (app) { h.write(app.id, who, this.typed(app)); this.said(h.testLeave(app.id, who), "dp_fine"); } break;
      case "send": if (app) { const r = h.row(app.id); if (r?.sent == null) h.write(app.id, who, this.typed(app)); const z = h.send(app.id, who); this.said(z, z.ok && z.listed ? "hb_st_listed" : "hb_sent", { n: HVR.people.answer_days }); } break;
      case "lookyes": if (app) { const s = h.look(app.id, true); this.v.note = { ok: true, text: this.t(s === "listed" ? "hb_st_listed" : "hb_second") }; } break;
      case "lookno": if (app) { h.look(app.id, false, this.t("hb_p_reach_outside")); this.v.note = { ok: true, text: this.t("hb_st_returned") }; } break;
      default: return null;
    }
    return "";
  }
  private agreed(app: string): string { return this.terms ? this.hub.row(app)?.live?.more?.terms ?? "" : ""; }
  private answered(r: HbDone<object>): void { if (!this.said(r, "bu_run_sent") && r.ok === false && r.why === "mend") this.v.note = { ok: false, text: this.t("hb_p_reach_outside") }; }
  redraws(key: string): boolean { return ["hb_group", "hb_kind", "hb_give", "hb_why", "hb_works", "hb_risk", "hb_pay", "hb_star", "hb_good", "hb_sort", "hb_only", "hb_left_why", "hs_invite", "hb_plan", "hs_lang", "hs_text_lang", "hs_plan_period", "hs_over"].includes(key) || /^hs_(kind|group|seen_by|leave_hook|offer_to|need_.*)$/.test(key); }
}
