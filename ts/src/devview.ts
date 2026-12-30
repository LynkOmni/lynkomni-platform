/** LynkDev on screen (build section 11; blueprint 50, 73.9 and 92): the developer's apps with their team and permissions, keys, requests
 *  with why each failed and how to fix it, Try a request with its code in four languages, notices to the developer's server, use and the
 *  monthly limit, and the business's own page of connected apps, where each permission is allowed or taken back. Drawn only here, on
 *  ts/src/devlive.ts, which works on practice businesses, on its own and offline. An API is named by its product with its permission's own
 *  code; a key and a secret are shown once. Words live in web/office (prefix dp_, with the shared of_, gl_ and fw_ words). The host binds
 *  data-act and data-in (of:dp:...). */
import { copyFieldHtml } from "./copyfield.js";
import { DocsView, docsKeep } from "./docsview.js";
import type { DocsHost } from "./docsview.js";
import { DEVELOPERS } from "./developers.generated.js";
import { DEV_EVENTS, devApi, devMay, devWrites } from "./devrules.js";
import { LiveDev, devRandom } from "./devlive.js";
import { DevMore } from "./devmore.js";
import { docTerminal } from "./docslive.js";
import { EL_FACTS, elCheck, elHosts, elLater, elLink, elPractise, EL_SAMPLES, elProblem } from "./elsewhere.js";
import { ELSEWHERE } from "./elsewhere.generated.js";
import { SIGNIN_BUTTON } from "./signinbutton.generated.js";
import type { ElSample, ElSetup, ElWant } from "./elsewhere.js";
import { DataGrid } from "./datagrid.js";
import { DOOR, LiveDoor, doorTools } from "./devdoor.js";
import type { DevAgent, DoorLevel, DoorSaid } from "./devdoor.js";
import { LiveFiles } from "./devfile.js";
import { LiveRules, duMayDo } from "./devauto.js";
import type { DevRule, DevRun } from "./devauto.js";
import type { DfNotice, DfPlan, DfStep } from "./devfile.js";
import { devSample } from "./devfields.js";
import { devKind, devKindRule, devTyped, devTypedBack, devWithCurrency } from "./devplaces.js";
import type { DevAnswer, DevApp, DevDone, DevEnv, DevHook, DevRole, DevSend, DevSpot } from "./devlive.js";
import { dkCode, DkDesk, dkScopes } from "./devdesk.js";
import { noticeHtml } from "./errorbox.js";
import { MK, MakerKit, mkKindOf, mkPassed } from "./makerkit.js";
import type { MkCheck, MkProfile, MkUnit } from "./makerkit.js";
import { HbView } from "./hubview.js";
import { hintFor } from "./hints.js";
import { SHEET_PROGRAMS, SHEET_SCOPES, sheetCode } from "./sheetlink.js";

const DP_HUB = DEVELOPERS.hub;
type Td = (k: string, v?: Record<string, string | number>) => string;
export interface DpCtx { t: Td; icon: (id: string) => string; today: string; money: (cents: number, currency: string) => string; currency: () => string; redraw?: () => void; lang?: () => string }
export const DEV_PAGES = ["dev_apps", "dev_keys", "dev_requests", "dev_try", "dev_places", "dev_record", "dev_agents", "dev_rules", "dev_devices", "dev_file", "dev_signin", "dev_notices", "dev_usage", "dev_docs", "hub_show", "hub_find", "hub_mine", "dev_connected"] as const;
const dpEsc = (s: unknown): string => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const DP_ME = "ana.codes", DP_SHOPS: readonly { id: string; name: string }[] = [{ id: "corner-shop", name: "Corner Shop" }, { id: "blue-hill-cafe", name: "Blue Hill Café" }];   // sample names, never translated
/** What a new record of each kind says when it is made here: made-up, and never a person. */
const DP_MADE: Record<string, Record<string, unknown>> = { "pos.sales": { total_minor: 2500 }, "pos.catalog": { name: "Sample rice 1 kg", price_minor: 1800 }, "stock.stock": { product: "sample-1", quantity_thousandths: 5000 }, "invoicing.invoices": { total_minor: 2500 }, "invoicing.credit_notes": { total_minor: 500 }, "payments.payments": { total_minor: 2500, state: "confirmed" }, "crm.contacts": { name: "Sample customer" } };
/** The words of the kinds and ways a maker may describe, as the Hardware page says them. */
const DP_KIND: Record<string, string> = { receipt_printer: "mk_hw_receipt_printer", label_printer: "mk_hw_label_printer", barcode_scanner: "mk_hw_scanner", bump_bar: "mk_hw_bump_bar", scale: "mk_hw_scale", fingerprint_reader: "mk_hw_fingerprint_reader", pager_base: "mk_hw_pager", camera: "mk_hw_camera", speaker: "mk_hw_speaker", feedback_buttons: "mk_hw_feedback_buttons", number_board: "mk_hw_number_board" };
const DP_WAY: Record<string, string> = { usb: "mk_way_usb", bluetooth: "mk_way_bluetooth", network: "mk_way_network", serial: "mk_way_serial" };
const DP_CHECK: Record<MkCheck, string> = { form: "mk_c_form", standard: "mk_c_standard", samples: "mk_c_samples", safe: "mk_c_safe", free: "mk_c_free" };
const DP_MKSTATE: Record<string, string> = { draft: "of_state_draft", sent: "hb_st_sent", returned: "hb_st_returned", listed: "hb_st_listed", paused: "hb_st_paused" };
const DP_NO_LEAD = new Set(["dev_agents", "dev_apps", "hub_find"]);   // these pages explain themselves
const DP_FETCH = ["fe", "tch"].join("");   // the sample code shown to a developer; the page itself never loads anything
const DP_CODE = ["C#", "curl", "Go", "Java", "JavaScript", "lynkdev", "PHP", "Python", "Ruby"] as const;
interface DpAsk { scope: string; shop: string; write: boolean; rec: string; path: string; method: string; body: Record<string, unknown> | null }
const dpShell = (w: string): string => (/^[\w./:=-]+$/.test(w) ? w : `'${w.replace(/'/g, "'\\''")}'`);   // one word on a command line, whatever it holds

/** LynkDoc inside the Business app: the same pages, with this app's buttons. */
const DOCS_AT = "of:dp:dx:";
const DP_NEW = { key: "dp_new_key", secret: "dp_new_secret", pass: "dp_new_pass" } as const;
export class DpView {
  readonly docs = new DocsView(); private doc = "";
  private get dh(): DocsHost { return { t: (k, v) => this.c.t(k, v), lang: typeof document !== "undefined" ? document.documentElement.lang || "en" : "en", act: DOCS_AT, title: true, tryIt: (api) => { const s = this.app?.scopes.find((x) => x.startsWith(`${api}:`)); return s ? `<button type="button" class="dx-btn" data-act="${DOCS_AT}try:${dpEsc(s)}">${dpEsc(this.t("of_page_dev_try"))}</button>` : ""; }, go: (id, label) => `<button type="button" data-act="${DOCS_AT}go:${dpEsc(id)}">${dpEsc(label)}</button>` }; }
  note: { ok: boolean; text: string } | null = null; f: Record<string, string> = {}; ticks = new Set<string>(); open = "";
  shown: { what: "key" | "secret" | "pass"; value: string } | null = null; answer: DevAnswer | null = null; prove: string | null = null; sure = ""; looking = false; sampleOn = false;
  private g = new DataGrid("tryf", [], 0); private tryFor = ""; private E: LiveDev | null = null; private skip = 0; private last = ""; private records = 0;
  constructor(readonly c: DpCtx) {}
  readonly shops = DP_SHOPS;
  /** Keys, requests and server addresses in full. */
  private M: DevMore | null = null;
  get more(): DevMore { return (this.M ??= new DevMore(this.X)); }
  readonly docsIn = (w: readonly string[]): { ok: boolean; text: string; json: unknown } => docTerminal((k, v) => this.c.t(k, v), w);
  readonly me = DP_ME; esc = dpEsc; private D: DkDesk | null = null;
  show(what: "secret" | "pass", value: string): void { this.shown = { what, value }; }
  get desk(): DkDesk { return (this.D ??= new DkDesk(this)); }
  place(a: DevApp, id: string): string { return this.X.spot(a, id)?.doc.name ?? DP_SHOPS.find((s) => s.id === id)?.name ?? (id || "–"); }
  /** LynkHub's pages, on the same practice engine. */
  readonly hb = new HbView(this); jump = "";
  /** The developer's own apps; the samples of others are only on LynkHub. */
  private get mine(): DevApp[] { return this.X.apps.filter((a) => this.X.role(a, DP_ME) !== null); }
  t = (k: string, v?: Record<string, string | number>): string => this.c.t(k, v);
  /** A made-up record of a kind, in the business's own money. */
  /** A body the permission takes: the register's ready sample, or a few made-up fields where no list is published yet. */
  private bodyFor(scope: string): Record<string, unknown> { return devSample(scope) ?? this.madeUp(devKind(scope) ?? ""); }
  private madeUp(kind: string): Record<string, unknown> { return devWithCurrency(DP_MADE[kind] ?? { note: "Sample" }, this.c.currency()); }
  get X(): LiveDev { return (this.E ??= new LiveDev(() => Math.floor(Date.parse(`${this.c.today}T09:00:00Z`) / 1000) + this.skip)); }
  get app(): DevApp | undefined { const l = this.mine; return l.find((a) => a.id === this.open) ?? l[0]; }
  reset(): void { this.note = null; this.shown = null; this.prove = null; this.sure = ""; this.looking = false; }
  btn(act: string, word: string, cls = "secondary"): string { return `<button type="button" class="${cls}" data-act="of:dp:${dpEsc(act)}">${dpEsc(this.t(word))}</button>`; }
  when(at: number | null): string { return at === null ? this.t("dp_never") : new Date(at * 1000).toISOString().slice(0, 16).replace("T", " "); }
  num(n: number): string { const lang = typeof document !== "undefined" ? document.documentElement.lang || "en" : "en"; try { return new Intl.NumberFormat(lang).format(n); } catch { return String(n); } }
  day(at: number): string { return new Date(at * 1000).toISOString().slice(0, 10); }
  private said(r: DevDone<object>, ok: string, v?: Record<string, string | number>): boolean { this.note = r.ok ? { ok: true, text: this.t(ok, v) } : { ok: false, text: this.t(`dp_why_${r.why}`) }; return r.ok; }
  /** A permission as people read it: the product, the permission's own code, and whether it only reads. */
  scope(s: string): string { const [a = "", n = ""] = s.split(":"); return `<span class="dp-scope"><b>${dpEsc(devApi(a)?.name ?? a)}</b> <code data-names="off" dir="ltr">${dpEsc(n)}</code> <span class="of-why">${dpEsc(this.t(devWrites(s) ? "dp_changes" : "dp_reads"))}</span></span>`; }
  table(head: string[], rows: string[][]): string {
    const h = head.map((x) => this.t(x));
    return `<div class="dg-wrap acl-wrap acl-wide"><table class="of-table of-stack"><thead><tr>${h.map((x) => `<th>${dpEsc(x)}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td data-label="${dpEsc(h[i] ?? "")}">${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  box(title: string, body: string, rule = ""): string { return `<section class="of-form"><h2>${dpEsc(this.t(title))}</h2>${rule ? `<p class="note">${dpEsc(this.t(rule))}</p>` : ""}${body}</section>`; }
  field(id: string, key: string, label: string, hint: string, mode = ""): string { return `<label class="of-field" for="${id}"><span>${dpEsc(this.t(label))}</span><input id="${id}" data-in="of:dp:f:${key}" autocomplete="off"${mode} value="${dpEsc(this.f[key] ?? "")}" placeholder="${dpEsc(hint)}"></label>`; }
  pick(id: string, key: string, label: string, opts: readonly (readonly [string, string])[], fixed = false): string {
    const v = opts.some(([a]) => a === this.f[key]) ? this.f[key] : opts[0]?.[0] ?? ""; this.f[key] = v ?? "";
    return `<label class="of-field" for="${id}"><span>${dpEsc(this.t(label))}</span><select id="${id}" data-in="of:dp:f:${key}"${fixed ? ' data-order="fixed" data-why="steps"' : ""}>${opts.map(([a, b]) => `<option value="${dpEsc(a)}"${a === v ? " selected" : ""}>${dpEsc(b)}</option>`).join("")}</select></label>`;
  }
  top(page: string, choose = true): string {
    const n = this.note ? (this.note.ok ? noticeHtml(this.t, { level: "success", text: this.note.text }) : noticeHtml(this.t, { level: "error", text: this.note.text, how: this.t("dp_fix") })) : "";
    const a = this.app; if (a) this.f["app"] = a.id;
    const apps = choose && a ? `<div class="acl-form">${this.pick("dpApp", "app", "dp_app", this.mine.map((x) => [x.id, x.name] as const))}</div>` : "";
    return `<h1>${dpEsc(this.t(`of_page_${page}`))}</h1><p class="of-sample">${this.c.icon("ui-info")}<span>${dpEsc(this.t("dp_practice"))}</span></p>${apps}${DP_NO_LEAD.has(page) ? "" : `<p class="note">${dpEsc(this.t(`dp_rule_${page}`))}</p>`}${n}${this.once()}`;
  }
  /** A new key or secret, shown this one time. */
  private once(): string {
    if (!this.shown) return "";
    return `<section class="of-form dp-once" role="status"><h2>${dpEsc(this.t(DP_NEW[this.shown.what]))}</h2><p>${dpEsc(this.t("dp_once"))}</p>${copyFieldHtml(this.t, { name: this.t(DP_NEW[this.shown.what]), value: this.shown.value })}<div class="acl-acts">${this.btn("hide", "dp_kept")}</div></section>`;
  }
  why(code: string): string { return this.t(`dp_x_${code}`); }

  // ---- the developer's pages
  private appsPage(): string {
    const list = this.mine.map((a) => { const h = this.X.health(a.id), own = devMay(this.X.role(a, DP_ME) ?? "", "team"); return [`<strong>${dpEsc(a.name)}</strong>`, dpEsc(this.t(a.on ? "ag_state_on" : "ag_state_stopped")), dpEsc(this.t("dp_day", { n: h.calls, bad: h.bad })), `<div class="acl-acts">${a.id === this.app?.id ? "" : this.btn(`open:${a.id}`, "dp_open")}${own ? this.btn(`appedit:${a.id}`, "bu_change") + this.btn(`switch:${a.id}`, a.on ? "ag_stop" : "dp_start") : ""}</div>`]; });
    const a = this.app, own = a && devMay(this.X.role(a, DP_ME) ?? "", "team");
    const about = a ? this.box("dp_permissions", `<ul class="rows dp-list" data-order="alpha">${a.scopes.map((s) => `<li data-label="${dpEsc(s)}">${this.scope(s)}</li>`).join("")}</ul>${this.scopeForm("more", "dp_ask_more")}`, "dp_permissions_rule")
      + this.box("dp_team", this.table(["gl_col_person", "of_col_role", "of_col_action"], a.team.map((m) => [`<span data-names="off">@${dpEsc(m.person)}</span>`, dpEsc(this.t(`dp_role_${m.role}`)), own && m.role !== "owner" ? this.btn(`leave:${m.person}`, "of_grid_remove_short") : ""]))
        + (own ? `<div class="acl-form">${this.field("dpWho", "who", "dp_username", hintFor("username", this.t).replace("@", ""))}${this.pick("dpRole", "role", "of_col_role", [["developer", this.t("dp_role_developer")], ["viewer", this.t("dp_role_viewer")]])}</div><div class="acl-acts">${this.btn("join", "ex_add_line")}</div>` : "")) : "";
    return `${this.top("dev_apps", false)}${this.proveBox}${a ? this.desk.itself(a) + this.desk.health(a) : ""}${this.desk.more.offered()}${this.desk.more.needs(a?.id ?? "", (x, y) => this.desk.need(x, y))}${list.length ? this.box("dp_apps", this.table(["crl_f_name", "of_col_state", "dp_col_day", "of_col_action"], list)) : `<div class="of-empty"><p>${dpEsc(this.t("dp_none"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>`}
      ${this.box("dp_make", `<div class="acl-form">${this.field("dpName", "name", "crl_f_name", this.t("of_grid_eg", { x: "Till Reports" }))}</div>${this.scopeForm("make", "dp_make", !list.length ? "secondary" : "primary")}`, "dp_make_rule")}${a ? this.desk.before(a) + this.desk.more.alarms(a) : ""}${about}${a ? this.desk.changes(a) + this.desk.more.versions(a) : ""}`;
  }
  /** Permissions are chosen product by product, each by its own name; there is no choice for everything. */
  private scopeForm(act: string, word: string, cls = "secondary"): string {
    const apis = DEVELOPERS.apis.map((a) => [a.id, a.name] as const), key = `${act}_api`, id = `dpApi_${act}`; const pick = this.pick(id, key, "dp_product", apis), api = devApi(this.f[key] ?? "");
    const chosen = [...this.ticks].filter((x) => x.startsWith(`${act}|`)).map((x) => x.slice(act.length + 1));
    return `<div class="acl-form">${pick}</div><fieldset class="dp-ticks"><legend>${dpEsc(this.t("dp_choose"))}</legend>${(api?.scopes ?? []).map((s) => { const v = `${act}|${api!.id}:${s}`; return `<label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:${dpEsc(v)}"${this.ticks.has(v) ? " checked" : ""}>${this.scope(`${api!.id}:${s}`)}</label>`; }).join("")}</fieldset>
      <p class="note">${dpEsc(this.t("dp_chosen", { n: chosen.length }))}</p><div class="acl-acts">${this.btn(act, word, cls)}</div>`;
  }
  /** The question before something live or secret: prove it is you. */
  private get proveBox(): string { return this.prove ? `<section class="of-form" role="group"><h2>${dpEsc(this.t("dp_prove"))}</h2><p>${dpEsc(this.t("dp_prove_how"))}</p><div class="acl-acts">${this.btn("proved", "dp_proved", "primary")}${this.btn("unprove", "dp_cancel")}</div></section>` : ""; }
  private keysPage(a: DevApp): string {
    return `${this.top("dev_keys")}${this.proveBox}${this.desk.keys(a)}`;
  }
  private requestsPage(a: DevApp): string { return `${this.top("dev_requests")}${this.desk.requests(a)}`; }
  /** What this page sends: read all or one, make one, or change one when a record's number is written. */
  private request(a: DevApp): DpAsk {
    const scope = a.scopes.includes(this.f["try_scope"] ?? "") ? this.f["try_scope"]! : a.scopes[0]!, [api = "", n = ""] = scope.split(":"), write = devWrites(scope), rec = (this.f["try_record"] ?? "").trim(), shop = this.f["try_shop"] || DP_SHOPS[0]!.id;
    const path = `${api}/${n.slice(0, n.lastIndexOf("."))}${rec ? `/${encodeURIComponent(rec)}` : ""}`;
    return { scope, shop, write, rec, path, method: !write ? "GET" : rec ? "PATCH" : "POST", body: write ? this.typed(scope) : null };
  }
  /** The fields of the request, typed in the shared table; a new permission starts with a made-up record. */
  private fields(scope: string): DataGrid {
    if (this.tryFor !== scope) { this.tryFor = scope; this.g = new DataGrid("tryf", [{ key: "name", label: "of_col_field", kind: "text", eg: "price_minor" }, { key: "value", label: "of_col_value", kind: "text", eg: "1800" }], 0); this.g.rows = Object.entries(this.bodyFor(scope)).map(([name, v]) => ({ name, value: devTypedBack(v) })); }
    return this.g;
  }
  private typed(scope: string): Record<string, unknown> { return Object.fromEntries(this.fields(scope).filled().filter((r) => r["name"]!.trim()).map((r) => [r["name"]!.trim(), devTyped(r["value"]!.trim())])); }
  private code(a: DevApp): string {
    const r = this.request(a), url = `${["https:", "", DEVELOPERS_HOST].join("/")}/v1/${r.path}${this.X.spot(a, r.shop) ? "" : `?business=${r.shop}`}`, k = `${DEVELOPERS.environments.test.prefix}…`, m = r.method, lang = this.f["lang"] ?? "curl", rep = "a-new-random-value", once = m === "POST", json = JSON.stringify(r.body);
    if (lang === "JavaScript") return `const answer = await ${DP_FETCH}(${JSON.stringify(url)}, {\n  method: "${m}",\n  headers: { Authorization: "Bearer ${k}"${once ? `, "Idempotency-Key": "${rep}"` : ""} }${r.write ? `,\n  body: JSON.stringify(${json})` : ""}\n});\nconsole.log(answer.status, await answer.json());`;
    if (lang === "Python") return `import requests\n\nanswer = requests.request(\n    "${m}", ${JSON.stringify(url)},\n    headers={"Authorization": "Bearer ${k}"${once ? `, "Idempotency-Key": "${rep}"` : ""}},${r.write ? `\n    json={${Object.entries(r.body!).map(([n, v]) => `${JSON.stringify(n)}: ${v === true ? "True" : v === false ? "False" : v === null ? "None" : JSON.stringify(v)}`).join(", ")}},` : ""}\n)\nprint(answer.status_code, answer.json())`;
    if (lang === "PHP") return `$c = curl_init('${url}');\ncurl_setopt_array($c, [\n  CURLOPT_CUSTOMREQUEST => "${m}",\n  CURLOPT_RETURNTRANSFER => true,\n  CURLOPT_HTTPHEADER => ["Authorization: Bearer ${k}"${once ? `, "Idempotency-Key: ${rep}"` : ""}],${r.write ? `\n  CURLOPT_POSTFIELDS => '${json.replace(/[\\']/g, "\\$&")}',` : ""}\n]);\necho curl_exec($c);`;
    const std = dkCode(lang, m, url, k, once ? rep : "", r.write ? json : null); if (std) return std;
    if (lang === "lynkdev") return `lynkdev ${m.toLowerCase()} ${dpShell(decodeURIComponent(r.path))}${Object.entries(r.body ?? {}).map(([n, v]) => ` ${dpShell(`${n}=${typeof v === "string" && devTyped(v) !== v ? "=" : ""}${typeof v === "string" ? v : devTypedBack(v)}`)}`).join("")}`;
    return `curl -X ${m} "${url}" \\\n  -H "Authorization: Bearer ${k}"${once ? ` \\\n  -H "Idempotency-Key: ${rep}"` : ""}${r.write ? ` \\\n  -d '${json.replace(/'/g, "'\\''")}'` : ""}`;
  }
  private tryPage(a: DevApp): string {
    this.f["lang"] ||= "curl"; const q = this.request(a), grid = this.fields(q.scope), whys = grid.rows.map((r) => (r["value"]!.trim() && !r["name"]!.trim() ? "of_issue_required_empty" : null));
    const form = `<div class="acl-form">${this.pick("dpTry", "try_scope", "dp_permission", a.scopes.map((s) => [s, `${devApi(s.split(":")[0]!)?.name ?? ""} · ${s.split(":")[1]}`] as const))}${this.pick("dpShop", "try_shop", "of_entity_business", [...DP_SHOPS.map((s) => [s.id, s.name] as [string, string]), ...a.places.map((p) => [p.id, p.doc.name] as [string, string])])}${this.field("dpTryRecord", "try_record", "of_col_record", this.t("of_grid_eg", { x: "sample-1" }), ' dir="ltr"')}</div><p class="note">${dpEsc(this.t(q.write ? "dp_try_write" : "dp_try_read"))}</p>
      ${q.write ? `${grid.html(this.t, dpEsc, "of:dp:grid", whys)}<p class="note">${dpEsc(this.t("dp_try_values"))}</p>` : ""}<div class="acl-acts">${this.btn("run", "of_send_open", "primary")}${this.last && q.write ? this.btn("again", "dp_again") : ""}</div>`;
    const r = this.answer, out = r ? this.box("dp_response", `<p><strong>${dpEsc(r.status)}</strong> ${dpEsc(r.status < 400 ? this.t(r.again ? "dp_same" : "dp_fine") : this.why(((r.body as { error: { code: string } }).error).code))}</p><pre class="dp-code" dir="ltr" data-names="off" tabindex="0">${dpEsc(JSON.stringify(r.body, null, 2))}</pre>`) : "";
    return `${this.top("dev_try")}${this.box("of_page_dev_try", form)}${out}${this.box("dp_in_code", `<div class="acl-form">${this.pick("dpLang", "lang", "dp_code_language", DP_CODE.map((x) => [x, x] as const))}</div>${copyFieldHtml(this.t, { name: this.t("dp_in_code"), value: this.code(a), long: true, cls: "dp-code", id: "dpCodeOut" })}`, "dp_in_code_rule")}${this.desk.shell(a)}`;
  }
  /** The code follows the typing without drawing the page again. */
  private follow(): void { const el = typeof document !== "undefined" ? document.getElementById("dpCodeOut") : null, a = this.app; if (el && a) el.textContent = this.code(a); }
  private kindName(kind: string): string { const i = kind.indexOf("."); return `${devApi(kind.slice(0, i))?.name ?? ""} · ${kind.slice(i + 1)}`; }
  private kinds(a: DevApp): string[] { return [...new Set(a.scopes.map(devKind).filter((k): k is string => k !== null && !!devKindRule(k).new))].sort(); }
  private spotOf(a: DevApp): DevSpot | undefined { const p = this.X.spot(a, this.f["place"] ?? "") ?? a.places[0]; if (p) this.f["place"] = p.id; return p; }
  private pickPlace(a: DevApp): string { return this.pick("dpPlace", "place", "dp_place", a.places.map((p) => [p.id, p.doc.name] as const)); }
  private who(a: DevApp, by: string): string { const k = a.keys.find((x) => x.id === by); return by === "sample" ? this.t("dp_by_sample") : by === "person" ? this.t("sd_you") : this.t("dp_by_key", { hint: k?.hint ?? "" }); }
  private placesPage(a: DevApp): string {
    const X = this.X, p = this.spotOf(a), kinds = this.kinds(a);
    const rows = a.places.map((x) => [`<strong data-names="off">${dpEsc(x.doc.name)}</strong>`, dpEsc(this.num(x.doc.records.length)), dpEsc(this.when(X.now() + x.doc.ahead)), x.id === p?.id ? "" : this.btn(`place:${x.id}`, "dp_open")]);
    const sure = p && this.sure === p.id ? `<section class="of-form" role="group"><p>${dpEsc(this.t("dp_delete_sure", { name: p.doc.name }))}</p><div class="acl-acts">${this.btn(`delete:${p.id}`, "gl_delete_record", "primary")}${this.btn("keep", "dp_cancel")}</div></section>` : "";
    const one = p ? `${sure}<section class="of-form"><h2 data-names="off">${dpEsc(p.doc.name)}</h2><div class="acl-acts">${this.btn("placekey", "dp_place_key", "primary")}${this.btn("again:shop", "dp_fill_shop")}${this.btn("again:empty", "dp_empty_it")}${this.btn("sure", "gl_delete_record")}</div>${p.doc.records.length ? this.table(["of_col_record", "dp_kind", "gl_col_when", "of_col_action"], p.doc.records.slice(-8).reverse().map((r) => [`<code dir="ltr" data-names="off">${dpEsc(r.id)}</code>`, `<span data-names="off">${dpEsc(this.kindName(r.kind))}</span>`, dpEsc(this.when(r.at)), this.btn(`look:${r.id}`, "dp_open")])) : `<p class="note">${dpEsc(this.t("dp_empty_place"))}</p>`}
</section>
      ${kinds.length ? this.box("dp_in_place", `<div class="acl-form">${this.pick("dpKind", "kind", "dp_kind", kinds.map((k) => [k, this.kindName(k)] as const))}</div><div class="acl-acts">${this.btn("inplace", "dp_do_it", "primary")}</div>`) : ""}
      ${this.box("dp_forward", `<div class="acl-acts">${[1, 7, 30].map((n) => this.btn(`ahead:${n}`, `dp_day_${n}`)).join("")}</div>`, "dp_forward_rule")}` : "", seen = p && this.looking ? this.detail(a, p, this.f["record"] ?? "") : "";
    const from = [["shop", this.t("dp_start_shop")], ["empty", this.t("dp_start_empty")], ...a.places.map((x) => [x.id, this.t("dp_copy_of", { name: x.doc.name })])] as [string, string][];
    return `${this.top("dev_places")}${rows.length ? this.box("of_page_dev_places", this.table(["crl_f_name", "gr_col_records", "dp_its_time", "of_col_action"], rows)) : `<p class="note">${dpEsc(this.t("dp_no_places"))}</p>`}${seen}${one}
      ${this.box("dp_make_place", `<div class="acl-form">${this.field("dpPlaceName", "pname", "crl_f_name", this.t("of_grid_eg", { x: "Corner Shop" }))}${this.pick("dpFrom", "from", "dp_start_with", from)}</div><div class="acl-acts">${this.btn("newplace", "dp_make_place", rows.length ? "secondary" : "primary")}</div>`)}`;
  }
  /** Everything about one record, on its own page and beside the list it was opened from. */
  private recordPage(a: DevApp): string {
    const p = this.spotOf(a); if (!p) return `${this.top("dev_record")}<div class="of-empty"><p>${dpEsc(this.t("dp_no_places"))}</p><div class="acl-acts">${this.btn("sampleplace", "dp_make_place", "primary")}</div></div>`;
    const id = (this.f["record"] ?? "").trim();
    const form = `<div class="acl-form">${this.pickPlace(a)}${this.field("dpRecord", "record", "of_col_record", this.t("of_grid_eg", { x: "sample-5" }), ' dir="ltr"')}</div><div class="acl-acts">${this.btn("find", "of_page_dev_record", "primary")}</div>`;
    return `${this.top("dev_record")}${this.box("of_page_dev_record", form)}${this.detail(a, p, id)}`;
  }
  private detail(a: DevApp, p: DevSpot, id: string): string {
    const code = (s: string): string => `<code dir="ltr" data-names="off">${dpEsc(s)}</code>`;
    const w = id ? this.X.about(a, p.id, id) : null;
    return w ? `<section class="of-form"><h2>${code(w.record.id)}</h2><p data-names="off">${dpEsc(this.kindName(w.record.kind))}</p>${a.scopes.some((s) => devWrites(s) && s.slice(0, s.lastIndexOf(".")).replace(":", ".") === w.record.kind) && !devKindRule(w.record.kind).fixed ? `<div class="acl-acts">${this.btn(`rectry:${w.record.kind}:${w.record.id}`, "bu_change")}</div>` : ""}<pre class="dp-code" dir="ltr" data-names="off" tabindex="0">${dpEsc(JSON.stringify(w.record.fields, null, 2))}</pre></section>
      ${this.box("ct_history", this.table(["gl_col_when", "of_col_who", "of_col_what"], w.record.history.map((h) => [dpEsc(this.when(h.at)), dpEsc(this.who(a, h.by)), `${dpEsc(this.t(h.did === "made" ? "gl_col_made" : "fw_log_edited"))} ${h.fields.map(code).join(" ")}`])))}
      ${this.box("dp_related", w.related.length ? this.table(["of_col_record", "dp_kind", "sd_col_fields", "of_col_action"], w.related.map((r) => [code(r.id), `<span data-names="off">${dpEsc(this.kindName(r.kind))}</span>`, dpEsc(this.t(`dp_${r.how}`)), this.btn(`look:${r.id}`, "dp_open")])) : `<p class="note">${dpEsc(this.t("dp_alone"))}</p>`)}
      ${this.box("of_page_dev_requests", w.requests.length ? this.table(["dr_f_time", "dp_request", "dp_response"], w.requests.slice(-10).map((r) => [dpEsc(this.when(r.at)), code(`${r.method} ${r.scope}`), `<strong>${dpEsc(r.status)}</strong> <span class="of-why">${dpEsc(r.code ? this.why(r.code) : this.t("dp_fine"))}</span>`])) : `<p class="note">${dpEsc(this.t("dp_no_requests"))}</p>`)}
      ${this.box("of_page_dev_notices", w.notices.length ? this.table(["dp_number", "sc_col_event", "of_col_state", "fb_col_tries"], w.notices.map((s) => this.sendRow(s))) : `<p class="note">${dpEsc(this.t("dp_no_notices"))}</p>`)}` : "";
  }
  private sendRow(s: DevSend): string[] { return [dpEsc(s.n), `<code dir="ltr" data-names="off">${dpEsc(s.type)}</code>`, dpEsc(this.t(`st_${s.state}`)), dpEsc(s.next !== null && s.tries ? this.t("dp_next", { n: s.tries, when: this.when(s.next) }) : this.t("dp_tries", { n: s.tries }))]; }
  private noticesPage(a: DevApp): string {
    const can = this.X.eventsFor(a), ev = `<fieldset class="dp-ticks"><legend>${dpEsc(this.t("dp_events"))}</legend>${can.map((e) => `<label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:ev|${dpEsc(e)}"${this.ticks.has(`ev|${e}`) ? " checked" : ""}><code dir="ltr" data-names="off">${dpEsc(e)}</code></label>`).join("") || `<p class="note">${dpEsc(this.t("dp_no_events"))}</p>`}</fieldset>`;
    const play = a.hooks.length ? this.box("dp_play", `<div class="acl-acts">${this.btn("happen", "dp_happen", "primary")}${this.btn("server", this.X.server === 200 ? "dp_break" : "dp_repair")}${this.btn("later", "dp_later")}</div>`, "dp_play_rule") : "";
    return `${this.top("dev_notices")}${this.desk.hooks(a)}${play}${this.box("dp_add_hook", `<div class="acl-form">${this.field("dpUrl", "url", "dp_url", ["https:", "", "example.com", "lynkomni"].join("/"), ' dir="ltr" inputmode="url"')}${this.field("dpHDesc", "hdesc", "acl_f_desc", this.t("of_grid_eg", { x: "Server 2" }))}${this.pick("dpHookEnv", "hookenv", "dp_notices_for", [["test", this.t("of_page_dev_places")], ["live", this.t("dp_env_live")]])}</div><p class="note">${dpEsc(this.t("dp_url_cloud"))}</p><p>${DEVELOPERS.destinations.kinds.map((k) => `<code class="dp-url" dir="ltr" data-names="off">${dpEsc(k.example)}</code>`).join("<br>")}</p>${ev}<div class="acl-acts">${can.length > 1 ? this.btn("hookall:ev", "acl_choose_all") : ""}${this.btn("addhook", "ex_add_line", a.hooks.length ? "secondary" : "primary")}</div>`)}`;
  }
  private usagePage(a: DevApp): string {
    const X = this.X, today = new Date(X.now() * 1000).toISOString().slice(0, 10), n = X.days.get(today) ?? 0, limit = DEVELOPERS.plans[X.plan], price = (c: number): string => this.c.money(c, "USD"), pct = limit ? Math.min(100, Math.floor((n * 100) / limit)) : 0;
    return `${this.top("dev_usage")}${this.box("dp_today", `<p>${dpEsc(limit === null ? this.t("dp_used_open", { n: this.num(n) }) : this.t("dp_used_of", { n: this.num(n), limit: this.num(limit) }))}</p><div class="of-bar" role="img" aria-label="${pct}%"><i style="inline-size:${pct}%"></i></div>`)}
      ${this.box("dp_month", `<p>${dpEsc(this.t("dp_extra", { x: price(X.extra(today.slice(0, 7))) }))}</p><p>${dpEsc(X.cap === null ? this.t("dp_no_cap") : this.t("dp_cap_is", { x: price(X.cap) }))}</p><div class="acl-form">${this.field("dpCap", "cap", "dp_cap", this.t("of_grid_eg", { x: "20" }), ' inputmode="decimal"')}</div><div class="acl-acts">${this.btn("cap", "acl_save", "primary")}${X.cap === null ? "" : this.btn("nocap", "of_grid_remove_short")}</div>`, "dp_cap_rule")}
      ${this.box("gl_col_version", `<p><code dir="ltr" data-names="off">${dpEsc(a.version)}</code> · ${dpEsc(this.t(a.version === DEVELOPERS.versions.current ? "dp_current" : "dp_older"))}</p>`, "dp_version_rule")}`;
  }
  /** The business's side: every app that may see it, each permission with its own switch, and when the app last looked. */
  private connectedPage(): string {
    const shop = this.f["shop"] || DP_SHOPS[0]!.id, X = this.X;
    const cards = X.apps.filter((a) => this.hb.hub.inside(a.id, shop)).map((a) => { const g = X.gives(shop, a.id); return `<section class="of-form"><h2>${dpEsc(a.name)}</h2><p>${dpEsc(this.t("dp_last_look", { when: this.when(X.lastLook(shop, a.id)) }))}</p><ul class="rows dp-list" data-order="alpha">${a.scopes.map((s) => `<li data-label="${dpEsc(s)}">${this.scope(s)}<span class="dp-end">${this.btn(`${g.has(s) ? "deny" : "allow"}:${a.id}:${s}`, g.has(s) ? "dp_take_back" : "dp_allow", g.has(s) ? "secondary" : "primary")}</span></li>`).join("")}</ul>${this.connectedRules(a, shop)}</section>`; }).join("");
    return `${this.top("dev_connected", false)}<div class="acl-form">${this.pick("dpMine", "shop", "of_entity_business", DP_SHOPS.map((s) => [s.id, s.name] as const))}</div>${cards || `<div class="of-empty"><p>${dpEsc(this.t("hb_no_apps"))}</p><div class="acl-acts">${this.btn("hub:list", "of_page_hub_find", "primary")}</div></div>`}${this.sheetBox(shop)}`;
  }
  /** The business's own figures in its spreadsheet: which ones, in which program, the steps and the text to paste. */
  private sheetBox(shop: string): string {
    const what = SHEET_SCOPES.includes(this.f["sheet_what"] ?? "") ? this.f["sheet_what"]! : "accounting:books.read", prog = SHEET_PROGRAMS.find((p) => p === this.f["sheet_in"]) ?? "Excel", excel = prog === "Excel";
    this.f["sheet_what"] = what; this.f["sheet_in"] = prog;
    const pick = `<div class="acl-form">${this.pick("dpSheetWhat", "sheet_what", "dp_sheet_what", SHEET_SCOPES.map((s) => [s, `${devApi(s.split(":")[0]!)?.name ?? ""} · ${s.split(":")[1]}`] as const))}${this.pick("dpSheetIn", "sheet_in", "dp_sheet_in", SHEET_PROGRAMS.map((p) => [p, p] as const))}</div>`;
    const steps = ["dp_sheet_key", excel ? "dp_sheet_excel" : "dp_sheet_google", "dp_sheet_dots", excel ? "dp_sheet_again" : "dp_sheet_morning"].map((k) => `<li>${dpEsc(this.t(k))}</li>`).join("");
    return this.box("dp_sheet", `${pick}<ol data-order="fixed" data-why="steps">${steps}</ol>${copyFieldHtml(this.t, { name: this.t("dp_sheet_code"), value: sheetCode(prog, what, shop), long: true, cls: "dp-code", id: "dpSheetOut" })}<p class="note">${dpEsc(this.t("dp_sheet_care"))}</p>`, "dp_sheet_rule");
  }
  /** What the app would do by itself here, each with its own yes. */
  private connectedRules(a: DevApp, shop: string): string {
    const l = a.rules.filter((r) => r.on && this.rules.live(a, r)); if (!l.length) return "";
    return `<h3>${dpEsc(this.t("of_page_dev_rules"))}</h3>${this.table(["crl_f_name", "fw_col_trigger", "dp_rule_does", "sd_col_fields", "of_col_action"], l.map((r) => { const y = r.yes.includes(shop); return [`<strong data-names="off">${dpEsc(r.name)}</strong>`, this.ruleCode(r.when), this.ruleDoes(r), Object.keys(r.fields).map((f) => this.ruleCode(f)).join(" "), this.btn(`${y ? "ruleno" : "ruleyes"}:${a.id}:${r.id}`, y ? "dp_take_back" : "dp_allow", y ? "secondary" : "primary")]; }))}${this.runTable(l.flatMap((r) => r.runs.filter((x) => x.from === shop).map((x) => ({ r, x }))))}`;
  }
  draw(page: string): string {
    if (page === "dev_docs") return `<h1>${dpEsc(this.t("of_page_dev_docs"))}</h1><p class="note">${dpEsc(this.t("dp_rule_dev_docs"))}</p>${this.doc ? `<div class="acl-acts">${this.btn("dx:go:", "dc_guides")}</div>${this.docs.page(this.dh, this.doc)}` : this.docs.home(this.dh)}`;
    if (page === "hub_find") return this.hb.findPage(); if (page === "hub_mine") return this.hb.minePage();
    const a = this.app; if (page === "dev_apps") return this.appsPage();
    if (!a) return `${this.top(page, false)}<div class="of-empty"><p>${dpEsc(this.t("dp_none"))}</p><div class="acl-acts">${this.btn("sample", "wf_load_sample", "primary")}</div></div>${page === "dev_connected" ? this.sheetBox(DP_SHOPS[0]!.id) : ""}`;
    return page === "dev_keys" ? this.keysPage(a) : page === "dev_requests" ? this.requestsPage(a) : page === "dev_try" ? this.tryPage(a) : page === "dev_devices" ? this.devicesPage() : page === "dev_places" ? this.placesPage(a) : page === "dev_record" ? this.recordPage(a) : page === "dev_agents" ? this.agentsPage(a) : page === "hub_show" ? this.hb.showPage(a) : page === "dev_rules" ? this.rulesPage(a) : page === "dev_file" ? this.filePage(a) : page === "dev_signin" ? this.signinPage(a) : page === "dev_notices" ? this.noticesPage(a) : page === "dev_usage" ? this.usagePage(a) : this.connectedPage();
  }

  // ---- what a person does
  /** A practice app that is already joined to a shop: requests that worked, one that failed, and a notice on its way. */
  private sample(): void {
    const X = this.X, today = this.skip; this.skip -= 6 * 86400; X.currency = this.c.currency(); const r = X.create(DP_ME, "Till Reports", ["pos:sales.read", "pos:catalog.read", "pos:catalog.write", "stock:stock.read", "invoicing:invoices.read", "invoicing:invoices.write"]); if (!r.ok) { this.skip = today; return; }
    const a = r.app, shop = DP_SHOPS[0]!.id; this.open = a.id; this.sampleOn = true; this.mkOwn(); X.setRole(a.id, DP_ME, "kofi.dev", "developer"); X.setRole(a.id, DP_ME, "lin.w", "viewer"); this.more.remember(a.id, DP_ME); X.took = 38;
    X.addHook(a.id, DP_ME, "live", ["https:", "", "tillreports.example.com", "lynkomni"].join("/"), ["SaleRecorded", "StockReceived"]); this.hb.joinSample(a, DP_ME, shop, ["pos:sales.read", "stock:stock.read"]);
    const k = X.newKey(a.id, DP_ME, "live", true, { name: "Nightly report", note: "Server 2" });
    if (k.ok) { for (const day of [1, 1, 2, 1, 1]) { X.took += 17; X.call(k.key, "pos:sales.read", shop); if (day === 2) X.call(k.key, "invoicing:invoices.read", shop); else X.call(k.key, "stock:stock.read", shop); this.skip += day * 86400; } X.call(k.key, "pos:sales.read", DP_SHOPS[1]!.id); }
    const old = X.newKey(a.id, DP_ME, "live", true, { name: "Old server", scopes: ["pos:sales.read"], networks: ["203.0.113.0/24"], days: 14 }); this.skip = today; if (old.ok) X.call(old.key, "pos:sales.read", shop, "GET", null, "", "198.51.100.20");      // from a place that is not allowed
    X.happened(shop, "SaleRecorded", "sample-sale-1", "ev1"); this.more.remember(a.id, DP_ME); X.noteHook(a.id, DP_ME, a.hooks[0]!.id, "Server 2"); this.more.setAlarm(a.id, DP_ME, "wrong_network", 1, 24); X.took = 64;
    const p = X.newPlace(a.id, DP_ME, "Corner Shop practice"); X.addHook(a.id, DP_ME, "test", ["https:", "", "practice.tillreports.example.com", "lynkomni"].join("/"), ["InvoiceIssued", "SaleRecorded"]);
    const pk = X.newKey(a.id, DP_ME, "test", false, { place: p.ok ? p.place.id : null, name: "Explorer" }); if (pk.ok) { this.skip++; X.call(pk.key, "invoicing:invoices.write", "", "POST", { customer: "sample-4", lines: [{ quantity_thousandths: 3000, unit_minor: 2000 }] }, "sample-invoice"); X.call(pk.key, "invoicing:invoices.read", "", "GET", null, "", undefined, "/v1/invoices/sample-10"); this.more.wrote(a, "test", pk.id, "invoice.shown", "sample-10"); }
    if (p.ok) { const g = this.door.make(a.id, DP_ME, "Sales helper", ["pos:sales.read", "invoicing:invoices.read", "invoicing:invoices.write"], "ask", p.place.id); if (g.ok) { const x = { a, g: g.agent }; this.door.use(x, "pos_sales_list", {}); this.door.use(x, "invoicing_invoices_make", { fields: this.bodyFor("invoicing:invoices.write") }); } }
    if (p.ok) {
      const rk = X.newKey(a.id, DP_ME, "test", false, { place: p.place.id, name: "Bill each sale" }), doc = { name: "Bill each sale", when: "SaleRecorded", do: "invoicing:invoices.write", how: "make", fields: { ...devSample("invoicing:invoices.write")!, customer: "{record}" } };
      if (rk.ok) this.rules.make(a.id, DP_ME, rk.id, doc); if (k.ok) this.rules.make(a.id, DP_ME, k.id, doc);
      this.skip++; X.happenIn(a.id, DP_ME, p.place.id, "pos.sales", this.madeUp("pos.sales")); this.rules.run();
    }
    X.took = 180; X.deliver(); X.took = null;
    const o = X.create("kofi.dev", "Stock Alerts", ["stock:stock.read"]); if (o.ok) { X.newKey(o.app.id, "kofi.dev", "live", true, { name: "Shop server" }); this.more.offer(o.app.id, "kofi.dev", DP_ME, true); }      // somebody hands their app over
  }
  // ---- outside AI agents, on the agents' door
  private get door(): LiveDoor { return new LiveDoor(this.X, (c) => [this.why(c), ""]); }
  private agentSaid: DoorSaid | null = null;
  private agentOf(a: DevApp): DevAgent | undefined { const l = this.door.list(a), g = l.find((x) => x.id === this.f["agent"]) ?? l[0]; if (g) this.f["agent"] = g.id; return g; }
  private agentsPage(a: DevApp): string {
    const l = this.door.list(a), g = this.agentOf(a), code = (x: string): string => `<code dir="ltr" data-names="off">${dpEsc(x)}</code>`, name = (x: DevAgent): string => `<strong data-names="off">${dpEsc(x.name)}</strong>`; this.spotOf(a);
    if (!a.places.length) return `${this.top("dev_agents")}<div class="of-empty"><p>${dpEsc(this.t("dp_no_places"))}</p><div class="acl-acts">${this.btn("sampleplace", "dp_make_place", "primary")}</div></div>`;
    const waits = l.flatMap((x) => x.waits.filter((w) => w.state === "waiting").map((w) => [name(x), code(w.tool), `<pre class="dp-code" dir="ltr" data-names="off" tabindex="0">${dpEsc(JSON.stringify(w.args, null, 1))}</pre>`, `<div class="acl-acts">${this.btn(`agentyes:${x.id}:${w.n}`, "acl_yes", "primary")}${this.btn(`agentno:${x.id}:${w.n}`, "acl_no")}</div>`]));
    const rows = l.map((x) => [name(x), dpEsc(this.t(x.level === "ask" ? "ag_level_confirm" : "dp_reads")), dpEsc(this.t(x.on ? "ag_state_on" : "ag_state_stopped")), `<div class="acl-acts">${this.btn(`agentstop:${x.id}`, x.on ? "ag_stop" : "dp_start")}${this.btn(`agentgone:${x.id}`, "of_grid_remove_short")}</div>`]);
    const out = (o: string, why: string): string => this.t(o === "answered" ? (why === "yes" ? "ag_log_confirmed" : "ag_out_refused") : `ag_out_${o}`), log = g ? [...g.log].reverse().slice(0, 20).map((n) => [dpEsc(this.when(n.at)), code(n.tool), dpEsc(out(n.outcome, n.why)), dpEsc([n.why && n.why !== "yes" && n.why !== "no" ? this.why(n.why) : "", n.hidden ? this.t("ag_masked", { n: n.hidden }) : "", n.signs ? this.t("ag_signs", { n: n.signs }) : ""].filter(Boolean).join(" "))]) : [];
    const may = a.scopes.filter((s) => doorTools([s], "ask").size), ticks = may.map((s) => `<label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:agent|${dpEsc(s)}"${this.ticks.has(`agent|${s}`) ? " checked" : ""}>${this.scope(s)}</label>`).join("");
    const said = this.agentSaid, reads = g ? [...this.door.tools({ a, g }).values()].some((t) => t.tool.name.endsWith("_list")) : false, asks = g ? [...this.door.tools({ a, g }).values()].some((t) => t.tool.name.endsWith("_make")) : false;
    const play = g ? this.box("dp_agent_play", `${l.length > 1 ? `<div class="acl-form">${this.pick("dpAgent", "agent", "ag_agent", l.map((x) => [x.id, x.name] as const))}</div>` : ""}<div class="acl-acts">${reads ? this.btn("agentread", "dp_agent_reads") : ""}${asks ? this.btn("agentask", "dp_agent_asks") : ""}</div>${said ? `<pre class="dp-code" dir="ltr" data-names="off" tabindex="0">${dpEsc(JSON.stringify(said.ok ? said.data : { error: { code: said.code, message: said.message } }, null, 2))}</pre>` : ""}${log.length ? this.table(["dr_f_time", "ag_col_tool", "ag_col_outcome", "ag_col_why"], log) : ""}`) : "";
    const connect = g ? this.box("dp_agent_address", `<p>${code(`${["https:", "", DEVELOPERS_HOST].join("/")}${DOOR.path}`)}</p><p class="note">${dpEsc(this.t("dp_agent_here"))}</p><p>${code("lynkdev door")}</p>`) : "";
    return `${this.top("dev_agents")}${waits.length ? this.box("ag_waiting", this.table(["ag_agent", "ag_col_tool", "of_col_what", "of_col_action"], waits)) : ""}${rows.length ? this.box("of_page_dev_agents", this.table(["ag_agent", "ag_level", "of_col_state", "of_col_action"], rows)) : `<p class="note">${dpEsc(this.t("ag_empty"))}</p>`}${play}
      ${this.box("ag_new_agent", `<div class="acl-form">${this.field("dpAgentName", "agname", "ag_agent_name", this.t("of_grid_eg", { x: this.t("ag_hint_name") }))}${this.pickPlace(a)}${this.pick("dpAgentLevel", "aglevel", "ag_level", [["ask", this.t("ag_level_confirm")], ["look", this.t("dp_reads")]])}</div><fieldset class="dp-ticks"><legend>${dpEsc(this.t("dp_permissions"))}</legend>${ticks}</fieldset><div class="acl-acts">${this.btn("agentmake", "ag_create", rows.length ? "secondary" : "primary")}</div>`)}${connect}`;
  }
  /** What the agent does here is what an AI tool does through its door. */
  private agentDoes(a: DevApp, what: "_list" | "_make"): void {
    const g = this.agentOf(a); if (!g) return; this.skip++; const x = { a, g }, t = [...this.door.tools(x).values()].find((y) => y.tool.name.endsWith(what)); if (!t) return;
    this.agentSaid = this.door.use(x, t.tool.name, what === "_list" ? {} : { fields: this.bodyFor(t.scope) });
  }
  // ---- device profiles from makers and developers (D32, D57)
  readonly kit = new MakerKit(); private mkOpen = ""; private mkg = new DataGrid("mkf", [{ key: "line", label: "mk_line", kind: "text", eg: "ST,GS,   1.250kg" }, { key: "grams", label: "mk_grams", kind: "text", eg: "1250" }], 3);
  /** What is typed, as a profile; a number that is not whole stays out, so the self-test says what is missing. */
  private mkTyped(): MkProfile {
    const f = this.f, kind = f["mkkind"] ?? "", n = (k: string): number => (/^[0-9]{1,6}$/.test((f[k] ?? "").trim()) ? Number(f[k]) : -1), printer = kind === "receipt_printer" || kind === "label_printer";
    return { maker: (f["mkmaker"] ?? "").trim(), model: (f["mkmodel"] ?? "").trim(), kind, ways: (mkKindOf(kind)?.connections ?? []).filter((w) => this.ticks.has(`mk|${w}`)), standard: f["mkstd"] ?? "", ...(printer ? { width_mm: n("mkwidth"), cut: this.ticks.has("mk|cut") } : {}),
      ...(kind === "scale" ? { read: { from: n("mkfrom"), length: n("mklength"), decimals: n("mkdec"), unit: (f["mkunit"] ?? "kg") as MkUnit }, samples: this.mkg.filled().map((r) => ({ line: r["line"] ?? "", grams: /^[0-9]{1,9}$/.test((r["grams"] ?? "").trim()) ? Number(r["grams"]) : -1 })) } : {}) };
  }
  private mkFill(p: MkProfile | null): void {
    const f = this.f; for (const x of [...this.ticks]) if (x.startsWith("mk|")) this.ticks.delete(x); this.mkg.reset(3); Object.assign(f, { mkmaker: p?.maker ?? "", mkmodel: p?.model ?? "", mkkind: p?.kind ?? "scale", mkstd: p?.standard ?? "", mkwidth: p?.width_mm ? String(p.width_mm) : "", mkfrom: p?.read ? String(p.read.from) : "", mklength: p?.read ? String(p.read.length) : "", mkdec: p?.read ? String(p.read.decimals) : "", mkunit: p?.read?.unit ?? "kg" });
    for (const w of p?.ways ?? []) this.ticks.add(`mk|${w}`); if (p?.cut) this.ticks.add("mk|cut"); if (p?.samples) this.mkg.rows = p.samples.map((s) => ({ line: s.line, grams: String(s.grams) }));
  }
  private devicesPage(): string {
    const K = this.kit, on = K.items.find((x) => x.id === this.mkOpen), kinds = Object.keys(MK.kinds).map((k) => [k, this.t(DP_KIND[k]!)] as const).sort((a, b) => a[1].localeCompare(b[1])), kindId = this.f["mkkind"] && this.f["mkkind"] in MK.kinds ? this.f["mkkind"] : (this.f["mkkind"] = "scale"), kind = mkKindOf(kindId)!, std = MK.names as Record<string, string>;
    const tick = (v: string, w: string): string => `<label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:mk|${v}"${this.ticks.has(`mk|${v}`) ? " checked" : ""}><span>${dpEsc(this.t(w))}</span></label>`, num = ' inputmode="numeric"';
    const rows = K.items.map((x) => [`<strong data-names="off">${dpEsc(x.p.maker)} ${dpEsc(x.p.model)}</strong>`, dpEsc(this.t(DP_KIND[x.p.kind] ?? "mk_kind")), dpEsc(this.t(DP_MKSTATE[x.state]!)) + (x.used >= MK.show_from ? `<br><span class="note">${dpEsc(this.t("mk_used", { n: this.num(x.used) }))}</span>` : ""), `<div class="acl-acts">${this.btn(`mkedit:${x.id}`, "dp_open")}${["draft", "returned"].includes(x.state) ? this.btn(`mkgone:${x.id}`, "of_grid_remove_short") : ""}</div>`]);
    const res = on?.result, checks = res ? `<ul class="rows mk-checks" role="status" data-order="fixed" data-why="steps">${MK.checks.map((c) => `<li><span>${dpEsc(this.t(DP_CHECK[c]))}</span><span class="${res[c] ? "mk-ok" : "mk-no"}">${this.c.icon(res[c] ? "ui-check" : "ui-warning")}${dpEsc(this.t(res[c] ? "fw_test_pass" : "bu_p_failed"))}</span></li>`).join("")}</ul>` : "";
    const printer = kindId === "receipt_printer" || kindId === "label_printer", more = printer ? `<div class="acl-form">${this.field("mkWidth", "mkwidth", "mk_width", "80", num)}</div><div class="dp-ticks">${tick("cut", "mk_cut")}</div>`
      : kindId === "scale" ? `<div class="acl-form">${this.field("mkFrom", "mkfrom", "mkd_from", "7", num)}${this.field("mkLength", "mklength", "mk_length", "8", num)}${this.field("mkDec", "mkdec", "mk_decimals", "3", num)}${this.pick("mkUnit", "mkunit", "wh_f_unit", Object.keys(MK.units).map((u) => [u, u] as const), true)}</div>${this.mkg.html(this.t, dpEsc, "of:dp:mkgrid", [])}` : "";
    const form = `<div class="acl-form">${this.field("mkMaker", "mkmaker", "mk_maker", this.t("of_grid_eg", { x: "Acme" }))}${this.field("mkModel", "mkmodel", "mk_model", this.t("of_grid_eg", { x: "S-1" }))}${this.pick("mkKind", "mkkind", "mk_kind", kinds)}${this.pick("mkStd", "mkstd", "mk_standard", kind.standards.map((s) => [s, std[s] ?? this.t("mk_way_device_print")] as const))}</div>
      <fieldset class="dp-ticks"><legend>${dpEsc(this.t("mk_ways"))}</legend>${kind.connections.map((w) => tick(w, DP_WAY[w]!)).join("")}</fieldset>${more}<div class="acl-acts">${this.btn("mktest", "mk_test", on && res && mkPassed(res) ? "secondary" : "primary")}${on && ["draft", "returned"].includes(on.state) && res && mkPassed(res) ? this.btn("mksend", "hb_send", "primary") : ""}</div>${checks}`;
    return `${this.top("dev_devices")}${rows.length ? this.box("of_page_dev_devices", this.table(["mk_model", "mk_kind", "of_col_state", "of_col_action"], rows)) : ""}${on ? `<section class="of-form"><h2 data-names="off" dir="auto">${dpEsc(`${on.p.maker} ${on.p.model}`.trim() || "–")}</h2>${form}</section>` : this.box("mk_new", form)}${on ? `<div class="acl-acts">${this.btn("mknew", "mk_new")}</div>` : !K.items.length ? `<div class="acl-acts">${this.btn("mksample", "wf_load_sample")}</div>` : ""}`;
  }
  /** The sample shows one printer everybody may use and one scale that is ready to be sent. */
  private mkOwn(): void {
    const K = this.kit; if (K.items.length) return; const x = K.save({ maker: "Acme", model: "P-80", kind: "receipt_printer", ways: ["usb", "network"], standard: "esc_pos", width_mm: 80, cut: true }); if (x && K.test(x.id) && K.send(x.id)) { x.state = "listed"; x.used = 12; }
    this.mkSample(); const y = K.save(this.mkTyped()); if (y) { this.mkOpen = y.id; K.test(y.id); }
  }
  private mkSample(): void { this.mkFill({ maker: "Acme", model: "S-1", kind: "scale", ways: ["usb"], standard: "scale_output", read: { from: 7, length: 8, decimals: 3, unit: "kg" }, samples: [{ line: "ST,GS,   1.250kg", grams: 1250 }, { line: "ST,GS,   0.005kg", grams: 5 }, { line: "ST,GS,  12.000kg", grams: 12000 }] }); }

  // ---- the app's own automations
  private L: LiveRules | null = null;
  private get rules(): LiveRules { const X = this.X; return (this.L ??= new LiveRules(X)); }
  private rg = new DataGrid("rulef", [], 0); private ruleFor = "";
  /** The fields it sends; a new one starts with the number of the record that started it. */
  private ruleGrid(scope: string): DataGrid {
    if (this.ruleFor !== scope) { this.ruleFor = scope; this.rg = new DataGrid("rulef", [{ key: "name", label: "of_col_field", kind: "text", eg: "price_minor" }, { key: "value", label: "of_col_value", kind: "text", eg: "{record}" }], 0); this.rg.rows = Object.entries(devSample(scope) ? { ...this.bodyFor(scope), ...(scope === "invoicing:invoices.write" ? { customer: "{record}" } : {}) } : { about: "{record}", ...this.madeUp(devKind(scope) ?? "") }).slice(0, 5).map(([name, v]) => ({ name, value: devTypedBack(v) })); }
    return this.rg;
  }
  private ruleCode(s: string): string { return `<code dir="ltr" data-names="off">${dpEsc(s)}</code>`; }
  private ruleDoes(r: DevRule): string { return `${this.scope(r.do)} ${dpEsc(this.t(r.how === "make" ? "dp_rule_make" : "dp_rule_change"))}`; }
  /** The latest runs, newest first: which automation, about which record, and how it ended. */
  private runTable(l: { r: DevRule; x: DevRun }[]): string {
    const rows = l.sort((p, q) => q.x.at - p.x.at).slice(0, 20).map(({ r, x }) => [dpEsc(this.when(x.at)), `<span data-names="off">${dpEsc(r.name)}</span>`, this.ruleCode(x.record), dpEsc(this.t({ waiting: "fw_out_waiting", done: "fw_out_done", failed: "fw_out_dead" }[x.state])), x.code ? dpEsc(this.why(x.code)) : x.made ? this.ruleCode(x.made) : ""]);
    return rows.length ? this.table(["dr_f_time", "fw_col_flow", "of_col_record", "of_col_state", "ex_col_detail"], rows) : "";
  }
  private rulesPage(a: DevApp): string {
    const L = this.rules, keys = L.keys(a), keyName = (id: string): string => { const k = a.keys.find((x) => x.id === id); return k ? `${this.t(`dp_env_${k.env}`)} …${k.hint}${k.place ? ` ${this.X.spot(a, k.place)?.doc.name ?? ""}` : ""}` : this.t("dp_ended"); };
    if (!a.places.length && !keys.length) return `${this.top("dev_rules")}<div class="of-empty"><p>${dpEsc(this.t("dp_no_places"))}</p><div class="acl-acts">${this.btn("sampleplace", "dp_make_place", "primary")}</div></div>`;
    const rows = a.rules.map((r) => [`<strong data-names="off">${dpEsc(r.name)}</strong>`, this.ruleCode(r.when), this.ruleDoes(r), `<span data-names="off">${dpEsc(keyName(r.key))}</span>`, dpEsc(this.t(r.on ? "ag_state_on" : "ag_state_stopped")), `<div class="acl-acts">${this.btn(`ruleset:${r.id}`, r.on ? "ag_stop" : "dp_start")}${this.btn(`rulegone:${r.id}`, "of_grid_remove_short")}</div>`]);
    const runs = this.runTable(a.rules.flatMap((r) => r.runs.map((x) => ({ r, x }))));
    const key = keys.some((k) => k.id === this.f["rulekey"]) ? this.f["rulekey"]! : keys[0]?.id ?? "", can = keys.find((k) => k.id === key)?.scopes ?? [], does = can.filter(duMayDo), when = this.X.eventsFor(a).filter((e) => can.includes(`${DEV_EVENTS[e]!.api}:${DEV_EVENTS[e]!.scope}`)), scope = does.includes(this.f["ruledo"] ?? "") ? this.f["ruledo"]! : does[0] ?? "";
    const grid = scope ? this.ruleGrid(scope) : null, whys = grid?.rows.map((r) => (r["value"]!.trim() && !r["name"]!.trim() ? "of_issue_required_empty" : null)) ?? [];
    const form = !keys.length ? `<p class="note">${dpEsc(this.t("dp_no_keys"))}</p><div class="acl-acts">${this.btn("placekey", "dp_place_key", "primary")}</div>` : !grid || !when.length ? `<div class="acl-form">${this.pick("dpRuleKey", "rulekey", "dp_key", keys.map((k) => [k.id, keyName(k.id)] as const))}</div><p class="note">${dpEsc(this.t("dp_x_scope_missing"))}</p>`
      : `<div class="acl-form">${this.pick("dpRuleKey", "rulekey", "dp_key", keys.map((k) => [k.id, keyName(k.id)] as const))}${this.field("dpRuleName", "rulename", "fw_flow_name", this.t("of_grid_eg", { x: "Bill each sale" }))}${this.pick("dpRuleWhen", "rulewhen", "fw_col_trigger", when.map((e) => [e, e] as const))}${this.pick("dpRuleDo", "ruledo", "dp_rule_does", does.map((s) => [s, `${devApi(s.split(":")[0]!)?.name ?? ""} · ${s.split(":")[1]}`] as const))}${this.pick("dpRuleHow", "rulehow", "of_col_what", [["make", this.t("dp_rule_make")], ["change", this.t("dp_rule_change")]])}</div>
        ${grid.html(this.t, dpEsc, "of:dp:rgrid", whys)}<p class="note">${dpEsc(this.t("dp_rule_record", { mark: "{record}" }))}</p><div class="acl-acts">${this.btn("rulemake", "fw_new_flow", a.rules.length ? "secondary" : "primary")}</div>`;
    const play = a.rules.length ? this.box("fw_try", `<div class="acl-acts">${this.btn("ruleplay", "dp_do_it", "primary")}</div>${runs}`) : "";
    return `${this.top("dev_rules")}${rows.length ? this.box("of_page_dev_rules", this.table(["crl_f_name", "fw_col_trigger", "dp_rule_does", "dp_key", "of_col_state", "of_col_action"], rows)) : `<p class="note">${dpEsc(this.t("fw_empty"))}</p>`}${play}${this.box("fw_new_flow", form)}`;
  }
  /** What starts each automation happens once: in its practice place, or in the shops that allowed it. */
  private rulePlay(a: DevApp): void {
    const L = this.rules; this.skip++; let n = 0;
    for (const r of a.rules.filter((x) => x.on)) {
      const k = a.keys.find((x) => x.id === r.key); this.records++;
      if (k?.env === "live") for (const s of r.yes) this.X.happened(s, r.when, `sample-${this.records}`, `ev-${s}-${this.records}`);
      else if (k?.place) { const kind = Object.keys(DEVELOPERS.practice.kinds).find((x) => devKindRule(x).new === r.when); if (kind) this.X.happenIn(a.id, DP_ME, k.place, kind, this.madeUp(kind)); }
      n += L.run();
    }
    this.X.deliver(); this.note = n ? { ok: true, text: this.t("dp_fine") } : { ok: false, text: this.t("dp_nobody") };
  }
  // ---- the settings file, and many requests from one file
  private get files(): LiveFiles { return new LiveFiles(this.X); }
  private plan: DfPlan | null = null;
  private wrong: [number, string][] = [];
  area(id: string, key: string, label: string, eg: string): string { return `<label class="of-field" for="${id}"><span>${dpEsc(this.t(label))}</span><textarea id="${id}" class="of-note" rows="6" dir="ltr" spellcheck="false" autocomplete="off" data-draft data-in="of:dp:f:${key}" placeholder="${dpEsc(eg)}">${dpEsc(this.f[key] ?? "")}</textarea></label>`; }
  /** A problem of a file in the reader's words where there are some, else that it is not written as the file needs it. */
  private fileWhy(code: string): string { const k: Record<string, string> = { permission: "dp_why_scopes", person: "dp_why_person", name: "dp_why_place_name", events: "dp_why_events", cents: "dp_why_cents", many: "dp_why_many", address: "dp_why_url_bad", twice: "of_issue_duplicate_ref", cloud_soon: "dp_why_cloud_soon", nothing: "of_issue_required_empty" }; return this.t(k[code] ?? (code in DEVELOPERS.errors ? `dp_x_${code}` : "dp_file_wrong")); }
  private stepRow(x: DfStep, stays = false): string[] {
    const code = (v: string): string => `<code dir="ltr" data-names="off">${dpEsc(v)}</code>`, what = { permission: "dp_permission", person: "dp_username", place: "dp_place", notice: "dp_url", limit: "dp_cap" }[x.what], n = x.what === "notice" && x.to && typeof x.to === "object" ? (x.to as DfNotice) : null;
    const to = n ? `${n.events.map(code).join(" ")} ${dpEsc(this.t(n.on ? "ag_state_on" : "ag_state_stopped"))}` : x.what === "limit" ? dpEsc(x.to === null ? this.t("dp_no_cap") : this.c.money(Number(x.to), "USD")) : x.what === "person" && x.to ? dpEsc(this.t(`dp_role_${String(x.to)}`)) : "";
    return [dpEsc(this.t(stays ? "dp_file_left" : { add: "ex_add_line", change: "bu_change", remove: "of_grid_remove_short" }[x.do])), dpEsc(this.t(what)), x.name ? code(x.name) : "", to];
  }
  private filePage(a: DevApp): string {
    const p = this.plan, head = ["sc_col_change", "of_col_what", "crl_f_name", "ex_col_detail"], jobs = [...a.jobs].reverse(), last = jobs[0], bad = p?.problems.length ? this.table(["of_col_what", "of_col_problem"], p.problems.map(([at, why]) => [`<code dir="ltr" data-names="off">${dpEsc(at || "{ }")}</code>`, dpEsc(this.fileWhy(why))])) : "";
    const steps = p && !p.problems.length ? `${p.steps.length ? this.table(head, p.steps.map((x) => this.stepRow(x))) : `<p>${dpEsc(this.t("dp_file_same"))}</p>`}${p.left.length ? this.table(head, p.left.map((x) => this.stepRow(x, true))) : ""}${p.steps.length ? `<div class="acl-acts">${this.btn("filedo", "dp_file_do", "primary")}</div>` : ""}` : "";
    const wrong = this.wrong.length ? this.table(["of_col_line", "of_col_problem"], this.wrong.map(([n, why]) => [n ? dpEsc(this.num(n)) : "", dpEsc(this.fileWhy(why))])) : "", count = (f: (s: number | null) => boolean): string => dpEsc(this.num(last!.rows.filter((r) => f(r.status)).length));
    const results = last ? `${this.table(["dp_place", "ag_out_done", "ag_out_refused", "ag_out_waiting"], [[`<span data-names="off">${dpEsc(this.X.spot(a, last.place)?.doc.name ?? "")}</span>`, count((s) => s !== null && s < 400), count((s) => s !== null && s >= 400), count((s) => s === null)]])}${copyFieldHtml(this.t, { name: this.t("ag_out_done"), value: LiveFiles.results(last), shown: LiveFiles.results(last).split("\n").slice(0, 20).join("\n"), long: true, cls: "dp-code" })}` : ""; this.spotOf(a);
    return `${this.top("dev_file")}${this.box("dp_file_now", `${copyFieldHtml(this.t, { name: this.t("dp_file_now"), value: this.files.write(a), long: true, cls: "dp-code" })}`)}
      ${this.box("dp_file_show", `<div class="acl-form">${this.area("dpFile", "filetext", "dp_file_put", `{"lynkdev": 1, "app": "${a.name}", "team": {}}`)}</div><label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:file|gone"${this.ticks.has("file|gone") ? " checked" : ""}>${dpEsc(this.t("dp_file_remove"))}</label><div class="acl-acts">${this.btn("fileshow", "dp_file_show", p?.steps.length ? "secondary" : "primary")}</div>${bad}${steps}`)}
      ${this.box("dp_batch", a.places.length ? `<div class="acl-form">${this.pickPlace(a)}</div><div class="acl-form">${this.area("dpBatch", "batchtext", "dp_file_put", '{"ref": "r1", "do": "make", "in": "invoicing/invoices", "fields": {"total_minor": 2500}}')}</div><div class="acl-acts">${this.btn("batch", "dp_batch_send", "primary")}</div>${wrong}${results}` : `<p class="note">${dpEsc(this.t("dp_no_places"))}</p><div class="acl-acts">${this.btn("sampleplace", "dp_make_place", "primary")}</div>`, "dp_batch_rule")}`;
  }
  // ---- signing people in to the app with their LynkOmni account
  private si = new Map<string, ElSetup>();
  /** Where each app stands: a change that waits, what was tried and proved, the answer of the look, the danger address and the last practice. */
  private sx = new Map<string, { next: ElSetup | null; tried: boolean; proved: string; open: boolean; no: boolean; asked: boolean; signal: string; leaves: number; said: Record<string, unknown> | null; later: Record<string, unknown> | null; record: string }>();
  private spot(a: DevApp) { let x = this.sx.get(a.id); if (!x) this.sx.set(a.id, (x = { next: null, tried: false, proved: "", open: false, no: false, asked: false, signal: "", leaves: 0, said: null, later: null, record: devRandom(32) })); return x; }
  private left(s: ElSetup, x: { tried: boolean; proved: string }) { const h = elHosts(s); return elCheck({ live: h.length > 0, proved: h.length > 0 && x.proved === h.join(), tried: x.tried, out: s.signOut !== "", owner: true, name: !/lynk\s*omni/i.test(s.company) }); }
  /** How many started, said yes and said no this month, from identity/elsewhere_more.py figures; nothing is made up here. */
  signinCounts = new Map<string, { started: number; yes: number; no: number }>();
  /** Everything after the settings: what is still to do, the text records, practice, the look, the secret, the danger address and leaving. */
  private signinMore(a: DevApp, had: ElSetup): string {
    const x = this.spot(a), s = x.next ?? had, code = (v: string): string => `<code dir="ltr" data-names="off">${dpEsc(v)}</code>`, pre = (v: unknown): string => `<pre class="dp-code" dir="ltr" data-names="off" tabindex="0">${dpEsc(JSON.stringify(v, null, 2))}</pre>`, list = this.left(s, x), hosts = elHosts(s), ready = list.every((c) => c.done || !c.must);
    const todo = `<ul class="dp-todo">${list.map((c) => `<li><span>${dpEsc(this.t(`dp_si_c_${c.id}`))}</span><strong>${dpEsc(this.t(c.done ? "of_done" : c.must ? "of_to_do" : "gw_use_optional"))}</strong></li>`).join("")}</ul>`;
    const rec = hosts.length && x.proved !== hosts.join() ? `<h3>${dpEsc(this.t("dp_si_record"))}</h3>${hosts.map((h) => `<p>${code(`_lynkomni-app.${h}`)} ${code(x.record)}</p>`).join("")}<div class="acl-acts">${this.btn("siproved", "sc_revalidate", "primary")}</div>` : "";
    const look = x.open && !x.next ? `<p>${dpEsc(this.t("dp_si_open"))}</p>` : x.no ? `<p>${dpEsc(this.t("acl_f_reason"))}: ${dpEsc(this.t("dp_si_bad_why"))}</p>${x.asked ? "" : `<div class="acl-acts">${this.btn("siagain", "dp_si_again")}</div>`}` : `<p class="note">${dpEsc(this.t(x.open ? "dp_si_next" : "dp_si_wait"))}</p>${ready ? `<p>${dpEsc(this.t("dp_si_look", { n: ELSEWHERE.limits.look_days }))}</p><div class="acl-acts">${this.btn("silook", "gw_send", "primary")}</div>` : ""}`;
    const said = x.said ? pre(x.said) + (x.later ? pre(x.later) : "") : "";
    const end = x.leaves ? `<p><strong>${dpEsc(this.when(x.leaves))}</strong></p><div class="acl-acts">${this.btn("sistay", "dp_cancel")}</div>` : `<div class="acl-acts">${this.btn("sileave", "dp_si_leave")}</div>`;
    return `${this.box("dp_si_todo", `${todo}${rec}${look}`)}${this.box("dp_si_play", `<div class="acl-form">${this.pick("dpSiWho", "si_who", "gw_sample_person", EL_SAMPLES.map((w) => [w, this.t(`dp_si_p_${w}`)] as const))}</div><div class="acl-acts">${this.btn("siplay", "fw_try", x.tried ? "secondary" : "primary")}</div>${said}`, "dp_si_play_rule")}
      <section class="of-form"><div class="acl-form">${this.field("dpSiSignal", "si_signal", "dp_si_signal", "https://app.example.com/signals", ' dir="ltr" inputmode="url"')}</div><div class="acl-acts">${this.btn("sisignal", "acl_save")}</div></section>
      ${had.server ? `<section class="of-form"><p class="note">${dpEsc(this.t("dp_si_old"))}</p><div class="acl-acts">${this.btn("sisecret", "dp_roll_secret")}</div></section>` : ""}${x.open ? this.box("dp_month", `<ul class="dp-todo">${dvFigures(this.signinCounts.get(a.id)).map(([w, n]) => `<li><span>${dpEsc(this.t(w))}</span><strong>${dpEsc(n === null ? this.t("bd_fewer_than", { n: ELSEWHERE.limits.small_group }) : this.num(n))}</strong></li>`).join("")}</ul>`) : ""}${x.open || x.leaves ? this.box("dp_si_leave", end, "dp_si_leave_rule") : ""}`;
  }
  private signinPage(a: DevApp): string {
    const had = this.si.get(a.id), word: Record<string, string> = { name: "dp_si_name", username: "dp_username", email: "of_field_email", language: "crl_f_lang", adult: "dp_si_adult", picture: "pt_pk_photo", country: "gl_f_jurisdiction" }, link = had ? elLink(a.id, had) : "";
    const facts = EL_FACTS.map((f) => this.pick(`dpSi_${f}`, `si_${f}`, word[f]!, [["off", this.t("gw_use_off")], ["wants", this.t("gw_use_optional")], ["needs", this.t("mk_col_needed")]], true)).join("");
    return `${this.top("dev_signin")}${this.proveBox}<section class="of-form"><div class="acl-form">${this.field("dpSiCompany", "si_company", "acl_company", a.name)}${this.pick("dpSiWork", "si_work", "cu_f_audience", [["person", this.t("of_people")], ["work", this.t("of_entity_business")], ["either", `${this.t("of_people")} · ${this.t("of_entity_business")}`]])}${this.field("dpSiWhy", "si_why", "dp_si_why", this.t("sc_hint_rec_reason"))}${this.field("dpSiOut", "si_out", "dp_si_out", "https://app.example.com/signed-out", ' dir="ltr" inputmode="url"')}</div>${this.area("dpSiBack", "si_back", "dp_si_back", "https://app.example.com/back")}
      <h3>${dpEsc(this.t("dp_si_facts"))}</h3><div class="acl-form">${facts}</div><label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:si|server"${this.ticks.has("si|server") ? " checked" : ""}>${dpEsc(this.t("dp_si_server"))}</label><label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:si|stay"${this.ticks.has("si|stay") ? " checked" : ""}>${dpEsc(this.t("dp_si_stay"))}</label><label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:si|older"${this.ticks.has("si|older") ? " checked" : ""}>${dpEsc(this.t("dp_si_older"))}</label><label class="dp-tick"><input type="checkbox" data-act="of:dp:tick:si|saml"${this.ticks.has("si|saml") ? " checked" : ""}>${dpEsc(this.t("dp_si_saml"))}</label>${this.ticks.has("si|saml") ? `<div class="acl-form">${this.field("dpSiEntity", "si_entity", "dp_si_entity", "https://app.example.com/saml", ' dir="ltr"')}</div><p class="note">${dpEsc(this.t("dp_si_meta", { url: `${ELSEWHERE.issuer}/saml/metadata` }))}</p>` : ""}<div class="acl-acts">${this.btn("sisave", "acl_save", "primary")}</div></section>
      ${had ? this.signinMore(a, had) : ""}${had && had.entity === undefined ? this.box("dp_si_button", `${copyFieldHtml(this.t, { name: this.t("dp_si_button"), value: this.signinCode(link), long: true, cls: "dp-code" })}`) : ""}`;
  }
  /** The style of the ready button and the link itself, to paste as they are. */
  private signinCode(link: string): string { return `${SIGNIN_BUTTON}\n<a class="lynk-continue" href="${dpEsc(link)}">${dpEsc(this.t("dp_si_continue"))}</a>`; }
  private signinSave(a: DevApp, proved: boolean): void {
    const s: ElSetup = { redirects: [...new Set((this.f["si_back"] ?? "").split(/\s+/).filter(Boolean))], purpose: (this.f["si_why"] ?? "").trim(), signOut: (this.f["si_out"] ?? "").trim(), server: this.ticks.has("si|server"), company: (this.f["si_company"] ?? "").trim() || a.name, work: (this.f["si_work"] || "person") as ElSetup["work"], stay: this.ticks.has("si|stay"), older: this.ticks.has("si|older"), ...(this.ticks.has("si|saml") ? { entity: (this.f["si_entity"] ?? "").trim(), work: "work" as const, server: false, stay: false } : {}), facts: Object.fromEntries(EL_FACTS.map((f) => [f, (this.f[`si_${f}`] || "off") as ElWant])) };
    const bad = elProblem(s); if (bad) { this.note = { ok: false, text: this.t(bad === "why" ? "dp_si_bad_why" : bad === "entity" ? "dp_si_bad_entity" : bad === "out" ? "dp_why_url_bad" : "dp_si_bad_back") }; return; }
    if (!proved) { this.prove = "signin"; return; }
    const x = this.spot(a), old = this.si.get(a.id); if (old && x.open) { x.next = s; x.no = false; x.asked = false; this.note = { ok: true, text: this.t("dp_si_next") }; return; }      // an app people already use goes on as it was
    x.no = false; x.asked = false; this.si.set(a.id, s); this.note = { ok: true, text: this.t("dp_saved") }; if (s.server) this.shown = { what: "secret", value: `lks_${devRandom(43)}` };
  }
  private makeKey(env: DevEnv, proved: boolean): void {
    const nets = (this.f["net"] ?? "").split(/[\s,;]+/).filter(Boolean), a = this.app!, own = a.scopes.filter((s) => this.ticks.has(`knew|${s}`)), r = this.X.newKey(a.id, DP_ME, env, proved, { networks: nets, name: this.f["kname"] ?? "", note: this.f["knote"] ?? "", days: Number(this.f["keydays"] || 90), ...(this.f["klist"] ? { net: this.f["klist"] } : {}), scopes: dkScopes(a, this.f["keyuse"] || "read", own) });
    if (this.said(r, "dp_key_made") && r.ok) { this.shown = { what: "key", value: r.key }; for (const k of ["net", "kname", "knote"]) this.f[k] = ""; }
  }
  private rollKey(id: string, proved: boolean): void { const r = this.X.rollKey(this.app!.id, DP_ME, id, proved, Number(this.f["keyhours"] || 24)); if (this.said(r, "dp_key_made") && r.ok) this.desk.close(), this.shown = { what: "key", value: r.key }; }
  private run(repeat: string): void {
    const a = this.app!, r = this.request(a), k = this.X.newKey(a.id, DP_ME, "test", false, { scopes: [r.scope], days: 1, place: this.X.spot(a, r.shop) ? r.shop : null }); if (!k.ok) { this.said(k, "dp_fine"); return; }
    this.last = repeat; this.answer = this.X.call(k.key, r.scope, r.shop, r.method, r.body, r.write ? repeat : "", undefined, `/v1/${r.path}`); a.keys = a.keys.filter((x) => x.id !== k.id);      // the page's own key for one request
  }
  act(a: string): boolean {
    if (!a.startsWith("of:dp:")) return false;
    const [k = "", v = "", ...more] = a.slice(6).split(":"), X = this.X, app = this.app, chosen = (p: string): string[] => [...this.ticks].filter((x) => x.startsWith(`${p}|`)).map((x) => x.slice(p.length + 1)), clear = (p: string): void => { for (const x of [...this.ticks]) if (x.startsWith(`${p}|`)) this.ticks.delete(x); };
    if (k === "dx") { const what = a.slice(9); if (what.startsWith("try:")) { this.f["try_scope"] = what.slice(4); this.f["try_record"] = ""; this.answer = null; this.jump = "dev_try"; return true; } if (what.startsWith("go:")) { this.doc = what.slice(3); this.docs.left(); return true; } const r = this.docs.act(this.dh, this.doc || null, what); if (r?.file && typeof document !== "undefined") docsKeep(r.file); return r !== null; }
    if (k === "tick") { const x = a.slice(11); if (this.ticks.has(x)) this.ticks.delete(x); else this.ticks.add(x); return true; }
    this.note = null; X.currency = this.c.currency(); this.shown = null; if (app) this.more.remember(app.id, DP_ME);
    if (k === "hub") { const go = this.hb.act(v, more.join(":"), DP_ME); if (go) this.jump = go; return go !== null; }
    if (k === "sample") { this.sample(); return true; }
    if (k === "make") { const r = X.create(DP_ME, this.f["name"] ?? "", chosen("make")); if (this.said(r, "dp_made") && r.ok) { this.open = r.app.id; this.f["name"] = ""; clear("make"); } return true; }
    if (k === "hide" || !app) return true;
    switch (k) {
      case "open": this.open = v; break;
      case "switch": { const x = X.app(v); if (x) this.said(X.switchApp(v, DP_ME, !x.on), x.on ? "dp_app_stopped" : "dp_app_on"); break; }
      case "more": if (this.said(X.askMore(app.id, DP_ME, chosen("more")), "dp_asked")) clear("more"); break;
      case "join": if (this.said(X.setRole(app.id, DP_ME, (this.f["who"] ?? "").trim().replace(/^@/, "").toLowerCase(), (this.f["role"] || "developer") as DevRole), "dp_joined")) this.f["who"] = ""; break;
      case "leave": this.said(X.setRole(app.id, DP_ME, v, null), "dp_left"); break;
      case "key": if (v === "live") { if (X.plan === "free") this.said({ ok: false, why: "plan" }, ""); else this.prove = "key"; } else this.makeKey("test", false); break;
      case "rollgo": { const id = this.desk.rolling; if (app.keys.find((x) => x.id === id)?.env === "live") this.prove = id; else this.rollKey(id, false); break; }
      case "cmdgo": case "cmdtip": { this.skip++; if (k === "cmdtip") this.f["cmd"] = this.desk.tip(app, Number(v)); const to = this.desk.type(app, this.spotOf(app)?.id ?? "", this.f["cmd"] ?? ""); this.f["cmd"] = ""; if (X.app(to)) this.open = to; X.deliver(); break; }
      case "goto": this.desk.close(); this.jump = v; break;
      case "rqshow": this.desk.clear(); this.f["rqcode"] = v; this.f["rqhours"] = "24"; this.jump = "dev_requests"; break;
      case "rectry": { const s = app.scopes.find((x) => devWrites(x) && x.slice(0, x.lastIndexOf(".")).replace(":", ".") === v), p = this.spotOf(app), r = p && X.about(app, p.id, more.join(":")); if (!s || !p || !r) break; this.f["try_scope"] = s; this.f["try_shop"] = p.id; this.f["try_record"] = r.record.id; this.answer = null; this.fields(s); this.g.rows = Object.entries(this.bodyFor(s)).filter(([n]) => n in r.record.fields).map(([name]) => ({ name, value: devTypedBack(r.record.fields[name]) })); this.jump = "dev_try"; break; }
      case "appgone": { if (this.si.get(app.id) && this.spot(app).open) { this.note = { ok: false, text: this.t("dp_si_leave_rule") }; break; } const r = X.deleteApp(app.id, DP_ME); if (!r.ok && r.why === "prove") this.prove = "appgone"; else if (this.said(r, "gl_ok_deleted")) this.open = ""; break; }
      case "keyreqs": this.desk.act(app, k, v, more, (r, w) => this.saidAny(r, w), () => undefined); this.jump = "dev_requests"; break;
      case "rqrec": this.f["place"] = v; this.f["record"] = more.join(":"); this.looking = true; this.jump = "dev_record"; break;
      case "rqtry": this.f["try_scope"] = [v, ...more].join(":"); this.f["try_record"] = ""; this.answer = null; this.jump = "dev_try"; break;
      case "proved": { const p = this.prove; this.prove = null; if (p === "handgo" || p?.startsWith("handyes:")) this.desk.more.proved(p, app, (r, w) => this.saidAny(r, w)); else if (p === "key") this.makeKey("live", true); else if (p === "keysave") this.desk.save(app, true, (r, w) => this.saidAny(r, w), () => undefined); else if (p === "pass") this.desk.givePass(app, true, (r, w) => this.saidAny(r, w), () => undefined); else if (p === "netsave") this.desk.saveNet(app, true, (r, w) => this.saidAny(r, w), () => undefined); else if (p === "appgone") { if (this.said(X.deleteApp(app.id, DP_ME, true), "gl_ok_deleted")) this.open = ""; } else if (p === "signin") this.signinSave(app, true); else if (p === "sisecret") { this.shown = { what: "secret", value: `lks_${devRandom(43)}` }; this.note = { ok: true, text: this.t("dp_si_old") }; } else if (p === "sileave") this.spot(app).leaves = X.now() + ELSEWHERE.limits.leave_days * 86400; else if (p) this.rollKey(p, true); break; }
      case "unprove": this.prove = null; break;
      case "stop": this.said(X.stopKey(app.id, DP_ME, v), "dp_key_stopped"); break;
      case "run": this.skip++; this.run(`try-${X.now()}`); break;
      case "again": if (v) { const p = this.spotOf(app); this.looking = false; if (p) this.said(X.resetPlace(app.id, DP_ME, p.id, v), "dp_place_again"); } else if (this.last) { this.skip++; this.run(this.last); } break;
      case "grid": { const n = this.g.act([v, ...more].join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; break; }
      case "fileshow": this.plan = this.files.preview(app, this.f["filetext"] ?? "", this.ticks.has("file|gone")); break;
      case "filedo": { const r = this.plan ? this.files.apply(app.id, DP_ME, this.f["filetext"] ?? "", this.plan.mark, this.ticks.has("file|gone")) : null; if (r && this.said(r, "dp_file_same") && r.ok) { const s = Object.values(r.secrets); if (s.length) this.shown = { what: "secret", value: s.join("\n") }; this.plan = null; this.f["filetext"] = ""; clear("file"); } else this.plan = this.files.preview(app, this.f["filetext"] ?? "", this.ticks.has("file|gone")); break; }
      case "batch": { this.skip++; const r = this.files.start(app.id, DP_ME, this.spotOf(app)?.id ?? "", this.f["batchtext"] ?? ""); this.wrong = r.ok ? r.problems : []; if (!r.ok) this.said(r, "ag_ok_done"); else if (r.job) { for (let i = 0; i < 500 && r.job.state === "waiting"; i++) { this.files.run(app.id, DP_ME); if (r.job.state === "waiting") this.skip++; } this.f["batchtext"] = ""; X.deliver(); } break; }
      case "sisave": this.signinSave(app, false); break;
      case "siproved": { const s = this.spot(app).next ?? this.si.get(app.id); if (s) { this.spot(app).proved = elHosts(s).join(); this.note = { ok: true, text: this.t("of_done") }; } break; }
      case "siplay": { const s = this.spot(app).next ?? this.si.get(app.id), x = this.spot(app), w = (this.f["si_who"] || "yes") as ElSample; if (s) { x.said = elPractise(app.id, s, w, X.now()); x.later = x.signal ? elLater(app.id, w, X.now()) : null; if (!("error" in x.said)) x.tried = true; } break; }
      case "silook": { const x = this.spot(app), s = x.next ?? this.si.get(app.id); if (!s) break; this.skip += ELSEWHERE.limits.look_days * 86400; if (s.purpose.split(/\s+/).length < 3 && s.purpose.length < 20) x.no = true; else { this.si.set(app.id, s); x.next = null; x.open = true; } break; }
      case "siagain": { const x = this.spot(app); x.no = false; x.asked = true; this.note = { ok: true, text: this.t("dp_saved") }; break; }
      case "sisignal": { const v = (this.f["si_signal"] ?? "").trim(); if (v && elProblem({ redirects: ["https://a.example.com/"], purpose: "a good reason", signOut: v, server: true, company: "", work: "person", stay: false, facts: {} })) this.note = { ok: false, text: this.t("dp_why_url_bad") }; else { this.spot(app).signal = v; this.note = { ok: true, text: this.t("dp_saved") }; } break; }
      case "sisecret": case "sileave": this.prove = k; break;
      case "sistay": this.spot(app).leaves = 0; break;
      case "addhook": { const r = X.addHook(app.id, DP_ME, this.f["hookenv"] === "live" ? "live" : "test", this.f["url"] ?? "", chosen("ev"), false, this.f["hdesc"] ?? ""); if (this.said(r, "dp_hook_made") && r.ok) { this.shown = { what: "secret", value: r.secret }; this.f["url"] = ""; clear("ev"); } break; }
      case "secretgo": { const r = X.rollSecret(app.id, DP_ME, this.desk.secret, Number(this.f["sechours"] || 24)); if (this.said(r, "dp_saved") && r.ok) this.desk.secret = "", this.shown = { what: "secret", value: r.secret }; break; }
      case "hook": { const h = app.hooks.find((x) => x.id === v); if (h) this.said(X.switchHook(app.id, DP_ME, v, h.on !== "on"), h.on === "on" ? "dp_is_off" : "dp_is_on"); break; }
      case "resend": { const r = X.resend(app.id, DP_ME, v); if (this.said(r, "dp_resent")) X.deliver(); break; }
      case "happen": { this.skip++; let n = 0; for (const e of new Set(app.hooks.filter((h) => h.env === "live").flatMap((h) => h.events))) { const d = DEV_EVENTS[e]!; this.records++; for (const s of DP_SHOPS) if (X.gives(s.id, app.id).has(`${d.api}:${d.scope}`)) n += X.happened(s.id, e, `sample-${this.records}`, `ev-${s.id}-${this.records}`); } X.deliver(); this.note = n ? { ok: true, text: this.t("dp_happened") } : { ok: false, text: this.t("dp_nobody") }; break; }
      case "place": this.looking = false; this.f["place"] = v; break;
      case "newplace": { const from = this.f["from"] || "shop", copy = X.spot(app, from); const r = X.newPlace(app.id, DP_ME, this.f["pname"] ?? "", copy ? "empty" : from, copy ? from : null); if (this.said(r, "dp_place_made") && r.ok) { this.f["place"] = r.place.id; this.f["pname"] = ""; } break; }
      case "sampleplace": { const r = X.newPlace(app.id, DP_ME, "Corner Shop"); if (this.said(r, "dp_place_made") && r.ok) { this.f["place"] = r.place.id; this.f["record"] = "sample-5"; } break; }
      case "placekey": { const p = this.spotOf(app), r = X.newKey(app.id, DP_ME, "test", false, { place: p?.id ?? null }); if (this.said(r, "dp_key_made") && r.ok) this.shown = { what: "key", value: r.key }; break; }
      case "sure": this.looking = false; this.sure = this.spotOf(app)?.id ?? ""; break;
      case "keep": this.sure = ""; break;
      case "delete": this.said(X.deletePlace(app.id, DP_ME, v), "dp_place_gone"); this.sure = ""; break;
      case "ahead": { const p = this.spotOf(app); if (p && this.said(X.forwardPlace(app.id, DP_ME, p.id, Number(v) * 86400), "dp_moved")) X.deliver(); break; }
      case "inplace": { const p = this.spotOf(app), kind = this.f["kind"] ?? ""; if (!p) break; this.skip++; const r = X.happenIn(app.id, DP_ME, p.id, kind, this.madeUp(kind)); if (r.ok) { this.note = { ok: true, text: this.t("dp_in_done", { id: r.record.id }) }; X.deliver(); } else this.said(r, "dp_in_done"); break; }
      case "agentmake": { const r = this.door.make(app.id, DP_ME, this.f["agname"] ?? "", chosen("agent"), (this.f["aglevel"] || "ask") as DoorLevel, this.spotOf(app)?.id ?? ""); if (this.said(r, "dp_key_made") && r.ok) { this.shown = { what: "key", value: r.key }; this.f["agname"] = ""; this.f["agent"] = r.agent.id; this.agentSaid = null; clear("agent"); } break; }
      case "mkgrid": { const n = this.mkg.act([v, ...more].join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; break; }
      case "mksample": this.mkSample(); break;
      case "mknew": this.mkOpen = ""; this.mkFill(null); break;
      case "mkedit": { const x = this.kit.items.find((y) => y.id === v); if (x) { this.mkOpen = v; this.mkFill(x.p); } break; }
      case "mkgone": this.kit.remove(v); if (this.mkOpen === v) { this.mkOpen = ""; this.mkFill(null); } break;
      case "mktest": { const x = this.kit.save(this.mkTyped(), this.mkOpen); if (x) { this.mkOpen = x.id; const ok = this.kit.test(x.id); this.note = ok ? { ok: true, text: this.t("fw_test_pass") } : { ok: false, text: this.t("bu_p_failed") }; } break; }
      case "mksend": { const x = this.kit.save(this.mkTyped(), this.mkOpen); this.note = x && this.kit.send(x.id) ? { ok: true, text: this.t("hb_sent", { n: DP_HUB.people.answer_days }) } : { ok: false, text: this.t("bu_p_failed") }; break; }
      case "rgrid": { const n = this.rg.act([v, ...more].join(":")); if (n > 0) this.note = { ok: true, text: this.t("of_grid_added", { n }) }; break; }
      case "rulemake": {
        const fields = Object.fromEntries(this.rg.filled().filter((r) => r["name"]!.trim()).map((r) => [r["name"]!.trim(), devTyped(r["value"]!.trim())]));
        const r = this.rules.make(app.id, DP_ME, this.f["rulekey"] ?? "", { name: this.f["rulename"] ?? "", when: this.f["rulewhen"] ?? "", do: this.f["ruledo"] ?? "", how: this.f["rulehow"] ?? "make", fields }); if (this.said(r, "dp_rule_made")) { this.f["rulename"] = ""; this.ruleFor = ""; } break;
      }
      case "ruleset": { const r = app.rules.find((x) => x.id === v); if (r) this.said(this.rules.set(app.id, DP_ME, v, !r.on), "dp_saved"); break; }
      case "rulegone": this.said(this.rules.remove(app.id, DP_ME, v), "dp_saved"); break;
      case "ruleplay": this.rulePlay(app); break;
      case "ruleyes": case "ruleno": this.said(this.rules.allow(this.f["shop"] || DP_SHOPS[0]!.id, v, more[0] ?? "", k === "ruleyes"), k === "ruleyes" ? "dp_allowed" : "dp_denied"); break;
      case "agentread": this.agentDoes(app, "_list"); break;
      case "agentask": this.agentDoes(app, "_make"); break;
      case "agentyes": case "agentno": { this.skip++; const r = this.door.decide(app.id, DP_ME, v, Number(more[0]), k === "agentyes"); if (r.ok) { this.note = r.state === "failed" ? { ok: false, text: this.why((r.answer as { error: { code: string } }).error.code) } : { ok: true, text: this.t(r.state === "done" ? "dp_fine" : "ag_out_refused") }; X.deliver(); } else this.said(r, "ag_ok_done"); break; }
      case "agentstop": { const g = app.agents.find((x) => x.id === v); if (g) this.said(g.on ? this.door.stop(app.id, DP_ME, v) : this.door.start(app.id, DP_ME, v), g.on ? "ag_ok_stopped" : "ag_ok_restarted"); break; }
      case "agentgone": this.said(this.door.remove(app.id, DP_ME, v), "dp_saved"); this.agentSaid = null; break;
      case "look": this.f["record"] = v; this.looking = true; break;
      case "find": { const p = this.spotOf(app), id = (this.f["record"] ?? "").trim(); if (p && !X.about(app, p.id, id)) this.note = { ok: false, text: this.t("dp_x_not_found") }; break; }
      case "server": X.server = X.server === 200 ? 503 : 200; this.note = { ok: true, text: this.t(X.server === 200 ? "dp_server_up" : "dp_server_down") }; break;
      case "later": for (let i = 0; i < 12; i++) { this.skip += 3600; X.deliver(); } this.note = { ok: true, text: this.t("dp_later_done") }; break;
      case "cap": { const m = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec((this.f["cap"] ?? "").trim()); if (this.said(X.setCap(m ? Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0")) : NaN), "dp_saved")) this.f["cap"] = ""; break; }
      case "nocap": this.said(X.setCap(null), "dp_saved"); break;
      case "allow": case "deny": this.said(X.allow(this.f["shop"] || DP_SHOPS[0]!.id, v, more.join(":"), k === "allow"), k === "allow" ? "dp_allowed" : "dp_denied"); break;
      default: return this.desk.act(app, k, v, more, (r, w) => this.saidAny(r, w), (what) => { this.prove = what; }) ?? false;
    }
    return true;
  }
  private saidAny(r: { ok: boolean; why?: string }, word: string): boolean { return this.said(r as DevDone<object>, word); }
  input(key: string, value: string): boolean {
    if (!key.startsWith("of:dp:")) return false;
    const k = key.slice(6);
    if (k.startsWith("dx:")) { const r = this.docs.input(this.dh, k.slice(3), value), el = r === "found" && typeof document !== "undefined" ? document.getElementById("dxFound") : null; if (el) el.innerHTML = this.docs.found(this.dh); return r === "draw"; }
    if (k.startsWith("grid:")) { this.g.input(k.slice(5), value); this.follow(); return false; }
    if (k.startsWith("mkgrid:")) { this.mkg.input(k.slice(7), value); return false; }
    if (k.startsWith("rgrid:")) { this.rg.input(k.slice(6), value); return false; }
    if (k.startsWith("f:")) { const n = k.slice(2); this.f[n] = value; if (n === "app") { this.open = value; this.answer = null; } if (n === "try_scope" || n === "try_shop") { this.answer = null; this.last = ""; if (n === "try_scope") this.f["try_record"] = ""; } if (n === "try_record") this.follow(); return ["app", "shop", "try_scope", "try_shop", "lang", "make_api", "more_api", "role", "place", "kind", "from", "hookenv", "agent", "aglevel", "rulekey", "rulewhen", "ruledo", "rulehow", "keyuse", "rqhours", "rqres", "rqmethod", "rqscope", "rqcode", "rqkey", "rqshop"].includes(n) || /^n[ts]_/.test(n) || this.hb.redraws(n); }
    return false;
  }
}
const DEVELOPERS_HOST = "api.lynkomni.com";
/** The three totals with their words; a total from 1 to 4 is null, so nobody is recognised. */
export const dvFigures = (c?: { started: number; yes: number; no: number }): (readonly [string, number | null])[] => ([["ag_log_started", c?.started ?? 0], ["fb_yes", c?.yes ?? 0], ["fb_no", c?.no ?? 0]] as const).map(([w, n]) => [w, n > 0 && n < ELSEWHERE.limits.small_group ? null : n] as const);
