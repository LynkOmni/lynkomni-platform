/** Partner Hub Connect (PROVIDER DIRECTORY UPDATE, master blueprint 105; build table 105.7, section 5): LynkOmni's own staff
 *  screen at staff.lynkomni.com/partner-hub/connect, in a browser on a staff laptop. A partner manager finds who can provide a
 *  service in a country (widest coverage first, else the country's authority, else the gap's reason), sends the ready request,
 *  pastes the keys the provider gave (they go to the secret store and are never shown again), tests in the provider's sandbox,
 *  records the signed contract, and two different people approve going live; Unplug revokes the keys. Each person signs in with
 *  their own staff PIN; only partner managers, security reviewers and the owner act, and every step is written to the audit log
 *  without a key. The steps are the same as services/partner_connections.py (contract/vectors/partnerhub.v1.json). */
import { PageWait } from "../../../ts/src/placeholder.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, panelChange, panelHtml, stateButtons, pageWaiting } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { hardwareNoneHtml, turnFixedHtml } from "../../../ts/src/devicenote.js";
import { noticeHtml, wireNotices } from "../../../ts/src/errorbox.js";
import { eyeFieldHtml, eyeWords } from "../../../ts/src/eye.js";
import type { Notice } from "../../../ts/src/errorbox.js";
import { DeviceMode, deviceChoiceHtml } from "../../../ts/src/devicemode.js";
import { DEVICES } from "../../../ts/src/interfaces.generated.js";
import { StaffGate, StaffLock } from "../../../ts/src/devicekit.js";
import { brandMark } from "../../../ts/src/brand.js";
import { watchNames } from "../../../ts/src/names.js";
import { HubConnections, PARTS, find, partsOf, requestMessage, slotCountries } from "../../../ts/src/partnerhub.js";
import type { Env, HubBox, HubData, HubProvider, HubResult, HubSection, HubWay } from "../../../ts/src/partnerhub.js";
import { HUB_RULES } from "../../../ts/src/partnerhub.generated.js";
import { PartnerRoutes, pwLacking, pwMay } from "../../../ts/src/partnerwatch.js";
import { hwAct, hwInput, hwPapersHtml, hwRoutesHtml, hwScoresHtml, newHwView } from "../../../ts/src/partnerwatchview.js";
import type { HwData, HwLook, HwTab } from "../../../ts/src/partnerwatchview.js";
import { LeaveGuard, ScreenTrail, wireBrowserBar } from "../../../ts/src/history.js";
import { HISTORY_RULES } from "../../../ts/src/history.generated.js";

declare const DATA: Build & { partnerHub: HubData };
type Tab = "connect" | "coverage" | "services" | HwTab;
const HUB_TABS: readonly Tab[] = ["services", "connect", "coverage", "papers", "routes", "scores"];
const S: PanelState & { tab: Tab; slot: string; place: string; conn: number; env: Env; msg: Notice | null; typed: Record<string, string>; contract: string; reason: string; copied: boolean; section: string; again: string[]; own: { name: string; docs: string } } =
  { online: true, fail: false, type: "shop", tier: "max", country: "", realUser: false, practice: false, dark: false, lang: "en",
    tab: "services", section: "general", again: [], own: { name: "", docs: "" }, slot: "momo_mtn", place: "RW", conn: 0, env: "test", msg: null, typed: {}, contract: "", reason: "", copied: false };
const cleared = (): void => { S.typed = {}; S.again = []; };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, () => "", t("no_events")); });
const WAIT = new PageWait();
const HD = DATA.partnerHub;
/** The example in the contract box: a well-formed LynkFiles document id (core/ids.py, check digit included), the same in every language. */
const SAMPLE_DOC = "LODOC-4820-5137-3967";
/** The Partner Hub's staff (samples only: a real staff laptop keeps a slow salted hash). 1590 is the duress PIN: the screen looks the
 *  same while the alert leaves silently. Support may look but never act, so the role check shows. */
const STAFF = new StaffLock([
  { person: "s1", name: "Ana", role: "partner_manager", pin: "2468", duress: "1590" },
  { person: "s2", name: "Ben", role: "security_reviewer", pin: "1357" },
  { person: "s3", name: "Grace", role: "owner", pin: "4719" },
  { person: "s4", name: "Cleo", role: "support", pin: "8024" },
  { person: "s5", name: "Lea", role: "legal_reviewer", pin: "6350" },
]);
const GATE = new StaffGate(STAFF, { t, icon: (id) => icon(id), device: "partner-hub", online: () => S.online, redraw: () => draw(),
  emit: (type, payload, origin) => { LOG.emit(type, payload, origin); }, onLock: () => TRAIL?.clear("staff_lock") });
const DM = new DeviceMode(DEVICES, "computer", "non_touch");   // a staff laptop: mouse and keyboard, or a touch screen
const CONNS = new HubConnections(HUB_RULES, (id) => HD.providers.find((p) => p.id === id), undefined, (sl) => slotOf(sl)?.built === true,
  (sl, c) => { const f = find(HD, sl, c); return f.kind === "none" ? "not_covered" : f.kind === "gap" && (f.reason === "sanctions" || f.reason === "no_residents") ? "sanctions" : null; });
/** Partners already connected (samples: a number instead of a company, made-up figures): papers, who takes the next request, scorecards. */
const minute = (): number => Math.floor(Date.now() / 60_000), today = (): number => Math.floor(minute() / 1440);
const paper = (inDays: number, signed: string, by = "s1") => ({ ends: inDays ? today() + inDays : 0, by, signed, document: SAMPLE_DOC });
const fig = (requests: number, answered: number, in_time: number, money_right: number, troubles: number, promises_kept: number, sudden_changes: number) => ({ requests, answered, in_time, money_rows: 900, money_right, troubles, promises: 12, promises_kept, sudden_changes });
const AGE = "age_id_check|RW", BACK = "six_background_checks|KE";
const HW: HwData = { month: { [AGE]: 2400, [BACK]: 1800 }, routes: new PartnerRoutes({ p1: AGE, p2: AGE, p3: BACK, p4: BACK }), partners: [
  { id: "p1", n: 1, live: true, papers: { licence: paper(400, "s5"), contract: paper(640, "s5"), data_terms: paper(0, "s2"), insurance: paper(-3, "s5") }, figures: fig(2100, 2016, 1890, 893, 12, 9, 2), before: 92, decided: "" },
  { id: "p2", n: 2, live: true, papers: { licence: paper(20, "s5"), contract: paper(210, "s5"), data_terms: paper(0, "s2") }, figures: fig(300, 299, 295, 900, 1, 12, 0), before: 88, decided: "" },
  { id: "p3", n: 3, live: true, papers: { licence: paper(150, "s5"), contract: paper(45, "s5"), data_terms: paper(0, "s2") }, figures: fig(1790, 1779, 1722, 900, 6, 12, 1), before: null, decided: "" },
  { id: "p4", n: 4, live: true, papers: { licence: paper(330, ""), contract: paper(330, "s5"), data_terms: paper(0, "", "s3") }, figures: { ...fig(12, 12, 12, 0, 0, 0, 0), money_rows: 0, promises: 0 }, before: null, decided: "" }] };
HW.routes.facts = { p1: { price: 110, speed: 2400, finished_bp: 9300 }, p2: { price: 95, speed: 1800, finished_bp: 9500 } };
HW.routes.propose(AGE, ["p1", "p2"], "order", "s1"); HW.routes.approve(AGE, "s2");
for (let n = 0; n < 5; n++) HW.routes.answer("p1", minute() - 6, "silent");       // partner 1 stopped answering a moment ago: partner 2 took over
const HV = newHwView("p1");
const HL: HwLook = { t, esc, get lang() { return W.htmlLang(); }, icon: (id) => icon(id), service: (slot) => t(`hub_slot_${slot}`), country: (code) => regionName(code), person: (id) => STAFF.find(id)?.name ?? id };
/** A connection made here joins the others: its contract is its first paper, and it takes requests once it is live. */
function joinWatch(id: number): void {
  const c = CONNS.get(id); if (!c) return;
  const key = `c${id}`, p = HW.partners.find((x) => x.id === key) ?? { id: key, n: HW.partners.length + 1, name: CONNS.provider(c.provider)?.name ?? c.provider, live: false, papers: {}, figures: { ...fig(0, 0, 0, 0, 0, 0, 0), money_rows: 0, promises: 0 }, before: null, decided: "" as const };
  if (!HW.partners.includes(p)) { HW.partners.push(p); (HW.routes.conns as Record<string, string>)[key] = `${c.slot}|${c.country}`; HV.on = key; }
  p.live = c.step === "live";
  if (c.contractRef && !p.papers.contract) p.papers.contract = { ends: 0, by: me().staff, signed: "", document: c.contractRef };
}
CONNS.lacking = (id) => pwLacking(HW.partners.find((p) => p.id === `c${id}`)?.papers ?? {}, today()).length > 0;
const me = (): { staff: string; role: string } => ({ staff: GATE.me()?.person ?? "", role: GATE.role() });
const slotOf = (id: string) => HD.slots.find((s) => s.id === id);
const regionName = (code: string): string => { try { return new Intl.DisplayNames([W.htmlLang()], { type: "region" }).of(code) ?? code; } catch { return code; } };
const conn = () => CONNS.get(S.conn);

/** How each refusal is fixed: a button that does it, or one that takes the person to the field (errorbox: never an error without a fix). */
const FIX: Record<string, { label: string; act?: string; focus?: string }> = {
  bad_value: { label: "hub_replace", focus: "hubKeys" }, mapping_first: { label: "hub_find", act: "hub:new" },
  unknown_key: { label: "hub_save_key", focus: "hubKeys" }, empty_key: { label: "hub_save_key", focus: "hubKeys" }, keys_missing: { label: "hub_env_test", act: "hub:env:test" },
  test_first: { label: "hub_test_sandbox", act: "hub:test:test" }, contract_ref_missing: { label: "hub_contract_label", focus: "hubContract" }, contract_first: { label: "hub_contract_label", focus: "hubContract" },
  live_test_first: { label: "hub_env_live", act: "hub:env:live" }, same_person: { label: "dk_lock", act: "gate:lock" }, reason_missing: { label: "hub_reason", focus: "hubReason" },
  papers_first: { label: "hub_papers", act: "tab:papers" }, unplugged: { label: "hub_find", act: "hub:new" }, not_staff: { label: "dk_lock", act: "gate:lock" },
};
/** Turns a step's answer into the one message the screen shows (errorbox: where, why and how to fix). */
function hubAnswer(r: HubResult, ok?: string): void {
  const code = (r["error"] as string | undefined) ?? (r["ok"] === false ? (r["detail"] === "provider_said_no" ? "test_failed" : r["detail"] as string) : "");
  const f = FIX[code];
  const fix = f ? (f.act ? { label: t(f.label), act: f.act } : { label: t(f.label), focus: f.focus! }) : undefined;
  if (code === "test_failed") S.msg = { level: "warning", text: t("hub_test_failed"), fix: { label: t("hub_test_sandbox"), act: "hub:test:test" } };
  else if (code === "mapping_first") S.msg = { level: "info", text: t("hub_err_mapping_first") };
  else if (r["ok"] === true && r["detail"] === "partly") S.msg = { level: "info", text: t("hub_test_partly") };
  else if (code) S.msg = fix ? { level: "error", text: t(`hub_err_${code}`), fix } : { level: "error", text: t(`hub_err_${code}`), how: t(`hub_err_${code}`) };
  else S.msg = ok ? { level: "success", text: t(ok) } : null;
  if (!code && r["step"]) LOG.emit("PartnerConnectionStep", { step: r["step"], slot: conn()?.slot, country: conn()?.country }, "server");
}

function act(a: string): void {
  if (GATE.act(a)) return;
  if (hwAct(HW, HV, t, me(), minute(), a, (type, payload) => LOG.emit(type, payload, "server"), S.fail ? "silent" : "ok")) { draw(); return; }
  const [k = "", v = ""] = a.split(":").slice(1);
  const u = me();
  if (a.startsWith("tab:")) { S.tab = HUB_TABS.find((x) => a === `tab:${x}`) ?? "connect"; S.msg = HV.msg = null; }
  else if (k === "section") { S.section = v; TOP = true; }
  else if (k === "slot") { S.slot = v; S.tab = "connect"; S.conn = 0; S.msg = null; TOP = true; }
  else if (k === "again") { S.again = [...S.again, v]; }
  else if (k === "own") {
    const f = find(HD, S.slot, S.place), r = CONNS.addProvider(u.staff, u.role, S.own.name, S.own.docs, S.slot, S.place, f.kind === "providers" ? f.providers : []);
    if (r["provider"]) { S.own = { name: "", docs: "" }; const n = CONNS.start(u.staff, u.role, r["provider"] as string, S.slot, S.place); if (n["connection"]) S.conn = n["connection"] as number; cleared(); hubAnswer(n); }
    else if (r["error"] === "bad_value") S.msg = { level: "error", text: t("hub_err_bad_value"), fix: S.own.name.trim() ? { label: t("hub_docs"), focus: "hubOwnDocs" } : { label: t("hub_new_name"), focus: "hubOwnName" } };
    else hubAnswer(r);
  }
  else if (k === "start") { const r = CONNS.start(u.staff, u.role, v, S.slot, S.place); if (r["connection"]) { S.conn = r["connection"] as number; cleared(); } hubAnswer(r); }
  else if (k === "env") { S.env = v === "live" ? "live" : "test"; cleared(); }
  else if (k === "save") {   // one Save for every box: what is right is kept, what is not stays to be mended
    const c = conn(), done = new Set(Object.keys(c?.refs[S.env] ?? {}).filter((x) => !S.again.includes(x))), typed = CONNS.boxes(S.conn).filter((f) => !done.has(f.id) && S.typed[f.id]);
    let bad: HubResult | null = null, badId = "", good: HubResult = { error: "empty_key" };
    for (const f of typed) {
      const r = CONNS.addKeys(u.staff, u.role, S.conn, S.env, { [f.id]: (S.typed[f.id] ?? "").trim() });
      if (r["step"]) { good = r; delete S.typed[f.id]; S.again = S.again.filter((x) => x !== f.id); } else { if (!bad) { bad = r; badId = f.id; } if (f.kind === "secret") delete S.typed[f.id]; }
    }
    if (bad?.["error"] === "bad_value") S.msg = { level: "error", text: t("hub_err_bad_value"), field: badId, fix: { label: badId, focus: `hubKey-${badId}` } };
    else hubAnswer(bad ?? good, "hub_added");
  }
  else if (k === "test") { const r = CONNS.test(u.staff, u.role, S.conn, v === "live" ? "live" : "test", { ok: !S.fail, detail: S.fail ? "provider_said_no" : wayOf(conn())?.test && !(wayOf(conn())!.test === "call") ? "partly" : "ok" }); hubAnswer(r, "hub_test_ok"); }
  else if (k === "contract") { const r = CONNS.contract(u.staff, u.role, S.conn, S.contract.trim()); joinWatch(S.conn); hubAnswer(r); }
  else if (k === "approve") { const r = CONNS.approve(u.staff, u.role, S.conn); joinWatch(S.conn); hubAnswer(r, r["step"] === "live" ? "hub_live_now" : undefined); }
  else if (k === "unplug") { const r = CONNS.unplug(u.staff, u.role, S.conn, S.reason.trim()); joinWatch(S.conn); hubAnswer(r, "hub_unplugged"); }
  else if (k === "new") { S.conn = 0; S.msg = null; }
  else if (k === "copy") { const c = conn(), p = c && CONNS.provider(c.provider), sl = c && slotOf(c.slot); if (p && sl) void navigator.clipboard?.writeText(requestMessage(p, sl, c.country).message).catch(() => undefined); S.copied = true; }
  else return;
  draw();
}

/** The page starts at its top after a move to another section or service. */
let TOP = false;
const wayOf = (c: ReturnType<typeof conn>): HubWay | undefined => (c && !CONNS.provider(c.provider)?.connector ? HUB_RULES.ways.find((w) => w.id === c.way) : undefined);
/** A way's name: the protocol's own name, or words for the ways that have none. */
const wayName = (id: string): string => HUB_RULES.ways.find((w) => w.id === id)?.label ?? t(`hub_way_${id}`);
const waysLine = (p: HubProvider): string => p.ways.map(wayName).join(" · ");
const sectionName = (s: HubSection): string => s.name ?? t("hub_general");
const partWord = (p: string): string => t(`hub_p_${p}`);
function providerCard(p: HubProvider, first: boolean): string {
  return `<li class="hub-card"><div class="hub-row"><strong>${esc(p.name)}</strong>${first ? `<span class="chip">${esc(t("hub_widest"))}</span>` : ""}</div>
    <p class="hub-meta">${esc(t("hub_covers", { n: p.countries }))} · ${esc(t(`hub_route_${p.route}`))} · ${esc(t(`hub_sandbox_${p.sandbox}`))} · ${esc(t(`hub_cost_${p.cost}`))}</p>
    <p class="hub-meta">${icon(p.connector ? "ui-check" : "ui-info")}<span>${esc(p.connector ? t("hub_connector_ready") : `${t("hub_way")}: ${waysLine(p)}`)}</span></p>
    <button type="button" class="btn" data-act="hub:start:${esc(p.id)}">${esc(t("hub_connect"))}</button></li>`;
}
function findHtml(): string {
  const slots = HD.slots.map((s) => `<option value="${esc(s.id)}"${s.id === S.slot ? " selected" : ""}>${esc(t(`hub_slot_${s.id}`))}</option>`).join("");
  const sl = slotOf(S.slot);
  const places = (sl ? slotCountries(sl) : []).map((c) => [c, regionName(c)] as const).sort((a, b) => a[1].localeCompare(b[1], W.htmlLang()));
  const f = find(HD, S.slot, S.place);
  const own = CONNS.ownFor(S.slot, S.place), shut = CONNS.closed(S.slot, S.place) !== null;
  const result = f.kind === "providers" || own.length ? `<ol class="hub-list">${own.map((p) => providerCard(p, false)).join("")}${f.kind === "providers" ? f.providers.map((p, i) => providerCard(p, i === 0)).join("") : ""}</ol>`
    : f.kind === "authority" ? noticeHtml(t, { level: "info", text: t("hub_authority", { name: f.name }) })
    : f.kind === "gap" ? noticeHtml(t, { level: "info", text: t(`hub_gap_${f.reason}`) })
    : noticeHtml(t, { level: "info", text: t("hub_none") });
  return `<section class="hub-pane" aria-labelledby="hubFind"><h2 id="hubFind">${esc(t("hub_find"))}</h2>
    <label class="field"><span>${esc(t("hub_service"))}</span><select data-in="hub:slot">${slots}</select></label>
    <label class="field"><span>${esc(t("hub_country"))}</span><select data-in="hub:place">${places.map(([c, n]) => `<option value="${c}"${c === S.place ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
    <div data-wait-area data-shape="list">${result}</div>${shut ? "" : `<article class="hub-card"><h3>${esc(t("hub_new_provider"))}</h3>
      <label class="field"><span>${esc(t("hub_new_name"))}</span><input type="text" id="hubOwnName" aria-label="${esc(t("hub_new_name"))}" maxlength="80" data-in="hub:ownname" value="${esc(S.own.name)}" placeholder="${esc(t("hub_hint_name"))}" autocomplete="off"></label>
      <label class="field"><span>${esc(t("hub_docs"))}</span><input type="url" id="hubOwnDocs" aria-label="${esc(t("hub_docs"))}" dir="ltr" data-in="hub:owndocs" value="${esc(S.own.docs)}" placeholder="https://docs.example.com" autocomplete="off"></label>
      <button type="button" class="btn ghost" data-act="hub:own">${esc(t("hub_new_provider"))}</button></article>`}</section>`;
}
function stepsHtml(): string {
  const c = conn(), st = partsOf(c);
  return `<ol class="hub-steps">${PARTS.map((p, i) => `<li class="hub-step ${st[p]}"><span class="hub-n">${i + 1}</span><span>${esc(partWord(p))}</span><span class="hub-st">${esc(t(`hub_${st[p]}`))}</span></li>`).join("")}</ol>`;
}
function connHtml(): string {
  const c = conn();
  if (!c) return `<section class="hub-pane">${stepsHtml()}<p class="hub-empty">${esc(t("hub_empty"))}</p></section>`;
  const p = CONNS.provider(c.provider)!, sl = slotOf(c.slot)!, rq = requestMessage(p, sl, c.country), v = CONNS.view(c.id)!;
  const added = new Set(v.keys[S.env] ?? []);
  const box = (f: HubBox): string => f.kind === "secret"
    ? eyeFieldHtml(t, { id: `hubKey-${f.id}`, words: eyeWords(t, f.id), attrs: `aria-label="${esc(f.id)}" autocomplete="off" data-in="hub:key:${esc(f.id)}" value=""` })
    : `<input type="text" id="hubKey-${esc(f.id)}" aria-label="${esc(f.id)}" dir="ltr" autocomplete="off" spellcheck="false" data-in="hub:key:${esc(f.id)}" placeholder="${esc(f.sample ?? "")}" value="${esc(S.typed[f.id] ?? "")}">`;
  const w = wayOf(c), opts = (all: readonly string[], on: string, name: (x: string) => string): string => all.map((x) => `<option value="${esc(x)}"${x === on ? " selected" : ""}>${esc(name(x))}</option>`).join("");
  const chooser = w ? `<label class="field"><span>${esc(t("hub_way"))}</span><select data-in="hub:way">${opts(p.ways, c.way, wayName)}</select></label>${w.auth && !p.auth ? `<label class="field"><span>${esc(partWord("keys"))}</span><select data-in="hub:auth">${opts(Object.keys(HUB_RULES.auth), c.auth, (x) => x.replace(/_/g, " "))}</select></label>` : ""}<p class="hub-meta">${esc(t("hub_way_note"))}</p>` : "";
  const keyRows = CONNS.boxes(c.id).map((f) => { const k = f.id; return added.has(k) && !S.again.includes(k)
    ? `<li class="hub-key"><code>${esc(k)}</code><span class="chip">${icon("ui-check")}<span>${esc(t("hub_added"))}</span></span>${c.step === "unplugged" ? "" : `<button type="button" class="btn ghost" data-act="hub:again:${esc(k)}">${esc(t("hub_replace"))}</button>`}</li>`
    : `<li class="hub-key"><label class="field"><span><code>${esc(k)}</code></span>${box(f)}</label></li>`; }).join(""), toSave = CONNS.boxes(c.id).some((f) => !added.has(f.id) || S.again.includes(f.id));
  const live = c.step === "live", gone = c.step === "unplugged";
  return `<section class="hub-pane" aria-labelledby="hubConn"><h2 id="hubConn">${esc(p.name)} · ${esc(t(`hub_slot_${sl.id}`))} · ${esc(regionName(c.country))}</h2>${stepsHtml()}
    <article class="hub-block"><h3>${esc(partWord("request"))}</h3>
      <dl class="hub-dl"><dt>${esc(t("hub_signup"))}</dt><dd><code>${esc(p.signup ?? "")}</code> · ${esc(t(`hub_route_${p.route}`))}</dd><dt>${esc(t("hub_docs"))}</dt><dd><code>${esc(p.docs)}</code></dd>
      <dt>${esc(t("hub_who_pays"))}</dt><dd>${esc(t(`hub_pays_${sl.who_pays}`))}</dd><dt>${esc(t("hub_ask"))}</dt><dd><ul lang="en" dir="ltr">${rq.asks.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></dd></dl>
      <p class="hub-label">${esc(t("hub_message"))}</p><pre class="hub-msg" lang="en" dir="ltr">${esc(rq.message)}</pre>
      <button type="button" class="btn ghost" data-act="hub:copy">${icon("ui-copy")}<span>${esc(t(S.copied ? "hub_copied" : "hub_copy"))}</span></button></article>
    <article class="hub-block"><h3>${esc(partWord("keys"))}</h3>${chooser}<p class="hub-meta">${icon("ui-lock")}<span>${esc(t("hub_keys_note"))}</span></p>
      <div class="hub-seg" role="group"><button type="button" class="btn ${S.env === "test" ? "" : "ghost"}" aria-pressed="${S.env === "test"}" data-act="hub:env:test">${esc(t("hub_env_test"))}</button><button type="button" class="btn ${S.env === "live" ? "" : "ghost"}" aria-pressed="${S.env === "live"}" data-act="hub:env:live">${esc(t("hub_env_live"))}</button></div>
      <ul class="hub-keys" id="hubKeys" tabindex="-1">${keyRows}</ul>${toSave && c.step !== "unplugged" ? `<button type="button" class="btn" data-act="hub:save">${esc(t("hub_save_key"))}</button>` : ""}</article>
    <article class="hub-block"><h3>${esc(partWord("test"))}</h3><div class="hub-actions"><button type="button" class="btn" data-act="hub:test:test">${esc(t("hub_test_sandbox"))}</button><button type="button" class="btn ghost" data-act="hub:test:live">${esc(t("hub_test_live"))}</button></div></article>
    <article class="hub-block"><h3>${esc(partWord("contract"))}</h3><label class="field"><span>${esc(t("hub_contract_label"))}</span><input type="text" id="hubContract" aria-label="${esc(t("hub_contract_label"))}" data-in="hub:contract" value="${esc(S.contract)}" placeholder="${SAMPLE_DOC}" autocomplete="off"></label>
      <button type="button" class="btn" data-act="hub:contract">${esc(t("hub_record"))}</button></article>
    <article class="hub-block"><h3>${esc(partWord("approve"))}</h3><p class="hub-meta">${esc(t("hub_approvals", { n: v.approvals }))}</p><p class="hub-meta">${esc(t("hub_second"))}</p>
      <button type="button" class="btn" data-act="hub:approve">${esc(t("hub_approve"))}</button></article>
    <article class="hub-block"><h3>${esc(partWord("live"))}</h3>${live ? noticeHtml(t, { level: "success", text: t("hub_live_now") }) : gone ? noticeHtml(t, { level: "info", text: t("hub_unplugged") }) : ""}
      ${gone ? "" : `<label class="field"><span>${esc(t("hub_reason"))}</span><input type="text" id="hubReason" aria-label="${esc(t("hub_reason"))}" data-in="hub:reason" value="${esc(S.reason)}" placeholder="${esc(t("hub_hint_reason"))}" autocomplete="off"></label><button type="button" class="btn danger" data-act="hub:unplug">${esc(t("hub_unplug"))}</button>`}</article>
    <article class="hub-block"><h3>${esc(t("hub_audit"))}</h3><ol class="hub-audit">${CONNS.auditOf(c.id).map((l) => `<li><span>${esc(C.clock(l.at))}</span><span>${esc(STAFF.find(l.staff)?.name ?? l.staff)}</span><span>${esc(l.action === "choose_way" ? `${t("hub_way")}: ${wayName(l.detail)}` : t(`hub_act_${l.action}`))}</span></li>`).join("")}</ol></article></section>`;
}
/** The portal in sections: general use, then every service with the providers for each thing it needs in the chosen country. */
function servicesHtml(): string {
  const sec = HD.sections.find((x) => x.id === S.section) ?? HD.sections[0]!;
  const places = [...new Set(HD.slots.flatMap(slotCountries))].map((c) => [c, regionName(c)] as const).sort((a, b) => a[1].localeCompare(b[1], W.htmlLang()));
  const card = (id: string): string => {
    const f = find(HD, id, S.place), names = [...CONNS.ownFor(id, S.place), ...(f.kind === "providers" ? f.providers : [])].map((p) => p.name), live = CONNS.isLive(id, S.place);
    const who = names.length ? `<ul class="hub-names">${names.slice(0, 6).map((n) => `<li class="chip">${esc(n)}</li>`).join("")}${names.length > 6 ? `<li class="chip">+${esc(new Intl.NumberFormat(C.locale()).format(names.length - 6))}</li>` : ""}</ul>`
      : `<p class="hub-meta">${esc(f.kind === "authority" ? t("hub_authority", { name: f.name }) : f.kind === "gap" ? t(`hub_gap_${f.reason}`) : t("hub_none"))}</p>`;
    return `<li class="hub-card"><div class="hub-row"><strong>${esc(t(`hub_slot_${id}`))}</strong>${live ? `<span class="chip">${icon("ui-check")}<span>${esc(partWord("live"))}</span></span>` : ""}</div>${who}${f.kind === "none" ? "" : `<button type="button" class="btn" data-act="hub:slot:${esc(id)}">${esc(t("hub_connect"))}</button>`}</li>`;
  };
  const body = sec.slots.length ? `<ul class="hub-cards">${sec.slots.map(card).join("")}</ul>` : "";
  const shared = sec.id === "general" ? "" : `<button type="button" class="btn ghost" data-act="hub:section:general">${esc(t("hub_general"))}</button>`;
  return `<div class="hub-secs"><div class="hub-pane"><label class="field"><span>${esc(t("hub_country"))}</span><select data-in="hub:place">${places.map(([c, n]) => `<option value="${c}"${c === S.place ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></label>
    <nav class="hub-secnav" aria-label="${esc(t("hub_services"))}" data-order="alpha" data-menu="hub-services">${HD.sections.map((x) => `<button type="button" class="tab${x.id === sec.id ? " on" : ""}" aria-current="${x.id === sec.id ? "true" : "false"}" data-label="${esc(sectionName(x))}"${x.id === "general" ? ' data-place="first"' : ""} data-act="hub:section:${esc(x.id)}">${esc(sectionName(x))}</button>`).join("")}</nav></div>
    <section class="hub-pane" aria-labelledby="hubSec"><h2 id="hubSec">${esc(sectionName(sec))}</h2><div data-wait-area data-shape="list">${body}</div>${sec.slots.length ? "" : `<p class="hub-empty">${esc(t("hub_only_general"))}</p>`}${shared}</section></div>`;
}
function coverageHtml(): string {
  const order = ["provider", "authority", ...HUB_RULES.gap_reasons.map((r) => `gap:${r}`)];
  const total = order.reduce((n, k) => n + (HD.tally[k] ?? 0), 0);
  const fmt = new Intl.NumberFormat(C.locale());
  return `<section class="hub-pane" aria-labelledby="hubTally"><h2 id="hubTally">${esc(t("hub_tally"))}</h2><ul class="hub-tally">${order.map((k) => {
    const n = HD.tally[k] ?? 0, label = k === "provider" ? t("hub_k_provider") : k === "authority" ? t("hub_k_authority") : t(`hub_gap_${k.slice(4)}`);
    return `<li><span class="hub-track"><span class="hub-bar" style="inline-size:${total ? Math.max(1, Math.round((n * 100) / total)) : 0}%"></span></span><strong>${esc(fmt.format(n))}</strong><span>${esc(label)}</span></li>`;
  }).join("")}</ul></section>`;
}
const mayTab = (x: Tab, role: string): boolean => (x === "papers" || x === "routes" || x === "scores" ? pwMay(role, "see") : HUB_RULES.roles.includes(role));
function screen(): string {
  const mine = GATE.open ? HUB_TABS.filter((x) => mayTab(x, GATE.role())) : [], tab = mine.includes(S.tab) ? S.tab : mine[0], watch = tab === "papers" || tab === "routes" || tab === "scores";
  const head = `<header class="hub-head">${brandMark(DATA.brand.places, "web-header", S.dark, "hub-logo", 110)}<strong>${esc(t("hub_title"))}</strong>
    <nav class="hub-tabs" aria-label="${esc(t("hub_title"))}" data-order="alpha" data-menu="hub">${mine.map((x) => `<button type="button" class="tab${tab === x ? " on" : ""}" aria-current="${tab === x ? "page" : "false"}" data-act="tab:${x}">${esc(t(`hub_${x}`))}</button>`).join("")}</nav></header>`;
  if (!GATE.open) return `${head}<main class="hub-main">${GATE.view("dk-gate dk-scroll")}</main>`;
  const allowed = !!tab, note = watch ? HV.msg : S.msg;
  const msg = note ? `<div class="hub-msgbox">${noticeHtml(t, note)}</div>` : "";   // stays in view while the page scrolls
  const body = !allowed ? noticeHtml(t, { level: "warning", text: t("hub_err_not_staff"), fix: { label: t("dk_lock"), act: "gate:lock" } })
    : tab === "coverage" ? coverageHtml() : tab === "services" ? servicesHtml() : tab === "papers" ? hwPapersHtml(HL, HW, HV, GATE.role(), today()) : tab === "routes" ? hwRoutesHtml(HL, HW, HV, GATE.role(), today()) : tab === "scores" ? hwScoresHtml(HL, HW, HV, GATE.role(), today()) : `<div class="hub-grid">${findHtml()}${connHtml()}</div>`;
  return `${head}<main class="hub-main" id="main" tabindex="-1">${GATE.whoRow()}${allowed ? msg : ""}${body}</main>`;
}
function draw(): void {
  const el = $("#screen"); DM.apply(el); el.classList.toggle("dark", S.dark); el.classList.toggle("light", !S.dark); applyRoot(el, W);
  const keep = document.querySelector<HTMLElement>("#screen .hub-main")?.scrollTop ?? 0;
  el.innerHTML = `<div class="bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${navButtons()}<span class="url">${icon("ui-lock")}<span>staff.lynkomni.com${esc(place())}</span></span></div>${screen()}`;
  const m = el.querySelector<HTMLElement>(".hub-main"); if (m) m.scrollTop = TOP ? 0 : keep; TOP = false;
  const ad = document.getElementById("address"); if (ad) ad.textContent = `https://staff.lynkomni.com${place()}`;
  wireNotices(el);
  pageWaiting(WAIT, { online: S.online, firstOpen: S.firstOpen }, el, t, draw);
  TRAIL?.seen(); BAR?.();
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["online", "firstopen", "country", "dark", "lang"], S, W, C) + deviceChoiceHtml(DM, t) + turnFixedHtml(t, "turn_fixed_laptop") + hardwareNoneHtml(t)
    + `<label class="row"><input type="checkbox" data-ctl="fail"${S.fail ? " checked" : ""}> <span>${esc(t("hub_test_failed"))}</span></label>`;
  $("#log").innerHTML = LOG.html(esc, () => "", t("no_events"));
  stateButtons($("#stateButtons"), ["signed_in", "lock_screen", "duress", "services", "connect", "coverage", "papers", "routes", "scores", "gap", "authority"], (k) => {
    if (k === "lock_screen" || k === "duress") { GATE.lockNow(); GATE.open = false; draw(); return; }
    if (k === "signed_in") { GATE.goAfterPin(() => draw()); draw(); return; }   // the PIN is never skipped
    S.tab = HUB_TABS.find((x) => x === k) ?? "connect";
    if (k === "gap") { S.slot = "card_acquirer"; S.place = "KP"; }
    if (k === "authority") { const s = HD.slots.find((x) => Object.keys(x.cells).some((v) => v.startsWith("A"))); if (s) { S.slot = s.id; const v = Object.entries(s.cells).find(([x]) => x.startsWith("A")); S.place = v?.[1].slice(0, 2) ?? S.place; } }
    if (k === "connect") { S.slot = "momo_mtn"; S.place = "RW"; }
    GATE.goAfterPin(() => draw()); draw();
  });
}
/** Back and Forward (NAVIGATION UPDATE 102): the browser bar's Back, Forward and Reload, Alt with the arrows and the mouse's buttons;
 *  the tab is a view of the page (?view=coverage). A staff Lock clears the trail, so the next person never goes back into it. */
const place = (): string => `/partner-hub/connect${S.tab === "connect" ? "" : `?view=${S.tab}${S.tab === "services" && S.section !== "general" ? `&section=${S.section}` : ""}`}`;
type Place = { tab: Tab; section: string; slot: string; place: string; conn: number };
let TRAIL: ScreenTrail<Place> | null = null;
let BAR: (() => void) | null = null;
const navButtons = (): string => `<span class="navbtns">${(["back", "forward", "reload"] as const).map((w) => `<button type="button" class="navb${w === "forward" ? " fwd" : ""}" id="${w === "back" ? "hBack" : w === "forward" ? "hFwd" : "hReload"}" data-hist="${w}" aria-label="${esc(t(`key_${w}`))}" title="${esc(t(`key_${w}`))}"${w === "back" && !TRAIL?.canBack() ? " disabled" : w === "forward" && !TRAIL?.canForward() ? " disabled" : ""}>${icon(w === "reload" ? "ui-sync" : "ui-arrow-left")}</button>`).join("")}</span>`;
function startTrail(): void {
  TRAIL = new ScreenTrail<Place>(HISTORY_RULES, {
    address: () => (GATE.open ? place() : ""),
    snapshot: () => ({ tab: S.tab, section: S.section, slot: S.slot, place: S.place, conn: S.conn }),
    restore: (c) => { Object.assign(S, c); S.msg = HV.msg = null; draw(); },
    view: () => ({ scroll: document.querySelector<HTMLElement>("#screen .hub-main")?.scrollTop ?? 0 }),
  }, { device: "computer", keys: true, guard: new LeaveGuard(HISTORY_RULES, () => document.getElementById("screen"), (k) => t(k)) });
  BAR = wireBrowserBar(document, { back: () => TRAIL?.back(), forward: () => TRAIL?.forward(), reload: () => draw(), canBack: () => TRAIL?.canBack() ?? false, canForward: () => TRAIL?.canForward() ?? false });
  BAR();
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw(); startTrail();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (b && !b.hasAttribute("disabled")) act(b.dataset["act"] ?? ""); });
  document.addEventListener("input", (e) => {
    const el = e.target as HTMLInputElement, k = el.dataset["in"] ?? "";
    if (hwInput(HV, k, el.value)) return;
    if (k.startsWith("hub:key:")) S.typed[k.slice(8)] = el.value;              // kept only until Save, then dropped
    else if (k === "hub:ownname") S.own.name = el.value;
    else if (k === "hub:owndocs") S.own.docs = el.value;
    else if (k === "hub:contract") S.contract = el.value;
    else if (k === "hub:reason") S.reason = el.value;
  });
  document.addEventListener("change", (e) => {
    const el = e.target as HTMLSelectElement, k = el.dataset["in"] ?? "";
    if (hwInput(HV, k, el.value)) return;
    if (k === "hub:slot") { S.slot = el.value; const sl = slotOf(S.slot); if (sl && !slotCountries(sl).includes(S.place)) S.place = slotCountries(sl)[0] ?? S.place; S.msg = null; draw(); }
    else if (k === "hub:way" || k === "hub:auth") { const u = me(), c = conn(), r = CONNS.chooseWay(u.staff, u.role, S.conn, k === "hub:way" ? el.value : c?.way ?? "", k === "hub:auth" ? el.value : undefined); cleared(); hubAnswer(r); draw(); }
    else if (k === "hub:place") { S.place = el.value; S.msg = null; draw(); }
  });
  document.addEventListener("keydown", (e) => { GATE.key(e); });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["ctl"] === "fail") { S.fail = el.checked; return; } if (el.dataset["ctl"] === "version") { DM.version = el.value === "touch" ? "touch" : "non_touch"; panel(); draw(); return; } if (panelChange(el as unknown as HTMLSelectElement, S, DATA)) panel(); draw(); });
  window.setInterval(() => { if (GATE.tick()) draw(); }, 1000);
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 1180);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
