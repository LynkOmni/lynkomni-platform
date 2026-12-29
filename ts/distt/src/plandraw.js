/** The picture of a LynkLayout (ts/src/placeplan.ts), the same for who makes it and who chooses in it (locked as SEAT, owner 25 December 2026). Plain SVG in the page's own colours;
 *  numbers stay upright however a part is turned, and the picture never flips in a language that is read from the right. Words come from the page. */
import { LAYOUTS } from "./layouts.generated.js";
import { ppAround, ppBox, ppChairs, ppSeats, ppTable } from "./placeplan.js";
export const PD_THINGS = ["stage", "screen", "dance", "field", "bar", "food", "cake", "music", "door", "exit", "toilet", "walkway", "wall", "stairs", "lift"];
/** The words a layout builds from its parts, for the pages that carry only the words they name. */
export const PD_WORDS = ["pp_stage", "pp_screen", "pp_dance", "pp_field", "pp_bar", "pp_food", "pp_cake", "pp_music", "pp_door", "pp_exit", "pp_toilet", "pp_walkway", "pp_wall", "pp_front", "pp_stairs", "pp_lift", "pp_ob_arch", "pp_ob_balloons", "pp_ob_candles", "pp_ob_flowers", "pp_ob_fountain", "pp_ob_mirror", "pp_ob_photo_corner", "pp_ob_red_carpet", "pp_ob_statue", "pp_ob_tree", "pp_ob_cloakroom", "pp_ob_coffee", "pp_ob_desserts", "pp_ob_fridge", "pp_ob_gifts", "pp_ob_grill", "pp_ob_hand_wash", "pp_ob_ice_cream", "pp_ob_reception", "pp_ob_water", "pp_ob_camera", "pp_ob_lectern", "pp_ob_lights", "pp_ob_loudspeaker", "pp_ob_piano", "pp_ob_projector", "pp_ob_sound_desk", "pp_ob_bin", "pp_ob_extinguisher", "pp_ob_fan", "pp_ob_fence", "pp_ob_first_aid", "pp_ob_generator", "pp_ob_heater", "pp_ob_pillar", "pp_ob_canopy", "pp_ob_changing", "pp_ob_play", "pp_ob_prayer", "pp_ob_shoes", "pp_ob_smoking", "pp_ob_tent", "pp_ob_vehicles", "pp_ob_other"];
export const pdColour = (n) => LAYOUTS.colours[n % LAYOUTS.colours.length];
export function pdEdge(P) { const l = P.seen.map(ppAround); if (!l.length)
    return { x: -300, y: -200, w: 600, h: 400 }; const x = Math.min(...l.map((b) => b.x0)), y = Math.min(...l.map((b) => b.y0)); return { x, y, w: Math.max(...l.map((b) => b.x1)) - x, h: Math.max(...l.map((b) => b.y1)) - y }; }
export function pdBox(P, m = 50) { const e = pdEdge(P); return { x: e.x - m, y: e.y - m, w: e.w + 2 * m, h: e.h + 2 * m }; }
/** A small picture of each kind of part, for its button. */
const PD_ICON = { rows: "M3 3h5v5H3zM10 3h5v5h-5zM17 3h5v5h-5zM3 12h5v5H3zM10 12h5v5h-5zM17 12h5v5h-5z", round: "M12.5 5a5.5 5.5 0 1 0 .1 0zM12.5 1v1M12.5 19v1M3 10.5h1M21 10.5h1", long: "M3 7h19v7H3zM6 3h2M12 3h2M18 3h2M6 18h2M12 18h2M18 18h2", area: "M3 3h19v15H3zM8 11h.1M12.5 8h.1M17 12h.1", stage: "M2 5h21v9H2zM5 18h15", screen: "M2 5h21v4H2zM7 17h11", dance: "M4 3h8v8H4zM12 11h8v8h-8z", field: "M2 3h21v15H2zM12.5 3v15", door: "M6 19V2h12v17M3 19h19M15 11h.1", exit: "M4 19V2h9v17M10 11h12M18 7l4 4l-4 4", cake: "M4 10h17v9H4zM12.5 10V5M12.5 2v.1", music: "M9 17V4l11-2v13M9 17a3 2.5 0 1 1-1-2M20 15a3 2.5 0 1 1-1-2", other: "M3 5h19v11H3z" };
export const pdIcon = (k) => `<svg class="pp-ic" width="25" height="21" viewBox="0 0 25 21" aria-hidden="true"><path d="${PD_ICON[k] ?? PD_ICON["other"]}"/></svg>`;
export const pdWheel = (cls = "") => `<g class="pp-wc${cls}"><circle cx="-1" cy="-8" r="1.6"/><path d="M-1-4V2H5L7 7M-1-1H4M-4-1A5.5 5.5 0 1 0 4 6"/></g>`;
/** What a thing is called: its own name, or what it is. */
export const pdName = (P, p, t) => P.title(p) || t(p.kind === "thing" ? (p.what === "object" ? `pp_ob_${p.obj ?? "other"}` : `pp_${p.what}`) : p.kind === "rows" ? "pp_rows" : p.kind === "area" ? "pp_area" : "pp_round_table");
/** Marks only the maker sees as signs; a customer reads them in words. */
const PD_SIGN = { kept: "★", companion: "+", poor: "◐", women: "♀" };
function pdPart(P, p, L, tiny, places) {
    const b = ppBox(p), sec = P.sec(p), c = pdColour(sec?.colour ?? 0), up = -p.turn, on = !!L.on?.has(p.id), e = L.esc, name = pdName(P, p, L.t), attrs = L.part?.(p) ?? "";
    let h = "";
    const word = (x, y, s, size = 13, cls = "") => `<text transform="translate(${x} ${y}) rotate(${up})" font-size="${size}"${cls ? ` class="${cls}"` : ""}>${e(s)}</text>`;
    if (p.kind === "thing") {
        const cls = p.what === "stage" || p.what === "screen" ? "pp-dark" : p.what === "field" ? "pp-grass" : p.what === "dance" || p.what === "walkway" || p.obj === "red_carpet" ? "pp-soft" : p.what === "exit" ? "pp-exit" : p.what === "wall" ? "pp-wall" : "pp-obj", ink = cls === "pp-dark" ? " pp-on-dark" : cls === "pp-exit" || cls === "pp-grass" ? " pp-on-exit" : "";
        h = p.what === "cake" ? `<circle r="${p.w / 2}" class="pp-cake"/><circle r="${Math.max(2, p.w / 2 - 5)}" class="pp-cake-in"/>` : `<rect x="${b.x0}" y="${b.y0}" width="${p.w}" height="${p.h}" rx="${p.what === "wall" ? 2 : p.what === "door" || p.what === "exit" ? 5 : 12}" class="${cls}"/>`;
        const tall = p.w < name.length * 8 && p.h > p.w, room = (tall ? p.h : p.w) - 10, size = Math.min(p.what === "exit" ? 13 : 15, Math.max(7, (room / Math.max(1, name.length)) * 1.7));
        h += p.what === "wall" ? word(0, 18, name) : `<text transform="rotate(${tall ? -90 : up})" font-size="${size.toFixed(1)}" class="pp-b${ink}">${e(name)}</text>`;
    }
    else if (p.kind === "area")
        h = `<rect x="${b.x0}" y="${b.y0}" width="${p.w}" height="${p.h}" rx="16" class="pp-area" style="fill:${c};stroke:${c}"/>${word(0, -12, name, 20, "pp-b")}${word(0, 14, L.area?.(p) ?? L.t("pp_n_places", { n: L.num(p.room) }), 15)}`;
    else {
        const seats = p.kind === "rows" ? ppSeats(p).map((q) => ({ k: `${q.r}-${q.no}`, x: q.x, y: q.y, r: q.r, no: q.no })) : ppChairs(p).map(([x, y], i) => ({ k: String(i + 1), x, y, r: 0, no: i + 1 })), chair = p.kind === "table", own = new Map(places.map((x) => [x.id, x])), sat = chair ? L.guests?.(p.id) ?? null : null;
        if (chair) {
            const T = ppTable(p), whole = p.whole && !!L.see, all = [...own.values()], st = L.found === p.id || (whole && all.length > 0 && all.every((x) => L.state?.(x) === "yours" || L.state?.(x) === "help")) ? " pp-mine" : whole && all.some((x) => L.state?.(x) === "taken") ? " pp-off" : "", small = p.shape === "round" && T.w / 2 < 34, nm = small ? (/\d+$/.exec(name)?.[0] ?? name.slice(0, 4)) : name, ink = st === " pp-mine" ? " pp-on-dark" : "";
            h = `${p.shape === "round" ? `<circle r="${T.w / 2}" class="pp-table${st}" style="stroke:${c}"/>` : `<rect x="${-T.w / 2}" y="${-T.h / 2}" width="${T.w}" height="${T.h}" rx="10" class="pp-table${st}" style="stroke:${c}"/>`}${word(0, sat === null ? 0 : -7, nm, small ? 14 : 13, `pp-b${ink}`)}${sat === null ? "" : word(0, 9, L.t("gv_of", { a: L.num(sat), b: L.num(p.chairs) }), 12, ink.trim())}`;
        }
        else {
            h = L.see && !P.title(p) ? "" : word(0, b.y0 + 11, name, 15, "pp-b");
            const rows = new Map();
            for (const q of seats)
                (rows.get(q.r) ?? rows.set(q.r, []).get(q.r)).push(q);
            for (const [r, l] of rows) {
                const n = P.row_name(p, r), a = l[0], z = l.at(-1);
                h += word(Math.round(a.x - 29), Math.round(a.y), n, 12, "pp-dim") + (l.length > 1 ? word(Math.round(z.x + 29), Math.round(z.y), n, 12, "pp-dim") : "");
            }
        }
        for (const q of seats) {
            const id = `${p.id}:${q.k}`, mark = p.marks[q.k] ?? "", x = Math.round(q.x), y = Math.round(q.y);
            if (mark === "gone") {
                if (!L.see)
                    h += `<g data-pl="${id}"><rect x="${x - 14}" y="${y - 14}" width="28" height="28" rx="8" class="pp-gone"/></g>`;
                continue;
            }
            const place = own.get(id), st = L.state?.(place) ?? "", off = place.mark === "closed" || st === "taken" || st === "free", mine = st === "yours" || st === "help", pr = L.press?.(place) ?? null, half = chair ? 10 : 14, full = sat !== null && sat >= q.no;
            h += `<g class="pp-place" data-pl="${id}"${pr ? ` ${pr.act} role="button" tabindex="0" aria-label="${e(pr.label)}" aria-pressed="${mine}"` : ""}><rect x="${x - half}" y="${y - half}" width="${2 * half}" height="${2 * half}" rx="${chair ? 10 : 8}" class="${st === "friend" ? "pp-friend" : mine ? (st === "help" ? "pp-help" : "pp-mine") : off ? "pp-off" : mark === "sofa" ? "pp-sofa" : `pp-seat${mark ? ` pp-m-${mark}` : ""}`}"${mine || off || st === "friend" ? "" : ` style="stroke:${c}${full || mark === "sofa" ? `;fill:${c}` : ""}"`}/>${mark === "wheelchair" ? `<g transform="translate(${x} ${y}) rotate(${up})${chair ? " scale(.75)" : ""}">${pdWheel(mine || full ? " pp-wc-on" : off ? " pp-wc-off" : "")}</g>` : st === "friend" ? word(x, y, L.friend?.(place) ?? "", 14, "pp-b") : chair || tiny || st === "free" ? "" : PD_SIGN[mark] && !L.see ? word(x, y, PD_SIGN[mark], 14, "pp-b") : off ? `<path d="M${x - 6} ${y - 6}l12 12m0-12l-12 12" class="pp-x"/>` : word(x, y, p.by === "vehicle" ? place.label.replace(/^\d+/, "") : L.num(q.no), 12, `pp-b${mine ? " pp-on-dark" : ""}`)}</g>`;
        }
    }
    const ring = on || L.found === p.id ? `<rect x="${b.x0 - 5}" y="${b.y0 - 5}" width="${b.w + 10}" height="${b.h + 10}" rx="16" class="pp-ring"/>` : "";
    return `<g class="pp-part${on ? " pp-on" : ""}${p.lock ? " pp-lock" : ""}" data-pp="${p.id}" transform="translate(${p.x} ${p.y}) rotate(${p.turn})"${attrs}>${p.kind === "rows" ? `<rect x="${b.x0}" y="${b.y0}" width="${b.w}" height="${b.h}" rx="14" class="pp-block${L.see ? " pp-clear" : ""}" style="fill:${c}"/>` : ""}${h}${ring}${on && L.on.size === 1 && L.handles && !p.lock ? pdHandles(p, L.unit ?? 1) : ""}</g>`;
}
/** Round buttons on the chosen part, each with its own work: wider, deeper, the curve, the size of a table, a copy, and turning. They stay the same size on the screen. */
function pdHandles(p, k) {
    const b = ppBox(p), z = Math.min(12 * k, 40), o = Math.max(6, 15 * k), at = (h, x, y, d) => `<g class="pp-h" data-h="${h}" transform="translate(${Math.round(x)} ${Math.round(y)})"><circle r="${(22 * k).toFixed(1)}" class="pp-h-tap"/><circle r="${z.toFixed(1)}" style="stroke-width:${(2 * k).toFixed(1)}"/><path transform="scale(${(z / 12).toFixed(2)})" d="${d}"/></g>`, cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    return `${at("wide", b.x1 + o, cy, "M-6 0H6M-3-3L-6 0L-3 3M3-3L6 0L3 3")}${p.kind === "table" || p.what === "cake" ? "" : at("deep", cx, b.y1 + o, "M0-6V6M-3-3L0-6L3-3M-3 3L0 6L3 3")}${p.kind === "rows" ? at("bend", cx, b.y0 - o, "M-6-3Q0 6 6-3") : ""}${p.kind === "table" ? at("size", b.x1 + o, b.y1 + o, "M-5-5L5 5M-5-1V-5H-1M5 1V5H1") : ""}${at("copy", b.x0 - o, b.y1 + o, "M-6 0H6M0-6V6")}${at("turn", b.x1 + o, b.y0 - o, "M5-2A5.5 5.5 0 1 0 5 3M5-7V-2H0")}`;
}
const pdSheet = (u) => (u.at ? Math.round((u.at.w * u.size) / 100) : 6 * u.size);
/** What is inside the picture. What lies under others comes first, the chosen part last. */
export function pdInner(P, L) {
    const tiny = P.parts.reduce((n, p) => n + (p.kind === "rows" ? p.seats.reduce((a, x) => a + x, 0) : p.chairs), 0) > 2500, low = (p) => (L.on?.has(p.id) ? 2 : p.what === "walkway" || p.what === "dance" ? 0 : 1), B = L.box ?? pdBox(P), g = L.guides, by = new Map(), u = L.under;
    for (const x of P.places())
        (by.get(x.part) ?? by.set(x.part, []).get(x.part)).push(x);
    return `${u ? `<image href="${u.src}" x="${u.at?.x ?? -3 * u.size}" y="${u.at?.y ?? -3 * u.size * u.k}" width="${pdSheet(u)}" height="${pdSheet(u) * u.k}" opacity="${u.clear / 100}"/>` : ""}${[...P.seen].sort((a, b) => low(a) - low(b)).map((p) => pdPart(P, p, L, tiny, by.get(p.id) ?? [])).join("")}${g?.x != null ? `<path class="pp-guide" d="M${g.x} ${B.y}V${B.y + B.h}"/>` : ""}${g?.y != null ? `<path class="pp-guide" d="M${B.x} ${g.y}H${B.x + B.w}"/>` : ""}`;
}
/** The size on the page: all of it fits first, never larger than 1.4 pixels for a step; zoom makes it larger from there. */
export function pdSvg(P, L, zoom, label = "") { const B = L.box ?? pdBox(P); return `<svg class="pp-svg" dir="ltr" viewBox="${B.x} ${B.y} ${B.w} ${B.h}" style="inline-size:min(${zoom}%, ${Math.round((B.w * 1.4 * zoom) / 100)}px)" role="group" aria-label="${L.esc(label)}">${pdInner(P, L)}</svg>`; }
/** A small picture for a template. */
export function pdMini(P, L) { const e = pdEdge(P); return `<svg class="pp-mini" dir="ltr" viewBox="${e.x - 14} ${e.y - 14} ${e.w + 28} ${e.h + 28}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${pdInner(P, L).replace(/ data-p[pl]="[^"]*"/g, "")}</svg>`; }
/** What the colours mean, with the price of each section. */
export function pdKey(P, L, price) {
    const used = new Set(P.parts.filter((p) => p.kind !== "thing").map((p) => p.section)), l = P.sections.filter((s) => used.has(s.id)), row = (dot, w) => `<li>${dot}<span>${L.esc(w)}</span></li>`, dot = (cls, style = "") => `<i class="pp-dot ${cls}"${style ? ` style="${style}"` : ""}></i>`;
    return `<ul class="pp-key">${l.map((s) => row(dot("", `border-color:${pdColour(s.colour)}`), [s.name || L.t(L.see ? "pp_k_open" : "vt_places"), s.price && !P.priv ? price(s.price) : ""].filter(Boolean).join(" "))).join("")}${L.see && !P.priv ? row(dot("pp-dot-off"), L.t("bo_taken")) + row(dot("pp-dot-mine"), L.t("pp_yours")) + (L.friend ? row(dot("pp-dot-friend"), L.t("pp_friends")) : "") : ""}${P.totals().wheelchair ? `<li><svg width="20" height="22" viewBox="-10 -11 20 22" aria-hidden="true">${pdWheel()}</svg><span>${L.esc(L.t("pp_wheelchair"))}</span></li>` : ""}</ul>`;
}
// ---- the view from a place
/** What somebody sees from a place, drawn from the layout alone: what stands in front, as large as it looks from there, and the heads of who sits before them. */
export function pdView(P, x, words) {
    const own = P.part(x.part), floor = own.floor ?? 0, F = P.near(x.x, x.y, floor)?.part;
    if (!F)
        return "";
    const m = LAYOUTS.unit_cm / 100, dx = F.x - x.x, dy = F.y - x.y, far = Math.hypot(dx, dy) || 1, ux = dx / far, uy = dy / far, W = 320, H = 180, eye = 1.2, lens = 165, sky = 0.62, at = (px, py, z) => { const ax = px - x.x, ay = py - x.y, d = (ax * ux + ay * uy) * m, side = (-ax * uy + ay * ux) * m; return d < 0.45 ? null : [W / 2 + (side / d) * lens, H * sky + ((eye - z) / d) * lens, d]; };
    const screen = F.what === "screen", low = screen ? 1 : 0, high = screen ? 1 + Math.min(6, F.w * m * 0.42) : F.what === "field" ? 0.02 : 1, a = (-F.turn * Math.PI) / 180, corner = (sx, sy) => [F.x + (sx * F.w) / 2 * Math.cos(a) + (sy * F.h) / 2 * Math.sin(a), F.y - (sx * F.w) / 2 * Math.sin(a) + (sy * F.h) / 2 * Math.cos(a)], box = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => corner(p, q)), shape = (l, cls) => { const k = l.filter((q) => !!q); return k.length < 3 ? "" : `<path class="${cls}" d="M${k.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join("L")}Z"/>`; };
    const face = (e) => { const mx = (e[0][0] + e[1][0]) / 2 - F.x, my = (e[0][1] + e[1][1]) / 2 - F.y; return (-mx * ux - my * uy) / (Math.hypot(mx, my) || 1); }, edges = box.map((c, i) => [c, box[(i + 1) % 4]]).sort((p, q) => face(q) - face(p)), near = edges[0], heads = P.places().filter((q) => q.id !== x.id && (P.part(q.part).floor ?? 0) === floor).map((q) => at(q.x, q.y, 1.15)).filter((q) => !!q && q[2] < Math.hypot(dx, dy) * m && q[0] > -20 && q[0] < W + 20).sort((p, q) => q[2] - p[2]).slice(-220);
    // a stage has a wall behind it and somebody on it, so that it is clear what is seen over the heads
    const back = edges[3], show = F.what === "stage", man = show ? at(F.x, F.y, 2.75) : null, foot = show ? at(F.x, F.y, 1) : null, wall = show ? shape([...back.map((c) => at(c[0], c[1], 1)), ...[...back].reverse().map((c) => at(c[0], c[1], 1 + Math.min(4.5, Math.max(2.6, F.w * m * 0.5))))], "pp-v-wall") : "", h = man && foot ? foot[1] - man[1] : 0, actor = man && h ? `<circle class="pp-v-man" cx="${man[0].toFixed(1)}" cy="${(man[1] + h * 0.09).toFixed(1)}" r="${(h * 0.09).toFixed(1)}"/><rect class="pp-v-man" x="${(man[0] - h * 0.13).toFixed(1)}" y="${(man[1] + h * 0.2).toFixed(1)}" width="${(h * 0.26).toFixed(1)}" height="${(h * 0.8).toFixed(1)}" rx="${(h * 0.1).toFixed(1)}"/>` : "";
    return `<svg class="pp-view" dir="ltr" viewBox="0 0 ${W} ${H}" role="img" aria-label="${words.esc(words.label)}"><rect width="${W}" height="${H}" class="pp-v-air"/><rect y="${H * sky}" width="${W}" height="${H * (1 - sky)}" class="pp-v-floor"/>${wall}${shape(box.map((c) => at(c[0], c[1], high)), F.what === "field" ? "pp-grass" : "pp-v-top")}${F.what === "field" ? "" : shape([...near.map((c) => at(c[0], c[1], low)), ...[...near].reverse().map((c) => at(c[0], c[1], high))], "pp-dark")}${actor}${heads.map(([hx, hy, d]) => { const r = (0.13 / d) * lens; return `<path class="pp-v-head" d="M${(hx - 2 * r).toFixed(1)} ${(hy + 4 * r).toFixed(1)}q0 ${(-2.6 * r).toFixed(1)} ${(2 * r).toFixed(1)} ${(-2.6 * r).toFixed(1)}t${(2 * r).toFixed(1)} ${(2.6 * r).toFixed(1)}z"/><circle class="pp-v-head" cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="${r.toFixed(1)}"/>`; }).join("")}</svg>`;
}
