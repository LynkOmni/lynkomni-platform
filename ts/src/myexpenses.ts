/** My expenses (build section 7, OFFICE UPDATE 66.10; account.lynkomni.com/expenses): what a person spent for the business they work
 *  for, sent to their manager. The rules, limits and answers are LynkAcc's own expense engine (ts/src/explive.ts), so a claim made here
 *  is the same claim the business sees; this page adds and sends, and never approves or pays. The receipt's picture is checked by its
 *  bytes and kept once. Words: web/portal (xp_) and web/office (ex_); acts and typing carry the host's prefix. */
import { ckParseAmount } from "./checkout.js";
import { noticeHtml } from "./errorbox.js";
import { EXPENSES } from "./expenses.generated.js";
import { ExpList, LiveExpenses, type Claim, type ExpCategory } from "./explive.js";
import { rwAddDays } from "./rewardslive.js";
import { rwDay, rwEsc } from "./myrewards.js";
import { sniffPicture } from "./brandview.js";
import { uploadHtml } from "./placeholder.js";
import type { UserState } from "./pos.js";

export interface XpLook { t: (k: string, v?: Record<string, string | number>) => string; icon: (id: string) => string; lang: () => string; today: () => string; prefix: string; online: () => boolean; money: (minor: number) => string; decimals: () => number; chip: (s: UserState) => string; later: (fn: () => void) => void; draw: () => void }
const XP_CHIP: Record<string, UserState> = { submitted: "sent", approved: "accepted", posted: "accepted", paid: "confirmed" };
/** What the engine may answer here, in the words the person reads. */
const XP_WHY: Record<string, string> = { ex_why_receipt: "xp_need_receipt", ex_why_duplicate: "ex_why_duplicate", ex_why_merchant: "ex_why_merchant", ex_why_policy: "ex_why_policy", ex_why_empty: "ex_why_empty", pay_why_amount: "pay_why_amount", wf_why_day: "wf_why_day" };
const XP_CATS = EXPENSES.kind_categories.receipt as readonly ExpCategory[];

export class MyExpenses {
  private f: Record<string, string> = {}; private open = ""; private file: { name: string; id: string } | null = null; private note: { ok: boolean; word: string } | null = null; private waiting = new Set<string>();
  constructor(private readonly c: XpLook, readonly X: LiveExpenses, private readonly me: string) {}
  private t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  private btn(act: string, word: string, cls = "secondary"): string { return `<button type="button" class="${cls}" data-act="${rwEsc(this.c.prefix + act)}"><span>${rwEsc(this.t(word))}</span></button>`; }
  private box(key: string, word: string, hint: string, more = ""): string { return `<label class="field" for="xp-${key}"><span>${rwEsc(this.t(word))}</span><input id="xp-${key}" autocomplete="off" data-in="${rwEsc(this.c.prefix + key)}" value="${rwEsc(this.f[key] ?? "")}" placeholder="${rwEsc(hint)}"${more}></label>`; }
  private mine(): Claim[] { return this.X.claims.filter((x) => x.person === this.me).reverse(); }

  html(): string {
    const list = this.mine(), n = this.note, told = n ? noticeHtml(this.t, n.ok ? { level: "success", text: this.t(n.word) } : { level: "error", text: this.t(n.word), how: this.t("fd_type_again") }) : "";
    const rows = list.map((x) => { const edit = x.state === "draft" || x.state === "returned", on = this.open === x.id;
      return `<li class="xp-claim"><div class="ow-line"><strong dir="auto">${rwEsc(x.title)}</strong><span class="xp-sum">${rwEsc(this.c.money(this.X.total(x)))}</span></div><p class="rw-line">${this.waiting.has(x.id) ? this.c.chip("queued") : XP_CHIP[x.state] ? this.c.chip(XP_CHIP[x.state]!) : ""}<span class="note">${rwEsc(this.t(`ex_st_${x.state}`))}</span></p>${x.state === "returned" && x.returned ? `<p>${rwEsc(this.t("xp_returned", { why: x.returned }))}</p>` : ""}
        ${x.lines.length ? `<ul class="xp-lines" role="list" data-order="fixed" data-why="time_size">${x.lines.map((l) => `<li><span><span dir="auto">${rwEsc(l.merchant || this.t(`ex_cat_${l.category}`))}</span><span class="note">${rwEsc(this.t(`ex_cat_${l.category}`))} · ${rwEsc(rwDay(this.c.lang(), l.day))}</span></span><strong>${rwEsc(this.c.money(l.amount))}</strong>${edit ? this.btn(`drop:${x.id}~${l.id}`, "remove", "link") : ""}</li>`).join("")}</ul>` : ""}
        ${edit ? (on ? told + this.form() : "") + `<div class="actions">${on ? "" : this.btn(`open:${x.id}`, "xp_add")}${x.lines.length && !on ? this.btn(`send:${x.id}`, "xp_send", "primary") : ""}</div>` : ""}</li>`; }).join("");
    return `<div class="rw xp"><div class="rw-cards"><section class="card rw-card"><h2>${rwEsc(this.t("xp_new"))}</h2>${list.some((x) => x.id === this.open) ? "" : told}<p class="note">${rwEsc(this.t("xp_rule"))}</p>${this.box("title", "xp_f_title", this.t("xp_eg_title"), ' maxlength="80" data-draft="xp-title"')}<div class="actions">${this.btn("new", "xp_begin", "primary")}</div></section>
      <section class="card rw-card"><h2>${rwEsc(this.t("xp_mine"))}</h2>${rows ? `<ul class="rw-list ow-list" role="list" data-order="fixed" data-why="time_size">${rows}</ul>` : `<p>${rwEsc(this.t("xp_none"))}</p>`}</section></div></div>`;
  }
  private form(): string {
    const kind = this.f["kind"] ?? "taxi", eg = (1250 / 100).toFixed(this.c.decimals() ? 2 : 0);
    return `<div class="xp-form"><label class="field" for="xp-kind"><span>${rwEsc(this.t("xp_f_kind"))}</span><select id="xp-kind" data-in="${rwEsc(this.c.prefix)}kind">${XP_CATS.map((k) => `<option value="${k}"${k === kind ? " selected" : ""}>${rwEsc(this.t(`ex_cat_${k}`))}</option>`).join("")}</select></label>
      ${this.box("shop", "xp_f_shop", this.t("xp_eg_shop"), ' maxlength="80"')}<div class="rw-two">${this.box("amount", "pt_col_amount", eg, ' inputmode="decimal" dir="ltr"')}<label class="field" for="xp-day"><span>${rwEsc(this.t("pt_col_day"))}</span><input id="xp-day" type="text" data-date="day" placeholder="${rwEsc(this.c.today())}" data-in="${rwEsc(this.c.prefix)}day" max="${rwEsc(this.c.today())}" value="${rwEsc(this.f["day"] ?? this.c.today())}"></label></div>
      ${this.file ? uploadHtml(this.file.name, this.c.online() ? 100 : 0, this.c.online() ? "sent" : "queued", this.t) : ""}<div class="actions"><label class="secondary bd-upload" for="xpFile">${this.c.icon("ui-plus")}<span>${rwEsc(this.t("xp_receipt"))}</span></label><input class="bd-file" id="xpFile" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" data-file="${rwEsc(this.c.prefix)}file">${this.btn("add", "xp_save_line", "primary")}${this.btn("shut", "cancel")}</div></div>`;
  }
  /** A receipt the person already has, put on their open claim (or a new one). False when that receipt is on a claim already. */
  fromReceipt(shop: string, day: string, amount: number, number: string): boolean {
    const X = this.X, open = this.mine().find((c) => c.state === "draft" || c.state === "returned"), id = open?.id ?? X.newClaim(this.me, shop, this.me).id; if (!id) return false;
    const r = X.addLine(id, { kind: "receipt", day, category: "other", merchant: shop, amount, receiptNo: number }, this.me); if (!r.ok && !open) X.claims = X.claims.filter((c) => c.id !== id); return r.ok;
  }
  private bad(word: string): void { this.note = { ok: false, word }; }
  act(a: string): boolean {
    if (!a.startsWith(this.c.prefix)) return false; const [k = "", v = ""] = a.slice(this.c.prefix.length).split(/:(.*)/s), X = this.X; this.note = null;
    if (k === "new") { const r = X.newClaim(this.me, this.f["title"] ?? "", this.me); if (!r.ok) this.bad("xp_need_title"); else { this.open = r.id!; delete this.f["title"]; } }
    if (k === "open") { this.open = v; this.file = null; } if (k === "shut") this.open = "";
    if (k === "drop") { const [id = "", line = ""] = v.split("~"); X.removeLine(id, line, this.me); }
    if (k === "add") {
      const amount = ckParseAmount(this.f["amount"] ?? "", this.c.decimals()), r = X.addLine(this.open, { kind: "receipt", day: this.f["day"] ?? this.c.today(), category: (this.f["kind"] ?? "taxi") as ExpCategory, merchant: this.f["shop"] ?? "", ...(amount !== null ? { amount } : {}), ...(this.file ? { file: this.file.id } : {}) }, this.me);
      if (r.ok) { this.f = {}; this.file = null; this.open = ""; if (r.held) this.note = { ok: true, word: "ex_ok_held" }; } else this.bad(XP_WHY[r.why ?? ""] ?? "wf_why_state");
    }
    if (k === "send") { const r = X.submit(v, this.me); if (!r.ok) this.bad(XP_WHY[r.why ?? ""] ?? "wf_why_state"); else { this.note = { ok: true, word: this.c.online() ? "xp_sent" : "xp_waits" }; if (!this.c.online()) this.waiting.add(v); this.leave(v); } }
    return true;
  }
  /** Offline a claim waits on the device and goes when the network is back. */
  private leave(id: string): void { if (this.waiting.has(id)) this.c.later(() => { if (this.c.online()) { this.waiting.delete(id); this.c.draw(); } else this.leave(id); }); }
  input(name: string, value: string): boolean { if (!name.startsWith(this.c.prefix)) return false; this.f[name.slice(this.c.prefix.length)] = value; return true; }
  /** The receipt: a picture or a PDF by its bytes, known by its fingerprint so the same one is never claimed twice. */
  take(file: File): void {
    void file.arrayBuffer().then(async (buf) => {
      const b = new Uint8Array(buf), pdf = b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46, pic = sniffPicture(b);
      if (!pdf && "refused" in pic) this.bad("xp_bad_file"); else { this.note = null; this.file = { name: file.name, id: [...new Uint8Array(await crypto.subtle.digest("SHA-256", b as BufferSource))].map((x) => x.toString(16).padStart(2, "0")).join("") }; }
      this.c.draw();
    });
  }
}
/** A sample employer with one claim paid and one begun; in use the cloud sends the person's own. unit is one of the currency in its smallest part. */
export function xpSample(today: string, unit: number, currency: string, t: (k: string) => string): LiveExpenses {
  const P = new ExpList(); P.list = [{ id: "me", name: "me", manager: "lead", cc: "CC-1", payroll: true }, { id: "lead", name: "lead", manager: null, cc: "CC-1", payroll: true }];
  const X = new LiveExpenses(P, () => today), back = (n: number): string => rwAddDays(today, -n), $ = (n: number): number => Math.round(n * unit); X.users = [{ id: "me", role: "staff" }, { id: "lead", role: "manager" }, { id: "fin", role: "finance" }];
  X.setPolicy({ from: back(90), currency, receiptOver: $(25), limits: { meals: $(60), lodging: $(250), taxi: $(80) }, mileage: {}, perDiem: {}, travelDayBp: 7500, mealBp: { breakfast: 2000, lunch: 3000, dinner: 4000 }, financeOver: $(1000), lateDays: 60 }, "fin");
  const one = X.newClaim("me", t("xp_eg_title"), "me").id!; X.addLine(one, { kind: "receipt", day: back(12), category: "taxi", merchant: t("xp_eg_taxi"), amount: $(12) }, "me"); X.addLine(one, { kind: "receipt", day: back(12), category: "lodging", merchant: t("xp_eg_shop"), amount: $(90), receiptNo: "H-2207" }, "me"); X.submit(one, "me"); X.approve(one, "lead");
  const two = X.newClaim("me", t("xp_eg_title2"), "me").id!; X.addLine(two, { kind: "receipt", day: back(2), category: "meals", merchant: t("xp_eg_shop2"), amount: $(18) }, "me"); return X;
}
