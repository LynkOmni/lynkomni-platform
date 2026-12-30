/** Safe links: a link is looked at again at the moment it is pressed, because a place can turn bad after the email came. The looking happens on our server and asks nobody who pressed: a shortened link is asked where it points, and never the page behind it, so a link that works
 * only once still works for the person. When nothing speaks against it the page opens; when something does, the app says what, in words, and the person decides; what the company stopped stays shut. */
import type { Dns } from "./dns.js"; import { mayAsk, type Fetcher } from "./outside.js"; import { houseOf, isShort, number, placeOf, within, type PlaceSaid } from "./links.js"; import { readable, twin } from "./twin.js"; import { safeLink } from "./clean.js";
export type LinkWhy = "stopped" | "listed" | "told" | "twin" | "number" | "false_words" | "hidden" | "program" | "bad_mail";
export interface LinkSay { /** What opens. */ url: string; /** Its name as people read it. */ host: string; level: "open" | "ask" | "stop"; why: { code: LinkWhy; x: string }[]; /** The shortened name it stood behind. */ behind: string; /** Nothing speaks against it, and nobody here ever wrote to that place. */ fresh?: true }
export interface LinkEyes { ask: Fetcher; dns: Dns; /** Lists of dangerous places that answer over the name service, chosen when the app is set up. None means that nobody outside is asked. */ lists: string[]; said(places: string[]): Promise<PlaceSaid[]>; /** Names this mailbox knows, to see one that only looks like them. */ knows: string[]; /** The words of the link name another place. */ lies: string; /** The email itself is not to be trusted. */ badMail: boolean }
export const nameOf = (host: string): string => host.replace(/^www\./, "").split(".").map(readable).join(".");
const PROGRAM = /\.(exe|msi|scr|com|bat|cmd|ps1|vbs|js|jse|wsf|hta|jar|apk|aab|dmg|pkg|deb|rpm|iso|img|vhd|lnk|cpl|reg|appx|msix|xll|xlam|one|chm)$/i;
/** Where it really goes: what is written inside is read without asking anybody, a shortened one is asked, at most five times. */
async function goesTo(url: string, ask: Fetcher): Promise<{ url: string; behind: string; lost: boolean }> {
  let at = url, behind = ""; for (let n = 0; n < 6; n++) {
    const inner = within(at); if (inner) { at = safeLink(inner) || at; continue; } const host = new URL(at).hostname; if (!isShort(host)) return { url: at, behind, lost: false }; behind ||= host.replace(/^www\./, ""); if (!mayAsk(at)) return { url: at, behind, lost: true };
    try { const r = await ask(at, 0); if (!(r.status >= 300 && r.status < 400) || !r.to) return { url: at, behind, lost: true }; const to = safeLink(new URL(r.to, at).href); if (!/^https?:/.test(to)) return { url: at, behind, lost: true }; at = to; } catch { return { url: at, behind, lost: true }; }
  } return { url: at, behind, lost: true };
}
/** Asks one list about one name. Only a clear yes counts: a list that is silent, too busy or refuses us says nothing. */
async function listed(dns: Dns, list: string, host: string): Promise<boolean> { try { return (await dns.a(`${host}.${list}`)).some((a) => /^127\.0\.\d+\.\d+$/.test(a)); } catch { return false; } }
export async function lookAtLink(first: string, x: LinkEyes): Promise<LinkSay> {
  const start = safeLink(first), g = await goesTo(start, x.ask), u = new URL(g.url), host = u.hostname.toLowerCase(), name = nameOf(host), why: LinkSay["why"] = [], places = [placeOf(g.url), ...(g.url === start ? [] : [placeOf(start)])], say = (code: LinkWhy, y = ""): void => { why.push({ code, x: y }); }, out = (level: LinkSay["level"]): LinkSay => ({ url: g.url, host: name, level, why, behind: g.behind });
  const said = await x.said(places); if (said.some((s) => s.mark === "stop")) { say("stopped", name); return out("stop"); } if (said[0]?.mark === "fine") return out("open");
  const found = number(host) ? [] : await Promise.all(x.lists.flatMap((l) => [...new Set([host.replace(/^www\./, ""), houseOf(host)])].map((h) => listed(x.dns, l, h)))); if (found.some(Boolean)) say("listed", name);
  if (x.badMail) say("bad_mail"); const known = x.knows.some((d) => houseOf(d) === houseOf(host)); const like = known ? "" : x.knows.find((d) => twin(`x@${houseOf(host)}`, `x@${houseOf(d)}`) || twin(`x@${host}`, `x@${houseOf(d)}`)) ?? ""; if (like) say("twin", nameOf(like)); if (number(host)) say("number", host);
  if (x.lies && !known) say("false_words", nameOf(x.lies)); if (g.lost) say("hidden", g.behind); const told = known ? 0 : said[0]?.told ?? 0; if (told) say("told", String(told)); if (PROGRAM.test(u.pathname)) say("program", decode(u.pathname.split("/").pop()!)); return why.length || known ? out(why.length ? "ask" : "open") : { ...out("open"), fresh: true };
}
const decode = (s: string): string => { try { return decodeURIComponent(s).slice(0, 120); } catch { return s.slice(0, 120); } };
