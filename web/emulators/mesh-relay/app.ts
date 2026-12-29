/** LynkMesh relay between devices (42 J build section 3; CLAUDE.md LynkMesh rules). Till A has no connection; it seals its
 *  queued batch (services/sealing.py in the reference) and hands it to device B nearby, which has one. B can neither read nor
 *  change the batch: it only carries it. The sale on A shows "sent, awaiting cloud" until the cloud accepts it, and a relay can
 *  never produce "confirmed". LynkMesh carries data, never money, and takes no fee. A copy changed on the way is refused by the cloud and
 *  never spoils the good one on A. Both devices run the real rules (ts/src/meshlive.ts) on sandbox keys and a sandbox cloud. */
import { anyDeviceHtml, turnFixedHtml } from "../../../ts/src/devicenote.js";
import { Cart, salePayload } from "../../../ts/src/pos.js";
import type { UserState } from "../../../ts/src/pos.js";
import { Country, EventLog, Words, applyRoot, esc, fitToWidth, newId, panelChange, panelHtml, reducedMotion, stateButtons } from "../../../ts/src/emulator.js";
import type { Build, PanelState } from "../../../ts/src/emulator.js";
import { watchNames } from "../../../ts/src/names.js";
import { LiveMesh, meMeet } from "../../../ts/src/meshlive.js";
import { SandboxMeshCloud } from "../../../ts/src/meshsample.js";
import { meshHtml } from "../../../ts/src/meshview.js";

declare const DATA: Build;
interface Batch { id: string; items: number; state: UserState; tampered: boolean; atB: UserState }
const S: PanelState & { aQueued: number; batches: Batch[]; bOnline: boolean; tamper: boolean; moving: boolean; ticks: number } =
  { online: false, fail: false, type: "shop", tier: "free", country: "", realUser: false, practice: false, dark: false, lang: "en", aQueued: 0, batches: [], bOnline: true, tamper: false, moving: false, ticks: 0 };
const W = new Words(DATA.i18n, () => S.lang); const t = W.t;
const C = new Country(DATA, () => S.country, () => S.lang);
const $ = <T extends HTMLElement>(sel: string): T => document.querySelector(sel) as T;
const icon = (id: string): string => `<span class="ic" aria-hidden="true">${DATA.icons[id] ?? ""}</span>`;
const chip = (s: UserState): string => `<span class="chip st-${s}">${icon(`status-${s}`)}<span>${esc(t(`st_${s}`))}</span></span>`;
const LOG = new EventLog(() => { const el = document.getElementById("log"); if (el) el.innerHTML = LOG.html(esc, chip, t("no_events")); });
const product = { id: newId(), name: "p_bread", price: 1000, category: "food" };
const now = (): number => Math.floor(Date.now() / 1000);
let CLOUD: SandboxMeshCloud, A: LiveMesh, B: LiveMesh, SAID = "";
/** The two devices of one shop, each with its own pass and keys, and near each other from the start. */
function fresh(): void {
  CLOUD = new SandboxMeshCloud(now); const dev = (id: string): LiveMesh => { const pass = CLOUD.pass(id, "shop", "place", ["sales", "safety"]); return new LiveMesh({ id, name: id, business: "shop", place: "place", ways: ["lan", "bluetooth"] }, pass, CLOUD.keys(id), now); };
  A = dev("A"); B = dev("B"); SAID = ""; meMeet(A, B, "bluetooth");
}
fresh();
const time = (s: number): string => new Intl.DateTimeFormat(document.documentElement.lang || "en", { hour: "2-digit", minute: "2-digit" }).format(new Date(s * 1000));
const short = (id: string): string => id.slice(-6);

function sell(): void {
  const c = new Cart(); c.add({ ...product, name: t(product.name) });
  const sale = salePayload(c, newId(), `MA-${S.aQueued + 1 + S.batches.reduce((n, b) => n + b.items, 0)}`, C.pack().currency);
  LOG.emit("SaleRecorded", sale, "device", "queued"); S.aQueued += 1; A.write("SaleShared", String(sale["sale_id"] ?? newId()), "sale"); draw();
}
function relay(): void {
  if (!S.aQueued || S.moving) return;
  const b: Batch = { id: newId(), items: S.aQueued, state: "sent", tampered: S.tamper, atB: "sent" }; S.aQueued = 0; A.batch(b.id, JSON.stringify({ items: b.items })); meMeet(A, B, "bluetooth"); const carried = B.held.get(b.id); if (carried && b.tampered) carried.body = `${carried.body.slice(0, -3)}?"}`; S.batches.unshift(b); S.moving = true;
  for (const e of LOG.events) if (e.sync === "queued") e.sync = "sent";
  draw();
  window.setTimeout(() => { S.moving = false; draw(); if (S.bOnline) window.setTimeout(() => cloud(b), reducedMotion() ? 200 : 1200); }, reducedMotion() ? 200 : 1400);
}
function cloud(b: Batch): void {
  B.online = true; B.upload("wifi", CLOUD.take); meMeet(B, A, "bluetooth");             // the cloud's signed answer comes back to A, which still has no internet
  b.state = A.state(b.id) ?? "sent"; b.atB = b.tampered ? "failed" : b.state;
  for (const e of LOG.events) if (e.sync === "sent") e.sync = b.state;
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));     // the relayed sales now show what the cloud answered
  draw();
}
/** Only a device with internet can ask the cloud to take another one out. */
const look = (owner: boolean): Parameters<typeof meshHtml>[1] => ({ t, icon, time, btn: "secondary", prefix: "mesh:", owner, keeper: "B", online: new Set(S.bOnline ? ["B"] : []), ...(owner && SAID ? { saysOk: SAID } : {}) });
function takeOut(id: string): void { const n = CLOUD.remove(id); B.hear(n, "cloud"); meMeet(B, A, "bluetooth"); B.heard.delete(id); SAID = t("mh_out_ok", { name: id }); draw(); }
function draw(): void {
  for (const [id, scr] of [["A", $("#screenA")], ["B", $("#screenB")]] as const) { scr.classList.toggle("dark", S.dark); scr.classList.toggle("light", !S.dark); applyRoot(scr, W); }
  const latest = S.batches[0];
  $("#screenA").innerHTML = `<header>${icon("ui-offline")}<strong>${esc(t("offline"))}</strong></header><div class="mb"><p>${esc(t("pending_items", { n: S.aQueued }))} ${S.aQueued ? chip("queued") : ""}</p>
    <button class="primary" data-act="sell">${esc(t("new_sale"))} · ${esc(C.money(product.price))}</button><button class="secondary" data-act="relay" ${S.aQueued && !S.moving ? "" : "disabled"}>${esc(t("relay_now"))}</button>
    ${latest ? `<p class="state">${latest.state === "sent" ? esc(t("mesh_relay")) : ""} ${chip(latest.state)}</p>` : ""}<p class="note">${esc(t("relay_body"))}</p>${meshHtml(A, look(false), now())}</div>`;
  $("#screenB").innerHTML = `<header>${icon(S.bOnline ? "ui-sync" : "ui-offline")}<strong>${esc(t(S.bOnline ? "online" : "offline"))}</strong></header><div class="mb"><p>${esc(t("relayed", { n: S.batches.reduce((n, b) => n + b.items, 0) }))}</p>
    <ul>${S.batches.slice(0, 4).map((b) => `<li><code>#${esc(short(b.id))}</code> ${chip(b.atB)}</li>`).join("")}</ul><p class="note">${esc(t("mesh_no_money"))}</p>${meshHtml(B, look(S.bOnline), now())}</div>`;
  $("#labelA").textContent = "A"; $("#labelB").textContent = "B";
  $("#link").classList.toggle("moving", S.moving);
  $("#cloud").innerHTML = `${icon("ui-globe")}<span>${latest ? esc(t(latest.state === "accepted" ? "st_accepted" : latest.atB === "failed" ? "st_failed" : "st_sent")) : ""}</span>`;
}
function panel(): void {
  $("#panel").innerHTML = panelHtml(["country", "dark", "lang"], S, W, C) + anyDeviceHtml(t) + turnFixedHtml(t, "turn_fixed_pair");
  $("#panel").insertAdjacentHTML("afterbegin", `<label><input type="checkbox" id="bOnline" ${S.bOnline ? "checked" : ""}> <span>B: ${esc(t("internet"))}</span></label><label><input type="checkbox" id="tamper" ${S.tamper ? "checked" : ""}> <span>${esc(t("tamper_test"))}</span></label>`);
  $("#log").innerHTML = LOG.html(esc, chip, t("no_events"));
  stateButtons($("#stateButtons"), ["queued", "relaying", "accepted", "refused"], (k) => { fresh(); S.tamper = false; S.batches = []; S.aQueued = 0; sell(); sell(); if (k !== "queued") { S.tamper = k === "refused"; relay(); if (k !== "relaying") { S.moving = false; const b = S.batches[0]; if (b) cloud(b); } } panel(); draw(); });
}
function main(): void {
  S.country = DATA.packOrder[0] ?? ""; panel(); draw();
  document.addEventListener("click", (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-act]"); if (!b || b.hasAttribute("disabled")) return; if (b.dataset["act"] === "sell") sell(); if (b.dataset["act"] === "relay") relay(); if (b.dataset["act"]?.startsWith("mesh:out:") && S.bOnline) takeOut(b.dataset["act"].slice(9)); });
  $("#rig").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.dataset["in"] === "mesh:carry") { B.carry = el.checked; draw(); } });
  $("#panel").addEventListener("change", (e) => { const el = e.target as HTMLInputElement; if (el.id === "bOnline") S.bOnline = el.checked; else if (el.id === "tamper") S.tamper = el.checked; else if (panelChange(el, S, DATA)) panel(); draw(); });
  fitToWidth($("#rig"), Number($("#rig").dataset["width"]) || 900);
}
main();
/** Every Lynk name on this page carries its plain word (catalog/names.v1.json, ts/src/names.ts). */
watchNames(document.body, () => t);
