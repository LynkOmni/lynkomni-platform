/** Links in emails: what a link really leads to, and what a company has written down about places on the web. A place is the house a page stands in, so a trick doesn't get past with another page of the same house; where anybody can put up a page
 * (file shelves, page builders) the house says nothing, so there the place goes down to the page itself. What colleagues reported only ever makes the app ask, because a false email often holds real links too; only a person who runs the mail stops a place. */
import { type Sql, one } from "./store.js"; import { asciiDomain } from "./address.js"; import { MailError } from "./wrong.js";
const need = (x: unknown, code: string, detail = ""): void => { if (!x) throw new MailError(code, detail); };
const DAY = 86_400_000, FADES = 90 * DAY;
/** Places that only point on to another one. Asked by our server, one question each, and never what lies behind them: that could be a link that works once. */
const SHORT = new Set("bit.ly t.co tinyurl.com goo.gl ow.ly is.gd v.gd buff.ly rebrand.ly cutt.ly shorturl.at rb.gy t.ly lnkd.in tiny.cc s.id bl.ink trib.al tr.ee shorturl.gg clck.ru u.to soo.gd short.io x.gd urlz.fr surl.li dub.sh lnk.to amzn.to fb.me wp.me spr.ly dlvr.it po.st ift.tt mcaf.ee adf.ly j.mp zpr.io kutt.it qr.ae qrco.de me-qr.com l.ead.me".split(" "));
/** Services that write their own address in front of a link and name the real one inside it. */
const WRAPS: [RegExp, RegExp, string[]][] = [[/(^|\.)google\.[a-z.]{2,6}$/, /^\/url$/, ["q", "url"]], [/\.safelinks\.protection\.outlook\.com$/, /^/, ["url"]], [/^lm?\.(facebook|instagram)\.com$/, /^/, ["u"]], [/(^|\.)youtube\.com$/, /^\/redirect$/, ["q"]], [/^out\.reddit\.com$/, /^/, ["url"]], [/(^|\.)linkedin\.com$/, /^\/(safety\/go|redir\/redirect)/, ["url"]], [/^(www\.)?vk\.com$/, /^\/away\.php$/, ["to"]], [/^t\.umblr\.com$/, /^\/redirect$/, ["z"]], [/^slack-redir\.net$/, /^\/link$/, ["url"]]];
/** Where everybody can put up a page: by a name of their own in front, or below the same name. */
const FRONT = /(^|\.)(github\.io|gitlab\.io|pages\.dev|workers\.dev|r2\.dev|web\.app|firebaseapp\.com|netlify\.app|vercel\.app|onrender\.com|herokuapp\.com|glitch\.me|blogspot\.com|wordpress\.com|wixsite\.com|weebly\.com|webflow\.io|squarespace\.com|myshopify\.com|notion\.site|sharepoint\.com|azurewebsites\.net|windows\.net|amazonaws\.com|cloudfront\.net|surge\.sh|carrd\.co|ngrok\.io|ngrok-free\.app|trycloudflare\.com|repl\.co|tumblr\.com|substack\.com)$/;
const BELOW = /^(docs|drive|sites|forms|storage|script)\.google(apis)?\.com$|(^|\.)(forms\.gle|dropbox\.com|1drv\.ms|onedrive\.live\.com|box\.com|github\.com|githubusercontent\.com|canva\.com|linktr\.ee|t\.me|wa\.me|facebook\.com|instagram\.com|youtube\.com|linkedin\.com|medium\.com|wetransfer\.com|we\.tl|mega\.nz|typeform\.com|jotform\.com|surveymonkey\.com|forms\.office\.com|sway\.cloud\.microsoft|telegra\.ph|pastebin\.com|archive\.org|translate\.goog)$/;
const TWO = /^(com?|net|org|gov|gob|gouv|edu|ac|or|ne|go|nom|mil|asso|info|biz|sch|ltd|plc)$/;
/** The last two or three names, so www.shop.example and pay.shop.example are one house. */
export const houseOf = (host: string): string => { const p = host.split("."); return p.slice(p.length > 2 && p[p.length - 1]!.length === 2 && TWO.test(p[p.length - 2]!) ? -3 : -2).join("."); };
export const number = (host: string): boolean => /^(\d{1,3}\.){3}\d{1,3}$|^\[/.test(host);
/** What is written down about a link: never more of the address than says where it is, so nobody's own page or token is kept. */
export function placeOf(url: string): string {
  let u: URL; try { u = new URL(url); } catch { return ""; } if (!/^https?:$/.test(u.protocol)) return ""; const h = u.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, ""); if (number(h) || FRONT.test(h)) return h; if (!BELOW.test(h) && !SHORT.has(h)) return houseOf(h);
  const path = u.pathname.split("/").filter(Boolean).slice(0, 5).join("/"); return `${h}/${path}`.slice(0, 200);
}
/** What a person typed as a place: an address, a name, or a page. */
export function placeIn(text: string): string { const t = text.trim(), p = placeOf(/^https?:\/\//i.test(t) ? t : `https://${t}`); need(p && (number(p) || /^[a-z0-9.-]+\.[a-z0-9-]{2,}(\/.*)?$/.test(p)) && asciiDomain(p.split("/")[0]!), "web_wrong", t); return p; }
export const isShort = (host: string): boolean => SHORT.has(host.toLowerCase().replace(/^www\./, ""));
/** The real address inside one that a service put in front, or "" . */
export function within(url: string): string {
  let u: URL; try { u = new URL(url); } catch { return ""; } const h = u.hostname.toLowerCase(); if (/^urldefense\.(proofpoint\.)?com$/.test(h)) { const three = /^\/v3\/__(https?:\/\/?.+?)__;/.exec(u.pathname + u.search); try { return new URL(three ? three[1]!.replace(/^(https?:)\/(?!\/)/, "$1//") : decodeURIComponent((u.searchParams.get("u") ?? "").replace(/-/g, "%").replace(/_/g, "/"))).href; } catch { return ""; } }
  const w = WRAPS.find(([host, path]) => host.test(h) && path.test(u.pathname)); if (!w) return ""; for (const p of w[2]) { const x = u.searchParams.get(p); if (x && /^https?:\/\//i.test(x)) { try { return new URL(x).href; } catch { return ""; } } } return "";
}
/** The links of an email as the app shows it, each once. */
export function linksIn(html: string, most = 200): string[] { const out = new Set<string>(); for (const m of html.matchAll(/\shref="(https?:[^"]*)"/g)) { out.add(m[1]!.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")); if (out.size >= most) break; } return [...out]; }
/** An email without a design: its web and mail addresses can be pressed, with the sign at the end of a sentence left outside. */
export function pressable(text: string, esc: (s: string) => string): string {
  let out = "", at = 0; const t = text.slice(0, 2_000_000);
  for (const m of t.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"“”«»]{2,2000}|\b[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63}){1,4}\b/giu)) {
    let w = m[0].replace(/[.,;:!?'’*_]+$/u, ""); while (/[)\]}]$/.test(w) && (w.match(/[([{]/g)?.length ?? 0) < (w.match(/[)\]}]/g)?.length ?? 0)) w = w.slice(0, -1).replace(/[.,;:!?'’]+$/u, "");
    const mail = !/^(https?:|www\.)/i.test(w), to = mail ? `mailto:${w}` : /^www\./i.test(w) ? `https://${w}` : w; if (!mail) try { if (!new URL(to).hostname.includes(".")) continue; } catch { continue; }
    out += `${esc(t.slice(at, m.index))}<a href="${esc(to).replace(/"/g, "&quot;")}">${esc(w)}</a>`; at = m.index + w.length;
  }
  return out + esc(t.slice(at));
}

export const LINK_STEP = ["CREATE TABLE place_marks (place TEXT PRIMARY KEY, mark TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID", "CREATE TABLE place_told (place TEXT NOT NULL, who TEXT NOT NULL, family TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (place, who, family)) WITHOUT ROWID", "CREATE INDEX place_told_from ON place_told (who, family)"];
export type PlaceMark = "" | "stop" | "fine";
export interface PlaceSaid { place: string; mark: PlaceMark; /** How many mailboxes reported an email with a link there, in the last ninety days. */ told: number }
export interface PlaceRow extends PlaceSaid { by: string; at: number }
/** The part of a company's store about places on the web. */
export class LinkBook {
  constructor(private s: Sql) {}
  /** Somebody reported an email, or it was pulled back: its places are remembered. Said again it changes nothing, and it can be taken back. */
  tell(who: string, family: string, places: string[], now: number): void { this.s.tx(() => { this.s.run("DELETE FROM place_told WHERE at < ?", now - FADES); for (const p of [...new Set(places)].filter(Boolean).slice(0, 20)) this.s.run("INSERT INTO place_told (place, who, family, at) VALUES (?, ?, ?, ?) ON CONFLICT (place, who, family) DO UPDATE SET at = excluded.at", p, who, family, now); }); }
  untell(who: string, family: string): void { this.s.run("DELETE FROM place_told WHERE who = ? AND family = ?", who, family); }
  of(places: string[], now: number): PlaceSaid[] { return [...new Set(places)].filter(Boolean).slice(0, 20).map((place) => ({ place, mark: (one<{ mark: PlaceMark }>(this.s, "SELECT mark FROM place_marks WHERE place = ?", place) ?? (place.includes("/") ? undefined : one<{ mark: PlaceMark }>(this.s, "SELECT mark FROM place_marks WHERE place = ?", houseOf(place))))?.mark ?? "", told: one<{ n: number }>(this.s, "SELECT count(DISTINCT who) n FROM place_told WHERE place = ? AND at >= ?", place, now - FADES)!.n })); }
  mark(text: string, mark: PlaceMark, by: string, own: string[], now: number): string {
    const place = placeIn(text); need(mark !== "stop" || !own.some((d) => houseOf(d) === place), "place_own", place); if (!mark) { this.s.run("DELETE FROM place_marks WHERE place = ?", place); return place; } need(one<{ n: number }>(this.s, "SELECT count(*) n FROM place_marks")!.n < 5000, "places_full"); this.s.run("INSERT INTO place_marks (place, mark, by, at) VALUES (?, ?, ?, ?) ON CONFLICT (place) DO UPDATE SET mark = excluded.mark, by = excluded.by, at = excluded.at", place, mark, by, now); return place;
  }
  /** What was decided, and below it what people reported and nobody has decided yet, the most reported first. */
  list(now: number): PlaceRow[] { const told = this.s.all<{ place: string; told: number; at: number }>("SELECT place, count(DISTINCT who) told, max(at) at FROM place_told WHERE at >= ? GROUP BY place ORDER BY told DESC, at DESC LIMIT 200", now - FADES), marks = this.s.all<{ place: string; mark: PlaceMark; by: string; at: number }>("SELECT place, mark, by, at FROM place_marks ORDER BY at DESC LIMIT 1000"); return [...told.filter((t) => !marks.some((m) => m.place === t.place)).map((t) => ({ ...t, mark: "" as const, by: "" })), ...marks.map((m) => ({ ...m, told: told.find((t) => t.place === m.place)?.told ?? 0 }))]; }
}
