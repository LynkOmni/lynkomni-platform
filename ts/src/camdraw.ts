/** The drawing of a building with its cameras (master blueprint 89; claude/lynkomni-options-lynkcctv.md piece 4): what each camera sees,
 *  which one needs somebody now, rooms and doors by tapping, a layout from LynkLayout or a photo of a plan underneath, and new cameras tried
 *  before anybody buys them, with what they need as a file for a fitter. Rules: ts/src/camplan.ts. Acts bd:…; typing data-field bd_…; words
 *  cv_bd_ (web/cctv); styles web/shell/camera.css. */
import type { CmRes, LiveCameras } from "./camlive.js";
import { CCTV_RULES } from "./cctv.generated.js";
import { CD_KINDS, CD_M, cdFar, cdSquares, LiveCameraDrawing, type CdKind, type CdSpot } from "./camplan.js";
import { deliverOutput, outputsHtml, type OutDoc, type OutputKind } from "./outputs.js";
import { plfRead } from "./planfile.js";
import { uploadHtml } from "./placeholder.js";
import { ppAround } from "./placeplan.js";

export interface BdHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; locale: () => string; lang: () => string; me: () => string; boss: () => boolean; cam: (id: string) => string; site: (id: string) => string; alarms: (camera: string) => boolean; /** A phone somebody holds. */ small: () => boolean; redraw: () => void;
  btn: (a: string, word: string, main?: boolean, off?: boolean) => string; field: (id: string, key: string, word: string, hint: string, value: string, mode?: string) => string; choose: (id: string, key: string, word: string, value: string, opts: readonly (readonly [string, string])[], order?: string) => string; error: (at: string, id: string) => string; tell: (at: string, word: string, how: string) => void; no: (at: string, r: CmRes) => void;
  W: () => { cams: LiveCameras };
}
const BD_KIND: Record<CdKind, string> = { wide: "cv_bd_k_wide", long: "cv_bd_k_long", moving: "cv_bd_k_moving", round: "cv_bd_k_round" }, BD_MOVE = [["left", "cv_left", -1, 0], ["right", "cv_right", 1, 0], ["up", "cv_up", 0, -1], ["down", "cv_down", 0, 1]] as const, BD_FIX = 'data-order="fixed" data-why="most_used"', BD_NUM = 'data-order="fixed" data-why="numbered"';
type BdTool = { what: "room" | "door" | "put"; first: number | null };

export function camDrawing(h: BdHost) {
  const { t, esc, num, btn, field, choose } = h; const make = (): LiveCameraDrawing => { const x = new LiveCameraDrawing(h.W().cams); if (h.small()) x.across = CCTV_RULES.drawing.across_phone; return x; }; let D = make(), shown = false, mode: "see" | "change" | "plan" = "see", tool: BdTool | null = null, on = "", reading = "", kind: CdKind = "wide", which = "";
  const F: Record<string, string> = {}, metres = (n: number): string => new Intl.NumberFormat(h.locale(), { style: "unit", unit: "meter" }).format(n);
  const press = (a: string, words: string, yes: boolean): string => `<button class="secondary" aria-pressed="${yes}" data-act="${a}">${esc(words)}</button>`, card = (id: string, word: string, inside: string): string => `<section class="card" aria-labelledby="${id}"><h3 id="${id}">${esc(t(word))}</h3>${inside}</section>`;
  /** The new cameras are counted on their own; a real one has its own name. */
  const name = (site: string, s: CdSpot): string => (s.camera ? h.cam(s.camera) : t("cv_bd_new", { n: num(D.at[site]!.spots.filter((x) => !x.camera).indexOf(s) + 1) }));
  const spots = (site: string): CdSpot[] => D.at[site]?.spots.filter((s) => (s.camera ? !!h.W().cams.camera(s.camera) : mode === "plan")) ?? [];
  const far = (k: CdKind): string => t("cv_bd_far", { n: metres(cdFar(k, CCTV_RULES.drawing.know_ppm)), m: metres(cdFar(k, CCTV_RULES.drawing.see_ppm)) });

  function pictureHtml0(site: string): string {
    const d = D.at[site]!, b = d.box, q = cdSquares(b, D.across), l = spots(site), at = (x: number, y: number): string => `inset-inline-start:${(((x - b.x) / b.w) * 100).toFixed(2)}%;inset-block-start:${(((y - b.y) / b.h) * 100).toFixed(2)}%`, w = b.w / 200;
    const parts = d.P.seen.map((p) => { const a = ppAround(p), r = (cls: string): string => `<rect class="${cls}" x="${a.x0}" y="${a.y0}" width="${a.x1 - a.x0}" height="${a.y1 - a.y0}"/>`; return p.kind === "area" ? r("cv-bd-room") : p.what === "wall" ? r("cv-bd-wall") : p.what === "door" || p.what === "exit" ? r("cv-bd-door") : r("cv-bd-thing"); });
    const seen = l.map((s) => `<polygon class="cv-bd-sees${s.id === on ? " on" : ""}${s.camera ? "" : " new"}" points="${D.sees(site, s).map((p) => p.join(",")).join(" ")}"/>`).join(""), words = d.P.seen.filter((p) => p.kind === "area").map((p) => `<span class="cv-bd-w" style="${at(p.x, p.y)}"><bdi>${esc(d.P.title(p))}</bdi></span>`).join("");
    return `<figure class="cv-bd" dir="ltr"><svg viewBox="${b.x} ${b.y} ${b.w} ${b.h}" style="--w:${w.toFixed(2)}" role="img" aria-label="${esc(`${t("cv_bd_t")}: ${l.map((s) => name(site, s)).join(", ")}`)}">${d.photo ? `<image href="${d.photo.src}" x="${b.x}" y="${b.y}" width="${b.w}" height="${Math.round(b.w * d.photo.k)}" opacity="0.6"/>` : ""}${parts.filter((x) => !x.includes("cv-bd-door")).join("")}${seen}${parts.filter((x) => x.includes("cv-bd-door")).join("")}</svg>${words}${l.map((s, i) => `<span class="cv-bd-pin${s.id === on ? " on" : ""}${s.camera ? "" : " new"}${s.camera && h.alarms(s.camera) ? " hot" : ""}" style="${at(s.x, s.y)}" data-act="${tool ? "" : `bd:pick:${s.id}`}" aria-hidden="true">${esc(num(i + 1))}</span>`).join("")}
      ${tool ? `<div class="cv-part-grid cv-bd-grid" style="--cols:${q.cols};grid-template-rows:repeat(${q.rows},minmax(0,1fr))" role="group" aria-label="${esc(t("cv_bd_t"))}">${Array.from({ length: q.cols * q.rows }, (_, i) => `<button type="button" data-act="bd:tap:${i}" aria-pressed="${tool!.first === i}" aria-label="${esc(t("cv_pl_part_n", { n: num(i + 1) }))}"></button>`).join("")}</div>` : ""}</figure>`;
  }
  const kindPick = (): string => choose("bdKind", "bd_kind", "cv_bd_kind", kind, CD_KINDS.map((k) => [k, t(BD_KIND[k])] as const), BD_FIX) + `<p class="sub">${esc(far(kind))}</p>`;
  const tapping = (word: string): string => `<p role="status"><strong>${esc(t(word))}</strong></p><div class="acts">${btn("bd:stop", "cancel")}</div>`;
  /** One camera on the drawing: what it sees, and in the hands of a manager moving, turning and taking it off. */
  function rowHtml(site: string, s: CdSpot, i: number): string {
    const open = s.id === on, may = h.boss() && (mode === "change" ? !!s.camera : mode === "plan" && !s.camera), alarm = !!s.camera && h.alarms(s.camera), free = h.W().cams.cameras.filter((c) => c.site === site && !D.at[site]!.spots.some((x) => x.camera === c.id));
    return `<div class="cv-line"><p><strong>${esc(num(i + 1))}. ${esc(name(site, s))}</strong> <span class="sub"><bdi>${esc(t(BD_KIND[s.kind]))}</bdi></span>${alarm ? ` <strong class="cv-bd-now">${esc(t("ga_r_now"))}</strong>` : ""}</p><div class="acts">${s.camera && mode === "see" ? `<button class="secondary" data-act="camera:${s.camera}" aria-label="${esc(`${t("cv_see")}: ${name(site, s)}`)}">${esc(t("cv_see"))}</button>` : ""}<button class="secondary" aria-pressed="${open}" data-act="bd:pick:${s.id}" aria-label="${esc(`${t("cv_bd_show")}: ${name(site, s)}`)}">${esc(t("cv_bd_show"))}</button></div>
      ${open ? `<p class="sub">${esc(far(s.kind))}</p>${may ? `<div class="acts" ${BD_FIX}>${BD_MOVE.map(([k, w]) => btn(`bd:move:${k}`, w)).join("")}${btn("bd:turn", "cv_bd_turn")}${btn("bd:out", "cv_x_remove")}</div>${!s.camera && free.length ? `${choose("bdReal", "bd_real", "cv_bd_hangs", F["real"] ?? "", [["", "–"], ...free.map((c) => [c.id, h.cam(c.id)] as const)], BD_FIX)}` : ""}` : ""}` : ""}</div>`;
  }
  function changeHtml(site: string): string {
    const d = D.at[site]!, free = h.W().cams.cameras.filter((c) => c.site === site && !d.spots.some((s) => s.camera === c.id)), pick = free.some((c) => c.id === which) ? which : free[0]?.id ?? "", rooms = d.P.seen.filter((p) => p.kind === "area" || p.what === "door" || p.what === "wall");
    if (tool) return tapping(tool.what === "room" ? (tool.first === null ? "cv_bd_tap_room" : "cv_st_tap_2") : "cv_bd_tap");
    return `${h.error("draw", "bdRoom")}${field("bdRoom", "bd_room", "cv_bd_room_name", t("cv_s_hall"), F["room"] ?? "")}<div class="acts" ${BD_FIX}>${btn("bd:room", "cv_bd_room", true)}${btn("bd:door", "cv_bd_door")}${btn("bd:undo", "cv_bd_undo", false, !d.back.length)}</div>
      ${free.length ? `<div class="two">${choose("bdWhich", "bd_which", "cv_cameras", pick, free.map((c) => [c.id, h.cam(c.id)] as const), BD_FIX)}</div>${kindPick()}<div class="acts">${btn("bd:put", "cv_bd_put", true)}</div>` : ""}
      ${rooms.map((p, i) => { const w = d.P.title(p) || t(p.what === "wall" ? "cv_bd_a_wall" : "cv_bd_a_door", { n: num(rooms.filter((q, j) => j <= i && q.what === p.what).length) }); return `<div class="row"><div><strong><bdi>${esc(w)}</bdi></strong></div><button class="secondary" data-act="bd:away:${p.id}" aria-label="${esc(`${t("cv_x_remove")}: ${w}`)}">${esc(t("cv_x_remove"))}</button></div>`; }).join("")}
      ${h.error("photo", "bdPhoto")}<div class="acts"><span class="cv-pick"><input id="bdPhoto" type="file" accept="image/png,image/jpeg,image/webp" data-file="photo"><label class="secondary" for="bdPhoto">${esc(t("cv_bd_photo"))}</label></span>${d.photo ? btn("bd:photo_off", "cv_bd_photo_off") : ""}</div>${openHtml()}`;
  }
  const openHtml = (): string => `${h.error("open", "bdFile")}<div class="cv-pick"><input id="bdFile" type="file" accept=".json,application/json" data-file="layout"><label class="secondary" for="bdFile">${esc(t("cv_bd_open"))}</label></div>${reading ? uploadHtml(reading, 100, "queued", t) : ""}`;
  function planHtml(site: string): string {
    const n = needs(site); if (tool) return tapping("cv_bd_tap");
    return `${kindPick()}${h.error("draw", "bdKind")}<div class="acts" ${BD_FIX}>${btn("bd:new", "cv_bd_put", true)}${btn("bd:undo", "cv_bd_undo", false, !D.at[site]!.back.length)}</div>${n ? card("bd_n", "cv_bd_need", `<ul class="cv-bd-need">${n.map((x) => `<li>${esc(x)}</li>`).join("")}</ul><p class="sub">${esc(t("cv_bd_about"))}</p>${outputsHtml(t, esc, "bd:file")}`) : ""}`;
  }
  /** What the new cameras need, one line for each thing; null while there is none. */
  function needs(site: string): string[] | null {
    const days = h.W().cams.keepDays(site), x = D.needs(site, days); if (!x.n) return null; const one = new Intl.NumberFormat(h.locale(), { maximumFractionDigits: 1 });
    return [...x.kinds.map((k) => `${t(BD_KIND[k.kind])}: ${num(k.n)}`), t("cv_bd_disk", { n: one.format(Math.ceil(x.bytes / 1e11) / 10), days: num(days) }), t("cv_bd_line", { n: num(Math.ceil(x.kbps / 1000)) }), t("cv_bd_with", { n: num(D.covered(site)) })];
  }
  /** Below the pictures of all cameras. */
  function html(site: string): string {
    const go = `<div class="acts">${press("bd:open", t("cv_bd_t"), shown)}</div>`; if (!shown) return go; const d = D.at[site], boss = h.boss();
    if (!d) return go + card("bd_t", "cv_bd_t", boss ? `<p class="sub">${esc(t("cv_bd_how"))}</p>${h.error("start", "bdWide")}<div class="two">${field("bdWide", "bd_wide", "cv_bd_wide", "20", F["wide"] ?? "", "numeric")}${field("bdDeep", "bd_deep", "cv_bd_deep", "12", F["deep"] ?? "", "numeric")}</div><div class="acts">${btn("bd:start", "cv_bd_start", true)}</div>${openHtml()}` : `<p class="sub">${esc(t("fd_ask_manager"))}</p>`);
    const l = spots(site), real = d.spots.some((s) => s.camera);
    return go + card("bd_t", "cv_bd_t", `<p class="sub">${esc(t("cv_bd_how"))}</p>${boss ? `<div class="acts" role="group" aria-label="${esc(t("cv_bd_t"))}" ${BD_FIX}>${press("bd:mode:see", t("cv_cameras"), mode === "see")}${press("bd:mode:change", t("cv_bd_change"), mode === "change")}${press("bd:mode:plan", t("cv_bd_plan"), mode === "plan")}</div>` : ""}${pictureHtml0(site)}${real ? `<p role="status">${esc(t("cv_bd_cover", { n: num(D.covered(site, (s) => !!s.camera)) }))}</p>` : ""}${mode === "change" ? changeHtml(site) : mode === "plan" ? planHtml(site) : ""}<div ${BD_NUM}>${l.map((s, i) => rowHtml(site, s, i)).join("")}</div>`);
  }
  function doc(site: string): OutDoc {
    const l = D.at[site]!.spots.filter((s) => !s.camera), b = D.at[site]!.box, one = (n: number): string => metres(Math.round(n / CD_M));
    return { title: `${t("cv_bd_plan")} · ${h.site(site)}`, about: needs(site) ?? [], sections: [{ heading: t("cv_bd_t"), table: { head: ["", t("cv_bd_kind"), t("cv_bd_from_left"), t("cv_bd_from_top")], rows: l.map((s) => [name(site, s), t(BD_KIND[s.kind]), one(s.x - b.x), one(s.y - b.y)]) } }, { heading: t("cv_bd_need"), lines: [t("cv_bd_about")] }], lang: h.lang(), dir: document.querySelector("#screen")?.getAttribute("dir") === "rtl" ? "rtl" : "ltr", file: t("cv_bd_plan") };
  }

  function act(k: string, x: string, site: string): void {
    const me = h.me(), ok = (at: string, r: CmRes): boolean => { if (!r.ok) { if (r.why === "no_wall") h.tell(at, "cv_bd_need_wall", "ga_need_how"); else h.no(at, r); } return r.ok; };
    if (k === "open") { shown = !shown; tool = null; on = ""; mode = "see"; }
    else if (k === "mode") { mode = x as typeof mode; tool = null; on = ""; }
    else if (k === "start") { const [w, d] = [F["wide"], F["deep"]].map((v) => (/^\d{1,3}$/.test((v ?? "").trim()) ? Number(v) : 0)) as [number, number], r = D.start(site, w, d, me); if (r.ok) mode = "change"; else if (r.why === "not_whole") h.tell("start", "cv_bd_metres", "ga_need_how"); else h.no("start", r); }
    else if (k === "stop") tool = null; else if (k === "pick") { on = on === x ? "" : x; delete F["real"]; }
    else if (k === "room") { if (!(F["room"] ?? "").trim()) h.no("draw", { ok: false, why: "name_missing" }); else tool = { what: "room", first: null }; }
    else if (k === "door") tool = { what: "door", first: null }; else if (k === "put" || k === "new") tool = { what: "put", first: null };
    else if (k === "undo") { D.undo(site, me); on = ""; } else if (k === "away") ok("draw", D.away(site, x, me)); else if (k === "photo_off") D.photo(site, "", 0, me);
    else if (k === "tap" && tool) {
      const i = Number(x); if (tool.what === "room" && tool.first === null) { tool.first = i; return; } const was = tool; tool = null;
      if (was.what === "room") { if (ok("draw", D.room(site, was.first!, i, F["room"] ?? "", me))) delete F["room"]; } else if (was.what === "door") ok("draw", D.door(site, i, me));
      else { const free = h.W().cams.cameras.filter((c) => c.site === site && !D.at[site]!.spots.some((s) => s.camera === c.id)), c = mode === "plan" ? undefined : free.find((q) => q.id === which)?.id ?? free[0]?.id, r = D.put(site, i, { ...(c ? { camera: c } : {}), kind }, me); if (ok("draw", r)) { on = r.id ?? ""; which = ""; } }
    }
    else if (k === "move") { const m = BD_MOVE.find((q) => q[0] === x); if (m) ok("draw", D.change(site, on, { dx: m[2], dy: m[3] }, me)); } else if (k === "turn") ok("draw", D.change(site, on, { turn: 30 }, me));
    else if (k === "out") { if (ok("draw", D.out(site, on, me))) on = ""; } else if (k === "file" && D.needs(site, 1).n) deliverOutput(doc(site), x as OutputKind);
  }
  /** Typed or chosen; true when the screen must be drawn again. */
  function input(f: string, v: string, site: string): boolean {
    const k = f.slice(3); if (k === "kind") { kind = v as CdKind; return true; } if (k === "which") { which = v; return false; }
    if (k === "real") { const r = v ? D.change(site, on, { camera: v }, h.me()) : null; if (r && !r.ok) h.no("draw", r); return true; } F[k] = v.slice(0, 60); return false;
  }
  /** A layout from LynkLayout, or a photo of a plan: read on this device; the photo is drawn anew, so where and with what it was taken is gone. */
  function file(what: string, f: File, site: string): void {
    reading = f.name; h.redraw();
    if (what === "layout") { void f.text().then((s) => { reading = ""; const b = f.size <= 4_000_000 ? plfRead(s) : null, r = b ? D.open(site, JSON.stringify(b), h.me()) : null; if (r?.ok) mode = "change"; else h.tell("open", "cv_bd_bad", "cv_bd_bad_how"); h.redraw(); }); return; }
    const bad = (): void => { reading = ""; h.tell("photo", "cv_bd_photo_bad", "cv_bd_photo_how"); h.redraw(); }; if (f.size > CCTV_RULES.drawing.photo_bytes) { bad(); return; }
    void f.arrayBuffer().then((buf) => {
      const b = new Uint8Array(buf), is = (l: number[], at = 0): boolean => l.every((x, i) => b[at + i] === x); if (!is([0x89, 0x50, 0x4e, 0x47]) && !is([0xff, 0xd8, 0xff]) && !(is([0x52, 0x49, 0x46, 0x46]) && is([0x57, 0x45, 0x42, 0x50], 8))) { bad(); return; }
      const r = new FileReader(); r.onload = () => { const img = new Image(); img.onerror = bad; img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k)); c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height); D.photo(site, c.toDataURL("image/webp", 0.8), c.height / c.width, h.me()); reading = ""; h.redraw(); }; img.src = String(r.result); }; r.readAsDataURL(new Blob([buf], { type: "image/png" }));
    });
  }
  return { html, act, input, file, get drawing(): LiveCameraDrawing { return D; }, shut: (): void => { tool = null; on = ""; }, load: (): void => { D = make(); shown = false; mode = "see"; tool = null; on = ""; kind = "wide"; which = ""; for (const k of Object.keys(F)) delete F[k]; } };
}
/** The sample shop on its drawing: a shop floor, a store room and the yard behind. Made up. */
export function camDrawSample(D: LiveCameraDrawing, site: string, cam: Record<string, string>, t: (k: string) => string): void {
  const was = D.across; D.across = CCTV_RULES.drawing.across; D.start(site, 24, 16, "o1"); const q = cdSquares(D.at[site]!.box), at = (c: number, r: number): number => r * q.cols + c; D.room(site, at(0, 2), at(5, q.rows - 1), t("cv_s_floor"), "o1"); D.room(site, at(6, 2), at(9, q.rows - 3), t("cv_s_hall"), "o1"); D.room(site, at(0, 0), at(9, 1), t("cv_s_yard"), "o1"); D.door(site, at(2, q.rows - 1), "o1"); D.door(site, at(5, 3), "o1"); D.door(site, at(7, 2), "o1");
  for (const [k, c, r, kind, dir] of [["door", 2, 2, "wide", 90], ["floor", 5, q.rows - 1, "wide", 225], ["till", 0, 2, "long", 60], ["yard", 9, 0, "moving", 180]] as const) if (cam[k]) D.put(site, at(c, r), { camera: cam[k]!, kind, dir }, "o1"); D.at[site]!.back = []; D.across = was;
}
