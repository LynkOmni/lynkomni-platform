/** LynkOmni's own free course for people who fit cameras and gates (LynkAcademy; claude/lynkomni-cctv-and-gate.md A6.4): six short lessons and
 *  six questions, on LynkAcademy's own engine, made by one person and let through by another like every course. The words live in
 *  web/installer (ac_s_in_ for the course, ins_ for the badge). Whoever passes holds the badge and may ask to be listed (installers.ts). */
import { LiveAcademy } from "./academylive.js";
import { LearnView, type AlCtx } from "./academylearn.js";
import { INS_MONTHS, LiveInstallers, insBadgeHtml, type InsLook, type InsPerson } from "./installers.js";

/** The right answer of each question, from 0. */
const IC_RIGHT = [1, 2, 0, 1, 1, 2] as const;
/** The questions asked and the marks needed, in ten-thousandths: five of six. */
export const IC_PASS = 8000;
/** LynkOmni's academy with the course in it. Returns the course's own name there. */
export function icAcademy(day: string): { A: LiveAcademy; course: string } {
  const A = new LiveAcademy("LynkOmni", "pro"), must = (r: { ok: boolean; why?: string; id?: string }): string => { if (!r.ok) throw new Error(`installer course: ${r.why}`); return r.id ?? ""; };
  must(A.addPerson({ id: "maker", name: "LynkOmni", role: "author" })); must(A.addPerson({ id: "reader", name: "LynkOmni", role: "lead" }));
  const c = must(A.build("maker", { title: "ac_s_in_t", langs: ["x"], day, months: INS_MONTHS, open: true }));
  IC_RIGHT.forEach((right, i) => { const q = `ac_s_in_q${i + 1}`; must(A.addQuestion("maker", c, { bank: "main", level: "easy", points: 1, id: `${c}.q${i + 1}`, kind: "one", text: q, options: [`${q}a`, `${q}b`, `${q}c`], right: [right], explain: `${q}e` })); });
  for (let i = 1; i <= 6; i++) must(A.addLesson("maker", c, { title: `ac_s_in_l${i}t`, kind: "text", minutes: 4, text: { x: `ac_s_in_l${i}` }, preview: i === 1, ...(i > 1 ? { release: { kind: "in_order" as const } } : {}) }));
  must(A.addLesson("maker", c, { title: "ac_s_in_xt", kind: "quiz", minutes: 6, picks: [{ bank: "main", level: null, n: IC_RIGHT.length }], pass: IC_PASS, attempts: 3, release: { kind: "in_order" } }));
  must(A.send("maker", c, day)); must(A.decide("reader", c, true, day)); return { A, course: c };
}
/** A person's own page of the course: learning, the badge, and whether owners may find them. */
export class InstallerPage {
  readonly learn: LearnView; readonly all: LiveInstallers; private readonly course: string; private readonly A: LiveAcademy;
  constructor(private readonly c: AlCtx, private readonly look: InsLook, private readonly me: () => InsPerson, day: string) {
    const { A, course } = icAcademy(day); this.A = A; this.course = course; const p = me(); A.addPerson({ id: p.person, name: p.name, from: day }); this.learn = new LearnView(c, A, p.person); this.all = new LiveInstallers((who) => { const x = A.certsOf(who).filter((y) => y.course === course).pop(), s = x ? A.check(x.code, c.today()) : null; return s ? { state: s.state, until: s.until } : null; });
  }
  place(): string { return this.learn.place(); }
  html(): string {
    const { t, esc } = this.look, me = this.me(), until = this.all.badge(me.person), on = this.all.has(me.person), b = (a: string, w: string, cls: string): string => `<button type="button" class="${cls}" data-act="${this.c.prefix}${a}">${esc(t(w))}</button>`;
    const badge = !until || this.place() ? "" : `<section class="of-form ins-card" data-item="installer"><p>${insBadgeHtml(this.look, until)}</p><p class="note">${esc(t("ins_mine"))}</p>${on ? `<p role="status"><strong>${esc(t("ins_on"))}</strong></p>` : ""}<div class="acl-acts">${on ? b("leave", "ins_off", "secondary") : b("join", "ins_list", "primary")}</div></section>`;
    return `${this.place() ? "" : `<h2 class="ins-head">${esc(t("ins_learn"))}</h2>`}${badge}${this.learn.html()}`;
  }
  act(a: string): void { const k = a.slice(this.c.prefix.length), me = this.me(); if (k === "join") this.all.join(me, me.person); else if (k === "leave") this.all.leave(me.person); else this.learn.act(a); }
  /** The whole course done with every answer right, for the review panel beside the screen. */
  pass(day: string): void {
    const p = this.me().person, c = this.course; this.A.start(p, c, day); for (let i = 1; i <= 6; i++) this.A.finish(p, c, `${c}.l${i}`, day);
    const s = this.A.sit(p, c, `${c}.l7`, 0, day); if (s.ok) this.A.handIn(s.id!, Object.fromEntries(IC_RIGHT.map((r, i) => [`${c}.q${i + 1}`, { a: r, at: 0 }])), 1, day);
  }
}
