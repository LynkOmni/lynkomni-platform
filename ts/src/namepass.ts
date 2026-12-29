/** The legal name on a rent agreement or a school enrolment (REAL NAME UPDATE 103.9, section 9B): the port of the rules of
 *  services/name_pass.py for a screen. The person says yes for that one record and is told first who can read it; every reading shows to
 *  them. The name itself comes from the account's own gate when somebody reads it, and is never kept here. Words: web/office (np_). */
const npEsc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type NpUse = "lease" | "school_enrolment";
const NP_READERS: Record<NpUse, readonly string[]> = { lease: ["owner", "manager"], school_enrolment: ["owner", "head", "office"] };
const NP_WHY: Record<NpUse, string> = { lease: "np_why_lease", school_enrolment: "np_why_school" };
type NpT = (k: string, x?: Record<string, string | number>) => string;
export class LiveNamePass {
  private given = new Map<string, string>(); reads: { use: NpUse; record: string; person: string; by: string; day: string }[] = [];
  /** `gate` asks the account for the name (identity/account.py legal_name_for); null when it does not answer. */
  constructor(private today: () => string, private gate: (person: string, use: NpUse) => string | null) {}
  private key(use: NpUse, record: string, person: string): string { return `${use}|${record}|${person}`; }
  /** The person's own yes; saying it again changes nothing. */
  give(use: NpUse, record: string, person: string): void { const k = this.key(use, record, person); if (!this.given.has(k)) this.given.set(k, this.today()); }
  stop(use: NpUse, record: string, person: string): void { this.given.delete(this.key(use, record, person)); }
  since(use: NpUse, record: string, person: string): string | null { return this.given.get(this.key(use, record, person)) ?? null; }
  read(use: NpUse, record: string, person: string, by: { id: string; role: string }): { name: string } | { why: "not_allowed" | "not_given" | "no_answer" } {
    if (!NP_READERS[use].includes(by.role)) return { why: "not_allowed" }; if (!this.since(use, record, person)) return { why: "not_given" };
    const name = this.gate(person, use); if (name === null) return { why: "no_answer" }; this.reads.push({ use, record, person, by: by.id, day: this.today() }); return { name };
  }
}
/** The person's own card: what it is for before the yes, the day after it, and taking it back while nothing is signed. */
export function npOwnHtml(t: NpT, n: LiveNamePass, use: NpUse, record: string, person: string, o: { day: (d: string) => string; online: boolean; back: boolean }): string {
  const on = n.since(use, record, person), b = (a: string, w: string, kind: string): string => `<button class="${kind}" data-act="${a}:${npEsc(record)}"${o.online ? "" : " disabled"}>${npEsc(t(w))}</button>`;
  return on ? `<p>${npEsc(t("np_given", { day: o.day(on) }))}</p>${o.back ? b("npstop", "prp_withdraw", "secondary") : ""}` : `<p>${npEsc(t(NP_WHY[use]))}</p>${b("npgive", "np_yes", "secondary")}`;
}
/** For the office: who gave it, and the name for as long as the person who asked stays on the page. */
export class NpDesk {
  private open: { k: string; name: string } | null = null;
  constructor(readonly N: LiveNamePass, private t: NpT, private act: string, private btn: (act: string, word: string) => string) {}
  close(): void { this.open = null; }
  html(use: NpUse, record: string, people: readonly { id: string; name: string }[]): string {
    if (!people.length) return "";
    const rows = people.map((p) => { const k = `${use}|${record}|${p.id}`; return `<li><span dir="auto">${npEsc(p.name)}</span>: ${this.open?.k === k ? `<strong dir="auto">${npEsc(this.open.name)}</strong>` : this.N.since(use, record, p.id) ? this.btn(`${this.act}:${record}:${p.id}`, "sc_show") : npEsc(this.t("pt_not_yet"))}</li>`; });
    return `<h3>${npEsc(this.t("bu_f_legal_name"))}</h3><p class="note">${npEsc(this.t("np_note"))}</p><ul data-order="fixed" data-why="numbered">${rows.join("")}</ul>`;
  }
  read(use: NpUse, record: string, person: string, by: { id: string; role: string }): { ok: boolean; why?: string } {
    const r = this.N.read(use, record, person, by); if ("why" in r) return { ok: false, why: r.why }; this.open = { k: `${use}|${record}|${person}`, name: r.name }; return { ok: true };
  }
}
