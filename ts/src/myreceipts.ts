/** My receipts (EMULATOR UPDATE 70.16 with SERVICES UPDATE 67.4, build section 7; account.lynkomni.com/transactions): the person's own
 *  copies of receipts and tickets, whichever till, kiosk or shop page they came from. A shop's "To their LynkOmni account" shows a
 *  one-time code; scanning it asks "Keep it?" here, and only then does the cloud put the paper in this account (services/person_side.py
 *  keep). The shop never learns who kept it. A till that was offline sends the paper when it is back. Totals are added by month and by
 *  currency, never across currencies. Words rp_ in the page's own; acts and typing carry the host's prefix. */
import { noticeHtml } from "./errorbox.js";
import { rwAddDays } from "./rewardslive.js";
import { rwDay, rwEsc } from "./myrewards.js";
import type { OutDoc } from "./outputs.js";
import type { UserState } from "./pos.js";

export interface RpRow { id: string; kind: "receipt" | "ticket"; shop: string; day: string; number: string; total: number; currency: string; lines: readonly { name: string; milli: number; total: number }[] }
export interface RpLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; lang: () => string; prefix: string; online: () => boolean; money: (minor: number, currency: string) => string; chip: (s: UserState) => string; later: (fn: () => void) => void; draw: () => void;
  /** The cloud's answer to a scanned code: the paper, or why not. */ keep: (code: string) => RpRow | "waiting" | "ended"; expense: (r: RpRow) => boolean; download: (r: RpRow) => void }

/** Rows of a month with what was spent, one figure for each currency; the newest month first. */
export function rpMonths(rows: readonly RpRow[]): { month: string; rows: RpRow[]; spent: Record<string, number> }[] {
  const by = new Map<string, RpRow[]>(); for (const r of [...rows].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0))) { const m = r.day.slice(0, 7); by.set(m, [...(by.get(m) ?? []), r]); }
  return [...by].map(([month, list]) => ({ month, rows: list, spent: list.reduce<Record<string, number>>((s, r) => { if (r.total) s[r.currency] = (s[r.currency] ?? 0) + r.total; return s; }, {}) }));
}
const rpNorm = (s: string): string => s.normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase();
/** Finds by the shop, an item or the receipt number. */
export const rpFind = (rows: readonly RpRow[], q: string): RpRow[] => { const w = rpNorm(q.trim()); return w ? rows.filter((r) => [r.shop, r.number, ...r.lines.map((l) => l.name)].some((x) => rpNorm(x).includes(w))) : [...rows]; };

export class MyReceipts {
  private code = ""; private q = ""; private open = ""; private waiting = 0; private note: { ok: boolean; word: string } | null = null;
  constructor(private readonly c: RpLook, public rows: RpRow[]) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button type="button" class="${cls}" data-act="${rwEsc(this.c.prefix + act)}"><span>${rwEsc(this.t(word))}</span></button>`; }
  /** The person scanned a code: nothing joins before they say so. */
  scanned(address: string): void { this.code = address.split("#")[1] ?? ""; this.note = null; }

  html(): string {
    const { t } = this, month = (m: string): string => new Intl.DateTimeFormat(this.c.lang(), { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-15T00:00:00Z`)), found = rpMonths(rpFind(this.rows, this.q));
    const told = this.note ? noticeHtml(t, this.note.ok ? { level: "success", text: t(this.note.word) } : { level: "error", text: t(this.note.word), how: t("rp_ask_shop") }) : "";
    const ask = this.code ? `<section class="card rw-card rp-new"><h2>${rwEsc(t("rp_new"))}</h2><p>${rwEsc(t("rp_private"))}</p><div class="actions">${this.btn("keep", "rw_kept_keep", "primary")}${this.btn("no", "cancel")}</div></section>` : "";
    const wait = this.waiting ? `<p class="rw-line rp-wait" role="status">${this.c.chip("queued")}<span>${rwEsc(t("rp_waiting"))}</span></p>` : "";
    const one = (r: RpRow): string => { const on = this.open === r.id;
      return `<li class="rp-row"><button type="button" class="rp-head" data-act="${rwEsc(`${this.c.prefix}open:${r.id}`)}" aria-expanded="${on}"><span><strong dir="auto">${rwEsc(r.shop)}</strong><span class="note">${rwEsc(rwDay(this.c.lang(), r.day))} · <bdi>${rwEsc(r.number)}</bdi></span></span><strong>${r.total ? rwEsc(this.c.money(r.total, r.currency)) : ""}</strong></button>
        ${on ? `<ul class="xp-lines" role="list" data-order="fixed" data-why="numbered">${r.lines.map((l) => `<li><span dir="auto">${l.milli === 1000 ? "" : `${rwEsc(new Intl.NumberFormat(this.c.lang(), { maximumFractionDigits: 3 }).format(l.milli / 1000))} × `}${rwEsc(l.name)}</span><strong>${l.total ? rwEsc(this.c.money(l.total, r.currency)) : ""}</strong></li>`).join("")}</ul><div class="actions">${this.btn(`get:${r.id}`, "dv_download")}${r.kind === "receipt" ? this.btn(`claim:${r.id}`, "rp_expense") : ""}</div>` : ""}</li>`; };
    const list = found.map((m) => `<section class="card rw-card"><div class="ow-line rp-month"><h2>${rwEsc(month(m.month))}</h2><strong>${Object.entries(m.spent).map(([cur, n]) => rwEsc(this.c.money(n, cur))).join(" · ")}</strong></div><ul class="rw-list" role="list" data-order="fixed" data-why="time_size">${m.rows.map(one).join("")}</ul></section>`).join("");
    return `<div class="rw rp">${told}${ask}${wait}<label class="field rp-find" for="rp-q"><span>${rwEsc(t("rp_find"))}</span><input id="rp-q" type="search" autocomplete="off" data-in="${rwEsc(this.c.prefix)}q" data-recents="receipts" value="${rwEsc(this.q)}" placeholder="${rwEsc(t("rp_find_eg"))}"></label>${list ? `<div class="rw-cards">${list}</div>` : `<div class="card rw-card"><p>${rwEsc(t(this.q.trim() ? "rp_nothing" : "rw_kept_none"))}</p></div>`}</div>`;
  }
  act(a: string): boolean {
    if (!a.startsWith(this.c.prefix)) return false; const [k = "", v = ""] = a.slice(this.c.prefix.length).split(":"), r = this.rows.find((x) => x.id === v); this.note = null;
    if (k === "no") this.code = "";
    if (k === "keep") {
      if (!this.c.online()) { this.note = { ok: false, word: "state_offline_body" }; return true; }
      const got = this.c.keep(this.code); this.code = "";
      if (got === "ended") this.note = { ok: false, word: "rp_ended" };
      else if (got === "waiting") { this.waiting++; this.c.later(() => { const late = this.c.keep("late"); if (typeof late !== "string") { this.waiting--; this.add(late); } this.c.draw(); }); }
      else this.add(got);
    }
    if (k === "open") this.open = this.open === v ? "" : v;
    if (k === "get" && r) this.c.download(r);
    if (k === "claim" && r) { const ok = this.c.expense(r); this.note = ok ? { ok, word: "rp_added" } : { ok, word: "ex_why_duplicate" }; }
    return true;
  }
  private add(r: RpRow): void { if (!this.rows.some((x) => x.kind === r.kind && x.number === r.number && x.shop === r.shop)) this.rows.push(r); this.open = r.id; }
  input(name: string, value: string): boolean { if (name !== `${this.c.prefix}q`) return false; this.q = value; return true; }
}
/** The person's copy as a document: the same figures the page shows. */
export function rpDoc(r: RpRow, t: (k: string) => string, money: (n: number, c: string) => string, lang: string, dir: "ltr" | "rtl"): OutDoc {
  const cell = (n: number) => ({ text: n ? money(n, r.currency) : "", minor: n, decimals: 2 });
  return { title: r.shop, about: [r.day, r.number], file: `${r.shop} ${r.number}`, lang, dir, sections: [{ heading: r.currency, table: { head: [t("pt_col_what"), t("pt_col_amount")], num: [1], rows: [...r.lines.map((l) => [l.name, cell(l.total)]), [t("pt_col_total"), cell(r.total)]] } }] };
}
/** Sample receipts; unit is one of the currency in its smallest part. In use the cloud sends the person's own. */
export function rpSample(today: string, unit: number, currency: string, t: (k: string) => string): RpRow[] {
  const $ = (n: number): number => Math.round(n * unit), row = (id: string, days: number, shop: string, number: string, lines: [string, number, number][], kind: RpRow["kind"] = "receipt"): RpRow => ({ id, kind, shop, day: rwAddDays(today, -days), number, currency, total: lines.reduce((s, l) => s + $(l[2]), 0), lines: lines.map(([k, milli, n]) => ({ name: t(k), milli, total: $(n) })) });
  return [row("r1", 2, t("shop_name"), "A-0412", [["xp_eg_shop2", 2000, 9], ["rw_s_kettle", 1000, 29.5]]), row("r2", 5, t("client_taxi"), "T-88", [["xp_eg_taxi", 1000, 12]]), row("r3", 34, t("shop_name"), "A-0377", [["rw_s_kettle", 1000, 24]]), row("t1", 3, t("rw_s_hall"), "B-15", [["rw_s_concert", 1000, 0]], "ticket")];
}
