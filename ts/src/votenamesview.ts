/** Putting people forward, on the organiser's page (LynkVote, every option on screen, piece 2): when names are collected, who was put forward
 *  and what each said, names that are nobody on the voter list, and making the ballot. Drawn inside voteorgview.ts; the engine is
 *  ts/src/voteforward.ts. Words: web/office (prefix vg_); acts and inputs: of:vg:n:… */
import { noticeHtml } from "./errorbox.js";
import { pictureHtml } from "./placeholder.js";
import { outLinkHtml } from "./outlink.js";
import type { VbName } from "./voteballot.js";
import { VFORWARD, LiveForward, vfDigits, vfReady, vfWhen } from "./voteforward.js";
import type { VfName, VfPlan } from "./voteforward.js";
import type { LiveElections, VgElection } from "./voteorg.js";

type VmT = (k: string, v?: Record<string, string | number>) => string;
export interface VmLook { t: VmT; e: (s: unknown) => string; int: (n: number) => string; when: (s: number) => string; iso: (s: number) => string; btn: (a: string, w: string, cls?: string, name?: string) => string; acts: (...x: string[]) => string; part: (title: string, body: string, rule?: string) => string; table: (head: readonly string[], rows: readonly (readonly string[])[], num?: readonly number[]) => string; sums: (rows: readonly (readonly [string, string])[]) => string; nm: (s: string) => string; icon: (id: string) => string }
const VM_DAY = 86400, VM_STATE: Record<string, string> = { gathering: "vg_fs_gathering", asked: "vg_fs_asked", yes: "sch_a_yes", no: "sch_a_no", silent: "vg_fs_silent", listed: "vg_fs_listed", refused: "vg_fs_refused", withdrawn: "vg_fs_withdrawn" }, VM_ASK: Record<string, string> = { about: "vg_n_about", photo: "vg_n_photo", video: "vg_n_video", paper: "vg_n_pdf" };
/** Every reason of the engine, in the words of what to do. */
export const VM_NO: Record<string, string> = { questions: "vg_fw_n_questions", dates: "vg_fw_n_dates", each: "vg_n_number", needs: "vg_n_number", asks: "vg_n_number", has_names: "vg_fw_n_has", made: "vg_n_locked", not_on_list: "vg_fw_n_nobody", still_open: "vg_fw_n_open", undecided: "vg_fw_n_undecided", too_few: "vg_f_few_choices", reason: "fw_why_reason", state: "vg_n_locked", over: "vg_n_locked" };

export class VoteNamesView {
  readonly W: LiveForward; private f: Record<string, string> = {}; private off: Record<string, boolean> = {}; private no = 0; /** the practice clock of a sample vote: it may jump to the last day */ private jump = 0;
  constructor(private readonly E: LiveElections, private readonly L: VmLook, private readonly clock: () => number) { this.W = new LiveForward(E); }
  private get now(): number { return this.clock() + this.jump; }
  reset(): void { this.f = {}; this.off = {}; this.no = 0; }
  forgetAll(): void { this.jump = 0; this.reset(); }
  private title(v: VgElection, i: number): string { return v.show?.[i]?.title || (i ? this.L.t("vg_q_n", { n: this.L.int(i + 1) }) : v.title); }
  private open(v: VgElection): { id: string; title: string; seats: number }[] { return this.E.questions(v).map((q, i) => ({ id: q.id, method: q.method, seats: q.seats ?? 1, title: this.title(v, i) })).filter((q) => q.method !== "yes_no"); }
  /** What the form starts from: names for five days from now, two days more to answer, all before the vote opens. */
  private first(v: VgElection): VfPlan {
    const day = Math.floor(this.now / VM_DAY) * VM_DAY + 12 * 3600, room = Math.floor((v.opens - day) / VM_DAY), ends = Math.max(1, Math.min(5, room - 3)), answer = Math.max(ends, Math.min(ends + 2, room - 1));
    return { starts: day, ends: day + ends * VM_DAY, answer_by: day + answer * VM_DAY, asks_for: this.open(v).map((q) => q.id), each: VFORWARD.each.start, needs: VFORWARD.needs.start, own: true, asks: [...VFORWARD.asks] };
  }
  private box(k: string, w: string, was: string, eg: string, type = "text", more = ""): string { const { e, t } = this.L; return `<label class="of-field" for="vgn-${k}"><span>${e(t(w))}</span><input id="vgn-${k}" type="${type}" data-in="of:vg:n:${k}" autocomplete="off" data-draft${more} value="${e(this.f[k] ?? was)}"${type === "text" ? ` placeholder="${e(eg)}"` : ""}></label>`; }
  private tick(k: string, words: string, on: boolean, names = false): string { const { e } = this.L; return `<button type="button" class="secondary vg-tick${on ? " on" : ""}" aria-pressed="${on}" data-act="of:vg:nt:${e(k)}"${names ? ' data-names="off"' : ""}>${on ? this.L.icon("ui-check") : ""}<span>${e(words)}</span></button>`; }
  private on(k: string, was: boolean): boolean { return this.off[k] ?? was; }
  private set(v: VgElection, P: VfPlan): string {
    const { t, e, int, part, acts, btn } = this.L, qs = this.open(v);
    return part("vg_fw_when", `<div class="acl-form">${this.box("starts", "vg_fw_starts", this.L.iso(P.starts), "", "datetime-local", " data-must")}${this.box("ends", "vg_fw_ends", this.L.iso(P.ends), "", "datetime-local", " data-must")}${this.box("answer", "vg_fw_answer", this.L.iso(P.answer_by), "", "datetime-local", " data-must")}</div>
      ${qs.length > 1 ? `<h3>${e(t("vg_fw_for"))}</h3><div class="kd-pick" role="group" aria-label="${e(t("vg_fw_for"))}" data-order="fixed" data-why="steps">${qs.map((q) => this.tick(`q-${q.id}`, q.title, this.on(`q-${q.id}`, P.asks_for.includes(q.id)), true)).join("")}</div>` : ""}
      <div class="acl-form">${this.box("each", "vg_fw_each", int(P.each), "3", "text", ' inputmode="numeric" data-must')}${this.box("needs", "vg_fw_needs", int(P.needs), "1", "text", ' inputmode="numeric" data-must')}</div>
      <h3>${e(t("vg_fw_asks"))}</h3><div class="kd-pick" role="group" aria-label="${e(t("vg_fw_asks"))}" data-order="fixed" data-why="steps">${VFORWARD.asks.map((a) => this.tick(`a-${a}`, t(VM_ASK[a]!), this.on(`a-${a}`, P.asks.includes(a)))).join("")}</div>
      <div class="kd-pick">${this.tick("own", t("vg_fw_own"), this.on("own", P.own))}</div>${acts(btn("nset", "vg_fw_start", "primary"))}`, "vg_times");
  }
  private seen(s: VbName): string {
    const { t, e } = this.L, bits = [s.photo ? `<span class="vg-pic vg-face">${pictureHtml(s.photo, t("vg_n_photo"), "1 / 1")}</span>` : "", s.about ? `<span data-names="off">${e(s.about)}</span>` : "", s.video ? outLinkHtml({ href: s.video, label: t("vg_n_video") }) : "", s.paper ? `<bdi data-names="off">${e(s.paper.name)}</bdi>` : ""].filter(Boolean); return bits.length ? `<span class="vg-shown">${bits.join("")}</span>` : "—";
  }
  private row(v: VgElection, x: VfName): string[] {
    const { t, e, int, btn, nm } = this.L, st = this.W.state(v.id, x, this.now), made = this.W.rounds.get(v.id)!.made, does = made ? "" : st === "yes" || st === "refused" ? `${btn(`nyes:${x.id}`, "vg_fw_list", "link", x.name)}${st === "yes" ? btn(`nno:${x.id}`, "wh_n_refuse", "link", x.name) : ""}` : st === "listed" ? btn(`nno:${x.id}`, "wh_n_refuse", "link", x.name) : "";
    return [`${nm(x.name)} <bdi class="note" data-names="off">${e(x.ref)}</bdi>`, int(x.supporters), `${e(t(VM_STATE[st]!))}${x.reason && st === "refused" ? `<span class="note" data-names="off">${e(x.reason)}</span>` : ""}`, this.seen(x.shown), does || "—"];
  }
  html(v: VgElection): string {
    const { t, e, int, part, table, acts, btn, sums } = this.L, r = this.W.rounds.get(v.id), before = v.state === "set_up" || v.state === "ready", rule = `<p class="note">${e(t("vg_fw_rule"))}</p>`;
    if (!before && !r?.names.length) return `${rule}<p class="note">${e(t("vg_fw_none"))}</p>`; if (!this.open(v).length) return `${rule}<p class="note">${e(t("vg_fw_n_questions"))}</p>`; if (!r) return `${rule}${this.set(v, this.first(v))}`;
    const qs = this.open(v).filter((q) => r.plan.asks_for.includes(q.id)), w = vfWhen(r.plan, this.now), facts = part("vg_fw_when", sums([["vg_fw_starts", this.L.when(r.plan.starts)], ["vg_fw_ends", this.L.when(r.plan.ends)], ["vg_fw_answer", this.L.when(r.plan.answer_by)], ["vg_fw_needs", int(r.plan.needs)]]));
    const no = r.names.find((x) => x.id === this.no), refuse = no ? part("wh_n_refuse", `<p>${this.L.nm(no.name)}</p><div class="acl-form">${this.box("reason", "vg_fw_reason", "", t("vg_fw_h_reason"), "text", ` data-must maxlength="${VFORWARD.reason.most}"`)}</div>${acts(btn("nrefuse", "wh_n_refuse", "primary"), btn("nno:0", "back"))}`) : "";
    const lists = qs.map((q) => { const l = r.names.filter((x) => x.q === q.id).sort((a, b) => (a.name < b.name ? -1 : 1)), n = this.W.listed(v.id, q.id).length, few = !r.made && n ? vfReady(n, q.seats) : null; return `<section class="of-form"><h2 data-names="off">${e(q.title)}</h2>${l.length ? table(["crl_f_name", "vg_fw_support", "of_col_state", "vg_beside", "of_col_action"], l.map((x) => this.row(v, x)), [1]) : `<p class="note">${e(t("vg_fw_nobody"))}</p>`}${few === "as_many" ? noticeHtml(t, { level: "warning", text: t("vg_fw_as_many") }) : ""}</section>`; }).join("");
    const lost = r.lost.length && !r.made ? part("vg_fw_lost", table(["crl_f_name", "vg_c_voter", "vg_q_ask", "of_col_action"], r.lost.map((x) => [this.L.nm(x.name), `<bdi data-names="off">${e(x.ref || "—")}</bdi>`, `<span data-names="off">${e(qs.find((q) => q.id === x.q)?.title ?? "")}</span>`, `${btn(`nwho:${x.id}`, "vg_fw_who", "link", x.name || x.ref)}${btn(`ngone:${x.id}`, "of_grid_remove_short", "link", x.name || x.ref)}`])), "vg_fw_lost_rule") : "";
    const add = r.made || !before ? "" : part("vg_fw_add", `<div class="acl-form">${qs.length > 1 ? `<label class="of-field" for="vgn-q"><span>${e(t("vg_q_ask"))}</span><select id="vgn-q" data-in="of:vg:n:q">${qs.map((q) => `<option value="${e(q.id)}"${this.f["q"] === q.id ? " selected" : ""}>${e(q.title)}</option>`).join("")}</select></label>` : ""}${this.box("ref", "vg_fw_person", "", "Amina", "text", " data-must")}</div>${acts(btn("nadd", "vg_fw_ask", "primary"))}`, "vg_fw_add_rule");
    const make = r.made ? noticeHtml(t, { level: "success", text: t("vg_fw_made") }) : before ? part("vg_fw_make", acts(btn("nballot", "vg_fw_make", "primary")), "vg_fw_make_rule") : "";
    const try_ = this.sample && !r.made && before ? `<section class="of-form">${acts(w === "open" ? btn("nsome", "vg_fw_some") : "", w !== "over" ? btn("njump", "vg_skip") : "")}</section>` : "";
    return `${rule}${v.roll.length || r.made ? "" : noticeHtml(t, { level: "warning", text: t("vg_f_empty_roll") })}${facts}${refuse}${lists}${lost}${add}${make}${try_}`;
  }
  sample = false;
  input(k: string, value: string): void { this.f[k] = value; }
  private num(k: string, was: number): number { const x = this.f[k]; return x === undefined ? was : /^\d{1,3}$/.test(vfDigits(x.trim())) ? Number(vfDigits(x.trim())) : NaN; }
  private day(k: string, was: number): number { const x = this.f[k]; if (x === undefined) return was; const n = Date.parse(`${x}Z`) / 1000; return Number.isFinite(n) ? n : NaN; }
  /** What was pressed: null when it is not this page's, else the reason it did not happen ("") and the words of what did. */
  act(k: string, x: string, v: VgElection, role: string): { why: string | null; ok: string; n?: number } | null {
    const W = this.W, id = v.id, done = (why: string | null, ok = "rc_ok_saved"): { why: string | null; ok: string } => ({ why, ok }), r = W.rounds.get(id), qs = this.open(v);
    if (k === "nt") { const P = this.first(v), was = x === "own" ? P.own : x.startsWith("q-") ? P.asks_for.includes(x.slice(2)) : P.asks.includes(x.slice(2)); this.off[x] = !this.on(x, was); return done(null, ""); }
    if (k === "nset") { const P = r?.plan ?? this.first(v), why = W.plan(id, role, { starts: this.day("starts", P.starts), ends: this.day("ends", P.ends), answer_by: this.day("answer", P.answer_by), asks_for: qs.map((q) => q.id).filter((q) => this.on(`q-${q}`, P.asks_for.includes(q))), each: this.num("each", P.each), needs: this.num("needs", P.needs), own: this.on("own", P.own), asks: VFORWARD.asks.filter((a) => this.on(`a-${a}`, P.asks.includes(a))) }); if (!why) this.reset(); return done(why); }
    if (k === "nyes") return done(W.decide(id, role, Number(x), true, "", this.now), "rc_ok_saved"); if (k === "nno") { this.no = Number(x); delete this.f["reason"]; return done(null, ""); }
    if (k === "nrefuse") { const why = W.decide(id, role, this.no, false, this.f["reason"] ?? "", this.now); if (!why) this.no = 0; return done(why); }
    if (k === "ngone") return done(W.forget(id, role, Number(x)), "vg_ok_dropped"); if (k === "nwho") { const l = r?.lost.find((y) => y.id === Number(x)); if (l) { this.f["q"] = l.q; this.f["ref"] = l.ref || l.name; this.f["lost"] = x; } return done(null, "vg_fw_ok_who"); }
    if (k === "nadd") { const why = W.add(id, role, this.f["q"] ?? r?.plan.asks_for[0] ?? "", this.f["ref"] ?? "", Number(this.f["lost"] ?? 0)); if (!why) this.f = {}; return done(why, "vg_fw_ok_asked"); }
    if (k === "nballot") return done(W.ballot(id, role, this.now), "vg_fw_made");
    if (k === "njump") { this.jump = (r!.plan.answer_by - this.clock()) + 60; return done(null, ""); }
    if (k === "nsome") { this.some(v); return done(null, ""); } return null;
  }
  /** Practice: the sample vote that is not ready yet is collecting names. */
  start(id: string): void { const v = this.E.votes.get(id); if (!v) return; const at = this.clock(); this.W.plan(id, "owner", { ...this.first(v), starts: at - VM_DAY, ends: at + VM_DAY, answer_by: at + 3 * VM_DAY, needs: 2 }); this.some(v); }
  /** Practice: people of the sample put each other forward; most say yes, one says no, and one typed name is nobody. */
  private some(v: VgElection): void {
    const r = this.W.rounds.get(v.id); if (!r) return; const p = v.roll, at = Math.max(this.now, r.plan.starts); if (p.length < 6) return;
    r.plan.asks_for.forEach((q, k) => { for (let i = 0; i < 4; i++) for (let s = 0; s < r.plan.needs + (i % 2); s++) this.W.put(v.id, p[(i * 3 + s + 5 + k) % p.length]!.ref, q, p[(i + k * 4) % p.length]!.name, p[(i + k * 4) % p.length]!.ref, at); });
    this.W.put(v.id, p[1]!.ref, r.plan.asks_for[0]!, "Zed", "", at); r.names.forEach((x, i) => { if (!x.said) this.W.answer(v.id, x.ref, x.id, i % 4 !== 3, i % 2 ? {} : { about: this.L.t("vg_h_about") }, at); });
  }
}
