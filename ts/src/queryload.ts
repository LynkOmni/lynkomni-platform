/** LynkQuery's screens on a real business: what the cloud sends for one person and one website (services/query_screen.py) becomes the world
 *  every page is drawn from (queryview.ts). What the cloud does not know stays empty, and the pages say "No data". */
import { LiveQuery } from "./querylive.js";
import type { QyDoors, QyKept } from "./querylive.js";
import type { QsWorld } from "./querysample.js";
import type { QyPage } from "./querycheck.js";

type QlPage = Pick<QyPage, "address" | "title" | "desc" | "h1" | "hidden" | "status" | "hops" | "lang"> & { links?: number; taps?: number | null };
type QlSame = "many" | "site" | "today" | "health" | "findings" | "asked" | "report" | "words" | "drop" | "voice" | "texts" | "old" | "gone" | "outlines" | "rivals" | "band" | "rising" | "inside" | "own_changes" | "engine_days" | "kin" | "cover" | "web" | "chances" | "steps" | "path" | "click_devices" | "flow" | "look" | "shows" | "passed" | "arrivals" | "page_search" | "fading" | "made" | "label_visits" | "across" | "ad_value" | "word_days" | "rounds" | "trail" | "did" | "pace" | "open" | "ai" | "all" | "robots" | "tell" | "drafted" | "speeds" | "moves" | "listed" | "checked" | "lands" | "proofs" | "halves" | "both" | "near" | "shop" | "harm" | "drafts";
/** The answer of services/query_screen.py. */
export interface QyScreen { kept: QyKept; world: Pick<QsWorld, QlSame> & { pages: QlPage[]; link_facts: QsWorld["linkFacts"]; server_log: QsWorld["serverLog"] } }
/** The other way round: what this device shows now, in the cloud's own form, so it can be kept and opened again. */
export function qyDump(w: QsWorld, who: string): QyScreen {
  const { live, linkFacts, serverLog, things: _t, told: _s, brought: _b, table: _y, pair: _p, once: _o, invited: _i, shown: _sh, reading: _re, drafts, pages, many, site, today, health, findings, asked, report, words, drop, voice, texts, old, gone, outlines, rivals, band, rising, inside, own_changes, engine_days, kin, cover, web, chances, steps, path, click_devices, flow, look, shows, passed, arrivals, page_search, fading, made, label_visits, across, ad_value, word_days, rounds, trail, did, pace, open, ai, all, robots, tell, drafted, speeds, moves, listed, checked, lands, proofs, halves, both, near, shop, harm } = w;
  return { kept: live.dump(who, site), world: { many, site, today, health, findings, asked, report, words, drop, voice, texts, old, gone, outlines, rivals, band, rising, inside, own_changes, engine_days, kin, cover, web, chances, steps, path, click_devices, flow, look, shows, passed, arrivals, page_search, fading, made, label_visits, across, ad_value, word_days, rounds, trail, did, pace, open, ai, all, robots, tell, drafted, speeds, moves, listed, checked, lands, proofs, halves, both, near, shop, harm, drafts, link_facts: linkFacts, server_log: serverLog, pages: pages.map((p) => { const { address, title, desc, h1, hidden, status, hops, lang } = p, { links, taps } = p as QlPage; return { address, title, desc, h1, hidden, status, hops, lang, ...(links === undefined ? {} : { links }), ...(taps === undefined ? {} : { taps }) }; }) } };
}
/** The same screen without its long lists, for a business too big to keep whole on a device: the work that waits always fits. */
export function qyLean(d: QyScreen): QyScreen {
  const cut = <V>(l: V[]): V[] => l.slice(0, 100), w = d.world; return { kept: { ...d.kept, history: [], visits: [], finds: [], rival_words: [], hand: cut(d.kept.hand), links: {} }, world: { ...w, pages: cut(w.pages), findings: cut(w.findings), words: cut(w.words), voice: [], old: [], gone: [], texts: [], drop: cut(w.drop), outlines: cut(w.outlines), lands: cut(w.lands) } };
}
export function qyWorld(d: QyScreen, now: () => number, doors: QyDoors = {}): QsWorld {
  const { pages, link_facts, server_log, ...same } = d.world;
  return { ...same, live: LiveQuery.load(d.kept, same.site, now, doors), linkFacts: link_facts, serverLog: server_log, list: "", things: [], told: [], pages: pages.map((p) => ({ ...p, facts: {}, words: [], mark: "", main: null, own: [], hl: [], data: [] })) };
}
