/** The Track home (TRACKING UPDATE, blueprint 72.3; section 7 row 72.9): everything a person waits on in one list, what needs them
 *  first with its one button, then what is in progress (late first), then what ended lately. The rules come only from
 *  catalog/track-home.v1.json (trackhome.generated.ts), the steps only from the shared tracking engine; core/track_home.py is the
 *  reference and contract/vectors/track-home.v1.json proves both agree. Every screen draws the list with trackHomeHtml. */
import { TRACK_HOME } from "./trackhome.generated.js";
import { trackerHtml, trackEta } from "./trackview.js";
const TH_DAY = 86400, TH_FAR = 2 ** 52;
const TH_NEEDS = TRACK_HOME.needs;
export function homeNeed(i) {
    const n = TH_NEEDS[i.kind]?.[i.step ?? ""];
    if (!n || (n.unless_child !== undefined && (i.child_kinds ?? []).includes(n.unless_child)))
        return null;
    return { act: n.act, page: n.page };
}
export function homeGroup(i, now) {
    const recent = i.at !== null && now - i.at <= TRACK_HOME.earlier_days * TH_DAY;
    if (homeNeed(i) && (!i.ended || recent))
        return "needs_you";
    if (!i.ended)
        return "in_progress";
    return recent ? "earlier" : null;
}
const thByRef = (a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0);
const thNewest = (a, b) => (b.at ?? 0) - (a.at ?? 0) || thByRef(a, b);
const thUrgent = (a, b) => (a.late ? 0 : 1) - (b.late ? 0 : 1) || (a.eta ?? TH_FAR) - (b.eta ?? TH_FAR) || thNewest(a, b);
export function trackHome(items, now, kind = null) {
    const listed = items.filter((i) => !i.inside).map((i) => [i, homeGroup(i, now)]).filter((x) => x[1] !== null);
    const kinds = [...new Set(listed.map(([i]) => i.kind))].sort();
    const pick = kind !== null && kinds.includes(kind) ? kind : null;
    const groups = {};
    for (const g of TRACK_HOME.groups) {
        let rows = listed.filter(([i, x]) => x === g && (pick === null || i.kind === pick)).map(([i]) => i).sort(g === "earlier" ? thNewest : thUrgent);
        if (g === "earlier")
            rows = rows.slice(0, TRACK_HOME.earlier_max);
        groups[g] = rows.map((i) => ({ ref: i.ref, need: g === "needs_you" ? homeNeed(i) : null, late: i.late }));
    }
    return { groups, kinds: kinds.length >= TRACK_HOME.filter_from_kinds ? kinds : [], kind: pick };
}
/** One tracked record of the engine as an item of the list; `ref` is the host's own word for it and never shows. */
export function homeItem(trk, kind, record, ref, now) {
    const v = trk.view(kind, record, "person", now);
    if (!v)
        return null;
    // the promise of a part inside it counts as its own (an order arrives when its delivery does)
    const inner = (trk.view(kind, record, "customer", now)?.children ?? []).filter((c) => !!c && !c.ended && !!c.eta);
    const etas = [v.eta, ...inner.map((c) => c.eta)].filter((x) => !!x).map((x) => Date.parse(x) / 1000);
    const at = v.steps.reduce((m, s) => { const x = s.done && s.at ? Date.parse(s.at) / 1000 : null; return x !== null && (m === null || x > m) ? x : m; }, null);
    return { ref, kind, step: v.step, ended: v.ended, late: v.late || v.risk === "late" || inner.some((c) => c.late), eta: v.ended || !etas.length ? null : Math.min(...etas), at, inside: !!v.parent, child_kinds: v.children.map((c) => c.kind) };
}
const TH_TITLE = { needs_you: "th_needs_you", in_progress: "trk_in_progress", earlier: "th_earlier" };
function rowHtml(r, o, open) {
    const v = o.view(r.ref);
    if (!v)
        return "";
    const cur = v.steps.find((s) => s.current) ?? v.steps.filter((s) => s.done).pop(), next = v.ended ? undefined : v.steps.find((s) => !s.done);
    const on = open === r.ref, id = `th-${r.ref}`;
    const sub = [r.late ? o.t("trk_late_short") : "", cur ? o.t(cur.label) : "", next && !r.need ? o.t("th_next", { step: o.t(next.label) }) : ""].filter(Boolean).join(" · ");
    const btn = r.need && o.can(r.need.page) ? `<button type="button" class="${o.btn.primary} th-act" data-act="track:need:${o.esc(r.ref)}">${o.esc(o.t(TRACK_HOME.acts[r.need.act] ?? "th_ticket"))}</button>` : "";
    return `<li class="th-row"><div class="th-line"><button type="button" class="th-open" data-act="track:open:${o.esc(r.ref)}" aria-expanded="${on}" aria-controls="${id}"><span class="th-main"><span class="trk-nm">${o.esc(o.title(r.ref))}</span><span class="trk-sub">${o.esc(sub)}</span></span>${o.chip(v.state)}</button>${btn}</div>
    ${on ? "" : trackEta(v, o)}<div id="${id}"${on ? "" : " hidden"}>${on ? trackerHtml(v, o) : ""}</div></li>`;
}
/** The list: a filter when more than one kind is there, then each group that has something. `open` is the item opened to its steps. */
export function trackHomeHtml(list, o, open = null) {
    const none = TRACK_HOME.groups.every((g) => !list.groups[g].length);
    const chips = list.kinds.length ? `<div class="th-kinds" data-order="alpha" data-menu="track:kinds" role="group" aria-label="${o.esc(o.t("trk_title"))}">${[null, ...list.kinds].map((k) => `<button type="button"${k === null ? ' data-place="first"' : ""} class="${o.btn.secondary} th-kind" aria-pressed="${list.kind === k}" data-act="track:kind:${k ?? ""}">${o.esc(k === null ? o.t("th_all") : o.t(`trk_k_${k}`))}</button>`).join("")}</div>` : "";
    const groups = TRACK_HOME.groups.filter((g) => list.groups[g].length).map((g) => `<section class="th-group" data-group="${g}" aria-labelledby="th-h-${g}"><h2 id="th-h-${g}">${o.esc(o.t(TH_TITLE[g]))}</h2><ul class="th-list" role="list" data-order="fixed" data-why="most_used">${list.groups[g].map((r) => rowHtml(r, o, open)).join("")}</ul></section>`).join("");
    return `<div class="th">${o.offline ? `<p class="trk-empty" role="status">${o.icon("ui-offline")}<span>${o.esc(o.t("trk_last_known"))}</span></p>` : ""}${chips}${none ? `<p class="trk-empty">${o.icon("ui-info")}<span>${o.esc(o.t("trk_none"))}</span></p>` : groups}</div>`;
}
