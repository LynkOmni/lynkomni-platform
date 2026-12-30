/** Outside links (EXTERNAL LINKS, owner 2026-12-08): every link that leaves LynkOmni opens in a new tab and first shows a notice
 *  that the person is leaving LynkOmni. Which hosts are inside comes only from catalog/addresses.v1.json (ts/src/outlink.generated.ts,
 *  `python3 tools/outlink_vectors.py`); core/outlinks.py is the reference and contract/vectors/outlinks.v1.json proves they agree.
 *  No screen draws its own link to an outside address, opens a window or moves the location to one: it calls outLinkHtml (a page in
 *  the person's own browser) or outAddressHtml (a device with no browser), and wireOutLinks once. The notice shows every time,
 *  never on a payment, PIN, cash count, void, refund, signature or fiscal screen, and Continue opens the new tab with no opener and
 *  no referrer, so the page never says who the person is or where they came from. Words: ol_ in web/shell. */
import { INSIDE_HOSTS, OUTSIDE_LINKS } from "./outlink.generated.js";
import { skeleton } from "./usernames.js";
import { qrSvg } from "./qr.js";

export type Tf = (k: string, v?: Record<string, string | number>) => string;
export interface OutLink { ok: boolean; inside: boolean; host: string; shown: string; look_alike: boolean }
export type ProtectedScreen = (typeof OUTSIDE_LINKS.never_on)[number];

const OL_INSIDE = new Set(INSIDE_HOSTS);
const OL_BRAND = skeleton(OUTSIDE_LINKS.brand_skeleton);
const OL_SCHEMES: readonly string[] = OUTSIDE_LINKS.schemes;
const OL_NO: OutLink = { ok: false, inside: false, host: "", shown: "", look_alike: false };

// ---- Punycode (RFC 3492), only to show a host the way people read it ---------------------------------------------------------------
function punyDecode(input: string): string | null {
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  const adapt = (delta: number, points: number, first: boolean): number => {
    delta = first ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / points);
    let k = 0;
    while (delta > ((base - tMin) * tMax) >> 1) { delta = Math.floor(delta / (base - tMin)); k += base; }
    return k + Math.floor(((base - tMin + 1) * delta) / (delta + skew));
  };
  const cut = input.lastIndexOf("-"), out: number[] = [];
  for (let j = 0; j < Math.max(cut, 0); j++) { const c = input.charCodeAt(j); if (c >= 0x80) return null; out.push(c); }
  let n = 128, i = 0, bias = 72;
  for (let pos = cut > 0 ? cut + 1 : 0; pos < input.length;) {
    const old = i;
    for (let w = 1, k = base; ; k += base) {
      if (pos >= input.length) return null;
      const c = input.charCodeAt(pos++);
      const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
      if (digit >= base) return null;
      i += digit * w;
      const t = k <= bias ? tMin : k >= bias + tMax ? tMax : k - bias;
      if (digit < t) break;
      w *= base - t;
    }
    bias = adapt(i - old, out.length + 1, old === 0);
    n += Math.floor(i / (out.length + 1)); i %= out.length + 1;
    if (n > 0x10ffff) return null;
    out.splice(i++, 0, n);
  }
  return String.fromCodePoint(...out);
}
/** The host the way people read it: every xn-- label decoded; a label that does not decode stays as it is. */
export const shownHost = (host: string): string => host.split(".").map((l) => (l.startsWith("xn--") ? punyDecode(l.slice(4)) ?? l : l)).join(".");

/** Whether an address leaves LynkOmni, its host and how it is shown. ok is false for anything that is not a web address with a host
 *  (javascript:, data:, mailto:, a protocol-relative address); such a thing is never drawn as a link to follow. */
export function classifyLink(url: string | null | undefined): OutLink {
  const u = (url ?? "").trim();
  const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(u);
  if (!scheme) return u.startsWith("//") ? OL_NO : { ok: true, inside: true, host: "", shown: "", look_alike: false };
  if (!OL_SCHEMES.includes(scheme[1]!.toLowerCase())) return OL_NO;
  let p: URL;
  try { p = new URL(u); } catch { return OL_NO; }
  const host = p.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return OL_NO;
  if (OL_INSIDE.has(host)) return { ok: true, inside: true, host, shown: host, look_alike: false };
  const shown = shownHost(host);
  const look = skeleton(shown.replace(/[.-]/g, "")).includes(OL_BRAND) || p.username !== "" || p.password !== "";
  return { ok: true, inside: false, host, shown, look_alike: look };
}

const oEsc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c] as string));
const OL_REL = OUTSIDE_LINKS.new_tab;

/** A link in a page in the person's own browser. Inside LynkOmni it is a plain link; outside it carries the new-tab rules and
 *  data-outlink, so wireOutLinks shows the notice first. Anything that is not a web address is drawn as text, never a link. */
export function outLinkHtml(o: { href: string; label: string; newTab?: string; cls?: string }): string {
  const c = classifyLink(o.href), cls = o.cls ? ` class="${oEsc(o.cls)}"` : "";
  if (!c.ok) return `<span${cls}>${oEsc(o.label)}</span>`;
  if (c.inside) return `<a${cls} href="${oEsc(o.href)}">${oEsc(o.label)}</a>`;
  return `<a${cls} href="${oEsc(o.href)}" target="${OL_REL.target}" rel="${OL_REL.rel}" referrerpolicy="${OL_REL.referrer_policy}" data-outlink>${oEsc(o.label)}${o.newTab ? `<span class="sr"> ${oEsc(o.newTab)}</span>` : ""}</a>`;
}

/** On a device with no browser (shared staff devices, kiosks, displays, the button phone): the address as text and its QR for the
 *  person's own phone, with the same words. Nothing is opened. */
export function outAddressHtml(t: Tf, href: string): string {
  const c = classifyLink(href);
  if (!c.ok) return "";
  const qr = qrSvg(href, t("ol_qr_label", { site: c.shown || c.host }), oEsc);
  return `<div class="ol-device" data-outaddress>${c.inside ? "" : `<p class="ol-title">${oEsc(t("ol_leaving"))}</p>`}${qr ? `<span class="ol-qr">${qr}</span>` : ""}
    <p class="ol-on-phone">${oEsc(t("ol_on_phone"))}</p><p class="ol-address"><bdi dir="ltr">${oEsc(href)}</bdi></p>${c.look_alike ? `<p class="ol-warn">${oEsc(t("ol_lookalike"))}</p>` : ""}</div>`;
}

/** The notice before the new tab opens: one small card with the full site name, Continue and Stay. */
export function noticeCardHtml(t: Tf, c: OutLink, icon?: (id: string) => string): string {
  const mark = icon ? `<span class="ol-mark" aria-hidden="true">${icon(c.look_alike ? "ui-warning" : "ui-globe")}</span>` : "";
  return `<div class="ol-ask${c.look_alike ? " ol-look" : ""}" role="alertdialog" aria-modal="true" aria-labelledby="olAskT" aria-describedby="olAskD"><div class="ol-box">
    <h2 id="olAskT">${mark}${oEsc(t(c.look_alike ? "ol_lookalike_title" : "ol_leaving"))}</h2>
    <p class="ol-going">${oEsc(t("ol_going"))}</p><p class="ol-site"><bdi dir="auto">${oEsc(c.shown)}</bdi></p>${c.shown !== c.host ? `<p class="ol-raw"><bdi dir="ltr">${oEsc(c.host)}</bdi></p>` : ""}
    <p id="olAskD">${oEsc(t(c.look_alike ? "ol_lookalike" : "ol_not_ours"))}</p>
    <div class="ol-row"><button type="button" class="${c.look_alike ? "primary" : "secondary"}" data-ol="stay">${oEsc(t("ol_stay"))}</button><button type="button" class="${c.look_alike ? "secondary" : "primary"}" data-ol="go">${oEsc(t("ol_continue"))}</button></div></div></div>`;
}

/** Wire every outside link inside root once: a click, a middle click or Enter shows the notice; Continue opens the new tab with
 *  no opener and no referrer; Stay, Escape or a click outside the card closes it and puts the focus back on the link. On a
 *  protected screen (payment, PIN, cash count, void, refund, signature, fiscal) nothing opens and no notice shows. */
/** Two links that leave no page: saving a picture the page itself drew, and a letter to LynkOmni that opens in the person's own email. */
export const staysHere = (href: string, saves: boolean): boolean => (saves && /^data:image\/(?:svg\+xml|png|jpeg|webp)[;,]/.test(href)) || /^mailto:[a-z0-9.+-]+@lynkomni\.com(?:\?|$)/.test(href);
export function wireOutLinks(root: HTMLElement, o: { t: () => Tf; icon?: (id: string) => string; protectedNow?: () => ProtectedScreen | null; open?: (url: string) => void }): void {
  const w = root as HTMLElement & { __outLinks?: boolean };
  if (w.__outLinks) return;
  w.__outLinks = true;
  const open = o.open ?? ((url: string) => { window.open(url, "_blank", "noopener,noreferrer"); });
  const ask = (a: HTMLAnchorElement): void => {
    const c = classifyLink(a.getAttribute("href"));
    if (!c.ok || c.inside || o.protectedNow?.()) return;
    root.querySelector(".ol-ask")?.remove();
    const scrolls = root.scrollHeight > root.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(root).overflowY);
    if (getComputedStyle(root).position === "static") root.style.position = "relative";
    root.insertAdjacentHTML("beforeend", noticeCardHtml(o.t(), c, o.icon));
    const box = root.querySelector<HTMLElement>(".ol-ask")!;
    if (scrolls) { box.style.top = `${root.scrollTop}px`; box.style.height = `${root.clientHeight}px`; box.style.bottom = "auto"; }
    else if (root === document.body || root.clientHeight > window.innerHeight) box.style.position = "fixed";
    if (root.clientWidth >= 600) box.dataset["wide"] = "";            // centred on anything wider than a phone, from the bottom on a phone
    box.querySelector<HTMLElement>('[data-ol="stay"]')?.focus({ preventScroll: true });
    const end = (go: boolean): void => {
      box.remove();
      if (go) open(a.href); else a.focus({ preventScroll: true });
    };
    box.addEventListener("click", (ev) => {
      const b = (ev.target as HTMLElement).closest<HTMLElement>("[data-ol]");
      ev.stopPropagation();
      if (b) end(b.dataset["ol"] === "go"); else if (ev.target === box) end(false);
    });
    box.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape") { ev.stopPropagation(); end(false); }
      if (ev.key === "Tab") {                                         // the focus stays inside the card
        const bs = [...box.querySelectorAll<HTMLElement>("button")], i = bs.indexOf(document.activeElement as HTMLElement);
        ev.preventDefault(); bs[(i + (ev.shiftKey ? bs.length - 1 : 1)) % bs.length]?.focus();
      }
    });
  };
  const catchClick = (ev: MouseEvent): void => {
    const a = (ev.target as HTMLElement | null)?.closest?.<HTMLAnchorElement>("a[href]");
    if (!a || !root.contains(a) || a.closest(".ol-ask")) return;
    if (staysHere(a.getAttribute("href") ?? "", a.hasAttribute("download"))) return;
    const c = classifyLink(a.getAttribute("href"));
    if (!c.ok) { ev.preventDefault(); return; }                       // never follow a javascript:, data: or other address
    if (c.inside) return;
    ev.preventDefault(); ev.stopPropagation();
    ask(a);
  };
  root.addEventListener("click", catchClick, true);
  root.addEventListener("auxclick", (ev) => { if (ev.button === 1) catchClick(ev); }, true);
}
