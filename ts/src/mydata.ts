/** What LynkOmni keeps about you, and the privacy checkup (LynkID, build section 7; catalog/my-data.v1.json, account.lynkomni.com/privacy).
 *  The rules are core/my_data.py and identity/my_data.py: this part shows what the cloud says and asks for each change, so nothing here
 *  changes without the internet, except the searches kept on this device. What the law or the person's safety needs is shown with the
 *  reason and never offered for deletion. Words: the account site's own (prefix pd_); acts are `${prefix}...`. */
import { noticeHtml } from "./errorbox.js";
import { MY_DATA } from "./mydata.generated.js";

type Tf = (k: string, v?: Record<string, string | number>) => string;
export type MdState = "new" | "fine" | "changed" | "again";
export interface MdLine { id: string; what: string; at: number; stays?: boolean }
/** A service that keeps this kind: its lines newest first, and its own delete, true when the line is gone. */
export interface MdDoor { lines?: () => MdLine[]; count?: () => number | null; drop?: (id: string) => boolean; clear?: () => void }
/** What a step shows now: its lines in words, and one mark for each thing, so a new one brings the step back. */
export interface MdShows { lines: string[]; marks: string[] }
interface MdKind { id: string; place: string; delete: string; page: string | null; days: readonly number[]; default_days: number | null; why: string | null }
const MD_DAY = 86400;
export const MD_KINDS = MY_DATA.kinds as readonly MdKind[];
export const MD_STEPS = MY_DATA.checkup.steps as readonly { id: string; page: string | null }[];
const mdKind = (id: string): MdKind | undefined => MD_KINDS.find((k) => k.id === id);

export const mdMayDelete = (kind: string, one = false): boolean => { const how = mdKind(kind)?.delete; return how === "item" || (how === "all" && !one); };
export function mdKeepProblem(kind: string, days: number | null): string | null {
  const k = mdKind(kind); if (!k) return "kind"; if (k.delete === "never" || !k.days.length) return "fixed";
  return days === null ? (k.default_days === null ? null : "days") : k.days.includes(days) ? null : "days";
}
export const mdDue = (at: number, days: number | null, now: number): boolean => days !== null && now - at >= days * MD_DAY;
export function mdStepState(seenAt: number | null, seen: readonly string[], marks: readonly string[], now: number): MdState {
  if (seenAt === null) return "new"; if (marks.some((m) => !seen.includes(m))) return "changed";
  return now - seenAt >= MY_DATA.checkup.again_days * MD_DAY ? "again" : "fine";
}

export class MyDataPage {
  told: { level: "success" | "error"; word: string; n?: number } | null = null; open = ""; sure = ""; memoryOn = true;
  private readonly time: Record<string, number | null> = {}; private readonly seen: Record<string, { at: number; marks: string[] }> = {};
  constructor(private readonly doors: Record<string, MdDoor>, readonly shows: (step: string, page: MyDataPage) => MdShows, private readonly now: () => number) {}
  days(kind: string): number | null { return kind in this.time ? this.time[kind]! : mdKind(kind)?.default_days ?? null; }
  lines(kind: string): MdLine[] { return this.doors[kind]?.lines?.() ?? []; }
  count(kind: string): number | null { const d = this.doors[kind]; return d?.count ? d.count() : d?.lines ? d.lines().length : null; }
  state(step: string): MdState { const s = this.seen[step]; return mdStepState(s?.at ?? null, s?.marks ?? [], this.shows(step, this).marks, this.now()); }
  lookedAt(step: string): number | null { return this.seen[step]?.at ?? null; }
  left(): number { return MD_STEPS.filter((s) => this.state(s.id) !== "fine").length; }
  private drop(kind: string, ids: readonly string[]): void {
    let gone = 0; for (const id of ids) if (this.doors[kind]?.drop?.(id)) gone++;
    this.told = gone ? { level: "success", word: gone < ids.length ? "pd_ok_some" : "pd_ok_deleted" } : { level: "error", word: "pd_err_unread" };
  }
  /** One act of the person; true when something changed. */
  act(a: string, online: boolean): boolean {
    const [what = "", x = "", y = ""] = a.split(":"), sure = this.sure; this.told = null; this.sure = "";
    if (what === "open") { this.open = this.open === x ? "" : x; return true; }
    if (what === "keep") return true;
    if (what === "all" && x === "searches") { this.doors[x]?.clear?.(); this.told = { level: "success", word: "pd_ok_deleted" }; return true; }      // on this device: works without the internet
    if (!online) { this.told = { level: "error", word: "pd_err_online" }; return false; }
    if (what === "looked" && MD_STEPS.some((s) => s.id === x)) { this.seen[x] = { at: this.now(), marks: [...this.shows(x, this).marks] }; return true; }
    if (what === "memory") { this.memoryOn = !this.memoryOn; return true; }
    if (what === "drop" && mdMayDelete(x, true)) { this.drop(x, [y]); return true; }
    if (what === "all" && mdMayDelete(x)) { if (sure !== x) this.sure = x; else this.drop(x, this.lines(x).map((l) => l.id)); return true; }              // asked once more, because it cannot come back
    return false;
  }
  /** The time chosen for one kind; what is already older goes at once. */
  keepFor(kind: string, value: string, online: boolean): boolean {
    this.told = null; const days = value === "" ? null : Number(value); if (mdKeepProblem(kind, days)) return false;
    if (!online) { this.told = { level: "error", word: "pd_err_online" }; return false; }
    this.time[kind] = days; const old = this.lines(kind).filter((l) => mdDue(l.at, days, this.now()) && !l.stays).map((l) => l.id);
    if (old.length) this.drop(kind, old); else this.told = { level: "success", word: "pd_ok_time" }; return true;
  }
}

export interface MdLook { t: Tf; icon: (id: string) => string; day: (at: number) => string; prefix: string; go: string; lang?: string }
const mdEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export function myDataHtml(P: MyDataPage, L: MdLook): string {
  const { t, prefix: p } = L, e = mdEsc, btn = (act: string, word: string, cls = "secondary", say = ""): string => `<button type="button" class="${cls}" data-act="${e(act)}"${say ? ` aria-label="${e(`${t(word)}: ${say}`)}"` : ""}><span>${e(t(word))}</span></button>`;
  const told = !P.told ? "" : P.told.level === "success" ? noticeHtml(t, { level: "success", text: t(P.told.word) }) : noticeHtml(t, { level: "error", text: t(P.told.word), how: t(P.told.word === "pd_err_online" ? "fd_go_online" : "pd_how_unread") });
  const sw = `<label class="switch"><input type="checkbox" data-act="${e(p)}memory"${P.memoryOn ? " checked" : ""}><span>${e(t("pd_mem_on"))}</span></label>`;
  const steps = MD_STEPS.map((s) => {
    const st = P.state(s.id), w = P.shows(s.id, P).lines, at = P.lookedAt(s.id), name = t(`pd_s_${s.id}`);
    return `<li class="md-step" data-item="step"><h3>${e(name)}</h3><p class="md-state">${L.icon(st === "fine" ? "ui-check" : "ui-info")}<span>${e(st === "fine" ? t("pd_fine", { day: L.day(at!) }) : t(`pd_${st}`))}</span></p>
      ${w.length ? `<ul class="md-shows">${w.map((x) => `<li>${e(x)}</li>`).join("")}</ul>` : `<p class="muted">${e(t("pd_nobody"))}</p>`}${s.id === "memory" ? sw : ""}
      <div class="actions">${st === "fine" ? "" : btn(`${p}looked:${s.id}`, "pd_ok", "primary", name)}${s.page ? btn(`${L.go}${s.page}`, "pd_change", "secondary", name) : ""}</div></li>`;
  }).join("");
  const kinds = MD_KINDS.map((k) => {
    const n = P.count(k.id), open = P.open === k.id, name = t(k.id === "memory" ? "pd_s_memory" : `pd_k_${k.id}`), lines = k.delete === "item" ? P.lines(k.id) : [], now = P.days(k.id);
    const time = k.days.length && k.delete !== "never" ? `<label class="md-time" for="md_${k.id}"><span>${e(t("pd_auto"))}</span><select id="md_${k.id}" data-in="${e(p)}time:${k.id}">${k.default_days === null ? `<option value=""${now === null ? " selected" : ""}>${e(t("pd_never"))}</option>` : ""}${k.days.map((d) => `<option value="${d}"${d === now ? " selected" : ""}>${e(t("pd_days", { n: d }))}</option>`).join("")}</select></label>` : "";
    const list = open ? `<ul class="md-lines">${lines.map((l) => `<li><span class="md-what">${e(l.what)}<span class="note">${e(L.day(l.at))}${l.stays ? ` · ${e(t("pd_unread"))}` : ""}</span></span>${l.stays ? "" : btn(`${p}drop:${k.id}:${l.id}`, "pd_delete", "secondary", l.what)}</li>`).join("")}</ul>` : "";
    const all = P.sure === k.id ? `<p>${e(t("pd_sure"))}</p><div class="actions">${btn(`${p}all:${k.id}`, "pd_yes", "primary", name)}${btn(`${p}keep`, "pd_keep", "secondary", name)}</div>` : "";
    const acts = [lines.length ? `<button type="button" class="secondary" data-act="${e(p)}open:${k.id}" aria-expanded="${open}" aria-label="${e(`${t(open ? "pd_hide" : "pd_see")}: ${name}`)}"><span>${e(t(open ? "pd_hide" : "pd_see"))}</span></button>` : "",
      mdMayDelete(k.id) && (k.delete === "all" || lines.length) && P.sure !== k.id ? btn(`${p}all:${k.id}`, "pd_all", "secondary", name) : "", k.page ? btn(`${L.go}${k.page}`, "switch_to", "secondary", name) : ""].join("");
    return `<li class="md-kind" data-item="kind"><h3>${e(name)}</h3><p class="muted">${n === null ? "" : `${e(t("pd_n", { n }))} `}${e(k.why ? t(`pd_why_${k.why}`) : k.place === "device" ? t("pd_device") : "")}</p>${time}${list}${all}${acts ? `<div class="actions">${acts}</div>` : ""}</li>`;
  }).join("");
  const left = P.left();
  return `<section class="md"><h2>${e(t("pd_title"))}</h2><p class="muted">${e(t("pd_intro"))}</p>${told}<p role="status"><strong>${e(left ? t("pd_left", { n: left }) : t("pd_all_fine"))}</strong></p><ul class="md-list">${steps}</ul>
    <h2>${e(t("pd_kept"))}</h2><p class="muted">${e(t("pd_kept_intro"))}</p><ul class="md-list">${kinds}</ul></section>`;
}
