/** Small children, a boarding house and money paid ahead, on screen (build section 9B; catalog/school.v1.json life), drawn with the
 *  parts of ts/src/schoolview.ts from ts/src/schoollife.ts. Words live in web/office (prefix sch_l_, sch_b_ and sch_w_). */
import { LiveSchoolLife } from "./schoollife.js";
import type { SlfKind, SlfPass } from "./schoollife.js";
import { noticeHtml } from "./errorbox.js";
import { shAdd, shEsc, shInt } from "./schoolview.js";
import type { SchoolView } from "./schoolview.js";
import type { ScRes } from "./schoollive.js";

export const SLF_PAGES = ["sch_small", "sch_house"] as const;
export const SLV_KIND: Record<SlfKind, string> = { meal: "sch_l_meal", sleep: "sch_l_sleep", care: "sch_l_care", milestone: "sch_l_first" };
const slvMin = (s: string): number => { const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim()); return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
export const slvClock = (m: number): string => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

export class SchoolLifeView {
  L: LiveSchoolLife;
  constructor(private v: SchoolView) { this.L = new LiveSchoolLife(v.E, v.care.C); }
  private t = (k: string, x?: Record<string, string | number>): string => this.v.t(k, x);
  why(w: string): string | null { const W: Record<string, string> = { bed_there: "sch_b_why_there", bed_taken: "sch_b_why_taken", no_bed: "sch_b_why_none", pass_there: "sch_b_why_pass", not_signed: "sch_b_why_signed", not_allowed_yet: "sch_b_why_head", not_today: "sch_w_why", already_in: "sch_l_why_in", not_in: "sch_l_why_out", night_missing: "sch_b_why_missing", minutes: "sch_why_figure" }; return W[w] ?? null; }
  private none(): string { return `<p class="note">${shEsc(this.t("so_none"))}</p>`; }
  private kids(): [string, string][] { return this.v.E.learners.filter((l) => l.state === "enrolled").map((l) => [l.id, `${l.name} · ${this.v.E.cls(l.cls ?? "")?.name ?? ""}`]); }
  private day(d: string): string { return `<bdi class="sch-day">${shEsc(d)}</bdi>`; }
  private clock(m: number): string { return `<bdi dir="ltr">${slvClock(m)}</bdi>`; }
  private at(): number { const x = slvMin(this.v.f["lnow"] ?? ""); return Number.isNaN(x) ? Math.floor((((this.v.E.now() + this.v.c.offset()) % 86_400) + 86_400) % 86_400 / 60) : x; }

  // ---- small children ----
  private small(): string {
    const v = this.v, L = this.L, kids = this.kids(), pick = v.select("slL", "llearner", "sch_learner", kids), l = v.f["llearner"] ?? "", d = L.dayOf(v.who, l), day = v.E.today(), s = L.stays.find((x) => x.learner === l && x.day === day && x.out === null), h = L.hours.find((x) => x.learner === l), late = L.stillHere(this.at()), cls = v.E.learner(l)?.cls ?? "", away = L.awayOn(cls, day);
    const rows = (d?.notes ?? []).map((x) => [this.clock(x.at), shEsc(this.t(SLV_KIND[x.kind])), `<span dir="auto">${shEsc([x.minutes ? this.t("sd_minutes", { n: x.minutes }) : "", x.text].filter(Boolean).join(" · "))}</span>`, shEsc(v.name(x.by))]);
    const kind = (v.f["lkind"] || "meal") as SlfKind;
    return `${v.top("sch_small")}${late.length ? noticeHtml(this.t, { level: "info", text: `${this.t("sch_l_still")} ${late.map((x) => `${v.name(x.learner)} (${this.t("sd_minutes", { n: x.late })})`).join(", ")}` }) : ""}<div class="acl-form">${pick}</div>
      ${v.section(this.t("bo_today"), d ? `${rows.length ? `${v.table(["dr_f_time", "acl_col_journal_kind", "of_col_what", "of_col_who"], rows)}<p><strong>${shEsc(this.t("sch_l_slept", { n: d.sleep }))}</strong></p>` : this.none()}<div class="acl-form">${v.select("slK", "lkind", "acl_col_journal_kind", (Object.keys(SLV_KIND) as SlfKind[]).map((k) => [k, this.t(SLV_KIND[k])]))}${v.field("slT", "lat", "dr_f_time", "12:15")}${kind === "sleep" ? v.field("slM", "lmin", "sn_f_minutes", "45", "numeric") : v.field("slX", "ltext", "of_col_what", this.t("sch_l_eg"))}</div><div class="acl-acts">${v.btn("lwrite", "acl_save", "primary")}</div>` : this.none())}
      ${v.section(this.t("sch_l_hours"), `<ul class="rows"><li><span>${shEsc(this.t("sch_l_agreed"))}</span><span>${h ? `<bdi dir="ltr">${slvClock(h.from)}–${slvClock(h.to)}</bdi>` : "–"}</span></li><li><span>${shEsc(this.t("sch_l_here"))}</span><span>${s ? this.clock(s.in) : shEsc(this.t("acl_no"))}</span></li></ul><div class="acl-form">${v.field("slN", "lnow", "dr_f_time", "16:30")}${v.field("slW", "lwith", s ? "sch_fetched_by" : "sch_l_brought", "Nadia")}</div><div class="acl-acts">${s ? v.btn(`lfetch:${l}`, "sch_l_fetch") : v.btn(`lbring:${l}`, "sch_l_bring")}</div><h3>${shEsc(this.t("sch_l_agreed"))}</h3><div class="acl-form">${v.field("slF", "lfrom", "acl_f_from", "08:00")}${v.field("slO", "lto", "acl_f_to", "16:00")}</div><div class="acl-acts">${v.btn(`lhours:${l}`, "acl_save")}</div>`)}
      ${v.section(this.t("sch_l_away"), away.length ? `${v.table(["sch_learner", "of_credit_reason"], away.map((x) => [`<strong dir="auto">${shEsc(v.name(x))}</strong>`, `<span dir="auto">${shEsc(L.whyAway(v.who, x, day) ?? "–")}</span>`]))}<div class="acl-acts">${v.btn(`lfill:${cls}`, "sch_l_fill")}</div>` : this.none())}`;
  }

  // ---- the boarding house and the money paid ahead ----
  private passRow(p: SlfPass): string[] {
    const v = this.v, st = p.back ? "sch_b_back" : p.ended ? "iv_sub_ended" : p.out ? "sch_b_out" : p.allowed ? "sch_b_allowed" : p.signed ? "sch_b_signed" : "sch_b_asked";
    const does = p.back || p.ended ? "–" : p.out ? v.btn(`bback:${p.id}`, "sch_b_doback") : !p.signed ? v.btn(`bend:${p.id}`, "gl_remove") : !p.allowed ? `${v.btn(`ballow:${p.id}`, "of_do_approve")}${v.btn(`bend:${p.id}`, "gl_remove")}` : `${v.btn(`bout:${p.id}`, "sch_b_doout")}${v.btn(`bend:${p.id}`, "gl_remove")}`;
    return [`<strong dir="auto">${shEsc(v.name(p.learner))}</strong><br><span class="note" dir="auto">${shEsc(`${this.t("sch_b_with")}: ${p.with}`)}</span>`, `${this.day(p.from)} – ${this.day(p.to)}`, shEsc(this.t(st)), `<div class="acl-acts">${does}</div>`];
  }
  private house(): string {
    const v = this.v, L = this.L, kids = this.kids(), houses = [...new Set(L.beds.map((b) => b.house))], today = v.E.today(), h = houses.includes(v.f["bhouse"] ?? "") ? v.f["bhouse"]! : houses[0] ?? ""; v.f["bhouse"] = h;
    const night = L.nights.find((x) => x.house === h && x.day === today), miss = L.notSeen(h), over = L.overdue(), beds = L.beds.filter((b) => b.house === h).map((b) => [`<bdi>${shEsc(b.bed)}</bdi>`, b.learner ? `<strong dir="auto">${shEsc(v.name(b.learner))}</strong>` : shEsc(this.t("hb_free")), b.learner ? v.btn(`bleave:${b.learner}`, "sch_b_clear") : "–"]);
    const nightly = !h ? this.none() : !night ? `<div class="acl-acts">${v.btn(`bnight:${h}`, "sch_b_start", "primary")}</div>` : night.ended ? `<p>${shEsc(this.t(night.ended.missing.length ? "sch_b_done_miss" : "sch_b_done", { n: night.ended.missing.length }))}</p>` : `<ul class="rows">${L.sleepers(h).map((l) => `<li><span><bdi>${shEsc(v.name(l))}</bdi></span>${night.seen[l] ? `<span>${shEsc(this.t(night.seen[l] === "out" ? "sch_b_out" : "sch_b_in"))}</span>` : v.btn(`bseen:${l}`, "sch_b_see")}</li>`).join("")}</ul>${miss.length ? `<div class="acl-form">${v.field("sbT", "btext", "sch_b_what", this.t("sch_b_what_eg"))}</div>` : ""}<div class="acl-acts">${v.btn(`bdone:${h}`, "sch_b_end")}</div>`;
    const free = L.beds.filter((b) => b.house === h && !b.learner).map((b): [string, string] => [b.bed, b.bed]), l = v.select("swL", "wlearner", "sch_learner", kids), wl = v.f["wlearner"] ?? "", sales = L.moves.filter((m) => m.kind === "out" && m.day === today).slice(-6).reverse();
    return `${v.top("sch_house")}${over.length ? noticeHtml(this.t, { level: "warning", text: `${this.t("sch_b_over")} ${over.map((p) => v.name(p.learner)).join(", ")}` }) : ""}${houses.length > 1 ? `<div class="acl-form">${v.select("sbH", "bhouse", "sch_b_house", houses.map((x) => [x, x]))}</div>` : ""}
      ${v.section(this.t("sch_b_night"), nightly)}
      ${v.section(this.t("sch_b_passes"), `${L.passes.length ? v.table(["sch_learner", "of_col_date", "of_col_state", "of_col_action"], [...L.passes].reverse().slice(0, 12).map((p) => this.passRow(p))) : this.none()}<div class="acl-form">${v.select("sbL", "blearner", "sch_learner", kids)}${v.field("sbA", "bfrom", "acl_f_from", shAdd(today, 2))}${v.field("sbB", "bto", "acl_f_to", shAdd(today, 4))}${v.field("sbW", "bwith", "sch_b_with", "Nadia")}</div><div class="acl-acts">${v.btn("bask", "sch_b_ask")}</div>`)}
      ${v.section(this.t("sch_b_beds"), `${beds.length ? v.table(["prp_bed", "sch_learner", "of_col_action"], beds) : this.none()}${free.length ? `<div class="acl-form">${v.select("sbD", "bbed", "prp_bed", free)}${v.select("sbE", "bwho", "sch_learner", kids)}</div><div class="acl-acts">${v.btn("bgive", "sch_b_give")}</div>` : ""}<div class="acl-form">${v.field("sbN", "bnew", "sch_b_house", this.t("sch_b_eg"))}${v.field("sbC", "bcount", "sch_b_count", "4", "numeric")}</div><div class="acl-acts">${v.btn("badd", "sch_b_add")}</div>`)}
      ${v.section(this.t("sch_w_title"), `<p class="note">${shEsc(this.t("sch_w_rule"))}</p><div class="acl-form">${l}${v.field("swA", "wamount", "of_col_amount", "5", "decimal")}${v.field("swX", "wwhat", "of_col_what", this.t("ex_meal_lunch"))}</div><div class="acl-acts">${v.btn(`wspend:${wl}`, "sch_w_take", "primary")}</div>${sales.length ? v.table(["sch_learner", "of_col_what", "of_col_amount", "of_col_action"], sales.map((m) => [`<strong dir="auto">${shEsc(v.name(m.learner))}</strong>`, `<span dir="auto">${shEsc(m.what)}</span>`, v.c.money(m.amount), L.moves.some((x) => x.of === m.id) ? shEsc(this.t("bu_run_withdrawn")) : v.btn(`wundo:${m.id}`, "sch_w_undo")]), [2]) : ""}`)}`;
  }
  draw(page: string): string { return page === "sch_small" ? this.small() : this.house(); }

  act(rest: string): boolean {
    const [k = "", ...more] = rest.split(":"), a = more.join(":"), v = this.v, f = v.f, L = this.L, did = (r: ScRes): boolean => v.said(r, "acl_ok_kept"), wipe = (...x: string[]): void => { for (const y of x) f[y] = ""; };
    const acts: Record<string, () => void> = {
      lwrite: () => { const kind = (f["lkind"] || "meal") as SlfKind; if (did(L.write(v.who, { learner: f["llearner"] ?? "", kind, at: slvMin(f["lat"] ?? ""), text: f["ltext"] ?? "", ...(kind === "sleep" ? { minutes: shInt(f["lmin"] ?? "") } : {}) }))) wipe("lat", "lmin", "ltext"); },
      lbring: () => { if (did(L.bring(v.who, a, this.at(), (f["lwith"] ?? "").trim()))) wipe("lnow", "lwith"); }, lfetch: () => { if (did(L.fetched(v.who, a, this.at(), (f["lwith"] ?? "").trim()))) wipe("lnow", "lwith"); }, lhours: () => { if (did(L.setHours(v.who, a, slvMin(f["lfrom"] ?? ""), slvMin(f["lto"] ?? "")))) wipe("lfrom", "lto"); },
      lfill: () => { const n = L.fillAway(v.who, a, v.E.today()); v.note = { ok: true, text: this.t("sch_l_filled", { n }) }; },
      bnight: () => did(L.startNight(v.who, a)), bseen: () => did(L.seenIn(v.who, f["bhouse"] ?? "", a)), bdone: () => { if (did(L.endNight(v.who, a, f["btext"] ?? ""))) wipe("btext"); }, bleave: () => did(L.leaveBed(v.who, a)), bgive: () => did(L.give(v.who, f["bhouse"] ?? "", f["bbed"] ?? "", f["bwho"] ?? "")),
      badd: () => { const n = shInt(f["bcount"] ?? ""), house = (f["bnew"] ?? "").trim(), had = L.beds.filter((b) => b.house === house).length; if (did(Number.isInteger(n) && n > 0 && n <= 500 ? L.addBeds(v.who, house, Array.from({ length: n }, (_, i) => String(had + i + 1))) : { ok: false, why: "figure" })) { f["bhouse"] = house; wipe("bnew", "bcount"); } },
      bask: () => { if (did(L.askPass(v.who, f["blearner"] ?? "", (f["bfrom"] ?? "").trim(), (f["bto"] ?? "").trim(), (f["bwith"] ?? "").trim()))) wipe("bfrom", "bto", "bwith"); }, ballow: () => did(L.allow(v.who, a)), bend: () => did(L.endPass(v.who, a, this.t("gl_remove"))), bout: () => did(L.goOut(v.who, a, L.passes.find((p) => p.id === a)?.with ?? "")), bback: () => did(L.comeBack(v.who, a)),
      wspend: () => { if (did(L.spend(v.who, a, v.c.minor(f["wamount"] ?? "") ?? NaN, f["wwhat"] ?? ""))) wipe("wamount", "wwhat"); }, wundo: () => did(L.undo(v.who, a)),
    };
    const go = Object.hasOwn(acts, k) ? acts[k] : undefined; if (!go) return false; v.note = null; go(); return true;
  }
  /** The labelled sample: a child's day, a house with a pass waiting for a head, and money paid ahead. */
  sample(s: { zoe: string; kai: string; lea: string }): void {
    const L = this.L, t = this.t, d = this.v.E.today(); L.setHours("omar", s.zoe, 480, 960); L.bring("omar", s.zoe, 485, "Nadia"); L.write("ama", { learner: s.zoe, kind: "meal", at: 720, text: t("sch_l_eg") }); L.write("ama", { learner: s.zoe, kind: "sleep", at: 780, text: "", minutes: 45 });
    L.sayAway("Peter", s.kai, d, d, t("sch_l_dentist")); L.addBeds("omar", t("sch_b_eg"), ["1", "2", "3", "4"]); L.give("omar", t("sch_b_eg"), "1", s.zoe); L.give("omar", t("sch_b_eg"), "2", s.kai); L.askPass("Nadia", s.zoe, shAdd(d, 1), shAdd(d, 3), "Nadia"); L.askPass("omar", s.kai, shAdd(d, 1), shAdd(d, 3), "Peter");
    L.answer(L.payIn("Nadia", s.zoe, 5_000).id!, true); L.setLimit("Nadia", s.zoe, 1_000); L.spend("omar", s.zoe, 500, t("ex_meal_lunch"));
  }
}
