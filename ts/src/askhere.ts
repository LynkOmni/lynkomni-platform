/** The customer helper on a shared screen (build section 13, blueprint 75.9). It answers only with answers the business wrote and somebody
 *  else approved, by the same decision as LynkChat's assistant (caDecide in ts/src/chatassist.ts; catalog/service.v1.json answers_first), and
 *  always says it is an assistant. When it is not sure, is asked for a person, or meets something only a person handles, it sends the
 *  person to the staff. It works without internet, keeps no question and puts no words of anybody into a signal. */
import { caDecide } from "./chatassist.js";
import type { CaPack, CaReason } from "./chatassist.js";

type AhT = (k: string, v?: Record<string, string | number>) => string;
export type AhState = { on: "start" } | { on: "answer"; card: string } | { on: "which"; cards: string[] } | { on: "place" } | { on: "person"; reason: CaReason | "not_helped"; urgent: boolean };
export interface AhPort { pack: () => Pick<CaPack, "cards" | "words">; lang: () => string; /** What happened, never what was asked. */ note: (outcome: "answered" | "which" | "person", reason: string) => void; /** What this device itself offers: the helper also finds the way to it (blueprint 71.9). */ places?: () => AhPlace[] }
export interface AhPlace { act: string; label: string; icon: string }
export interface AhLook { t: AhT; icon: (id: string) => string; sample: boolean; /** The device can give a ticket for the queue. */ tickets: boolean; /** Read this aloud, when the device has a speaker. */ aloud?: (id: string) => string; sort: (rows: { id: string; label: string }[]) => { id: string; label: string }[] }
const ahE = (x: unknown): string => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const AH_MAX = 200;

const ahFold = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
/** The words of a text in any script: where a language writes without spaces, the device's own word finder splits it. */
function ahWords(s: string, lang: string): string[] {
  const f = ahFold(s), S = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: "word" }) => { segment: (x: string) => Iterable<{ segment: string; isWordLike?: boolean }> } }).Segmenter;
  try { if (S) return [...new S(lang, { granularity: "word" }).segment(f)].filter((x) => x.isWordLike).map((x) => x.segment); } catch { /* a language the device does not know */ } return f.split(/[^\p{L}\p{Nd}]+/u).filter(Boolean);
}
/** The places of this device a question is about, the best first, at most three. A word most places share says nothing. */
export function ahPlaces(q: string, places: readonly AhPlace[], lang: string): AhPlace[] {
  const rows = places.map((p) => ({ p, w: new Set(ahWords(p.label, lang)) })), wide = (w: string): boolean => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u.test(w), long = (w: string): boolean => [...w].length >= (wide(w) ? 2 : 4);
  const same = (a: string, b: string): boolean => { if (a === b) return true; const n = Math.min(a.length, b.length); return n >= 4 && a.slice(0, Math.max(4, n - 2)) === b.slice(0, Math.max(4, n - 2)); };
  const ask = [...new Set(ahWords(q, lang))].filter(long).filter((w) => rows.filter((r) => [...r.w].some((x) => same(x, w))).length * 2 <= rows.length);
  return rows.map((r, i) => ({ p: r.p, i, n: ask.filter((w) => [...r.w].some((x) => long(x) && same(x, w))).length })).filter((r) => r.n).sort((a, b) => b.n - a.n || a.i - b.i).slice(0, 3).map((r) => r.p);
}

export class AskHere {
  /** Places of this device the last question was about. */
  near: AhPlace[] = [];
  typed = ""; state: AhState = { on: "start" };
  constructor(private p: AhPort) {}
  /** The visit is over: nothing of it stays. */
  clear(): void { this.typed = ""; this.near = []; this.state = { on: "start" }; }
  private go(s: AhState): void { this.state = s; if (s.on !== "start") this.p.note(s.on === "answer" || s.on === "place" ? "answered" : s.on, s.on === "person" ? s.reason : s.on === "place" ? "place" : ""); }
  ask(text: string): void {
    const q = [...text.trim()].slice(0, AH_MAX).join(""); if (!q) return; this.near = ahPlaces(q, this.p.places?.() ?? [], this.p.lang()); const d = caDecide(this.p.pack(), q, this.p.lang());
    // it knows the place but has no approved answer: the way there is the answer; a person stays one tap away
    const way = this.near.length > 0 && d.do === "person" && !d.urgent && d.reason !== "asked_person" && d.reason !== "person_topic";
    this.typed = ""; if (way) this.go({ on: "place" }); else if (d.do === "answer") this.go({ on: "answer", card: d.card }); else if (d.do === "which") this.go({ on: "which", cards: d.cards }); else if (d.do === "person") this.go({ on: "person", reason: d.reason, urgent: d.urgent }); else this.clear();
  }
  act(a: string): boolean {
    if (!a.startsWith("ah:")) return false; const [, what = "", id = ""] = a.split(":");
    if (what === "card" && this.p.pack().cards.some((c) => c.id === id && c.texts[this.p.lang()])) this.go({ on: "answer", card: id });
    else if (what === "ask") this.ask(this.typed); else if (what === "person") this.go({ on: "person", reason: "asked_person", urgent: false }); else if (what === "no") this.go({ on: "person", reason: "not_helped", urgent: false }); else if (what === "again" || what === "yes") this.clear();
    return true;
  }
  input(k: string, v: string): boolean { if (k !== "ah:q") return false; this.typed = [...v].slice(0, AH_MAX).join(""); return true; }

  /** What Read this aloud says: the answer on the screen. */
  spoken(): string { const s = this.state; return s.on === "answer" ? this.p.pack().cards.find((c) => c.id === s.card)?.texts[this.p.lang()]?.answer ?? "" : ""; }
  html(L: AhLook): string {
    const { t } = L, s = this.state, lang = this.p.lang(), cards = this.p.pack().cards.filter((c) => c.texts[lang]), label = `<p class="ah-label">${L.icon("ui-info")}<span>${ahE(t("ah_label"))}</span></p>`;
    const list = (ids: readonly string[]): string => `<div class="ah-list" data-order="alpha">${L.sort(cards.filter((c) => ids.includes(c.id)).map((c) => ({ id: c.id, label: c.texts[lang]!.ask[0]! }))).map((c) => `<button type="button" class="kchoice" data-act="ah:card:${ahE(c.id)}" data-label="${ahE(c.label)}"><span><strong dir="auto">${ahE(c.label)}</strong></span></button>`).join("")}</div>`;
    const btn = (a: string, w: string, cls = "ghost"): string => `<button type="button" class="${cls}" data-act="${a}">${ahE(w)}</button>`, again = btn("ah:again", t("ah_other")), person = btn("ah:person", t("ah_person"));
    const ways = this.near.map((p) => `<button type="button" class="kchoice" data-act="${ahE(p.act)}">${L.icon(p.icon)}<span><strong dir="auto">${ahE(p.label)}</strong></span></button>`).join(""), way = ways ? `<div class="ah-list" data-order="fixed" data-why="most_used">${ways}</div>` : "";
    if (s.on === "place") return `<div class="ah">${label}${way}${person}${again}</div>`;
    if (s.on === "answer") { const c = cards.find((x) => x.id === s.card); if (c) return `<div class="ah">${label}<section class="ah-answer" role="status"><h3 dir="auto">${ahE(c.texts[lang]!.ask[0])}</h3><p dir="auto">${ahE(c.texts[lang]!.answer)}</p>${L.sample ? `<p class="sub">${ahE(t("ah_sample"))}</p>` : ""}${L.aloud?.("answer") ?? ""}</section>${way}
      <p class="ah-q">${ahE(t("ah_helped"))}</p><div class="ah-two">${btn("ah:yes", t("ah_yes"))}${btn("ah:no", t("ah_no"))}</div>${again}</div>`; }
    if (s.on === "which") return `<div class="ah">${label}<h3>${ahE(t("ah_which"))}</h3>${list(s.cards)}${person}${again}</div>`;
    if (s.on === "person") return `<div class="ah"><section class="ah-answer${s.urgent ? " urgent" : ""}" role="${s.urgent ? "alert" : "status"}">${s.reason === "asked_person" || s.reason === "not_helped" || s.reason === "person_topic" || s.urgent ? "" : `<p>${ahE(t("ah_unsure"))}</p>`}<h3>${ahE(t(s.urgent || !L.tickets ? "ah_urgent" : "ah_p_text"))}</h3></section>${L.tickets && !s.urgent ? btn("go:tickets", t("ah_take"), "primary") : ""}${again}</div>`;
    return `<div class="ah">${label}${cards.length ? `<h3>${ahE(t("ah_often"))}</h3>${list(cards.map((c) => c.id))}` : ""}<label class="fld" for="ah-q"><span>${ahE(t("ah_box"))}</span><input id="ah-q" type="text" autocomplete="off" maxlength="${AH_MAX}" data-in="ah:q" aria-label="${ahE(t("ah_box"))}" placeholder="${ahE(cards[0]?.texts[lang]?.ask[0] ?? t("ah_q2"))}" value="${ahE(this.typed)}"></label>
      <p class="sub">${ahE(t("ah_private"))}</p>${btn("ah:ask", t("ppl_qa_ask"), "primary")}${person}</div>`;
  }
}
/** The sample answers of the demo, in every language: labelled, and never shown to a real business's customers. */
export function ahSample(words: Record<string, (k: string) => string>): Pick<CaPack, "cards" | "words"> {
  const parts = (x: string): string[] => x.split(/[,،]\s*/).map((y) => y.trim()).filter(Boolean), langs = Object.keys(words);
  return { cards: [1, 2, 3, 4].map((n) => ({ id: `s${n}`, title: words["en"]?.(`ah_q${n}`) ?? "", by: "sample", article: null, texts: Object.fromEntries(langs.map((l) => { const w = words[l]!; return [l, { ask: [w(`ah_q${n}`), ...parts(w(`ah_k${n}`))], answer: w(`ah_a${n}`) }]; })) })),
    words: Object.fromEntries(langs.map((l) => { const w = words[l]!; return [l, { person: parts(w("ah_w_person")), topics: parts(w("ah_w_topics")), thanks: [], hello: w("ah_label"), which: w("ah_which"), handover: w("ah_p_text"), by: "sample" }]; })) };
}
