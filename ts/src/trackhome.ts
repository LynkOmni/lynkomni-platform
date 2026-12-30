/** The Track home (TRACKING UPDATE, blueprint 72.3; section 7 row 72.9): everything a person waits on in one list, what needs them
 *  first with its one button, then what is in progress (late first), then what ended lately. The rules come only from
 *  catalog/track-home.v1.json (trackhome.generated.ts), the steps only from the shared tracking engine; core/track_home.py is the
 *  reference and contract/vectors/track-home.v1.json proves both agree. Every screen draws the list with trackHomeHtml. */
import { TRACK_HOME } from "./trackhome.generated.js";
import { trackerHtml, trackEta, type TrackLook } from "./trackview.js";
import type { Tracking, View } from "./tracking.js";

export interface HomeItem { ref: string; kind: string; step: string | null; ended: boolean; late: boolean; eta: number | null; at: number | null; inside?: boolean; child_kinds?: readonly string[] }
export interface HomeNeed { act: string; page: string }
export interface HomeRow { ref: string; need: HomeNeed | null; late: boolean }
export type HomeGroup = "needs_you" | "in_progress" | "earlier";
export interface HomeList { groups: Record<HomeGroup, HomeRow[]>; kinds: string[]; kind: string | null }

const TH_DAY = 86400, TH_FAR = 2 ** 52;
type NeedRule = HomeNeed & { unless_child?: string };
const TH_NEEDS = TRACK_HOME.needs as Record<string, Record<string, NeedRule>>;

export function homeNeed(i: HomeItem): HomeNeed | null {
  const n = TH_NEEDS[i.kind]?.[i.step ?? ""];
  if (!n || (n.unless_child !== undefined && (i.child_kinds ?? []).includes(n.unless_child))) return null;
  return { act: n.act, page: n.page };
}
export function homeGroup(i: HomeItem, now: number): HomeGroup | null {
  const recent = i.at !== null && now - i.at <= TRACK_HOME.earlier_days * TH_DAY;
  if (homeNeed(i) && (!i.ended || recent)) return "needs_you";
  if (!i.ended) return "in_progress";
  return recent ? "earlier" : null;
}
const thByRef = (a: HomeItem, b: HomeItem): number => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0);
const thNewest = (a: HomeItem, b: HomeItem): number => (b.at ?? 0) - (a.at ?? 0) || thByRef(a, b);
const thUrgent = (a: HomeItem, b: HomeItem): number => (a.late ? 0 : 1) - (b.late ? 0 : 1) || (a.eta ?? TH_FAR) - (b.eta ?? TH_FAR) || thNewest(a, b);

export function trackHome(items: readonly HomeItem[], now: number, kind: string | null = null): HomeList {
  const listed = items.filter((i) => !i.inside).map((i) => [i, homeGroup(i, now)] as const).filter((x) => x[1] !== null);
  const kinds = [...new Set(listed.map(([i]) => i.kind))].sort();
  const pick = kind !== null && kinds.includes(kind) ? kind : null;
  const groups = {} as HomeList["groups"];
  for (const g of TRACK_HOME.groups) {
    let rows = listed.filter(([i, x]) => x === g && (pick === null || i.kind === pick)).map(([i]) => i).sort(g === "earlier" ? thNewest : thUrgent);
    if (g === "earlier") rows = rows.slice(0, TRACK_HOME.earlier_max);
    groups[g] = rows.map((i) => ({ ref: i.ref, need: g === "needs_you" ? homeNeed(i) : null, late: i.late }));
  }
  return { groups, kinds: kinds.length >= TRACK_HOME.filter_from_kinds ? kinds : [], kind: pick };
}

/** One tracked record of the engine as an item of the list; `ref` is the host's own word for it and never shows. */
export function homeItem(trk: Tracking, kind: string, record: string, ref: string, now: number): HomeItem | null {
  const v = trk.view(kind, record, "person", now);
  if (!v) return null;
  // the promise of a part inside it counts as its own (an order arrives when its delivery does)
  const inner = ((trk.view(kind, record, "customer", now)?.children ?? []) as (View | null)[]).filter((c): c is View => !!c && !c.ended && !!c.eta);
  const etas = [v.eta, ...inner.map((c) => c.eta)].filter((x): x is string => !!x).map((x) => Date.parse(x) / 1000);
  const at = v.steps.reduce<number | null>((m, s) => { const x = s.done && s.at ? Date.parse(s.at) / 1000 : null; return x !== null && (m === null || x > m) ? x : m; }, null);
  return { ref, kind, step: v.step, ended: v.ended, late: v.late || v.risk === "late" || inner.some((c) => c.late), eta: v.ended || !etas.length ? null : Math.min(...etas), at, inside: !!v.parent, child_kinds: (v.children as { kind: string }[]).map((c) => c.kind) };
}

export interface HomeLook extends TrackLook {
  /** the item's name on screen (Order from a shop, say): never an identifier, an address or a phone number */
  title: (ref: string) => string;
  /** the customer's view of the item (customer steps only) */
  view: (ref: string) => View | null;
  /** the host's button classes, and the pages this host can open now: a button never leads nowhere */
  btn: { primary: string; secondary: string };
  can: (page: string) => boolean;
  offline: boolean;
}
const TH_TITLE: Record<HomeGroup, string> = { needs_you: "th_needs_you", in_progress: "trk_in_progress", earlier: "th_earlier" };

/** What the Track page says about one item, as plain words: its step, what comes next and when. */
export function homeSays(v: View, late: boolean, o: { t: HomeLook["t"]; time: HomeLook["time"] }): string {
  const cur = v.steps.find((s) => s.current) ?? v.steps.filter((s) => s.done).pop(), next = v.ended ? undefined : v.steps.find((s) => !s.done);
  const live = [v, ...(v.children as (View | null)[])].find((x) => !!x && !x.ended && !!x.eta), eta = live?.eta ? o.t(live.late ? "trk_late" : "trk_eta", { time: o.time(live.eta) }) : "";
  return [late && !eta ? o.t("trk_late_short") : "", cur ? o.t(cur.label) : "", next ? o.t("th_next", { step: o.t(next.label) }) : "", eta].filter(Boolean).join(" · ");
}
function rowHtml(r: HomeRow, o: HomeLook, open: string | null): string {
  const v = o.view(r.ref);
  if (!v) return "";
  const cur = v.steps.find((s) => s.current) ?? v.steps.filter((s) => s.done).pop(), next = v.ended ? undefined : v.steps.find((s) => !s.done);
  const on = open === r.ref, id = `th-${r.ref}`;
  const sub = [r.late ? o.t("trk_late_short") : "", cur ? o.t(cur.label) : "", next && !r.need ? o.t("th_next", { step: o.t(next.label) }) : ""].filter(Boolean).join(" · ");
  const btn = r.need && o.can(r.need.page) ? `<button type="button" class="${o.btn.primary} th-act" data-act="track:need:${o.esc(r.ref)}">${o.esc(o.t((TRACK_HOME.acts as Record<string, string>)[r.need.act] ?? "th_ticket"))}</button>` : "";
  return `<li class="th-row"><div class="th-line"><button type="button" class="th-open" data-act="track:open:${o.esc(r.ref)}" aria-expanded="${on}" aria-controls="${id}"><span class="th-main"><span class="trk-nm">${o.esc(o.title(r.ref))}</span><span class="trk-sub">${o.esc(sub)}</span></span>${o.chip(v.state)}</button>${btn}</div>
    ${on ? "" : trackEta(v, o)}<div id="${id}"${on ? "" : " hidden"}>${on ? trackerHtml(v, o) : ""}</div></li>`;
}
/** The list: a filter when more than one kind is there, then each group that has something. `open` is the item opened to its steps. */
export function trackHomeHtml(list: HomeList, o: HomeLook, open: string | null = null): string {
  const none = TRACK_HOME.groups.every((g) => !list.groups[g].length);
  const chips = list.kinds.length ? `<div class="th-kinds" data-order="alpha" data-menu="track:kinds" role="group" aria-label="${o.esc(o.t("trk_title"))}">${[null, ...list.kinds].map((k) => `<button type="button"${k === null ? ' data-place="first"' : ""} class="${o.btn.secondary} th-kind" aria-pressed="${list.kind === k}" data-act="track:kind:${k ?? ""}">${o.esc(k === null ? o.t("th_all") : o.t(`trk_k_${k}`))}</button>`).join("")}</div>` : "";
  const groups = TRACK_HOME.groups.filter((g) => list.groups[g].length).map((g) => `<section class="th-group" data-group="${g}" aria-labelledby="th-h-${g}"><h2 id="th-h-${g}">${o.esc(o.t(TH_TITLE[g]))}</h2><ul class="th-list" role="list" data-order="fixed" data-why="most_used">${list.groups[g].map((r) => rowHtml(r, o, open)).join("")}</ul></section>`).join("");
  return `<div class="th">${o.offline ? `<p class="trk-empty" role="status">${o.icon("ui-offline")}<span>${o.esc(o.t("trk_last_known"))}</span></p>` : ""}${chips}${none ? `<p class="trk-empty">${o.icon("ui-info")}<span>${o.esc(o.t("trk_none"))}</span></p>` : groups}</div>`;
}
