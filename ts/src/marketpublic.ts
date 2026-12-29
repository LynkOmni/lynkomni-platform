/** The Storefront's public page, for its owner (section 7; blueprint 97.6 and 110.9): the address buyers see, who else may read the page
 *  (search engines, shopping sites, AI assistants), which items could say more, and deleting the Storefront. In the Business app at
 *  /e/business/public-page. The cloud (services/market_pages.py) alone decides; this part asks, and draws what came back. Every
 *  choice starts off. Words: web/market (prefix mkd_pb_). Acts pb:…; inputs pb:… */
import { copyFieldHtml } from "./copyfield.js";
import { caDomain } from "./cart.js";
import { cdRecordHtml } from "./cartdesk.js";
import { noticeHtml } from "./errorbox.js";
import { MARKET } from "./market.generated.js";
import { planPreviewHtml } from "./placeholder.js";
import { slAddress, slProblem } from "./shoplinks.js";
import type { SlLink, SlWhy } from "./shoplinks.js";

export type PbChoice = "search" | "feed" | "ai"; export type PbLack = "picture" | "text" | "code";
export interface PbData { /** Empty until the shop has its handle. */ address: string; on: Record<PbChoice, boolean>; feed: string | null; live: number; complete: number; lacks: { name: string; lacks: PbLack[] }[]; waiting: number; domain: { host: string; token: string; on: boolean; asked: boolean } | null; ownDomain: boolean; role: string; deleted: boolean; /** The shop's own links on its links page (ts/src/shoplinks.ts). */ links: SlLink[] }
export type PbAsk = { what: "switch"; choice: PbChoice; on: boolean } | { what: "domain"; host: string } | { what: "check" } | { what: "delete" } | { what: "link"; name: string; address: string } | { what: "unlink"; id: string };
export interface PbLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; online: boolean; /** The words "Your shop handle". */ handle: string; /** The step-up card while it is open for deleting, drawn by the host. */ step: string }

const PB_CHOICES: readonly { id: PbChoice; word: string; how: string }[] = [{ id: "search", word: "mkd_pb_search", how: "mkd_pb_search_how" }, { id: "feed", word: "mkd_pb_feed", how: "mkd_pb_feed_how" }, { id: "ai", word: "mkd_pb_ai", how: "mkd_pb_ai_how" }];
const PB_LACK: Record<PbLack, string> = { picture: "mkd_pb_no_picture", text: "mkd_pb_no_text", code: "mkd_pb_no_code" };
const PB_ROWS = 10;                                                    // the items that could say more, shown at first

export class PublicPage {
  private host = ""; private bad = false; private all = false; sure = false; private link = { name: "", address: "" }; private why: SlWhy | null = null;
  constructor(readonly d: PbData) {}

  html(o: PbLook): string {
    const { t, esc } = o, D = this.d;
    if (D.deleted) return `<div class="ms" data-item="public_page">${noticeHtml(t, { level: "success", text: t("mkd_pb_deleted") })}</div>`;
    if (!D.address) return `<div class="ms" data-item="public_page"><div class="card" data-item="public_address"><p class="sub">${esc(t("ckd_d_now"))}</p><p>${esc(t("not_set"))}</p><div class="ms-acts"><button type="button" class="primary inline" data-act="hub:online_shop"><span>${esc(o.handle)}</span></button></div></div></div>`;      // no handle yet: nothing is public
    const may = D.role === "owner" || D.role === "manager", off = o.online ? "" : noticeHtml(t, { level: "info", text: t("fd_go_online") });
    return `<div class="ms" data-item="public_page">${off}${may ? "" : noticeHtml(t, { level: "info", text: t("mkd_pb_role") })}<div class="ms-body">${this.address(o)}${this.links(o, may)}${this.choices(o, may)}${this.items(o)}${may ? this.own(o) : ""}${D.role === "owner" ? this.end(o) : ""}</div></div>`;
  }
  private btn(o: PbLook, act: string, word: string, main = false): string { return `<button type="button" class="${main ? "primary inline" : "ghost inline"}" data-act="pb:${act}"${main ? " data-wait" : ""}${o.online ? "" : ` disabled data-why="${o.esc(o.t("fd_go_online"))}"`}><span>${o.esc(o.t(word))}</span></button>`; }
  private copy(o: PbLook, what: string, url: string): string { return copyFieldHtml(o.t, { name: o.t(what === "feed" ? "of_col_value" : "ckd_d_now"), value: url }); }
  private address(o: PbLook): string {
    const { t, esc } = o, D = this.d, O = D.domain; return `<div class="card" data-item="public_address"><p class="sub">${esc(t("ckd_d_now"))}</p>${this.copy(o, "address", D.address)}${O?.on ? `<p class="sub">${esc(t("ckd_d_pay"))}</p>` : ""}</div>`;
  }
  /** One page with the shop's links, for its profiles elsewhere: what is on it, how often each was opened, and a new one. */
  private links(o: PbLook, may: boolean): string {
    const { t, esc } = o, D = this.d, R = MARKET.links, w = this.why, bad = (f: SlWhy): string => (w === f ? ` aria-invalid="true" aria-describedby="pb_l${f}-msg"` : "");
    const rows = D.links.map((x) => `<li class="kv"><span><bdi class="nm" data-names="off">${esc(x.name)}</bdi><span class="sub ms-under">${esc(x.opened == null ? t("mkd_pl_few", { n: o.num(R.least) }) : t("mkd_pl_seen", { n: o.num(x.opened) }))}</span></span>${may ? `<button type="button" class="ghost inline" data-act="pb:unlink:${esc(x.id)}" aria-label="${esc(`${t("mk_remove")}: ${x.name}`)}"${o.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`}><span>${esc(t("mk_remove"))}</span></button>` : ""}</li>`).join("");
    const form = !may ? "" : D.links.length >= R.most ? noticeHtml(t, { level: "info", text: t("mkd_pl_full", { n: o.num(R.most) }) }) : `<div data-form><div class="ms-field"><label for="pb_lname">${esc(t("mkd_pl_name"))}</label><input class="text" id="pb_lname" data-must data-in="pb:lname" type="text" dir="auto" maxlength="${R.name_longest}" autocomplete="off" placeholder="${esc(t("mkd_pl_name_x"))}" value="${esc(this.link.name)}"${bad("name")}>${w === "name" ? noticeHtml(t, { level: "error", text: t("mk_list_named"), field: "pb_lname", how: t("mk_list_named_how") }) : ""}</div>
      <div class="ms-field"><label for="pb_laddress">${esc(t("mkd_pl_url"))}</label><input class="text" id="pb_laddress" data-must data-in="pb:laddress" inputmode="url" dir="ltr" maxlength="${R.address_longest}" autocomplete="off" placeholder="https://www.yourblog.example" value="${esc(this.link.address)}"${bad("address")}>${w === "address" ? noticeHtml(t, { level: "error", text: t("mkd_pl_bad"), field: "pb_laddress", how: t("mkd_pl_bad_how") }) : ""}</div><div class="ms-acts"><button type="button" class="primary inline" data-send data-act="pb:link" data-wait${o.online ? "" : ` disabled data-why="${esc(t("fd_go_online"))}"`}><span>${esc(t("mkd_pl_add"))}</span></button></div></div>`;
    return `<div class="card" data-item="public_links"><h2>${esc(t("mkd_pl_title"))}</h2><p class="sub">${esc(t("mkd_pl_how"))}</p>${copyFieldHtml(t, { name: t("mkd_pl_title"), value: `${D.address.replace(/\/$/, "")}/links` })}${rows ? `<ul class="ms-lines" role="list" data-order="alpha" data-label=".nm">${rows}</ul>` : ""}${form}</div>`;
  }
  private own(o: PbLook): string {
    const { t, esc } = o, D = this.d, O = D.domain;
    if (!D.ownDomain) return `${planPreviewHtml(t, "ckd_higher", "gw_slug")}`;
    if (O) return O.on ? noticeHtml(t, { level: "success", text: t("ckd_d_on") }) : cdRecordHtml(o, "_lynkomni-shop", O, this.btn(o, "check", "ckd_d_check", true));
    return `<div class="card" data-item="public_own"><div class="ms-field"><label for="pb_host">${esc(t("gw_slug"))}</label><input class="text" id="pb_host" data-in="pb:host" inputmode="url" placeholder="www.yourshop.example" autocomplete="off" value="${esc(this.host)}"${this.bad ? ' aria-invalid="true" aria-describedby="pb_host-msg"' : ""}>${this.bad ? noticeHtml(t, { level: "error", text: t("ckd_e_host"), field: "pb_host", how: t("ckd_e_host_how") }) : ""}</div><div class="ms-acts">${this.btn(o, "domain", "save", true)}</div></div>`;
  }
  private choices(o: PbLook, may: boolean): string {
    const { t, esc } = o, D = this.d, stop = may && o.online ? "" : ` disabled data-why="${esc(t(may ? "fd_go_online" : "mkd_pb_role"))}"`;
    return `<div class="card pb-choices" data-item="public_choices">${PB_CHOICES.map((c) => `<div class="pb-choice"><fieldset class="ms-choose"><label><input type="checkbox" data-act="toggle:pb:${c.id}" aria-describedby="pb_${c.id}_how"${D.on[c.id] ? " checked" : ""}${stop}><span>${esc(t(c.word))}</span></label></fieldset><p class="sub" id="pb_${c.id}_how">${esc(t(c.how))}</p>${c.id === "search" && D.on.search ? noticeHtml(t, { level: "info", text: t(D.live ? "mkd_pb_wait" : "mkd_pb_none") }) : ""}${c.id === "feed" && D.feed ? this.copy(o, "feed", D.feed) : ""}</div>`).join("")}<p class="sub">${esc(t("mkd_pb_same"))}</p></div>`;
  }
  private items(o: PbLook): string {
    const { t, esc } = o, D = this.d; if (!D.live) return "";
    const rows = this.all ? D.lacks : D.lacks.slice(0, PB_ROWS), more = D.lacks.length > rows.length ? `<div class="ms-acts"><button type="button" class="ghost inline" data-act="pb:all"><span>${esc(t("see_all"))}</span></button></div>` : "";
    return `<div class="card" data-item="public_items"><h2>${esc(t("mkd_pb_full", { n: o.num(D.complete), all: o.num(D.live) }))}</h2>${rows.length ? `<p class="sub">${esc(t("mkd_pb_full_how"))}</p><ul class="ms-lines" role="list" data-order="alpha" data-label=".nm">${rows.map((x) => `<li class="kv"><span class="nm" data-names="off">${esc(x.name)}</span><span class="sub">${esc(x.lacks.map((l) => t(PB_LACK[l])).join(" · "))}</span></li>`).join("")}</ul>${more}<div class="ms-acts"><button type="button" class="ghost inline" data-act="view:sflistings"><span>${esc(t("sf_offers"))}</span></button></div>` : ""}</div>`;
  }
  private end(o: PbLook): string {
    const { t, esc } = o, n = this.d.waiting;
    return `<div class="card" data-item="public_delete"><h2>${esc(t("mkd_pb_delete"))}</h2><p class="sub">${esc(t("mkd_pb_delete_how"))}</p>${n ? noticeHtml(t, { level: "info", text: t("mkd_pb_delete_wait", { n: o.num(n) }) }) : o.step || `<div class="ms-acts">${this.btn(o, "delete", "mkd_pb_delete")}</div>`}</div>`;
  }

  input(k: string, v: string): void { if (k === "host") this.host = v; if (k === "lname") this.link.name = v; if (k === "laddress") this.link.address = v; }
  /** Handles one act; what the cloud (or the host) must do comes back as an ask. */
  act(a: string, online: boolean): PbAsk | null {
    const [k = "", v = ""] = a.split(":"), D = this.d; this.bad = false; this.why = null;
    if (k === "all") { this.all = true; return null; }
    if (!online || D.deleted || (D.role !== "owner" && D.role !== "manager")) return null;
    if (k === "search" || k === "feed" || k === "ai") return { what: "switch", choice: k, on: !D.on[k] };
    if (k === "unlink") return { what: "unlink", id: v };
    if (k === "link") { this.why = slProblem(D.links.map((x) => x.name), this.link.name, this.link.address); if (this.why) return null; const x = { name: this.link.name.trim(), address: slAddress(this.link.address) }; this.link = { name: "", address: "" }; return { what: "link", ...x }; }
    if (k === "check") return { what: "check" };
    if (k === "domain") { const host = caDomain(this.host); if (!host) { this.bad = true; return null; } return { what: "domain", host }; }
    return k === "delete" && D.role === "owner" && !D.waiting ? { what: "delete" } : null;
  }
}

/** The Business app's sandbox: it answers as the cloud would (services/market_pages.py). */
export class PublicDemo {
  readonly page: PublicPage;
  constructor(handle: string, goods: readonly string[], waiting: number, role: string, ownDomain: boolean) {
    const lacks = goods.map((name, i) => ({ name, lacks: (["picture", "text", "code"] as const).filter((_, j) => (i + j) % 3 === 0 || (i % 5 === 4 && j === 0)) as PbLack[] })), some = lacks.filter((x, i) => x.lacks.length && i % 3 !== 1);
    this.page = new PublicPage({ address: handle ? `https://shop.lynkomni.com/${handle}` : "", on: { search: false, feed: false, ai: false }, feed: null, live: goods.length, complete: goods.length - some.length, lacks: some, waiting, domain: null, ownDomain, role, deleted: false, links: [{ id: "l1", name: "Sample blog", url: "https://blog.example/kitchen", opened: 42 }, { id: "l2", name: "Sample videos", url: "https://videos.example/kitchen", opened: null }] });
  }
  /** The text to copy, "delete" when the host must ask for the step-up card, or nothing. */
  act(a: string, online: boolean): { copy?: string; ask?: "delete" } {
    const x = this.page.act(a, online), d = this.page.d; if (!x) return {};
    if (x.what === "delete") return { ask: "delete" };
    if (x.what === "switch") { d.on[x.choice] = x.on; d.feed = d.on.feed ? `${d.address}/feed.xml` : null; }
    if (x.what === "link") d.links.push({ id: `l${Date.now().toString(36)}`, name: x.name, url: x.address, opened: null });
    if (x.what === "unlink") d.links = d.links.filter((y) => y.id !== x.id);
    if (x.what === "domain") d.domain = { host: x.host, token: "7c1e94b2d05f4a3886be21fd90c7ae54", on: false, asked: false };
    if (x.what === "check" && d.domain) { if (d.domain.asked) { const u = new URL(d.address); u.host = d.domain.host; d.domain.on = true; d.address = u.origin; d.feed = d.on.feed ? `${d.address}/feed.xml` : null; } else d.domain.asked = true; }
    return {};
  }
  deleted(): void { this.page.d.deleted = true; }
}
