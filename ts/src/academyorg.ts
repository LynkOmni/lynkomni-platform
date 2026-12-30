/** The organisation's side of training (build section 7, blueprint 78.7 to 78.12; catalog/academy.v1.json): paths of courses made on screen,
 *  a wrong right answer put right after a test, one person's whole learning record on one page, how certificates look, and the
 *  LynkSurvey asked after a course. Drawn only for ts/src/academyview.ts, from ts/src/academylive.ts. Words: web/courses (prefix ce_). */
import { ACADEMY_RULES } from "./academy.generated.js";
import type { AcQuestion } from "./academy.js";
import { acNumber } from "./academy.js";
import type { AcLook, AcRes, LiveAcademy } from "./academylive.js";
import { amCertLook } from "./academymore.js";
import { pictureProblemsHtml, pictureRulesHtml } from "./brandview.js";
import { classifyLink } from "./outlink.js";
import { pfRead } from "./picturefile.js";
import type { PfRead } from "./picturefile.js";
import { uploadHtml } from "./placeholder.js";

type CeT = (k: string, v?: Record<string, string | number>) => string;
const ceEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export interface CeLook { t: CeT; icon: (id: string) => string; lang: () => string; say: (s: string | undefined) => string; today: () => string; redraw: () => void; X: () => LiveAcademy; who: () => string }
type CeSaid = { r: AcRes; word: string; v?: Record<string, string | number> };

export class TrainingOffice {
  /** Whose record is open, and which question is being put right. */
  person = ""; question = ""; private f: Record<string, string> = {}; private steps: string[][] = []; private pic: PfRead | null = null; private reading = "";
  constructor(private readonly c: CeLook) { ceListen(this); }
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private get code(): string { const l = this.c.lang(); return /^[a-z]{2,3}(-|$)/.test(l) && !l.startsWith("xx") ? l : "en"; }
  private day = (d: string | null): string => (d ? new Intl.DateTimeFormat(this.code, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)) : "—");
  private btn(act: string, word: string, cls = "secondary", more = ""): string { return `<button type="button" class="${cls}" data-act="of:ac:ce:${ceEsc(act)}"${more}>${ceEsc(this.t(word))}</button>`; }
  private part(word: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${ceEsc(this.t(word))}</h2>${rule ? `<p class="note">${ceEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  private field(key: string, label: string, was: string, eg: string, raw = false): string { return `<label class="of-field" for="ce-${key}"><span>${ceEsc(this.t(label))}</span><input id="ce-${key}" autocomplete="off" data-draft data-in="of:ac:ce:${key}" value="${ceEsc(this.f[key] ?? was)}" placeholder="${ceEsc(this.t("ac_eg_is", { x: raw ? eg : this.t(eg) }))}"></label>`; }
  private select(key: string, label: string, opts: readonly [string, string][], was: string, fixed = ""): string { const v = this.f[key] ?? was; return `<label class="of-field" for="ce-${key}"><span>${ceEsc(this.t(label))}</span><select id="ce-${key}" data-in="of:ac:ce:${key}"${fixed ? ` data-order="fixed" data-why="${fixed}"` : ' data-order="alpha"'}>${opts.map(([a, b]) => `<option value="${ceEsc(a)}"${a === v ? " selected" : ""}>${ceEsc(b)}</option>`).join("")}</select></label>`; }
  private title(id: string): string { return this.c.say(this.c.X().course(id)?.title); }
  reset(): void { this.person = ""; this.question = ""; this.f = {}; this.steps = []; this.pic = null; }

  // ---- paths ------------------------------------------------------------------------------------------------------------------------
  paths(): string {
    const X = this.c.X(), live = X.courses.filter((c) => c.versions.length && c.state !== "archived"), used = new Set(this.steps.flat()), free = live.filter((c) => !used.has(c.id)); if (!live.length || !X.may(this.c.who(), "builds")) return "";
    const names = (s: readonly string[]): string => s.map((x) => this.title(x)).join(" / "), list = (steps: readonly (readonly string[])[], more: (i: number) => string): string => `<ol class="al-list" data-order="fixed" data-why="steps">${steps.map((s, i) => `<li class="al-row"><span class="al-n">${i + 1}</span><span class="al-t">${ceEsc(names(s))}</span>${more(i)}</li>`).join("")}</ol>`;
    const have = X.paths.map((p) => `<div class="al-path"><h3>${ceEsc(this.c.say(p.title))}</h3>${list(p.steps, () => "")}<div class="acl-acts">${this.btn(`pathdrop:${p.id}`, "bd_remove", "link", ` aria-label="${ceEsc(`${this.t("bd_remove")}: ${this.c.say(p.title)}`)}"`)}</div></div>`).join("");
    return this.part("cl_paths", `${have}<h3>${ceEsc(this.t("ce_path_new"))}</h3>${this.steps.length ? list(this.steps, (i) => this.btn(`stepdrop:${i}`, "bd_remove", "link", ` aria-label="${ceEsc(`${this.t("bd_remove")}: ${names(this.steps[i]!)}`)}"`)) : ""}<div class="acl-form">${this.field("ptitle", "ce_path_title", "", "cl_s_path")}${free.length ? `${this.select("pcourse", "ac_col_course", free.map((c): [string, string] => [c.id, this.c.say(c.title)]), free[0]!.id)}${this.select("pstep", "ce_step", [["new", this.t("ce_step_new")], ...this.steps.map((_, i): [string, string] => [String(i), this.t("ac_step_n", { n: i + 1 })])], "new", "steps")}` : ""}</div><div class="acl-acts">${free.length ? this.btn("stepadd", "ce_path_add") : ""}${this.btn("path", "ce_path_new", "primary")}</div>`, "ce_path_rule");
  }

  // ---- a wrong right answer ---------------------------------------------------------------------------------------------------------
  /** The way to put an answer right, beside a question of a course that people have already been tested on. */
  fixBtn(q: AcQuestion, name: string): string { return q.kind === "open" || q.retired || !this.c.X().may(this.c.who(), "approves") ? "" : this.btn(`fix:${q.id}`, "ce_fix", "link", ` aria-label="${ceEsc(`${this.t("ce_fix")}: ${name}`)}"`); }
  fixHtml(course: string): string {
    const q = this.c.X().course(course)?.bank.find((x) => x.id === this.question); if (!q) return ""; const say = this.c.say, o = q.options ?? [], tick = (i: number, label: string): string => { const v = this.f["right"] ?? (q.right ?? []).join(","), on = v.split(",").includes(String(i)); return `<button type="button" class="al-pick${on ? " on" : ""}" role="${q.kind === "many" ? "checkbox" : "radio"}" aria-checked="${on}" data-act="of:ac:ce:right:${i}"><i class="alq-tick ${q.kind === "many" ? "checkbox" : "radio"}"></i><span>${ceEsc(label)}</span></button>`; };
    const body = q.kind === "one" || q.kind === "many" ? o.map((x, i) => tick(i, say(x))).join("") : q.kind === "yes_no" ? [tick(0, this.t("ac_yes")), tick(1, this.t("ac_no"))].join("") : q.kind === "number" ? this.field("is", "ac_f_right", q.number!.is, "20", true) : q.kind === "short" ? this.field("words", "ac_f_right", (q.words ?? []).map(say).join("; "), "ac_eg_right") : q.kind === "order" ? this.field("order", "ac_f_right", (q.right ?? []).map((i) => say(o[i])).join("; "), "ac_eg_choices") : this.field("match", "ac_f_right", (q.left ?? []).map((x, i) => `${say(x)} = ${say(o[q.right![i]!])}`).join("; "), "ce_pair_eg");
    return this.part("ce_fix", `<p><strong>${ceEsc(say(q.text))}</strong></p><div class="al-q">${body}</div><div class="acl-acts">${this.btn("fixsave", "ce_fix_do", "primary")}${this.btn("fixout", "ce_fix_out")}${this.btn("fixclose", "close")}</div>`, "ce_fix_rule");
  }
  private fixed(q: AcQuestion): Partial<Pick<AcQuestion, "right" | "words" | "number">> | null {
    const o = (q.options ?? []).map((x) => this.c.say(x).trim().toLowerCase()), at = (x: string): number => o.indexOf(x.trim().toLowerCase()), list = (k: string): string[] => (this.f[k] ?? "").split(";").map((x) => x.trim()).filter(Boolean);
    if (q.kind === "one" || q.kind === "many" || q.kind === "yes_no") return { right: (this.f["right"] ?? (q.right ?? []).join(",")).split(",").filter(Boolean).map(Number).sort((a, b) => a - b) };
    if (q.kind === "number") { const n = acNumber(this.f["is"] ?? q.number!.is); return n && n[0] % n[1] === 0n ? { number: { ...q.number!, is: String(n[0] / n[1]) } } : /^-?\d+[.,]\d+$/.test((this.f["is"] ?? "").trim()) ? { number: { ...q.number!, is: this.f["is"]!.trim().replace(",", ".") } } : null; }
    if (this.f[q.kind === "short" ? "words" : q.kind] === undefined) return {}; if (q.kind === "short") return { words: list("words") };
    if (q.kind === "order") { const r = list("order").map(at); return r.includes(-1) ? null : { right: r }; }
    const left = (q.left ?? []).map((x) => this.c.say(x).trim().toLowerCase()), r: number[] = left.map(() => -1); for (const p of list("match")) { const [a = "", b = ""] = p.split("="), i = left.indexOf(a.trim().toLowerCase()); if (i >= 0) r[i] = at(b); } return r.includes(-1) ? null : { right: r };
  }

  // ---- one person's record ----------------------------------------------------------------------------------------------------------
  record(): string {
    const X = this.c.X(), p = X.people.get(this.person), l = p && X.record(this.c.who(), p.id, this.c.today()); if (!p || !l) return ""; const head = ["ac_col_course", "of_col_state", "ce_started", "ac_col_learned", "ac_col_until"];
    return `<section class="of-form" data-item="record"><h2>${ceEsc(this.t("ce_record"))}: <bdi>${ceEsc(p.name)}</bdi></h2><p class="note">${ceEsc(this.t("ce_record_rule"))}</p>${l.length ? `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${head.map((h) => `<th>${ceEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${l.map((r) => `<tr>${[this.title(r.course), this.t(`ac_d_${r.state}`), this.day(r.started), this.day(r.done), r.done && !r.until ? "—" : this.day(r.until)].map((x, i) => `<td data-label="${ceEsc(this.t(head[i]!))}">${ceEsc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : `<p class="note">${ceEsc(this.t("sd_none"))}</p>`}${X.fields.length ? `<div class="acl-form">${X.fields.map((f) => `<label class="of-field" for="ce-own-${ceEsc(f.id)}"><span data-names="off">${ceEsc(f.name)}</span><input id="ce-own-${ceEsc(f.id)}" autocomplete="off" data-in="of:ac:ce:own-${ceEsc(f.id)}" value="${ceEsc(this.f[`own-${f.id}`] ?? X.own.get(p.id)?.[f.id] ?? "")}" placeholder="${ceEsc(f.why)}"></label>`).join("")}</div>` : ""}<div class="acl-acts">${X.fields.length ? this.btn("own", "bd_save", "primary") : ""}${this.btn("recclose", "close")}</div></section>`;
  }

  /** Training done somewhere else that waits for a yes. */
  away(): string { const X = this.c.X(), l = X.elsewhere.filter((x) => !x.by && X.sees(this.c.who(), x.person)); if (!l.length) return ""; const head = ["of_col_who", "ac_col_course", "ce_away_day", "ce_away_where", "of_col_action"];
    return this.part("ce_away", `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${head.map((h) => `<th>${ceEsc(this.t(h))}</th>`).join("")}</tr></thead><tbody>${l.map((x) => `<tr>${[`<bdi>${ceEsc(X.people.get(x.person)?.name)}</bdi>`, ceEsc(this.title(x.course)), ceEsc(this.day(x.day)), `<span data-names="off">${ceEsc(this.c.say(x.where))}${x.file ? `<br><span class="note">${ceEsc(x.file.name)}</span>` : ""}</span>`, `<span class="acl-acts">${this.btn(`away:yes:${x.id}`, "ac_agree", "link")}${this.btn(`away:no:${x.id}`, "ac_refuse", "link")}</span>`].map((y, i) => `<td data-label="${ceEsc(this.t(head[i]!))}">${y}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`, "ce_away_yes"); }
  /** What this organisation asks of its learners besides their name, each with its reason. */
  own(): string { const X = this.c.X(); return X.may(this.c.who(), "approves") ? this.part("ce_own", `${X.fields.length ? `<ul class="rows">${X.fields.map((f) => `<li><span data-names="off"><strong>${ceEsc(f.name)}</strong><br><span class="note">${ceEsc(f.why)}</span></span>${this.btn(`owndrop:${f.id}`, "bd_remove", "link", ` aria-label="${ceEsc(`${this.t("bd_remove")}: ${f.name}`)}"`)}</li>`).join("")}</ul>` : ""}${X.fields.length < ACADEMY_RULES.own_fields.most ? `<div class="acl-form">${this.field("oname", "ce_own_name", "", "ce_own_eg")}${this.field("owhy", "ce_own_why", "", "ce_own_why_eg")}</div><div class="acl-acts">${this.btn("ownadd", "fw_add", "primary")}</div>` : ""}`, "ce_own_rule") : ""; }

  // ---- certificates, and the survey after a course ----------------------------------------------------------------------------------
  look(): string {
    const X = this.c.X(), L = X.look; if (!X.may(this.c.who(), "approves")) return ""; const v: AcLook = { ...L, frame: (this.f["frame"] ?? L.frame) as AcLook["frame"], line: this.f["line"] ?? L.line, signer: this.f["signer"] ?? L.signer };
    const shown = this.reading ? uploadHtml(this.reading, 50, "queued", this.c.t) : this.pic?.problems.length ? pictureProblemsHtml(this.c.t, this.pic.problems, "of:ac:ce:pic", "cePic") : "";
    return this.part("ce_look", `<div class="acl-form">${this.select("frame", "ce_frame", ACADEMY_RULES.look.frames.map((x): [string, string] => [x, this.t(`ce_fr_${x}`)]), L.frame, "steps")}${this.field("line", "ce_line", L.line, "ce_line_eg")}${this.field("signer", "ce_signer", L.signer, "ce_signer_eg")}</div>${amCertLook(v, `<p class="al-cert-org" data-names="off">${ceEsc(X.org)}</p><h3>${ceEsc(this.t("cl_cert"))}</h3><p>${ceEsc(this.t("cl_cert_for", { name: "Amina" }))}</p>`)}
      <h3>${ceEsc(this.t("bd_logo"))}</h3>${pictureRulesHtml(this.c.t, "logo")}${shown}<div class="acl-acts"><label class="secondary bd-upload" for="cePic">${this.c.icon("ui-plus")}<span>${ceEsc(this.t("cm_picture_add"))}</span></label><input class="bd-file" id="cePic" type="file" data-cepic accept="image/png,image/jpeg,image/webp">${L.logo ? this.btn("nologo", "bd_remove") : ""}</div><div class="acl-acts">${this.btn("look", "bd_save", "primary")}</div>`, "ce_look_rule");
  }
  survey(course: string): string { const c = this.c.X().course(course); return c && (this.c.X().may(this.c.who(), "builds") || this.c.X().may(this.c.who(), "approves")) ? this.part("ce_after", `<div class="acl-form">${this.field("survey", "ce_after_addr", c.about?.survey ?? "", "https://shop.lynkomni.com/mamas.kitchen/surveys/LOSRV-2026-1230-0007", true)}</div><div class="acl-acts">${this.btn("survey", "bd_save", "primary")}</div>`, "ce_after_rule") : ""; }

  act(a: string, course: string): CeSaid | null {
    const [k = "", ...rest] = a.split(":"), v = rest.join(":"), X = this.c.X(), who = this.c.who(), done = "ac_settled", d = this.c.today();
    if (k === "stepadd") { const free = X.courses.filter((c) => c.versions.length && c.state !== "archived" && !this.steps.flat().includes(c.id)), id = free.find((c) => c.id === this.f["pcourse"])?.id ?? free[0]?.id; if (!id) return null; const i = this.f["pstep"] ?? "new"; if (i === "new" || !this.steps[Number(i)]) this.steps.push([id]); else this.steps[Number(i)]!.push(id); delete this.f["pcourse"]; delete this.f["pstep"]; return null; }
    if (k === "stepdrop") { this.steps.splice(Number(v), 1); return null; } if (k === "pathdrop") return { r: X.dropPath(who, v), word: done };
    if (k === "path") { const n = (this.f["ptitle"] ?? "").trim(); if (!n || !this.steps.length) return { r: { ok: false, why: "empty" }, word: "" }; const r = X.addPath(who, n, this.steps); if (r.ok) { this.steps = []; delete this.f["ptitle"]; } return { r, word: "ac_added" }; }
    if (k === "fix" || k === "fixclose") { this.question = v; for (const x of ["right", "is", "words", "order", "match"]) delete this.f[x]; return null; }
    if (k === "right") { const q = X.course(course)?.bank.find((x) => x.id === this.question); if (!q) return null; const s = new Set((this.f["right"] ?? (q.right ?? []).join(",")).split(",").filter(Boolean)); if (q.kind === "many") { if (s.has(v)) s.delete(v); else s.add(v); this.f["right"] = [...s].join(","); } else this.f["right"] = v; return null; }
    if (k === "fixsave" || k === "fixout") { const q = X.course(course)?.bank.find((x) => x.id === this.question); if (!q) return null; const x = k === "fixout" ? { retired: true } : this.fixed(q); if (!x) return { r: { ok: false, why: "question" }, word: "" }; const r = X.fixKey(who, course, q.id, x, d); if (r.ok) this.act("fixclose", course); return { r, word: "ce_fixed", v: { n: r.again, m: r.passed.length } }; }
    if (k === "rec") { this.person = v; for (const x of Object.keys(this.f)) if (x.startsWith("own-")) delete this.f[x]; return null; } if (k === "recclose") { this.person = ""; return null; }
    if (k === "own") { const p = this.person; for (const f of X.fields) { const x = this.f[`own-${f.id}`]; if (x === undefined) continue; const r = X.setOwn(who, p, f.id, x); if (!r.ok) return { r, word: "" }; delete this.f[`own-${f.id}`]; } return { r: { ok: true }, word: done }; }
    if (k === "ownadd") { const r = X.addField(who, this.f["oname"] ?? "", this.f["owhy"] ?? ""); if (r.ok) { delete this.f["oname"]; delete this.f["owhy"]; } return { r, word: "ac_added" }; } if (k === "owndrop") return { r: X.dropField(who, v), word: done };
    if (k === "away") return { r: X.agreeElsewhere(who, rest[1] ?? "", rest[0] === "yes", d), word: rest[0] === "yes" ? "ac_agreed" : "ac_refused" };
    if (k === "look") { const r = X.setLook(who, { frame: (this.f["frame"] ?? X.look.frame) as AcLook["frame"], line: (this.f["line"] ?? X.look.line).trim(), signer: (this.f["signer"] ?? X.look.signer).trim() }); if (r.ok) for (const x of ["frame", "line", "signer"]) delete this.f[x]; return { r, word: done }; } if (k === "nologo") return { r: X.setLook(who, { logo: "" }), word: done }; if (k === "pic") { this.pic = null; return null; }
    if (k === "survey") { const s = (this.f["survey"] ?? "").trim(), l = s ? classifyLink(s) : null; if (l && (!l.ok || !l.inside)) return { r: { ok: false, why: "survey" }, word: "" }; const r = X.setSurvey(who, course, s); if (r.ok) delete this.f["survey"]; return { r, word: done }; }
    return null;
  }
  input(k: string, v: string): boolean { this.f[k] = v; return k === "frame"; }
  took(f: File): void { this.reading = f.name; this.c.redraw(); pfRead("logo", f, f.name, [], (r) => { this.reading = ""; this.pic = r; if (!r.problems.length) { this.c.X().setLook(this.c.who(), { logo: r.src }); this.pic = null; } this.c.redraw(); }); }
}
const CE_LIVE: { office: TrainingOffice | null; heard: boolean } = { office: null, heard: false };
function ceListen(o: TrainingOffice): void {
  CE_LIVE.office = o; if (CE_LIVE.heard || typeof document === "undefined") return; CE_LIVE.heard = true;
  document.addEventListener("change", (e) => { const i = e.target as HTMLInputElement; if (!i.matches?.("[data-cepic]")) return; const f = i.files?.[0]; if (f) CE_LIVE.office?.took(f); i.value = ""; });
}
