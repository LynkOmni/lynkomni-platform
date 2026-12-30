/** The screens of what a guard does beside letting people in (master blueprint 90; claude/lynkomni-options-lynkgate.md piece 3): a visitor
 *  nobody expected and the question to the person they visit, finding somebody or a vehicle, a paper pass, trucks by booked time with
 *  their weight, what happened with pictures, and a sealed code for the day when nothing else works. The rules are
 *  ts/src/gateguardlive.ts, LiveGateAsks and LiveGatePlace. Acts gg:…; typing data-field gg_…; words ga_g_ (web/gate). */
import { GATE_RULES } from "./gate.generated.js";
import type { GtPass, GtRes, LiveGate } from "./gatelive.js";
import type { LiveGatePlace } from "./gateplacelive.js";
import type { GuKind, LiveGateGuard } from "./gateguardlive.js";
import type { LiveGateAsks } from "./gatehomelive.js";
import { noticeHtml } from "./errorbox.js";
import { pictureHtml, uploadHtml } from "./placeholder.js";
import { printPage } from "./outputs.js";
import { qrSvg } from "./qr.js";

const GGR = GATE_RULES.guarding, GG_KIND: Record<GuKind, string> = { damage: "ga_g_damage", accident: "ga_g_accident", found: "ga_g_found", other: "ga_g_else" };
export type GgView = "new" | "find" | "trucks" | "note" | "code";
export const GG_VIEWS: readonly GgView[] = ["new", "find", "trucks", "note", "code"];
export const GG_TITLE: Record<GgView, string> = { new: "ga_g_new", find: "ga_g_find", trucks: "ga_g_trucks", note: "ga_g_happened", code: "ga_g_code" };
export interface GgHost {
  t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; num: (n: number) => string; clock: (s: number) => string; date: (s: number) => string; online: () => boolean; me: () => string; manager: () => boolean; name: (id: string) => string; siteName: () => string; dir: () => { lang: string; dir: "ltr" | "rtl" };
  /** The person behind an account who can answer on their own phone, if there is one. */ person: (account: string) => string | null; G: () => LiveGate; H: () => LiveGatePlace; U: () => LiveGateGuard; A: () => LiveGateAsks; site: () => string; lanes: () => { in: string; out: string }; /** Somebody went through. */ through: (id: string) => void; redraw: () => void;
}
export function gateGuard(h: GgHost) {
  const { t, esc, num } = h, F: Record<string, string> = {}; let host = "", asked = "", kind: GuKind = "damage", pics: string[] = [], reading = "", truck = "", day = 0, way: "in" | "out" = "in", done = "", why = false, bad: { word: string; how: string; id: string } | null = null;
  const wipe = (): void => { for (const k of Object.keys(F)) delete F[k]; host = ""; asked = ""; pics = []; truck = ""; why = false; bad = null; };
  const btn = (a: string, word: string, main = false, net = false): string => `<button type="button" class="${main ? "primary" : "secondary"}" data-act="gg:${a}"${net && !h.online() ? ` disabled data-why="${esc(t("fd_go_online"))}"` : ""}>${esc(t(word))}</button>`, small = (a: string, word: string, about: string): string => `<button type="button" class="secondary" data-act="gg:${a}" aria-label="${esc(`${t(word)}: ${about}`)}">${esc(t(word))}</button>`;
  const press = (a: string, words: string, on: boolean): string => `<button type="button" aria-pressed="${on}" data-act="gg:${a}">${esc(words)}</button>`, group = (word: string, inside: string, order = "most_used"): string => `<p id="gg_l_${word}">${esc(t(word))}</p><div class="mopts" role="group" aria-labelledby="gg_l_${word}" data-order="fixed" data-why="${order}">${inside}</div>`;
  const field = (k: string, word: string, hint: string, more = ""): string => `<label class="field" for="gg_${k}"><span>${esc(t(word))}</span><input id="gg_${k}" data-field="gg_${k}" value="${esc(F[k] ?? "")}" placeholder="${esc(hint)}" autocomplete="off"${more}></label>`, err = (): string => (bad ? noticeHtml(t, { level: "error", text: t(bad.word), field: bad.id, how: t(bad.how) }) : ""), said = (): string => (done ? noticeHtml(t, { level: "success", text: done }) : "");
  const WHY: Record<string, readonly [string, string, string]> = { name_missing: ["ga_p_need_name", "ga_need_how", "gg_name"], reason_missing: ["ga_need_reason", "ga_need_how", "gg_why"], plate: ["ga_st_p_plate", "ga_need_how", "gg_plate"], not_whole: ["ga_st_whole", "ga_need_how", "gg_kg"], not_booked: ["ga_g_not_booked", "ga_g_not_booked_how", "gg_tplate"], firm_missing: ["ga_st_need_name", "ga_need_how", "gg_firm"], times: ["ga_h_times", "ga_need_how", "gg_at"], doors_full: ["ga_g_doors", "ga_h_times", "gg_at"], text_missing: ["ga_g_words", "ga_need_how", "gg_text"], too_many: ["ga_g_pics_full", "ga_g_pics_how", "ggPic"], code: ["ga_g_code_bad", "fd_type_again", "gg_code"], already: ["ga_w_used", "ga_g_code_other", "gg_code"] };
  const ok = (r: GtRes): boolean => { if (r.ok) { bad = null; return true; } const [word, how, id] = WHY[r.why ?? ""] ?? ["ga_p_not_done", "fd_ask_manager", ""]; bad = { word, how, id }; return false; }, reason = (): string => field("why", "ga_reason", t("ga_g_why_eg"));
  const letIn = (pass: string, who: string): void => { const G = h.G(), l = h.lanes().in, r = G.arrive(l, { qr: G.passQr(pass) ?? "" }); if (!("answer" in r)) return; const o = G.open(l, h.me(), F["why"] ?? ""); if (ok(o)) { G.through(o.id!, 1); wipe(); done = t("ga_g_went_in", { name: who }); h.through(o.id!); } };

  /** A pass on paper, for somebody who has no phone: the code, the numbers, the day, and what the host wrote. */
  function paper(p: GtPass): void {
    const G = h.G(), c = G.shortCode(p.id) ?? "", n = h.A().notes[p.host] ?? "", d = h.dir(); printPage(`<!DOCTYPE html><html lang="${esc(d.lang)}" dir="${d.dir}"><head><meta charset="utf-8"><title>${esc(p.name)}</title><style>body{font-family:sans-serif;text-align:center;margin:12mm}svg{inline-size:50mm;block-size:50mm}h1{font-size:22pt}p{font-size:14pt}</style></head><body><h1>${esc(p.name)}</h1><p>${esc(h.siteName())}</p>${qrSvg(G.passQr(p.id) ?? "", `${c.slice(0, 4)} ${c.slice(4)}`, esc)}<p><bdi>${esc(`${c.slice(0, 4)} ${c.slice(4)}`)}</bdi></p><p>${esc(h.date(p.from))}<br>${esc(t("ga_window", { a: h.clock(p.from), b: h.clock(p.until) }))}</p>${n ? `<p>${esc(n)}</p>` : ""}</body></html>`);
  }
  /** Under the answer to a pass: what the person they visit wrote, and the pass on paper. */
  const pass = (p: GtPass): string => { const n = h.A().notes[p.host]; return `${n ? `<div class="mcard"><strong>${esc(t("ga_g_host_note"))}</strong><p><bdi>${esc(n)}</bdi></p></div>` : ""}${btn(`paper:${p.id}`, "ga_g_paper")}`; };

  function found(q: string, pick: boolean): string {
    const L = h.U().find(h.site(), q); if (q.trim().length < 2) return ""; if (!L.length) return `<p role="status">${esc(t("ga_g_nobody"))}</p>`;
    return `<ul class="points" data-order="fixed" data-why="most_used">${L.map(({ account: a, inside }) => { const marks = [...a.plates, ...a.tags].map((c) => a.marks?.[c]).filter(Boolean).map((m) => `… ${m}`).join(", "); return `<li><div><strong><bdi>${esc(a.name)}</bdi></strong><span class="sub">${esc(t(inside ? "ga_inside" : "ga_g_away"))}${marks ? ` · <bdi>${esc(marks)}</bdi>` : ""}</span></div>${pick ? (h.person(a.id) ? small(`host:${a.id}`, "ga_g_pick", a.name) : `<span class="sub">${esc(t("ga_g_no_phone"))}</span>`) : ""}</li>`; }).join("")}</ul>`;
  }
  function newView(): string {
    const A = h.A(); A.tick(); const a = A.asks.find((x) => x.id === asked), acc = host ? h.G().account(host) : undefined;
    if (a) { const who = acc?.name ?? "", p = h.G().passes.find((x) => x.id === a.pass), W = { waiting: ["info", "ga_g_waiting"], yes: ["success", "ga_g_yes"], no: ["warning", "ga_g_no"], no_answer: ["warning", "ga_g_silent"] } as const, [level, word] = W[a.state];
      const box = level === "warning" ? noticeHtml(t, { level, text: t(word, { name: who }), how: t("ga_g_no_how") }) : noticeHtml(t, { level, text: t(word, { name: who }) });
      return `${err()}<h3><bdi>${esc(a.name)}</bdi></h3><div aria-live="polite">${box}</div>${p ? pass(p) : ""}<div class="stack">${a.state === "yes" ? btn("in", "ga_let_in", true) : ""}${a.state === "no_answer" ? btn("ask", "ga_g_again", true, true) : ""}${a.state === "yes" ? "" : why ? `${reason()}${btn("own", "ga_let_in", a.state !== "no_answer")}` : btn("why", "ga_open_why")}${btn("stop", "ga_turned_person")}</div>`; }
    return `${said()}${err()}${field("name", "ga_p_name", "Esi Owusu")}${acc ? `<p>${esc(t("ga_g_visits"))}</p><div class="points"><div class="row"><div><strong><bdi>${esc(acc.name)}</bdi></strong></div>${btn("host:", "ga_st_change")}</div></div>` : `${field("host", "ga_g_visits", t("ga_st_find_eg"))}${found(F["host"] ?? "", true)}`}${field("plate", "ga_h_plate", "LK 317 B")}
      ${why ? reason() : ""}<div class="stack">${btn("ask", "ga_g_ask", !why, true)}${why ? btn("own", "ga_let_in", true) : btn("why", "ga_open_why")}</div><p class="hint">${esc(t("ga_g_ask_how"))}</p>`;
  }
  const findView = (): string => `${field("find", "ga_st_find", t("ga_st_find_eg"))}${found(F["find"] ?? "", false)}<p class="hint">${esc(t("ga_g_find_how"))}</p>`;
  const kg = (s: string): number => (/^\d{1,6}$/.test(s.trim()) ? Number(s.trim()) * 1_000 : 0);
  function trucksView(): string {
    const S = h.H().slots.filter((s) => s.site === h.site() && s.until > h.G().now() - 43_200).sort((a, b) => a.from - b.from), E = GATE_RULES.slots;
    const line = (s: (typeof S)[number]): string => { const mark = `${h.date(s.from)}, ${t("ga_window", { a: h.clock(s.from), b: h.clock(s.until) })}`; if (s.came === null) return mark; const late = s.came < s.from - E.early_s ? t("ga_g_early") : s.came > s.from + E.late_s ? t("ga_g_late") : "", moved = s.empty_g === null || s.full_g === null ? "" : s.full_g === s.empty_g ? t("ga_g_same") : t(s.full_g > s.empty_g ? "ga_g_brought" : "ga_g_took", { n: num(Math.abs(s.full_g - s.empty_g) / 1_000) }); return [mark, t("ga_l_in", { time: h.clock(s.came) }), late, moved].filter(Boolean).join(" · "); };
    return `${said()}${S.length ? `<ul class="points" data-order="fixed" data-why="time_size">${S.map((s) => `<li><div><strong><bdi>${esc(s.firm)}</bdi></strong><span class="sub">${esc(line(s))}</span></div>${truck === s.id && (s.came === null || s.empty_g === null) ? "" : s.came === null ? small(`truck:${s.id}`, "ga_g_here", s.firm) : s.empty_g === null ? small(`truck:${s.id}`, "ga_g_leaves", s.firm) : ""}</li>${truck === s.id && s.empty_g === null ? `<li class="gg-in">${err()}${s.came === null ? field("tplate", "ga_plate", "LK 317 B") : ""}${field("kg", "ga_g_kg", "12500", ' inputmode="numeric"')}<div class="stack">${btn(s.came === null ? "truckin" : "truckout", "save", true)}${btn("truck:", "cancel")}</div></li>` : ""}`).join("")}</ul>` : `<p class="hint">${esc(t("ga_g_no_trucks"))}</p>`}
      ${h.manager() ? `<section class="mcard" aria-labelledby="gg_bk"><h3 id="gg_bk">${esc(t("ga_g_book"))}</h3>${truck ? "" : err()}${field("firm", "ga_st_firm_name", "Kivu Foods")}${field("bplate", "ga_plate", "LK 317 B")}${group("ga_st_days", [0, 1].map((d) => press(`day:${d}`, t(d ? "ga_p_tomorrow" : "ga_p_today"), day === d)).join(""), "time_size")}<label class="field" for="gg_at"><span>${esc(t("ga_g_at"))}</span><select id="gg_at" data-pick="gg_at" data-order="fixed" data-why="time_size">${Array.from({ length: 48 }, (_, i) => `<option value="${i * 30}"${String(i * 30) === (F["at"] ?? "480") ? " selected" : ""}>${esc(h.clock(start(0) + i * 1_800))}</option>`).join("")}</select></label>${btn("book", "ga_g_book_go", true)}</section>` : ""}`;
  }
  const start = (d: number): number => { const G = h.G(); return Math.floor((G.now() + G.offset) / 86_400 + d) * 86_400 - G.offset; };
  function noteView(): string {
    const S = h.U().seen(h.site(), h.me()), thumbs = (l: readonly string[], drop = false): string => (l.length ? `<div class="gg-pics" data-order="fixed" data-why="time_size">${l.map((src, i) => `<figure>${pictureHtml(src, t("ga_g_pic", { n: num(i + 1) }), "4 / 3")}${drop ? small(`drop:${i}`, "ga_st_remove", t("ga_g_pic", { n: num(i + 1) })) : ""}</figure>`).join("")}</div>` : "");
    return `${said()}${err()}${group("ga_g_what", (GGR.happened as readonly GuKind[]).map((k) => press(`kind:${k}`, t(GG_KIND[k]), kind === k)).join(""))}
      <label class="field" for="gg_text"><span>${esc(t("ga_g_words_label"))}</span><textarea id="gg_text" data-field="gg_text" rows="3" maxlength="${GGR.text_max}" placeholder="${esc(t("ga_g_words_eg"))}">${esc(F["text"] ?? "")}</textarea></label>${thumbs(pics, true)}
      ${pics.length < GGR.pictures ? pick("ggPic", "ga_g_pic_add") : ""}<div class="stack">${btn("happened", "save", true)}</div><p class="hint">${esc(t("ga_g_pics_who", { n: num(GGR.car_days) }))}</p>
      ${S.notes.length ? `<h3>${esc(t("ga_g_before"))}</h3><ul class="points" data-order="fixed" data-why="time_size">${S.notes.map((n) => `<li><div><strong>${esc(t(GG_KIND[n.kind]))}</strong><span><bdi>${esc(n.text)}</bdi></span><span class="sub">${esc(`${h.date(n.t)}, ${h.clock(n.t)} · ${h.name(n.by)}`)}${n.pics.length && !S.open ? ` · ${esc(t("ga_g_pics_n", { n: num(n.pics.length) }))}` : ""}</span>${S.open ? thumbs(n.pics) : ""}</div></li>`).join("")}</ul>` : ""}
      ${S.pics.length ? `<h3>${esc(t("ga_g_cars"))}</h3>${S.open ? S.pics.map((p) => `<p class="sub">${esc(`${h.date(p.t)}, ${h.clock(p.t)} · ${h.name(p.by)}`)}</p>${thumbs([p.src])}`).join("") : `<p class="hint">${esc(t("ga_g_pics_n", { n: num(S.pics.length) }))}</p>`}` : ""}`;
  }
  const pick = (id: string, word: string): string => reading ? `<p role="status">${esc(t("ga_g_reading"))}</p>${uploadHtml(reading, 100, "queued", t)}` : `<div class="cv-pick"><input id="${id}" type="file" accept="image/png,image/jpeg,image/webp" data-file="${id}"><label class="secondary" for="${id}">${esc(t(word))}</label></div>`;
  /** After somebody went through: a picture of the car, if the guard wants one. */
  const car = (passed: string): string => (passed ? (h.U().pics.some((p) => p.passed === passed) ? `<p role="status">${esc(t("ga_g_car_kept"))}</p>` : `${err()}${pick("ggCar", "ga_g_car")}`) : "");
  const codeView = (): string => `${said()}${err()}<p>${esc(t("ga_g_code_how"))}</p>${field("code", "ga_g_code", t("ga_g_code_hint"), ' maxlength="14" autocapitalize="characters"')}${group("ga_st_way", (["in", "out"] as const).map((w) => press(`way:${w}`, t(w === "in" ? "ga_st_in" : "ga_st_out"), way === w)).join(""))}${field("why", "ga_reason", t("ga_g_code_eg"))}<div class="stack">${btn("glass", "ga_open", true)}</div>`;

  function act(a: string): boolean {
    if (!a.startsWith("gg:")) return false; const [, k = "", v = ""] = a.split(":"), G = h.G(), who = (F["name"] ?? "").trim(); bad = null; done = "";
    if (k === "host") { host = v; delete F["host"]; }
    else if (k === "why") why = true;
    else if (k === "ask") { const p = host ? h.person(host) : null, old = h.A().asks.find((x) => x.id === asked); if (!who && !old) ok({ ok: false, why: "name_missing" }); else if (!p) bad = { word: "ga_g_need_host", how: "ga_g_need_host_how", id: "gg_host" }; else { const r = h.A().ask(h.site(), old?.name ?? who, p, h.me()); if (ok(r)) { asked = r.id!; why = false; } } }
    else if (k === "own") { const r = h.U().write(h.site(), { name: h.A().asks.find((x) => x.id === asked)?.name ?? who, why: F["why"] ?? "", ...((F["plate"] ?? "").trim() ? { plate: F["plate"]! } : {}) }, h.me()); if (ok(r)) letIn(r.id!, G.passes.find((p) => p.id === r.id)!.name); }
    else if (k === "in") { const x = h.A().asks.find((q) => q.id === asked); if (x?.pass) letIn(x.pass, x.name); }
    else if (k === "stop") { wipe(); }
    else if (k === "paper") { const p = G.passes.find((q) => q.id === v); if (p) paper(p); }
    else if (k === "truck") { truck = v; delete F["kg"]; delete F["tplate"]; }
    else if (k === "truckin") { const r = !kg(F["kg"] ?? "") ? { ok: false, why: "not_whole" } : h.H().truckIn(h.site(), F["tplate"] ?? "", kg(F["kg"] ?? "")); if (ok(r)) { truck = ""; done = t("ga_g_truck_in"); } }
    else if (k === "truckout") { const r = h.H().truckOut(truck, kg(F["kg"] ?? "")); if (ok(r)) { truck = ""; done = t("ga_g_truck_out"); } }
    else if (k === "day") day = Number(v) === 1 ? 1 : 0;
    else if (k === "book") { const from = start(day) + Number(F["at"] ?? 480) * 60, firm = (F["firm"] ?? "").trim(); const r: GtRes = !firm ? { ok: false, why: "firm_missing" } : h.H().book({ site: h.site(), from, until: from + 3_600, plate: F["bplate"] ?? "", firm }); if (ok(r)) { delete F["firm"]; delete F["bplate"]; done = t("ga_st_saved"); } else if (r.why === "plate") bad!.id = "gg_bplate"; }
    else if (k === "kind") kind = (GGR.happened as readonly string[]).includes(v) ? (v as GuKind) : "other";
    else if (k === "drop") pics = pics.filter((_, i) => i !== Number(v));
    else if (k === "happened") { if (ok(h.U().happened(h.site(), { kind, text: F["text"] ?? "", pics }, h.me()))) { pics = []; delete F["text"]; done = t("ga_st_saved"); } }
    else if (k === "way") way = v === "out" ? "out" : "in";
    else if (k === "glass") { const r = G.useGlass((F["code"] ?? "").toUpperCase().replace(/[^A-Z0-9]/g, ""), h.lanes()[way], F["why"] ?? ""); if (ok(r)) { wipe(); done = t("ga_opened"); h.through(r.id!); } }
    h.redraw(); return true;
  }
  /** Typing is kept; true when the screen must be drawn again (a list that follows the typing). */
  const input = (key: string, value: string): boolean => { if (!key.startsWith("gg_")) return false; F[key.slice(3)] = value; return key === "gg_find" || key === "gg_host"; };
  /** A picture is read by its bytes, made smaller and drawn anew: where and with what it was taken does not come along. */
  function file(what: string, f: File, passed: string): void {
    const fail = (): void => { reading = ""; bad = { word: "ga_g_pic_bad", how: "ga_g_pic_bad_how", id: what }; h.redraw(); }; bad = null; done = ""; if (f.size > GGR.picture_bytes) { fail(); return; } reading = f.name; h.redraw();
    void f.arrayBuffer().then((buf) => {
      const b = new Uint8Array(buf), is = (l: number[], at = 0): boolean => l.every((x, i) => b[at + i] === x); if (!is([0x89, 0x50, 0x4e, 0x47]) && !is([0xff, 0xd8, 0xff]) && !(is([0x52, 0x49, 0x46, 0x46]) && is([0x57, 0x45, 0x42, 0x50], 8))) { fail(); return; }
      const r = new FileReader(); r.onload = () => { const img = new Image(); img.onerror = fail; img.onload = () => { const s = Math.min(1, GGR.picture_side / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s)); c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height); const src = c.toDataURL("image/webp", 0.8); reading = ""; if (what === "ggCar") ok(h.U().picture(passed, src, h.me())); else if (pics.length < GGR.pictures) pics.push(src); h.redraw(); }; img.src = String(r.result); }; r.onerror = fail; r.readAsDataURL(new Blob([buf], { type: "image/png" }));
    }).catch(fail);
  }
  return { act, input, file, pass, car, html: (v: GgView): string => (v === "new" ? newView() : v === "find" ? findView() : v === "trucks" ? trucksView() : v === "note" ? noteView() : codeView()), reset: (): void => { wipe(); done = ""; reading = ""; },
    /** For the sample answers beside the phone. */ asked: (): string => asked, typed: (x: Record<string, string>, pick_ = ""): void => { Object.assign(F, x); if (pick_) host = pick_; }, get said(): string { return done; } };
}
