/** LynkCheck in the browser and the Business app (CHECK UPDATE, blueprint 117.5): the review desk and every check, drawn only here from
 *  ts/src/checklive.ts. Staff see results, never a paper; every doubtful case is decided by a person with a reason. Words live in web/check
 *  (prefix kd_, with My checks' own mc_). The host binds data-act (of:kd:...) and data-in (of:kd:...). */
import { KD_FLOWS, kdLevel, KD_REASONS, LiveChecks } from "./checklive.js";
import type { KdCase, KdSaid, KdSeat } from "./checklive.js";
import { khExplain, khToldHtml } from "./checkhelper.js";
import { CheckFlows, kfStepsFor } from "./checkflows.js";
import { KfDesk } from "./checkflowview.js";
import { KwDesk, kwState } from "./checkinsightview.js";
import { BgDesk } from "./badgesview.js";
import { RnDesk } from "./checkroundsview.js";
import { KtDesk } from "./checkpage.js";
import { randomBelow } from "./emulator.js";
import { noticeHtml } from "./errorbox.js";
import { CkInspect } from "./inspectview.js";
import type { AccessGate } from "./permissions.js";
import { ScanCam } from "./scancam.js";
import { CkScan } from "./scanview.js";
import { LiveCheckTrust } from "./checktrustlive.js";
import { YesDesk } from "./yesno.js";
import { YES_NO } from "./yesno.generated.js";

export interface KdCtx { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; now: () => number; day: (seconds: number) => string; online: () => boolean; lang: () => string; redraw: () => void; gate?: () => AccessGate; country?: () => string; tier?: () => string }
export const KD_PAGES = ["ck_desk", "ck_all", "ck_yesno", "ck_flows", "ck_owners", "ck_links", "ck_rounds", "ck_point", "ck_badges", "ck_scan", "ck_inspect", "ck_trust", "ck_figures"] as const;
/** Sample names, never translated. */
const KD_SEATS: readonly KdSeat[] = [{ id: "u-owner", name: "Marie", role: "owner" }, { id: "jean", name: "Jean", role: "manager" }, { id: "rita", name: "Rita", role: "reviewer" }, { id: "sam", name: "Sam", role: "reviewer" }, { id: "amina", name: "Amina", role: "staff" }];
const kdEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const KD_ICON: Record<string, string> = { passed: "ui-check", not_passed: "ui-close", please_check: "ui-user", review: "ui-user", waiting: "ui-doc", running: "ui-sync" };

export class KdView {
  who = "rita"; open = ""; told = false; sampleOn = false; note: KdSaid | null = null; private f: Record<string, string> = {}; private E: LiveChecks | null = null; private ago = 0;   // the sample's finished checks lie in the past
 
  readonly scan: CkScan; readonly ins: CkInspect; trust: KtDesk; readonly flows: KfDesk; readonly insight: KwDesk; readonly yn: YesDesk; readonly rounds: RnDesk; readonly badges: BgDesk;
  constructor(private readonly c: KdCtx) { this.badges = new BgDesk(c, (who) => KD_SEATS.find((x) => x.id === who)?.role ?? "staff", () => randomBelow(9_000_000)); this.rounds = new RnDesk(c, KD_SEATS, (who) => KD_SEATS.find((x) => x.id === who)?.role ?? "staff"); let cam: ScanCam | null = null; this.scan = new CkScan({ ...c, ...(c.gate ? { camera: () => (cam ??= new ScanCam(c.gate!(), (text) => void this.scan.read(text), c.redraw)).view() } : {}) }); this.ins = new CkInspect(c, KD_SEATS); this.trust = this.trustOf(false); this.flows = new KfDesk(c, new CheckFlows(() => c.tier?.() ?? "free")); this.insight = new KwDesk(c, (person, business) => this.X.ask(this.who, person, `p-${person}`, business, "customer")); this.yn = new YesDesk(c, () => { const abc = YES_NO.alphabet; const w = (): string => Array.from({ length: YES_NO.shape.length }, () => abc[randomBelow(abc.length)]).join(""); return Array.from({ length: YES_NO.shape.groups }, w).join("-"); }); }
  /** The business's own page: empty until a check passed, or with the sample's checks. */
  private trustOf(sample: boolean): KtDesk {
    const c = this.c, on = (days: number): string => c.day(c.now() + days * 86400);
    return new KtDesk(new LiveCheckTrust("Mama's Kitchen", "mamas.kitchen", sample ? [{ what: "registry", checked: on(-40), until: on(325) }, { what: "insurance", checked: on(-200), until: on(165) }, { what: "tax_number", checked: on(-400), until: on(-35) }] : [], () => on(0)));
  }
  get X(): LiveChecks { return (this.E ??= new LiveChecks(KD_SEATS, () => this.c.now() + this.ago)); }
  reset(): void { this.f = {}; this.note = null; this.open = ""; this.scan.reset(); this.ins.reset(); this.flows.reset(); this.insight.reset(); this.rounds.reset(); this.badges.reset(); }
  /** A template's name in the reader's words, or the business's own flow by its name. */
  private flowName = (c: KdCase): string => c.flowName ?? this.t(`kd_fl_${c.flow}`);
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary", more = ""): string { return `<button class="${cls}" data-act="of:kd:${kdEsc(act)}"${more}>${kdEsc(this.t(word))}</button>`; }
  private select(id: string, key: string, label: string, opts: readonly [string, string][]): string {
    const v = this.f[key] ?? opts[0]?.[0] ?? "";
    return `<label class="of-field" for="${id}"><span>${kdEsc(this.t(label))}</span><select id="${id}" data-in="of:kd:f:${kdEsc(key)}">${opts.map(([a, b]) => `<option value="${kdEsc(a)}"${a === v ? " selected" : ""}>${kdEsc(b)}</option>`).join("")}</select></label>`;
  }
  private field(id: string, key: string, label: string, hint: string): string {
    return `<label class="of-field" for="${id}"><span>${kdEsc(this.t(label))}</span><input id="${id}" data-in="of:kd:f:${kdEsc(key)}" autocomplete="off" data-draft value="${kdEsc(this.f[key] ?? "")}" placeholder="${kdEsc(this.t("of_grid_eg", { x: hint }))}"></label>`;
  }
  private role = (): KdSeat["role"] => KD_SEATS.find((s) => s.id === this.who)?.role ?? "staff";
  private name = (id: string): string => KD_SEATS.find((s) => s.id === id)?.name ?? "";
  private steps(c: KdCase): string { return `<ul class="mc-steps">${c.steps.map((s) => `<li>${this.c.icon(KD_ICON[s.result]!)}<span>${kdEsc(this.t(`mc_s_${s.step}`))}: <strong>${kdEsc(this.t(s.result === "passed" ? "mc_st_passed" : s.result === "not_passed" ? "mc_st_not_passed" : s.result === "please_check" ? "kd_please" : "sd_col_waiting"))}</strong></span></li>`).join("")}</ul>`; }
  private head(c: KdCase): string { return `<h3><bdi>${kdEsc(c.person)}</bdi></h3><p class="note">${kdEsc(this.flowName(c))} · ${kdEsc(this.t("mc_why", { why: /^mc_eg_/.test(c.why) ? this.t(c.why) : c.why }))}</p>`; }

  private card(c: KdCase): string {
    const X = this.X, open = this.open === c.id, last = c.disputes[c.disputes.length - 1], no = X.cannot(this.who, c), have = X.round(c);
    const facts = [this.t("kd_by", { day: this.c.day(c.reviewBy) }), this.t("kd_need", { n: X.people(c) }), this.t("kd_have", { n: have.length })];
    const body = !open ? `<div class="acl-acts">${this.btn(`open:${c.id}`, "kd_open", "primary")}</div>` : `${this.steps(c)}
      ${c.signs.length ? `<p><strong>${kdEsc(this.t(`kd_lv_${c.level}`))}</strong>: ${c.signs.map((s) => kdEsc(this.t(`kd_sg_${s}`))).join(" · ")}</p>` : ""}
      ${last ? `<p><strong>${kdEsc(this.t("kd_dispute"))}</strong>: ${kdEsc(/^mc_/.test(last.words) ? this.t(last.words) : last.words)}</p>` : ""}
      ${have.map((d) => `<p class="note"><bdi>${kdEsc(this.name(d.by))}</bdi>: ${kdEsc(this.t(d.yes ? "kd_yes" : "kd_no"))} · ${kdEsc(this.t(`kd_r_${d.reason}`))}</p>`).join("")}
      ${this.told ? khToldHtml(this.t, this.c.icon, khExplain(c.steps.map((s) => [s.step, s.result] as const), c.signs, !!last && !last.answer, Math.max(have.filter((d) => d.yes).length, have.filter((d) => !d.yes).length))) : `<div class="acl-acts">${this.btn(`explain:${c.id}`, "kh_btn")}</div>`}
      ${no ? `<p class="note">${kdEsc(this.t(no))}</p>` : `<div class="acl-form">${this.select("kdWhy", "why", "acl_f_reason", KD_REASONS.map((r) => [r, this.t(`kd_r_${r}`)] as [string, string]))}</div><div class="acl-acts">${this.btn(`yes:${c.id}`, "kd_yes", "primary")}${this.btn(`no:${c.id}`, "kd_no")}</div>`}`;
    return `<section class="of-form" data-item="check_case">${this.head(c)}${last && !open ? `<p><strong>${kdEsc(this.t("kd_dispute"))}</strong></p>` : ""}<p class="note">${facts.map(kdEsc).join(" · ")}</p>${body}</section>`;
  }
  draw(page: string): string {
    const X = this.X, n = this.note, told = !n ? "" : n.ok ? noticeHtml(this.t, { level: "success", text: this.t(n.word) }) : noticeHtml(this.t, { level: "error", text: this.t(n.why), how: this.t(n.why === "kd_err_missing" ? "acl_fix_and_save" : "fd_ask_manager") });
    if (page === "ck_scan") return `<h1>${kdEsc(this.t("of_page_ck_scan"))}</h1>${this.scan.html()}`;   // a scan needs nobody's role
    const top = `<h1>${kdEsc(this.t(`of_page_${page}`))}</h1>${(page === "ck_inspect" ? this.ins.sampleOn : page === "ck_rounds" || page === "ck_point" ? this.rounds.sampleOn : page === "ck_badges" ? this.badges.sampleOn : this.sampleOn) ? `<p class="of-sample">${this.c.icon("ui-info")}<span>${kdEsc(this.t("kd_sample_on"))}</span></p>` : ""}
      <label class="of-field acl-who" for="kdWho"><span>${kdEsc(this.t("acl_working_as"))}</span><select id="kdWho" data-in="of:kd:who">${KD_SEATS.map((p) => `<option value="${p.id}"${p.id === this.who ? " selected" : ""}>${kdEsc(`${p.name} · ${this.t(`kd_role_${p.role}`)}`)}</option>`).join("")}</select></label>`; if (page === "ck_inspect") return `${top}${this.ins.html(this.who)}`;
    if (page === "ck_flows") return `${top}${this.flows.html()}${this.sampleOn ? "" : `<div class="acl-acts">${this.btn("sample", "so_load_sample")}</div>`}`;
    const state = (c: KdCase): string => this.t(kwState(c.state)), load = X.cases.length ? "" : `<div class="acl-acts">${this.btn("sample", "so_load_sample")}</div>`;
    if (page === "ck_yesno") return `${top}${this.yn.html()}${load}`;
    if (page === "ck_owners") return `${top}${this.insight.owners()}`;
    if (page === "ck_rounds" || page === "ck_point") return `${top}${page === "ck_rounds" ? this.rounds.office() : this.rounds.point()}`;
    if (page === "ck_badges") return `${top}${this.badges.html()}`;
    if (page === "ck_links") return `${top}${this.insight.links(X.cases, state)}${load}`;
    if (page === "ck_figures") return `${top}${this.insight.figures(X.cases, this.flowName)}${load}`;
    if (page === "ck_trust") return `${top}${this.trust.html({ t: this.t, icon: this.c.icon, date: (d) => new Intl.DateTimeFormat(/^[a-z]{2,3}(-|$)/.test(this.c.lang()) && !this.c.lang().startsWith("xx") ? this.c.lang() : "en", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)), prefix: "of:kd:trust:", btn: { primary: "primary", secondary: "secondary" } }, this.role())}${this.sampleOn ? "" : `<div class="acl-acts">${this.btn("sample", "so_load_sample")}</div>`}`;
    const said = `${told}<p class="note">${kdEsc(this.t("kd_rule"))}</p>`;
    const empty = `<div class="of-empty"><p>${kdEsc(this.t("kd_empty"))}</p>${X.cases.length ? "" : `<div class="acl-acts">${this.btn("sample", "so_load_sample", "primary")}</div>`}</div>`;
    if (page === "ck_desk") { const d = X.desk(); return `${top}${said}${d.length ? d.map((c) => this.card(c)).join("") : empty}${X.looks.length ? `<p class="note">${kdEsc(this.t("kd_looks", { n: X.looks.length }))}</p>` : ""}`; }
    const rows = [...X.cases].reverse().map((c) => [`<bdi>${kdEsc(c.person)}</bdi>`, kdEsc(this.flowName(c)), kdEsc(this.c.day(c.at)), `<strong>${kdEsc(this.t(kwState(c.state)))}</strong>`]);
    const heads = ["of_col_who", "kd_f_flow", "of_col_date", "of_col_state"].map((h) => this.t(h));
    const table = `<div class="dg-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${heads.map((h) => `<th>${kdEsc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((x, i) => `<td data-label="${kdEsc(heads[i]!)}">${x}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    const form = `<section class="of-form"><h2>${kdEsc(this.t("kd_ask"))}</h2><div class="acl-form">${this.field("kdPerson", "person", "crl_f_name", "Ana K.")}${this.select("kdFlow", "flow", "kd_f_flow", [...this.flows.F.list.map((f): [string, string] => [`own:${f.id}`, f.name]), ...KD_FLOWS.map((k): [string, string] => [k, this.t(`kd_fl_${k}`)])])}${this.field("kdReason", "reason", "acl_f_reason", this.t("mc_eg_job"))}</div><p class="note">${kdEsc(this.t("mc_sees"))}</p><div class="acl-acts">${this.btn("ask", "kd_ask", "primary")}</div></section>`;
    return `${top}${said}${rows.length ? table : empty}${form}`;
  }
  /** The sample: one waits for one yes, one sensitive needs two people, one is a dispute, and others are over or under way. */
  loadSample(): void {
    this.sampleOn = true; const X = this.X, go = (who: string, name: string, why: string, flow: string, ans: Record<string, "passed" | "failed" | "unclear"> | null, signs: string[] = [], marks: Record<string, string> = {}): string => {
      const r = X.ask(who, name, `p-${name}`, why, flow, signs, null, marks); if (!r.ok) throw new Error(r.why); if (ans) { X.agreed(r.id!); for (const s of X.get(r.id!).steps) if (ans[s.step] !== undefined || Object.keys(ans).length === 0) X.answered(r.id!, s.step, ans[s.step] ?? "passed", s.step === "identity" ? 132 : 0); } return r.id!; };
    go("amina", "Ben O.", "mc_eg_ride", "new_rider", { identity: "unclear", licence: "passed", insurance: "passed" }, ["shared_number"], { device: "d1", number: "n1" });
    const s = go("amina", "Dana K.", "mc_eg_job", "school_staff", { identity: "passed", qualification: "passed", child_clearance: "failed" }, ["shared_device", "many_tries"], { device: "d1" }); X.decide("sam", s, true, "explained");
    const d = go("jean", "Riya P.", "mc_eg_home", "new_tenant", { identity: "passed", address: "failed", reference: "passed" }); X.dispute(d, "mc_wrong_eg");
    go("amina", "Tom W.", "mc_eg_job", "new_staff", {}); go("amina", "Lea M.", "mc_eg_job", "new_staff", { identity: "passed" }, [], { device: "d1" }); go("jean", "Kofi A.", "mc_eg_home", "new_tenant", null);
    const past = (name: string, minutes: number, end: "passed" | "withdrawn" | "refused"): void => { this.ago = -5 * 86400; const id = go("amina", name, "mc_eg_job", "new_staff", null); this.ago += minutes * 60; if (end !== "refused") X.agreed(id); if (end === "passed") for (const x of X.get(id).steps) X.answered(id, x.step, "passed", x.step === "identity" ? 132 : 0); else X.left(id, end); this.ago = 0; };
    past("Eva S.", 12, "passed"); past("Omar D.", 45, "passed"); past("Ines L.", 180, "passed"); past("Paul N.", 30, "passed"); past("Nia C.", 20, "withdrawn"); past("Leo B.", 5, "refused");
  }
  act(a: string): boolean {
    if (!a.startsWith("of:kd:")) return false;
    const [, , k = "", ...rest] = a.split(":"), v = rest.join(":"), X = this.X; this.note = null;
    if (k === "scan") { this.scan.act(v); return true; } if (k === "ins") { this.ins.act(this.who, v); return true; } if (k === "yn") { const code = this.yn.act(this.role(), v); if (code && this.sampleOn) setTimeout(() => { this.yn.yes(code); this.c.redraw(); }, 4000); return true; }   // the sample person answers yes after a moment
    if (k === "bg") { this.badges.act(this.who, v); return true; }
    if (k === "rn") { this.rounds.act(this.who, v); return true; }
    if (k === "in") { if (v === "sample" || v === "samplebad") this.sampleOn = true; this.insight.act(v); return true; } if (k === "flow") { this.flows.act(this.role(), v); return true; } if (k === "trust") { this.trust.act(this.role(), v); return true; }
    if (k === "sample") { if (!X.cases.length) this.loadSample(); this.trust = this.trustOf(true); this.flows.loadSample(this.c.country?.() ?? ""); this.rounds.loadSample(); this.badges.loadSample(); }
    else if (k === "open") { if (X.see(this.who, v)) { this.open = v; this.told = false; } else this.note = { ok: false, why: "kd_err_role" }; }
    else if (k === "explain") this.told = this.open === v;
    else if (k === "yes" || k === "no") { this.note = X.decide(this.who, v, k === "yes", this.f["why"] ?? KD_REASONS[0]!); if (this.note.ok) delete this.f["why"]; }
    else if (k === "ask") {
      const flow = this.f["flow"] ?? this.flows.F.list.map((f) => `own:${f.id}`)[0] ?? KD_FLOWS[0]!, own = flow.startsWith("own:") ? this.flows.F.get(flow.slice(4)) : undefined;
      this.note = X.ask(this.who, this.f["person"] ?? "", `p-${this.f["person"] ?? ""}`, this.f["reason"] ?? "", flow, [], own ? { name: own.name, steps: kfStepsFor(own, this.c.country?.() ?? "", kdLevel([])) } : null); if (this.note.ok) this.f = {};
    }
    return true;
  }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:kd:")) return false;
    const rest = key.slice(6); if (rest === "who") { if (KD_SEATS.some((s) => s.id === value)) { this.who = value; this.open = ""; this.note = null; this.ins.reset(); } } else if (rest.startsWith("scan:")) this.scan.input(rest.slice(5), value); else if (rest.startsWith("yn:")) this.yn.input(rest.slice(3), value); else if (rest.startsWith("bg:")) this.badges.input(rest.slice(3), value); else if (rest.startsWith("rn:")) this.rounds.input(rest.slice(3), value); else if (rest.startsWith("in:")) this.insight.input(rest.slice(3), value); else if (rest.startsWith("flow:")) this.flows.input(rest.slice(5), value); else if (rest.startsWith("trust:")) this.trust.input(rest.slice(6), value); else if (rest.startsWith("ins:")) this.ins.input(rest.slice(4), value); else if (rest.startsWith("f:")) this.f[rest.slice(2)] = value;
    return true;
  }
  /** A picture for an inspection (data-file of:kd:ins:pic:<line>). */
  file(key: string, bytes: Uint8Array, name = ""): void { if (key === "of:kd:trust:proof") { this.trust.file(name, bytes); return; } const m = /^of:kd:ins:pic:(\w+)$/.exec(key); if (m) this.ins.file(m[1]!, bytes); }
}
