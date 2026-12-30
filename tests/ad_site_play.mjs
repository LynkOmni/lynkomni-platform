// Visitors of a practice website with the real file sdk/orders/lynk-orders.src.js as it is published: each device is a browser of its own.
// In: [[device, address, day, site, [[act, argument]…]]…] as JSON; out: {sent: [body…], kept: {device: what its browser holds}, codes: […]}.
import { readFileSync } from "node:fs";
import vm from "node:vm";
const js = readFileSync(new URL("../web/site/developers/orders/lynk-orders.js", import.meta.url), "utf8"), visits = JSON.parse(readFileSync(0, "utf8")), stores = new Map(), sent = [], codes = [], done = [];
for (const [device, address, day, site, acts] of visits) {
  if (!stores.has(device)) stores.set(device, new Map()); const s = stores.get(device), u = new URL(address), w = {};
  const box = { window: w, URLSearchParams, JSON, String, Number, Object, Math, Date: { now: () => day * 864e5 }, location: { search: u.search }, Event: class { constructor(t) { this.type = t; } }, document: { currentScript: { dataset: { site } }, dispatchEvent() {} },
    localStorage: { getItem: (k) => s.get(k) ?? null, setItem: (k, v) => s.set(k, v), removeItem: (k) => s.delete(k) }, navigator: { sendBeacon: (to, body) => { sent.push([u.origin, to, body]); return true; } }, fetch() { throw new Error("not used"); } };
  vm.runInNewContext(js, box); for (const [a, v] of acts) done.push(w.lynkOrders[a](...(a === "did" ? v : [v])) ?? null); codes.push(w.lynkOrders.code());
}
console.log(JSON.stringify({ sent, codes, done, kept: Object.fromEntries([...stores].map(([d, s]) => [d, Object.fromEntries(s)])) }));
