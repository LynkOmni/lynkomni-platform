/** The picture of a LynkLayout (ts/src/placeplan.ts), the same for who makes it and who chooses in it (locked as SEAT, owner 25 December 2026). Plain SVG in the page's own colours;
 *  numbers stay upright however a part is turned, and the picture never flips in a language that is read from the right. Words come from the page. */
import { LAYOUTS } from "./layouts.generated.js";
import { ppAround, ppBox, ppChairs, ppSeats, ppTable } from "./placeplan.js";
import type { PlacePlan, PpPart, PpPlace, PpThing } from "./placeplan.js";

export interface PdBox { x: number; y: number; w: number; h: number }
export interface PdLook {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string;
  /** The parts that are chosen, the attributes of a part, and of a place that can be pressed. */
  on?: ReadonlySet<string>; part?: (p: PpPart) => string; press?: (x: PpPlace) => { act: string; label: string } | null; state?: (x: PpPlace) => "" | "taken" | "yours";
  /** Round buttons on the one chosen part; how many of the layout's steps one pixel shows. */ handles?: boolean; unit?: number;
  /** Who chooses sees no removed places; guests at a table; a table that is found; how many are left in an open area. */ see?: boolean; guests?: (table: string) => number | null; found?: string; area?: (p: PpPart) => string;
  box?: PdBox; guides?: { x: number | null; y: number | null };
}
export const PD_THINGS: readonly PpThing[] = ["stage", "screen", "dance", "field", "bar", "food", "cake", "music", "door", "exit", "toilet", "walkway", "wall"];
/** The words a layout builds from its parts, for the pages that carry only the words they name. */
export const PD_WORDS = ["pp_stage", "pp_screen", "pp_dance", "pp_field", "pp_bar", "pp_food", "pp_cake", "pp_music", "pp_door", "pp_exit", "pp_toilet", "pp_walkway", "pp_wall", "pp_front"] as const;
export const pdColour = (n: number): string => LAYOUTS.colours[n % LAYOUTS.colours.length]!;
export function pdEdge(P: PlacePlan): PdBox { const l = P.parts.map(ppAround); if (!l.length) return { x: -300, y: -200, w: 600, h: 400 }; const x = Math.min(...l.map((b) => b.x0)), y = Math.min(...l.map((b) => b.y0)); return { x, y, w: Math.max(...l.map((b) => b.x1)) - x, h: Math.max(...l.map((b) => b.y1)) - y }; }
export function pdBox(P: PlacePlan, m = 50): PdBox { const e = pdEdge(P); return { x: e.x - m, y: e.y - m, w: e.w + 2 * m, h: e.h + 2 * m }; }
/** A small picture of each kind of part, for its button. */
const PD_ICON: Record<string, string> = { rows: "M3 3h5v5H3zM10 3h5v5h-5zM17 3h5v5h-5zM3 12h5v5H3zM10 12h5v5h-5zM17 12h5v5h-5z", round: "M12.5 5a5.5 5.5 0 1 0 .1 0zM12.5 1v1M12.5 19v1M3 10.5h1M21 10.5h1", long: "M3 7h19v7H3zM6 3h2M12 3h2M18 3h2M6 18h2M12 18h2M18 18h2", area: "M3 3h19v15H3zM8 11h.1M12.5 8h.1M17 12h.1", stage: "M2 5h21v9H2zM5 18h15", screen: "M2 5h21v4H2zM7 17h11", dance: "M4 3h8v8H4zM12 11h8v8h-8z", field: "M2 3h21v15H2zM12.5 3v15", door: "M6 19V2h12v17M3 19h19M15 11h.1", exit: "M4 19V2h9v17M10 11h12M18 7l4 4l-4 4", cake: "M4 10h17v9H4zM12.5 10V5M12.5 2v.1", music: "M9 17V4l11-2v13M9 17a3 2.5 0 1 1-1-2M20 15a3 2.5 0 1 1-1-2", other: "M3 5h19v11H3z" };
export const pdIcon = (k: string): string => `<svg class="pp-ic" width="25" height="21" viewBox="0 0 25 21" aria-hidden="true"><path d="${PD_ICON[k] ?? PD_ICON["other"]!}"/></svg>`;
export const pdWheel = (cls = ""): string => `<g class="pp-wc${cls}"><circle cx="-1" cy="-8" r="1.6"/><path d="M-1-4V2H5L7 7M-1-1H4M-4-1A5.5 5.5 0 1 0 4 6"/></g>`;
/** What a thing is called: its own name, or what it is. */
export const pdName = (P: PlacePlan, p: PpPart, t: PdLook["t"]): string => P.title(p) || t(p.kind === "thing" ? `pp_${p.what}` : p.kind === "rows" ? "pp_rows" : p.kind === "area" ? "pp_area" : "pp_round_table");

function pdPart(P: PlacePlan, p: PpPart, L: PdLook, tiny: boolean, places: readonly PpPlace[]): string {
  const b = ppBox(p), sec = P.sec(p), c = pdColour(sec?.colour ?? 0), up = -p.turn, on = !!L.on?.has(p.id), e = L.esc, name = pdName(P, p, L.t), attrs = L.part?.(p) ?? ""; let h = "";
  const word = (x: number, y: number, s: string, size = 13, cls = ""): string => `<text transform="translate(${x} ${y}) rotate(${up})" font-size="${size}"${cls ? ` class="${cls}"` : ""}>${e(s)}</text>`;
  if (p.kind === "thing") {
    const cls = p.what === "stage" || p.what === "screen" ? "pp-dark" : p.what === "field" ? "pp-grass" : p.what === "dance" || p.what === "walkway" ? "pp-soft" : p.what === "exit" ? "pp-exit" : p.what === "wall" ? "pp-wall" : "pp-obj", ink = cls === "pp-dark" ? " pp-on-dark" : cls === "pp-exit" || cls === "pp-grass" ? " pp-on-exit" : "";
    h = p.what === "cake" ? `<circle r="${p.w / 2}" class="pp-cake"/><circle r="${Math.max(2, p.w / 2 - 5)}" class="pp-cake-in"/>` : `<rect x="${b.x0}" y="${b.y0}" width="${p.w}" height="${p.h}" rx="${p.what === "wall" ? 2 : p.what === "door" || p.what === "exit" ? 5 : 12}" class="${cls}"/>`;
    const tall = p.w < name.length * 8 && p.h > p.w, room = (tall ? p.h : p.w) - 10, size = Math.min(p.what === "exit" ? 13 : 15, Math.max(7, (room / Math.max(1, name.length)) * 1.7)); h += p.what === "wall" ? word(0, 18, name) : `<text transform="rotate(${tall ? -90 : up})" font-size="${size.toFixed(1)}" class="pp-b${ink}">${e(name)}</text>`;
  } else if (p.kind === "area") h = `<rect x="${b.x0}" y="${b.y0}" width="${p.w}" height="${p.h}" rx="16" class="pp-area" style="fill:${c};stroke:${c}"/>${word(0, -12, name, 20, "pp-b")}${word(0, 14, L.area?.(p) ?? L.t("pp_n_places", { n: L.num(p.room) }), 15)}`;
  else {
    const seats = p.kind === "rows" ? ppSeats(p).map((q) => ({ k: `${q.r}-${q.no}`, x: q.x, y: q.y, r: q.r, no: q.no })) : ppChairs(p).map(([x, y], i) => ({ k: String(i + 1), x, y, r: 0, no: i + 1 })), chair = p.kind === "table", own = new Map(places.map((x) => [x.id, x])), sat = chair ? L.guests?.(p.id) ?? null : null;
    if (chair) {
      const T = ppTable(p), whole = p.whole && !!L.see, all = [...own.values()], st = L.found === p.id || (whole && all.length > 0 && all.every((x) => L.state?.(x) === "yours")) ? " pp-mine" : whole && all.some((x) => L.state?.(x) === "taken") ? " pp-off" : "", small = p.shape === "round" && T.w / 2 < 34, nm = small ? (/\d+$/.exec(name)?.[0] ?? name.slice(0, 4)) : name, ink = st === " pp-mine" ? " pp-on-dark" : "";
      h = `${p.shape === "round" ? `<circle r="${T.w / 2}" class="pp-table${st}" style="stroke:${c}"/>` : `<rect x="${-T.w / 2}" y="${-T.h / 2}" width="${T.w}" height="${T.h}" rx="10" class="pp-table${st}" style="stroke:${c}"/>`}${word(0, sat === null ? 0 : -7, nm, small ? 14 : 13, `pp-b${ink}`)}${sat === null ? "" : word(0, 9, L.t("gv_of", { a: L.num(sat), b: L.num(p.chairs) }), 12, ink.trim())}`;
    } else {
      h = L.see && !P.title(p) ? "" : word(0, b.y0 + 11, name, 15, "pp-b"); const rows = new Map<number, typeof seats>(); for (const q of seats) (rows.get(q.r) ?? rows.set(q.r, []).get(q.r)!).push(q);
      for (const [r, l] of rows) { const n = P.row_name(p, r), a = l[0]!, z = l.at(-1)!; h += word(Math.round(a.x - 29), Math.round(a.y), n, 12, "pp-dim") + (l.length > 1 ? word(Math.round(z.x + 29), Math.round(z.y), n, 12, "pp-dim") : ""); }
    }
    for (const q of seats) {
      const id = `${p.id}:${q.k}`, mark = p.marks[q.k] ?? "", x = Math.round(q.x), y = Math.round(q.y); if (mark === "gone") { if (!L.see) h += `<g data-pl="${id}"><rect x="${x - 14}" y="${y - 14}" width="28" height="28" rx="8" class="pp-gone"/></g>`; continue; }
      const place = own.get(id)!, st = L.state?.(place) ?? "", off = mark === "closed" || st === "taken", mine = st === "yours", pr = L.press?.(place) ?? null, half = chair ? 10 : 14, full = sat !== null && sat >= q.no;
      h += `<g class="pp-place" data-pl="${id}"${pr ? ` ${pr.act} role="button" tabindex="0" aria-label="${e(pr.label)}" aria-pressed="${mine}"` : ""}><rect x="${x - half}" y="${y - half}" width="${2 * half}" height="${2 * half}" rx="${chair ? 10 : 8}" class="${mine ? "pp-mine" : off ? "pp-off" : mark === "sofa" ? "pp-sofa" : "pp-seat"}"${mine || off ? "" : ` style="stroke:${c}${full || mark === "sofa" ? `;fill:${c}` : ""}"`}/>${mark === "wheelchair" ? `<g transform="translate(${x} ${y}) rotate(${up})${chair ? " scale(.75)" : ""}">${pdWheel(mine || full ? " pp-wc-on" : off ? " pp-wc-off" : "")}</g>` : chair || tiny ? "" : off ? `<path d="M${x - 6} ${y - 6}l12 12m0-12l-12 12" class="pp-x"/>` : word(x, y, p.by === "vehicle" ? place.label.replace(/^\d+/, "") : L.num(q.no), 12, `pp-b${mine ? " pp-on-dark" : ""}`)}</g>`;
    }
  }
  const ring = on || L.found === p.id ? `<rect x="${b.x0 - 5}" y="${b.y0 - 5}" width="${b.w + 10}" height="${b.h + 10}" rx="16" class="pp-ring"/>` : "";
  return `<g class="pp-part${on ? " pp-on" : ""}${p.lock ? " pp-lock" : ""}" data-pp="${p.id}" transform="translate(${p.x} ${p.y}) rotate(${p.turn})"${attrs}>${p.kind === "rows" ? `<rect x="${b.x0}" y="${b.y0}" width="${b.w}" height="${b.h}" rx="14" class="pp-block${L.see ? " pp-clear" : ""}" style="fill:${c}"/>` : ""}${h}${ring}${on && L.on!.size === 1 && L.handles && !p.lock ? pdHandles(p, L.unit ?? 1) : ""}</g>`;
}
/** Round buttons on the chosen part, each with its own work: wider, deeper, the curve, the size of a table, a copy, and turning. They stay the same size on the screen. */
function pdHandles(p: PpPart, k: number): string {
  const b = ppBox(p), z = Math.min(12 * k, 40), o = Math.max(6, 15 * k), at = (h: string, x: number, y: number, d: string): string => `<g class="pp-h" data-h="${h}" transform="translate(${Math.round(x)} ${Math.round(y)})"><circle r="${(22 * k).toFixed(1)}" class="pp-h-tap"/><circle r="${z.toFixed(1)}" style="stroke-width:${(2 * k).toFixed(1)}"/><path transform="scale(${(z / 12).toFixed(2)})" d="${d}"/></g>`, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
  return `${at("wide", b.x1 + o, cy, "M-6 0H6M-3-3L-6 0L-3 3M3-3L6 0L3 3")}${p.kind === "table" || p.what === "cake" ? "" : at("deep", cx, b.y1 + o, "M0-6V6M-3-3L0-6L3-3M-3 3L0 6L3 3")}${p.kind === "rows" ? at("bend", cx, b.y0 - o, "M-6-3Q0 6 6-3") : ""}${p.kind === "table" ? at("size", b.x1 + o, b.y1 + o, "M-5-5L5 5M-5-1V-5H-1M5 1V5H1") : ""}${at("copy", b.x0 - o, b.y1 + o, "M-6 0H6M0-6V6")}${at("turn", b.x1 + o, b.y0 - o, "M5-2A5.5 5.5 0 1 0 5 3M5-7V-2H0")}`;
}
/** What is inside the picture. What lies under others comes first, the chosen part last. */
export function pdInner(P: PlacePlan, L: PdLook): string {
  const tiny = P.parts.reduce((n, p) => n + (p.kind === "rows" ? p.seats.reduce((a, x) => a + x, 0) : p.chairs), 0) > 2500, low = (p: PpPart): number => (L.on?.has(p.id) ? 2 : p.what === "walkway" || p.what === "dance" ? 0 : 1), B = L.box ?? pdBox(P), g = L.guides, by = new Map<string, PpPlace[]>(); for (const x of P.places()) (by.get(x.part) ?? by.set(x.part, []).get(x.part)!).push(x);
  return `${[...P.parts].sort((a, b) => low(a) - low(b)).map((p) => pdPart(P, p, L, tiny, by.get(p.id) ?? [])).join("")}${g?.x != null ? `<path class="pp-guide" d="M${g.x} ${B.y}V${B.y + B.h}"/>` : ""}${g?.y != null ? `<path class="pp-guide" d="M${B.x} ${g.y}H${B.x + B.w}"/>` : ""}`;
}
/** The size on the page: all of it fits first, never larger than 1.4 pixels for a step; zoom makes it larger from there. */
export function pdSvg(P: PlacePlan, L: PdLook, zoom: number, label = ""): string { const B = L.box ?? pdBox(P); return `<svg class="pp-svg" dir="ltr" viewBox="${B.x} ${B.y} ${B.w} ${B.h}" style="inline-size:min(${zoom}%, ${Math.round((B.w * 1.4 * zoom) / 100)}px)" role="group" aria-label="${L.esc(label)}">${pdInner(P, L)}</svg>`; }
/** A small picture for a template. */
export function pdMini(P: PlacePlan, L: Pick<PdLook, "t" | "esc" | "num">): string { const e = pdEdge(P); return `<svg class="pp-mini" dir="ltr" viewBox="${e.x - 14} ${e.y - 14} ${e.w + 28} ${e.h + 28}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${pdInner(P, L).replace(/ data-p[pl]="[^"]*"/g, "")}</svg>`; }
/** What the colours mean, with the price of each section. */
export function pdKey(P: PlacePlan, L: PdLook, price: (n: number) => string): string {
  const used = new Set(P.parts.filter((p) => p.kind !== "thing").map((p) => p.section)), l = P.sections.filter((s) => used.has(s.id)), row = (dot: string, w: string): string => `<li>${dot}<span>${L.esc(w)}</span></li>`, dot = (cls: string, style = ""): string => `<i class="pp-dot ${cls}"${style ? ` style="${style}"` : ""}></i>`;
  return `<ul class="pp-key">${l.map((s) => row(dot("", `border-color:${pdColour(s.colour)}`), [s.name || L.t(L.see ? "pp_k_open" : "vt_places"), s.price && !P.priv ? price(s.price) : ""].filter(Boolean).join(" "))).join("")}${L.see && !P.priv ? row(dot("pp-dot-off"), L.t("bo_taken")) + row(dot("pp-dot-mine"), L.t("pp_yours")) : ""}${P.totals().wheelchair ? `<li><svg width="20" height="22" viewBox="-10 -11 20 22" aria-hidden="true">${pdWheel()}</svg><span>${L.esc(L.t("pp_wheelchair"))}</span></li>` : ""}</ul>`;
}
