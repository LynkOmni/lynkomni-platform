/** People who fit cameras and gates for others (LynkCCTV and LynkGate; claude/lynkomni-cctv-and-gate.md A6.4; words ins_ in web/installer).
 *  Whoever passed LynkOmni's free course may show the badge "LynkOmni Installer" and, only after asking for it, stands on the list an
 *  owner sees near their own site. The badge ends with the certificate behind it, at once when that is withdrawn. LynkOmni takes nothing
 *  for the list, puts nobody first for money, and nobody is told who looked. */
import { locDistanceM, type LocPlace } from "./location.js";

/** Working values, like the other limits: how long a badge lasts, and the farthest anybody can say they travel. */
export const INS_MONTHS = 24, INS_FAR_M = 200_000;
export const INS_WORK = ["cameras", "gates"] as const;
export type InsWork = (typeof INS_WORK)[number];
export interface InsPerson { person: string; name: string; handle: string; place: LocPlace; far_m: number; does: readonly InsWork[] }
/** What stands behind a badge: the certificate of LynkOmni's own course, asked each time. */
export type InsProof = (person: string) => { state: string; until: string | null } | null;

export class LiveInstallers {
  private list: InsPerson[] = [];
  constructor(private readonly proof: InsProof) {}
  /** The day the badge ends, or null when there is none. */
  badge(person: string): string | null { const p = this.proof(person); return p && (p.state === "valid" || p.state === "expiring") ? p.until : null; }
  has(person: string): boolean { return this.list.some((x) => x.person === person); }
  /** The person asks to be listed; nobody else can ask for them. */
  join(x: InsPerson, by: string): { ok: boolean; why?: string } {
    if (by !== x.person) return { ok: false, why: "not_allowed" }; if (!this.badge(x.person)) return { ok: false, why: "no_badge" }; if (!x.name.trim() || !x.handle || !x.does.length) return { ok: false, why: "name_missing" };
    if (!Number.isSafeInteger(x.far_m) || x.far_m < 1000 || x.far_m > INS_FAR_M) return { ok: false, why: "far" }; this.list = [...this.list.filter((y) => y.person !== x.person), { ...x, does: [...x.does] }]; return { ok: true };
  }
  leave(person: string): void { this.list = this.list.filter((x) => x.person !== person); }
  /** Who can come to this place, nearest first. The distance is said in whole kilometres, never less than one. */
  near(at: LocPlace, work: InsWork): { name: string; handle: string; km: number; until: string }[] {
    return this.list.flatMap((x) => { const until = this.badge(x.person), m = locDistanceM(at, x.place); return until && x.does.includes(work) && m <= x.far_m ? [{ name: x.name, handle: x.handle, m, until }] : []; }).sort((a, b) => a.m - b.m || (a.handle < b.handle ? -1 : 1)).map(({ m, ...x }) => ({ ...x, km: Math.max(1, Math.ceil(m / 1000)) }));
  }
}
export interface InsLook { t: (k: string, v?: Record<string, string | number>) => string; esc: (s: string) => string; icon: (id: string) => string; km: (n: number) => string; day: (iso: string) => string }
/** The badge, always with its words. */
export const insBadgeHtml = (l: InsLook, until = ""): string => `<span class="ins-badge">${l.icon("ui-check")}<span>${l.esc(l.t("ins_badge"))}</span></span>${until ? `<span class="sub">${l.esc(l.t("ins_until", { date: l.day(until) }))}</span>` : ""}`;
/** The list an owner sees at their own site. */
export function insFindHtml(l: InsLook, all: LiveInstallers, at: LocPlace | null, work: InsWork): string {
  const { t, esc } = l, near = at ? all.near(at, work) : [];
  return `<section class="card" aria-labelledby="c_ins"><h3 id="c_ins">${esc(t("ins_t"))}</h3><p class="sub">${esc(t("ins_how"))}</p>${!at ? `<p>${esc(t("ins_put"))}</p>` : near.length ? near.map((x) => `<div class="row"><div><strong data-names="off">${esc(x.name)}</strong>${insBadgeHtml(l, x.until)}<bdi class="sub" dir="ltr">shop.lynkomni.com/${esc(x.handle)}</bdi></div><span>${esc(l.km(x.km))}</span></div>`).join("") : `<p>${esc(t("ins_none"))}</p>`}</section>`;
}
/** Made-up installers near the sample shops. */
export function insSample(day: string): LiveInstallers {
  const until = (n: number): string => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }, U: Record<string, string> = { a: until(610), b: until(320), c: until(45) }, L = new LiveInstallers((p) => (U[p] ? { state: "valid", until: U[p]! } : null));
  L.join({ person: "a", name: "Brightline Security", handle: "brightline", place: [-1_290_000, 36_800_000], far_m: 60_000, does: ["cameras", "gates"] }, "a"); L.join({ person: "b", name: "Wanjiru Electric", handle: "wanjiru.electric", place: [-1_220_000, 36_880_000], far_m: 40_000, does: ["cameras"] }, "b"); L.join({ person: "c", name: "Gate and Go", handle: "gate.and.go", place: [-1_330_000, 36_900_000], far_m: 50_000, does: ["gates"] }, "c"); return L;
}
