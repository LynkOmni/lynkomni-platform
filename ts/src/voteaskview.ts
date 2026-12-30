/** What a ballot asks, as the organiser writes it (LynkVote, every option on screen, piece 1): several questions, each with its own way of
 *  counting, how many may be chosen, the order of the names, and the words, pictures, videos and papers beside them. It keeps what is
 *  typed until Save; the rules are ts/src/voteballot.ts and voteorg.ts. Words: web/office (prefix vg_); acts and inputs: of:vg:q:… */
import { noticeHtml } from "./errorbox.js";
import { outLinkHtml } from "./outlink.js";
import { pictureHtml } from "./placeholder.js";
import { pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import { pfFix, pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";
import { VWRITTEN } from "./votewritten.js";
import { VBALLOT, vbKind } from "./voteballot.js";
import type { VbName, VbShow } from "./voteballot.js";
import { DESK } from "./votedesk.js";
import { VO_METHODS } from "./voteorg.js";
import type { VgAsk, VgElection, VgSetup } from "./voteorg.js";

type VaT = (k: string, v?: Record<string, string | number>) => string;
export interface VaLook { t: VaT; e: (s: unknown) => string; int: (n: number) => string; btn: (a: string, w: string, cls?: string, name?: string) => string; acts: (...x: string[]) => string; part: (title: string, body: string, rule?: string) => string; icon: (id: string) => string }
interface VaPaper { name: string; file: string }
interface VaName { name: string; cost: string; about: string; video: string; photo: string; paper: VaPaper | null; people: string }
interface VaRow { title: string; method: string; majority: string; seats: string; points: string; top: string; money: string; least: string; most: string; blank: boolean; note: string; words: string; order: string; photo: string; papers: VaPaper[]; names: VaName[]; open: boolean; only: string[]; /** how many names a voter may write */ written: string }
const VA_YESNO = ["yes", "no", "abstain"] as const, /** the ways that can fill more than one seat, and the ones where people give numbers up to a highest */ VA_SEATS = ["plurality", "approval", "stv", "cumulative", "score", "dhondt", "sainte_lague", "modified_sainte_lague", "largest_remainder_hare", "largest_remainder_droop", "largest_remainder_imperiali"], VA_TOP = ["score", "star", "majority_judgment"], VA_POINTS = ["cumulative", "budget"], VA_EG = ["Ama K.", "Bola O.", "Chidi N."];
const vaName = (name = "", x: VbName = {}): VaName => ({ name, cost: "", about: x.about ?? "", video: x.video ?? "", photo: x.photo ?? "", paper: x.paper ?? null, people: (x.people ?? []).join("\n") });
const vaRow = (x: Partial<VaRow> = {}): VaRow => ({ title: "", method: "plurality", majority: "simple", seats: "1", points: "", top: "", money: "", least: "", most: "", blank: true, note: "", words: "", order: "each", photo: "", papers: [], names: [vaName(), vaName(), vaName()], open: false, only: [], written: "0", ...x });
const vaWhole = (s: string): number | null => (/^\d{1,3}$/.test(s.trim()) ? Number(s) : s.trim() ? NaN : null);
const vaMoney = (s: string): number => { const x = s.trim(); return /^(\d{1,12}|\d{1,3}([\s\u00a0,.'’]\d{3}){1,3})$/.test(x) ? Number(x.replace(/\D/g, "")) : 0; };   // whole amounts only, never a guess about a part of one
/** A paper is a PDF by its first bytes, never by its name. */
export const vaIsPdf = (b: Uint8Array): boolean => b.length > 8 && String.fromCharCode(...b.slice(0, 5)) === "%PDF-";

export class VoteAsks {
  rows: VaRow[] = [vaRow()]; private from: string | null = null; /** what was wrong with a chosen file, by its place */ private why = new Map<string, PfRead | null>(); /** pictures a person at LynkOmni looks at first: hidden until then */ private asked = new Set<string>(); private big = new Set<string>();
  constructor(private readonly L: VaLook) {}
  /** The questions of a vote that is being changed, or one empty question for a new vote. */
  load(v: VgElection | null, from: Omit<VgSetup, "opens" | "closes"> | null = null): void {
    this.groups = [...new Set((v?.roll ?? []).map((x) => x.group).filter(Boolean))].sort(); if (!from && this.from === (v?.id ?? "")) return; this.from = v?.id ?? ""; this.why.clear(); this.asked.clear(); const yes = (m: string): boolean => m === "yes_no";
    const make = (q: { method: string; choices: readonly string[]; seats?: number; least?: number | null; most?: number | null; blank?: boolean; majority?: string; points?: number | null; top?: number | null; costs?: Record<string, number> | null; budget_total?: number | null; only?: readonly string[] | null; written?: number | null }, s: VbShow = {}): VaRow => { const r = vaRow({ title: s.title ?? "", method: q.method, majority: q.majority ?? "simple", seats: String(q.seats ?? 1), points: q.points ? String(q.points) : "", top: q.top ? String(q.top) : "", money: q.budget_total ? String(q.budget_total) : "", least: q.least ? String(q.least) : "", most: q.most ? String(q.most) : "", blank: q.blank ?? false, only: [...(q.only ?? [])], written: String(q.written ?? 0), note: s.note ?? "", words: s.words ?? "", order: s.order ?? "each", photo: s.photo ?? "", papers: [...(s.papers ?? [])], open: !!(s.words || s.note || s.photo || s.papers?.length || s.names?.length) }); const l = q.choices.map((c, i) => ({ ...vaName(c, s.names?.[i]), cost: q.costs?.[c] ? String(q.costs[c]) : "" })); while (!yes(q.method) && l.length < 3) l.push(vaName()); r.names = l; return r; };
    const s = from ?? v; this.rows = !s ? [vaRow()] : [make(s, s.show?.[0]), ...(s.more ?? []).map((q, i) => make({ ...q, choices: q.candidates }, s.show?.[i + 1]))];
  }
  /** The groups of the voters of this vote: a question may be only for some of them. */
  private groups: string[] = [];
  forget(): void { this.from = null; }
  private yes(r: VaRow): boolean { return r.method === "yes_no"; }
  private own(r: VaRow): boolean { return (VBALLOT.own_number.ballots as readonly string[]).includes(vbKind(r.method)); }
  /** A name may be a list or a team where one choice is marked. */
  private team(r: VaRow): boolean { return vbKind(r.method) === "choose" && !this.yes(r) && r.method !== "two_round"; }
  private people(x: VaName): string[] { return x.people.split(/\r?\n/).map((y) => y.trim()).filter(Boolean); }
  /** The most names a voter may write here: one where one name is chosen, a few where several are, none on the other kinds. */
  private writable(r: VaRow): number { return !(VWRITTEN.methods as readonly string[]).includes(r.method) ? 0 : vbKind(r.method) === "choose" ? 1 : VWRITTEN.most_names; }
  private names(r: VaRow): VaName[] { return this.yes(r) ? VA_YESNO.map((n, i) => ({ ...(r.names[i] ?? vaName()), name: n })) : r.names; }

  // ---- drawing
  private id(k: number, f: string): string { return `vg-q${k}-${f.replace(":", "-")}`; }
  private box(k: number, f: string, label: string, value: string, eg: string, more = ""): string { const { e } = this.L; return `<label class="of-field" for="${this.id(k, f)}"><span>${e(label)}</span><input id="${this.id(k, f)}" type="text" data-in="of:vg:q:${k}:${f}" autocomplete="off" data-draft${more} value="${e(value)}" placeholder="${e(eg)}"></label>`; }
  private text(k: number, f: string, label: string, value: string, eg: string, most: number): string { const { e } = this.L; return `<label class="of-field" for="${this.id(k, f)}"><span>${e(label)}</span><textarea id="${this.id(k, f)}" class="of-note" data-in="of:vg:q:${k}:${f}" data-draft maxlength="${most}" placeholder="${e(eg)}">${e(value)}</textarea></label>`; }
  private sel(k: number, f: string, label: string, on: string, all: readonly (readonly [string, string])[]): string { const { e, t } = this.L; return `<label class="of-field" for="${this.id(k, f)}"><span>${e(label)}</span><select id="${this.id(k, f)}" data-in="of:vg:q:${k}:${f}">${all.map(([x, w]) => `<option value="${e(x)}"${x === on ? " selected" : ""}>${e(t(w))}</option>`).join("")}</select></label>`; }
  private pick(k: number, f: string, label: string, pdf: boolean): string {
    const { e, t } = this.L, at = `${k}:${f}`, id = this.id(k, f), bad = this.why.get(at);
    return `<div class="vg-pick"><label class="secondary bd-upload" for="${id}">${this.L.icon("ui-plus")}<span>${e(label)}</span></label><input class="bd-file" id="${id}" type="file" data-file="of:vg:q:${at}" accept="${pdf ? ".pdf" : ".png,.jpg,.jpeg,.webp"}">${this.asked.has(at) ? noticeHtml(t, { level: "info", text: t("bd_asked") }) : ""}${bad === undefined ? "" : bad ? pictureProblemsHtml(t, bad.problems, `of:vg:qfix:${at.replace(/:/g, ".")}`, id) : noticeHtml(t, { level: "error", text: t(this.big.has(at) ? "bi_why_size" : "vg_n_paper"), field: id, how: t("vg_n_paper_how") })}</div>`;
  }
  private got(k: number, f: string, inner: string, name: string): string { return `<div class="vg-got">${inner}${this.L.btn(`qdrop:${k}:${f}`, "of_grid_remove_short", "link", name)}</div>`; }
  private paper(p: VaPaper): string { return `<span class="vg-paper">${this.L.icon("ui-doc")}<bdi data-names="off">${this.L.e(p.name)}</bdi></span>`; }
  private beside(r: VaRow, k: number): string {
    const { e, t, int } = this.L, L = VBALLOT.longest, names = this.names(r).map((x, i) => ({ x, i })).filter(({ x }) => x.name.trim());
    const say = (n: string): string => (this.yes(r) ? t(n === "yes" ? "acl_yes" : n === "no" ? "acl_no" : "vg_abstain") : n);
    return `<div class="vg-beside"><div class="acl-form">${k ? this.text(k, "note", t("vg_q_note"), r.note, t("vg_h_note"), L.note) : ""}${this.text(k, "words", t("vg_q_words"), r.words, t("vg_h_words"), L.words)}</div>
      <div class="acl-form">${this.sel(k, "order", t("vg_order"), r.order, VBALLOT.order_ways.map((w) => [w, `vg_or_${w}`] as const))}</div><div class="vg-files">${this.pick(k, "photo", t("vg_q_photo"), false)}${r.papers.length < VBALLOT.most_papers ? this.pick(k, "papers", t("vg_q_paper"), true) : ""}</div>
      ${r.photo ? this.got(k, "photo", `<span class="vg-pic">${pictureHtml(r.photo, t("vg_q_photo"), "3 / 1")}</span>`, t("vg_q_photo")) : ""}${r.papers.map((p, i) => this.got(k, `papers:${i}`, this.paper(p), p.name)).join("")}
      ${names.length ? `<p class="note">${e(t("vg_same_room", { n: int(L.about) }))}</p>` : `<p class="note">${e(t("vg_names_first"))}</p>`}${names.map(({ x, i }) => `<section class="vg-one"><h3 data-names="off">${e(say(x.name))}</h3><div class="acl-form">${this.text(k, `about:${i}`, t("vg_n_about"), x.about, t("vg_h_about"), L.about)}${this.team(r) ? this.text(k, `people:${i}`, t("vg_n_people"), x.people, "Ama K.\nBen O.", 6000) : ""}</div><div class="acl-form">${this.box(k, `video:${i}`, t("vg_n_video"), x.video, "https://video.example.org/ama", ' inputmode="url" dir="ltr"')}</div><div class="vg-files">${this.pick(k, `photo:${i}`, t("vg_n_photo"), false)}${this.pick(k, `paper:${i}`, t("vg_n_pdf"), true)}</div>${x.photo ? this.got(k, `photo:${i}`, `<span class="vg-face">${pictureHtml(x.photo, say(x.name), "1 / 1")}</span>`, say(x.name)) : ""}${x.paper ? this.got(k, `paper:${i}`, this.paper(x.paper), x.paper.name) : ""}</section>`).join("")}
      <details class="vg-rules"><summary>${e(t("vg_pic_rules"))}</summary>${pictureRulesHtml(t, "avatar")}</details></div>`;
  }
  html(): string {
    const { t, e, int, btn, acts, part } = this.L, many = this.rows.length > 1;
    const one = (r: VaRow, k: number): string => {
      const yes = this.yes(r), own = this.own(r), tick = (a: string, w: string, on: boolean): string => `<button type="button" class="secondary vg-tick${on ? " on" : ""}" aria-pressed="${on}" data-act="of:vg:${a}:${k}">${on ? this.L.icon("ui-check") : ""}<span>${e(t(w))}</span></button>`;
      const head = `<div class="acl-form">${many ? this.box(k, "title", t("vg_q_ask"), r.title, t("vg_h_ask")) : ""}${this.sel(k, "method", t("vg_method"), r.method, VO_METHODS.map((m) => [m, `vg_m_${m}`] as const))}${yes ? this.sel(k, "majority", t("vg_majority"), r.majority, DESK.majority_order.map((m) => [m, `vg_mj_${m}`] as const)) : ""}</div>`;
      const how = `<p class="note">${e(t(`vg_e_${r.method}`))}</p>`, names = yes ? "" : `<div class="acl-form">${r.names.map((x, i) => this.box(k, `name:${i}`, t("vg_choice_n", { n: int(i + 1) }), x.name, VA_EG[i % 3]!)).join("")}</div><div class="acl-form">${VA_SEATS.includes(r.method) ? this.box(k, "seats", t("vg_seats"), r.seats, "1", ' inputmode="numeric"') : ""}${VA_POINTS.includes(r.method) ? this.box(k, "points", t("vg_points_each"), r.points, "10", ' inputmode="numeric"') : ""}${VA_TOP.includes(r.method) ? this.box(k, "top", t("vg_top_n"), r.top, "5", ' inputmode="numeric"') : ""}${r.method === "budget" ? this.box(k, "money", t("vg_money"), r.money, "5000", ' inputmode="numeric"') + r.names.map((x, i) => ({ x, i })).filter(({ x }) => x.name.trim()).map(({ x, i }) => this.box(k, `cost:${i}`, t("vg_cost", { name: x.name.trim() }), x.cost, "1200", ' inputmode="numeric"')).join("") : ""}${own ? this.box(k, "least", t("vg_least_n"), r.least, "1", ' inputmode="numeric"') + this.box(k, "most", t("vg_most_n"), r.most, "2", ' inputmode="numeric"') : ""}</div>`;
      const groups = [...new Set([...this.groups, ...r.only])], whom = groups.length && (many || r.only.length) ? `<h3>${e(t("vg_q_only"))}</h3><div class="kd-pick" role="group" aria-label="${e(t("vg_q_only"))}">${groups.map((g, i) => `<button type="button" class="secondary vg-tick${r.only.includes(g) ? " on" : ""}" aria-pressed="${r.only.includes(g)}" data-names="off" data-act="of:vg:qonly:${k}:${i}">${r.only.includes(g) ? this.L.icon("ui-check") : ""}<span>${e(g)}</span></button>`).join("")}</div><p class="note">${e(t("vg_q_only_rule"))}</p>` : "";
      const w = this.writable(r), write = w ? `<div class="acl-form"><label class="of-field" for="${this.id(k, "written")}"><span>${e(t("vg_o_written"))}</span><select id="${this.id(k, "written")}" data-in="of:vg:q:${k}:written">${Array.from({ length: w + 1 }, (_, i) => `<option value="${i}"${String(i) === r.written ? " selected" : ""}>${e(int(i))}</option>`).join("")}</select></label></div>${r.written !== "0" ? `<p class="note">${e(t("vg_o_written_rule"))}</p>` : ""}` : "";
      return part(many ? t("vg_q_n", { n: int(k + 1) }) : t("vg_what"), `${head}${how}${names}${write}<div class="kd-pick" role="group" aria-label="${e(t("vg_how"))}" data-order="fixed" data-why="steps">${yes || vbKind(r.method) === "choose" || own ? tick("qblank", "vg_o_blank", r.blank) : ""}${tick("qopen", "vg_beside", r.open)}</div>${whom}${r.open ? this.beside(r, k) : ""}${acts(yes ? "" : btn(`qmore:${k}`, "vg_more_choices"), many ? btn(`qgone:${k}`, "vg_q_drop", "secondary", t("vg_q_n", { n: int(k + 1) })) : "")}`);
    };
    return `${this.rows.map(one).join("")}${this.rows.length < VBALLOT.most_questions ? acts(btn("qadd", "vg_q_add")) : ""}`;
  }
  /** What a vote that no longer changes asks: every question with its names and what stands beside them. */
  static shut(v: VgElection, L: VaLook, table: (head: readonly string[], rows: readonly (readonly string[])[]) => string, qs: readonly { method: string; candidates: readonly string[]; least?: number | null; most?: number | null }[]): string {
    const say = (m: string, n: string): string => (m === "yes_no" ? L.t(n === "yes" ? "acl_yes" : n === "no" ? "acl_no" : "vg_abstain") : n), row = (n: string, m: string, y: VbName | undefined): string[] => [`<strong data-names="off">${L.e(say(m, n))}</strong>`, L.e(y?.about ?? "") || "—", [y?.video ? outLinkHtml({ href: y.video, label: L.t("vg_n_video") }) : "", y?.paper ? L.e(y.paper.name) : "", y?.photo ? L.e(L.t("vg_n_photo")) : ""].filter(Boolean).join(", ") || "—"];
    return qs.map((q, k) => L.part(qs.length > 1 ? L.t("vg_q_n", { n: L.int(k + 1) }) : L.t("vg_what"), `${v.show?.[k]?.title ? `<p><strong data-names="off">${L.e(v.show[k]!.title)}</strong></p>` : ""}<p class="note">${L.e(L.t(`vg_m_${q.method}`))}</p>${v.show?.[k]?.names?.length ? table(["ow_choices", "vg_n_about", "vg_beside"], q.candidates.map((n, i) => row(n, q.method, v.show?.[k]?.names?.[i]))) : `<p data-names="off">${L.e(q.candidates.map((n) => say(q.method, n)).join(", "))}</p>`}`)).join("");
  }

  // ---- typing, pressing, files
  input(rest: string, value: string): void {
    const [a = "", f = "", b = ""] = rest.split(":"), r = this.rows[Number(a)], n = r?.names[Number(b)]; if (!r) return;
    if (f === "title" || f === "method" || f === "majority" || f === "seats" || f === "points" || f === "top" || f === "money" || f === "least" || f === "most" || f === "note" || f === "words" || f === "order" || f === "written") { r[f] = value; if (f === "method") { while (r.names.length < 3) r.names.push(vaName()); if (!this.own(r)) r.least = r.most = ""; r.written = String(Math.min(Number(r.written), this.writable(r))); } }
    else if ((f === "name" || f === "cost") && n) n[f] = value; else if ((f === "about" || f === "video" || f === "people")) { while (r.names.length <= Number(b)) r.names.push(vaName()); r.names[Number(b)]![f] = value; }
  }
  /** True when the press was this form's. */
  act(k: string, x: string, y: string, z: string): boolean {
    const r = this.rows[Number(x)]; if (k === "qadd") { if (this.rows.length < VBALLOT.most_questions) this.rows.push(vaRow()); return true; }
    if (k === "qfix") { const at = x.replace(/\./g, ":"), w = this.why.get(at), [q = "0", f = "", n = ""] = at.split(":"); if (w) { if (y === "ask") { this.why.delete(at); this.asked.add(at); } else pfFix(f === "photo" && !n ? "cover" : "avatar", y, w, [], (got) => { this.took(at, got); this.drawn(); }); } return true; }
    if (!r || !["qblank", "qonly", "qopen", "qmore", "qgone", "qdrop"].includes(k)) return false;
    if (k === "qonly") { const g = [...new Set([...this.groups, ...r.only])][Number(y)]; if (g) r.only = r.only.includes(g) ? r.only.filter((x) => x !== g) : [...r.only, g]; } else if (k === "qblank") r.blank = !r.blank; else if (k === "qopen") r.open = !r.open; else if (k === "qmore") r.names.push(vaName(), vaName()); else if (k === "qgone") { this.rows.splice(Number(x), 1); this.why.clear(); this.asked.clear(); }
    else if (y === "papers") r.papers.splice(Number(z), 1); else if (z === "") r.photo = ""; else if (r.names[Number(z)]) { if (y === "photo") r.names[Number(z)]!.photo = ""; else r.names[Number(z)]!.paper = null; } return true;
  }
  private drawn: () => void = () => undefined;
  private took(at: string, got: PfRead): void { const [q = "0", , n = ""] = at.split(":"); if (got.problems.length) this.why.set(at, got); else { this.why.delete(at); this.put(Number(q), n, got.src); } }
  private put(q: number, n: string, src: string): void { const r = this.rows[q]; if (!r) return; if (n === "") r.photo = src; else { while (r.names.length <= Number(n)) r.names.push(vaName()); r.names[Number(n)]!.photo = src; } }
  /** A chosen file: a picture goes through every picture rule, a paper must be a PDF. The cloud scans both again before anyone sees them. */
  file(rest: string, file: File, draw: () => void): void {
    this.drawn = draw; const [a = "", f = "", n = ""] = rest.split(":"), r = this.rows[Number(a)]; if (!r) return;
    if (f === "photo") { this.asked.delete(rest); pfRead(n === "" ? "cover" : "avatar", file, file.name, [], (got) => { this.took(rest, got); draw(); }); return; }
    void file.arrayBuffer().then((buf) => {
      const b = new Uint8Array(buf), heavy = b.length > VBALLOT.paper_mb * 1048576; if (heavy) this.big.add(rest); else this.big.delete(rest); if (heavy || !vaIsPdf(b)) { this.why.set(rest, null); draw(); return; } this.why.delete(rest); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      const p = { name: [...file.name.replace(/\.pdf$/i, "")].slice(0, VBALLOT.longest.paper).join(""), file: `data:application/pdf;base64,${btoa(s)}` }; if (n === "") { if (r.papers.length < VBALLOT.most_papers) r.papers.push(p); } else { while (r.names.length <= Number(n)) r.names.push(vaName()); r.names[Number(n)]!.paper = p; } draw();
    });
  }
  /** The questions for the engine, or the word of what is wrong. Names left empty go, with everything beside them. */
  read(): Pick<VgSetup, "method" | "choices" | "seats" | "blank" | "majority" | "least" | "most" | "points" | "top" | "costs" | "budget_total" | "only" | "written" | "more" | "show"> | string {
    const asks: (VgAsk & { method: string })[] = [], show: VbShow[] = [], many = this.rows.length > 1;
    for (const r of this.rows) {
      const kept = this.names(r).filter((x) => x.name.trim()), seats = vaWhole(r.seats) ?? 1, own = this.own(r), least = own ? vaWhole(r.least) : null, most = own ? vaWhole(r.most) : null; if (!(seats >= 1) || Number.isNaN(least) || Number.isNaN(most) || least === 0 || most === 0) return "seats"; const pts = VA_POINTS.includes(r.method) ? vaWhole(r.points) : null, top = VA_TOP.includes(r.method) ? vaWhole(r.top) : null, budget = r.method === "budget", money = budget ? vaMoney(r.money) : null, costs = budget ? Object.fromEntries(kept.map((x) => [x.name.trim(), vaMoney(x.cost)])) : null; if (Number.isNaN(pts) || pts === 0 || Number.isNaN(top) || top === 0 || (top ?? 1) > 100) return "seats"; if (budget && (!money || Object.values(costs!).some((x) => !x))) return "costs";
      asks.push({ method: r.method, candidates: kept.map((x) => x.name.trim()), seats: this.yes(r) ? 1 : seats, blank: (vbKind(r.method) === "choose" || own) && r.blank, majority: r.majority, least, most, points: pts ?? (VA_POINTS.includes(r.method) ? 10 : null), top, costs, budget_total: money, only: r.only.length ? [...r.only] : null, written: Math.min(Number(r.written) || 0, this.writable(r)) });
      const names = kept.map((x): VbName => ({ ...(x.about.trim() ? { about: x.about.trim() } : {}), ...(x.photo ? { photo: x.photo } : {}), ...(x.video.trim() ? { video: x.video.trim() } : {}), ...(x.paper ? { paper: x.paper } : {}), ...(this.team(r) && this.people(x).length ? { people: this.people(x) } : {}) }));
      show.push({ ...(many && r.title.trim() ? { title: r.title.trim() } : {}), ...(r.words.trim() ? { words: r.words.trim() } : {}), ...(r.note.trim() ? { note: r.note.trim() } : {}), ...(r.photo ? { photo: r.photo } : {}), ...(r.papers.length ? { papers: r.papers } : {}), ...(r.order !== "each" ? { order: r.order } : {}), ...(names.some((x) => Object.keys(x).length) ? { names } : {}) });
    }
    const a = asks[0]!; return { method: a.method, choices: a.candidates, seats: a.seats ?? 1, blank: !!a.blank, majority: a.majority ?? "simple", least: a.least ?? null, most: a.most ?? null, points: a.points ?? null, top: a.top ?? null, costs: a.costs ?? null, budget_total: a.budget_total ?? null, only: a.only ? [...a.only] : null, written: a.written ?? 0, more: asks.slice(1), show: many || show.some((x) => Object.keys(x).length) ? show : [] };
  }
}
