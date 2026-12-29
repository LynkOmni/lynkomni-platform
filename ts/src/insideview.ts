/** The pages of maps inside buildings on LynkMap (MAP 51): what a visitor sees on a building's card, and where the organisation opens its layout. The picture is LynkLayout's own
 *  (ts/src/plandraw.ts); the way is laid over it. Rules: ts/src/mapinside.ts. Words mp_in_ (web/map) and pp_ (web/office). */
import { MAP_REG } from "./map.generated.js";
import { LiveInside } from "./mapinside.js";
import type { InGood, InWay } from "./mapinside.js";
import { LAYOUTS } from "./layouts.generated.js";
import { PlacePlan } from "./placeplan.js";
import type { PpPart } from "./placeplan.js";
import { plfRead } from "./planfile.js";
import { pdBox, pdName, pdSvg } from "./plandraw.js";

export interface IvHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; locale: () => string; km: (m: number) => string; long: (s: number) => string; typed: Record<string, string>; list: (l: string[]) => string;
  btn: (act: string, text: string, o?: { main?: boolean; on?: boolean; id?: string }) => string; field: (id: string, label: string, hint: string) => string; select: (id: string, label: string, list: readonly (readonly [string, string])[], value: string) => string;
}
const ivU = (m: number): number => Math.round((m * 100) / LAYOUTS.unit_cm);
export class InsideView {
  /** The buildings that are open on the map, by the place they stand at. */
  readonly live = new LiveInside({ role: () => "owner", has: () => true });
  private to = ""; private at = ""; private floor = 0; private flat = false; private said = ""; private mine = new Map<string, { plan: PlacePlan; hide: Set<string>; goods: string; lost: string[] }>(); private note = "";
  constructor(private h: IvHost) {}
  private X = (k: string, v?: Record<string, string | number>): string => this.h.esc(this.h.t(k, v));
  private m = (n: number): string => new Intl.NumberFormat(this.h.locale(), { style: "unit", unit: "meter", unitDisplay: "short" }).format(n);
  /** The word for a part that has no name of its own. */
  private kinds = (P: PlacePlan) => (p: PpPart): string => (p.kind === "thing" && !["wall", "walkway", "front"].includes(p.what) && !(p.what === "object" && (p.obj ?? "other") === "other") ? pdName(P, p, this.h.t) : "");
  private floors(P: PlacePlan): string { return P.floors.length > 1 ? `<div class="mp-row" role="group">${P.floors.map((f, i) => this.h.btn(`in-floor:${i}`, f, { on: i === this.floor })).join("")}</div>` : ""; }
  private picture(P: PlacePlan, w: InWay | null, label: string): string {
    P.floor = Math.min(this.floor, Math.max(0, P.floors.length - 1)); const legs: string[] = []; let run: string[] = []; for (const [i, p] of (w?.points ?? []).entries()) { if (p.floor === P.floor) run.push(`${run.length ? "L" : "M"}${Math.round(p.x)} ${Math.round(p.y)}`); if (p.floor !== P.floor || i === w!.points.length - 1) { if (run.length > 1) legs.push(run.join("")); run = []; } }
    const B = pdBox(P, 30);
    const ends = w ? ([[w.points[0]!, "in-a"], [w.points.at(-1)!, "in-b"]] as const).filter(([p]) => p.floor === P.floor).map(([p, c]) => (c === "in-a" ? `<circle class="in-a" cx="${Math.round(p.x)}" cy="${Math.round(p.y)}" r="${Math.round(B.w / 60)}"/>` : `<path class="in-b" d="M0 0l-12-20a13 13 0 1 1 24 0z" transform="translate(${Math.round(p.x)} ${Math.round(p.y)}) scale(${(B.w / 600).toFixed(2)})"/>`)).join("") : "";
    const svg = pdSvg(P, { t: (k, v) => (k === "pp_wall" ? "" : this.h.t(k, v)), big: Math.max(1, B.w / 400), esc: this.h.esc, num: (n) => new Intl.NumberFormat(this.h.locale()).format(n), see: true, box: B, ...(this.to && w ? { found: this.to } : {}) }, 100, label); return `<div class="in-pic pp" tabindex="0" role="region" aria-label="${this.h.esc(label)}">${svg.replace("</svg>", `${legs.map((d) => `<path class="in-way" d="${d}" style="stroke-width:${Math.round(B.w / 130)}"/>`).join("")}${ends}</svg>`)}</div>`;
  }
  /** For somebody who looks at a place: only what its organisation shows. */
  html(place: string, name: string): string {
    const P = this.live.seen(place); if (!P) return ""; if (this.at !== place) { this.at = place; this.to = ""; this.floor = 0; this.flat = false; this.said = ""; delete this.h.typed["in-find"]; delete this.h.typed["in-from"]; }
    const K = this.kinds(P), T = this.h.t, got = this.said ? this.live.find(place, this.said, K) : [], from = this.h.typed["in-from"] ?? "", w = this.to ? this.live.way(place, this.to, from || null, this.flat, K) : null, goal = P.part(this.to), title = goal ? P.title(goal) || K(goal) : "";
    const named = P.parts.map((p): [string, string] => [p.id, P.title(p) || K(p)]).filter(([i, n], k, l) => n && i !== this.to && l.findIndex((x) => x[1] === n) === k).sort((a, b) => a[1].localeCompare(b[1], this.h.locale())), many = P.floors.length > 1;
    const say = (s: InWay["steps"][number]): string => (s.k === "there" ? this.X("mp_arrived_at", { place: title }) : s.k === "stairs" || s.k === "lift" ? `${this.X(s.k === "stairs" ? "pp_stairs" : "pp_lift")}<small>${this.h.esc(P.floors[s.to!] ?? "")}</small>` : `${this.X(s.k === "left" ? "mp_d_left" : s.k === "right" ? "mp_d_right" : "mp_d_go_on")}<small>${[s.by ?? "", this.m(s.m)].filter(Boolean).map(this.h.esc).join(" · ")}</small>`);
    return `<details id="mpInside"${this.said || this.to ? " open" : ""}><summary>${this.X("mp_in_h")}</summary>${this.h.field("in-find", T("mp_bz_what"), "")}<div class="mp-row">${this.h.btn("in-find", T("mp_find"), { main: true })}</div>${got.map((f) => `<button type="button" class="mp-opt" data-act="map:in-to:${this.h.esc(f.part)}"><span>${this.h.esc(f.good || f.name)}<small>${[f.good ? f.name : "", many ? P.floors[f.floor] ?? "" : ""].filter(Boolean).map(this.h.esc).join(" · ")}</small></span></button>`).join("")}${this.said && !got.length ? `<p role="status">${this.X("mp_bz_none")}</p>` : ""}${this.to ? `${this.h.select("in-from", T("mp_from"), [["", K(this.live.doors(place)[0]!)], ...named.filter(([i]) => !this.live.doors(place).some((d) => d.id === i))], from)}<div class="mp-row">${this.h.btn("in-flat", T("mp_in_flat"), { on: this.flat })}</div>${w ? `<p role="status"><b>${this.h.esc(`${title} · ${this.m(w.m)} · ${this.h.long(Math.max(60, w.s))}`)}</b></p>` : `<p role="status">${this.X("mp_in_no")}</p>`}` : ""}${this.floors(P)}${this.picture(P, w, `${T("mp_in_h")}: ${name}`)}${w ? `<ol class="mp-steps" data-order="fixed" data-why="steps">${w.steps.map((s) => `<li><span>${say(s)}</span></li>`).join("")}</ol><p class="mp-sub">${this.X("mp_in_note")}</p>` : ""}</details>`;
  }
  /** For the organisation: its buildings, the layout of each, what stays hidden, and where its goods stand. */
  own(places: readonly { id: string; name: string }[]): string {
    const T = this.h.t, id = places.some((p) => p.id === this.h.typed["in-place"]) ? this.h.typed["in-place"]! : places[0]?.id ?? "", m = this.mine.get(id), on = !!this.live.seen(id), named = m ? m.plan.parts.map((p): [string, string] => [p.id, m.plan.title(p) || this.kinds(m.plan)(p)]).filter(([, n]) => n).sort((a, b) => a[1].localeCompare(b[1], this.h.locale())) : [];
    if (m) this.h.typed["in-goods"] ??= m.goods; const note = this.note ? `<p role="status" class="mp-said">${this.h.esc(this.note)}</p>` : "";
    return `<p class="mp-sub">${this.X("mp_in_s")}</p>${note}${places.length ? this.h.select("in-place", T("mp_in_h"), places.map((p) => [p.id, p.name] as const), id) : ""}<label class="mp-file"><span>${this.X("mp_k_choose")}</span><input type="file" data-map-inside accept=".json,.layout"></label>${m ? `${this.floors(m.plan)}${this.picture(m.plan, null, m.plan.name)}${m.plan.ok ? `<fieldset class="in-hide"><legend>${this.X("mp_in_hide")}</legend>${named.map(([i, n]) => `<label><input type="checkbox" data-in="map:in-hide:${this.h.esc(i)}" value="${this.h.esc(i)}"${m.hide.has(i) ? " checked" : ""}> <span data-names="off">${this.h.esc(n)}</span></label>`).join("")}</fieldset><label for="mp-in-goods">${this.X("mp_in_goods")}</label><textarea id="mp-in-goods" class="mp-inp mp-area" data-in="map:in-goods" rows="4" data-draft="map-in-goods" placeholder="${this.X("mp_in_goods_eg")}" aria-describedby="mp-in-goods-s">${this.h.esc(this.h.typed["in-goods"] ?? "")}</textarea><p class="mp-sub" id="mp-in-goods-s">${this.X("mp_in_goods_s")}</p>${m.lost.length ? `<p role="status">${this.X("mp_in_lost", { list: this.h.list(m.lost) })}</p>` : ""}<div class="mp-row">${this.h.btn(`in-on:${id}`, T("mp_v_show"), { main: true })}${on ? this.h.btn(`in-off:${id}`, T("mp_v_hide")) : ""}</div>` : `<div class="mp-row">${this.h.btn(`in-ok:${id}`, T("pp_confirm"), { main: true })}</div>`}` : ""}`;
  }
  act(k: string, v: string): void {
    this.note = ""; const m = this.mine.get(v);
    if (k === "in-find") { this.said = (this.h.typed["in-find"] ?? "").trim(); this.to = ""; } else if (k === "in-to") { this.to = v; this.said = ""; this.floor = this.live.doors(this.at)[0]?.floor ?? 0; } else if (k === "in-flat") this.flat = !this.flat; else if (k === "in-floor") this.floor = Number(v);
    else if (k === "in-ok" && m) m.plan.confirm("me");
    else if (k === "in-on" && m) { const r = this.live.show("me", v, m.plan, "me", [...m.hide]); if (!r.ok) { this.note = this.h.t(r.why === "no_door" ? "mp_in_door" : "mp_in_bad"); return; } m.goods = this.h.typed["in-goods"] ?? ""; m.lost = this.live.goods("me", v, ivGoods(m.goods), "me").left; this.note = this.h.t("mp_v_shown"); }
    else if (k === "in-off") { this.live.close("me", v, "me"); this.note = this.h.t("mp_v_hidden"); }
  }
  /** Whether the page draws itself again after this. */
  input(k: string, v: string): boolean { if (k.startsWith("in-hide:")) { const m = this.mine.get(this.h.typed["in-place"] ?? [...this.mine.keys()][0] ?? ""), id = k.slice(8); if (m && !m.hide.delete(id)) m.hide.add(id); return false; } if (k === "in-place") { delete this.h.typed["in-goods"]; this.floor = 0; this.note = ""; return !!v; } return k === "in-from"; }
  /** A layout from a file: read by LynkLayout's own rules, and confirmed anew before anybody sees it. */
  file(text: string, place: string): void { const b = plfRead(text); if (!b) { this.note = this.h.t("mp_in_bad"); return; } const P = new PlacePlan(); P.b = b; this.samples.delete(place); this.mine.set(place, { plan: P, hide: new Set(), goods: "", lost: [] }); this.floor = 0; this.note = ""; delete this.h.typed["in-goods"]; }
  /** The sample building of the emulator: a shop on two floors. */
  private samples = new Map<string, string>();
  sample(place: string, t: (k: string) => string): void {
    const was = this.samples.get(place); if (was === this.h.locale() || (this.mine.has(place) && !was)) return; this.samples.set(place, this.h.locale()); this.said = ""; this.to = ""; const P = new PlacePlan(), put = (what: string, name: string, x: number, y: number, w: number, d: number, floor = 0): void => { P.b.parts.push({ id: `p${P.b.parts.length + 1}`, kind: "thing", name, x: ivU(x), y: ivU(y), turn: 0, lock: false, section: "s0", seats: [], walks: [], bend: 0, gap: 0, by: "letter", from: 0, chairs: 0, shape: "long", size: 100, whole: false, room: 0, w: ivU(w), h: ivU(d), what: what as PpPart["what"], marks: {}, ...(what === "object" ? { obj: "other" } : {}), floor }); };
    P.b.name = t("mp_in_h"); P.b.floors = ["0", "1"]; for (const f of [0, 1]) { put("wall", "", 0, -9, 24, 0.3, f); put("wall", "", -12, 0, 0.3, 18, f); put("wall", "", 12, 0, 0.3, 18, f); put("wall", "", 0, 9, 24, 0.3, f); put("stairs", "", -10, 5.5, 2, 3, f); put("lift", "", 10, -7, 2, 2, f); }
    const what = t("mp_bz_hint").split(/[,،、，]\s*/); put("door", "", 0, 9, 2.4, 0.5); put("bar", "", 4.5, 5.5, 5, 1); what.slice(0, 3).forEach((w, i) => put("object", w, -6 + i * 6, -6.5, 4, 1.2)); for (const [i, y] of [-3, 0].entries()) for (const x of [-5.5, 3.5]) put("object", String(i * 2 + (x > 0 ? 2 : 1)), x, y, 7, 1);
    put("toilet", "", -9.5, -6, 3, 2.4, 1); for (const x of [-4, 4]) put("object", x < 0 ? "5" : "6", x, 0, 6, 1.2, 1); put("wall", "", 6, 4, 8, 0.3, 1); put("wall", "", 2, 6.5, 0.3, 5, 1); put("object", "7", 8, 7, 4, 2, 1);
    P.b.ok = true; const hide = new Set([P.b.parts.at(-1)!.id]), goods = what.slice(0, 3).map((w) => `${w}: ${w}`).join("\n"); this.mine.set(place, { plan: P, hide, goods, lost: [] }); this.live.show("me", place, P, "me", [...hide]); this.live.goods("me", place, ivGoods(goods), "me");
  }
}
/** "Bread: Bakery", one on each line. */
export const ivGoods = (text: string): InGood[] => text.split(/\r?\n/).map((l) => /^(.*?)\s*[:：]\s*(.+)$/.exec(l.trim())).filter((m) => !!m && !!m[1]).slice(0, MAP_REG.inside.goods_most + 1).map((m) => ({ name: m![1]!, at: m![2]!.trim() }));
