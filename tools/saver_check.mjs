// The whole accuracy check of LynkSaver (SAVER parts 2c and 10b) on the real calculator, with the real prices and deals from billing.
//   node tools/saver_check.mjs [services in the full walk, 12] [random baskets, 400000]
// Needs the TypeScript built (cd ts && npx tsc -p tsconfig.ci.json). Every line must end in "0 wrong"; it stops with an error otherwise.
import { execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url"; import { dirname, join } from "node:path";
const root = join(dirname(fileURLToPath(import.meta.url)), ".."), { svPrice, svCut } = await import(join(root, "ts/dist/src/saver.js")), { SAVER_REGISTER, SAVER_PLAN_DEALS } = await import(join(root, "ts/dist/src/saver.generated.js"));
const plans = JSON.parse(execFileSync("python3", ["-c", "import sys,json;sys.path.insert(0,sys.argv[1]);from tools.saver_vectors import plan_items;print(json.dumps(plan_items()))", root], { encoding: "utf8" }));
const N = Number(process.argv[2] ?? 12), M = Number(process.argv[3] ?? 400000), S = SAVER_REGISTER.own.plans.steps, L = SAVER_REGISTER.least_share_bps;
let bad = 0; const say = (what, n, wrong) => { bad += wrong; console.log(`${what}: ${n.toLocaleString("en-US")} cases, ${wrong} wrong`); };
const pick = ["lynkattend", "lynkqueue", "lynksurvey", "lynkgate", "lynkcctv", "lynkguard", "lynkstat", "lynkhr", "lynkpos", "lynkvote", "lynkmotion_land", "lynkmap"].slice(0, N);
{ // every set of these services at every tier, then every single add, drop and tier change between them
  const T = ["plus", "pro", "max"], P = pick.map((f) => [0, ...T.map((t) => plans[f][t])]), all = 4 ** N, pay = new Int32Array(all); let above = 0, more = 0;
  for (let c = 0; c < all; c++) {
    const items = []; let normal = 0, most = 0; for (let i = 0, k = c; i < N; i++, k >>= 2) { const p = P[i][k & 3]; if (p) { items.push({ id: pick[i], price: p }); normal += p; } }
    most = pay[c] = items.length ? svPrice(items, S, L, SAVER_PLAN_DEALS).pay : 0; if (most > normal || (items.length === 1 && most !== normal)) above++; if (most * 4 < normal * 3 - 2) more++;
  }
  say("Never above the normal price; one plan never lowered", all, above); say("Never more than 25% off", all, more);
  let n = 0, w = 0, tn = 0, tw = 0;
  for (let c = 0; c < all; c++) for (let i = 0; i < N; i++) {
    const at = (c >> (2 * i)) & 3; if (at) { const d = pay[c] - pay[c - (at << (2 * i))], p = P[i][at]; n++; if (d < Math.floor(p / 4) || d > p) w++; }
    for (let up = at + 1; at && up < 4; up++) { const d = pay[c + ((up - at) << (2 * i))] - pay[c], p = P[i][up] - P[i][at]; tn++; if (d < Math.floor(p / 4) || d > p) tw++; }
  }
  say("A plan added costs at least a quarter of its price and never more than its price (and dropping gives it back)", n, w);
  say("A tier moved up costs at least a quarter of the difference and never more than it", tn, tw);
}
{ // mixed baskets of a shop: lowest prices, other discounts, things that do not count
  let sd = 20261226; const r = () => (sd = (sd * 48271) % 2147483647) / 2147483647, int = (a, b) => a + Math.floor(r() * (b - a + 1)), of = (a) => a[int(0, a.length - 1)];
  const K = [[[2, 500], [3, 1000]], [[3, 500], [5, 1000]], [[2, 500], [3, 800]], [[5, 500], [20, 1000]], [[2, 1000], [3, 1500]], [[4, 500], [10, 1000]], [[3, 500], [10, 1000]], [[2, 1000], [3, 1500], [4, 2000], [5, 2500]], [[2, 4000], [6, 5000]]];
  const make = (n) => Array.from({ length: n }, (_, i) => { const price = of([int(1, 60), int(1, 5000), int(1, 900000)]), x = { id: `${i}`, price }; if (r() < .15) x.counts = false; if (r() < .2) x.min = Math.floor(price * r()); if (r() < .15) x.deal = of([500, 1000, 2000, 3000, 5000]); return x; });
  const U = 10000, step = (st, k) => st.reduce((d, [a, b]) => (k >= a ? b : d), 0);
  const slow = (items, st, least) => { const E = items.filter((x) => x.counts !== false), own = (x) => x.price * (U - (x.deal ?? 0)), v = (x, d) => Math.min(own(x), Math.max((x.min ?? 0) * U, x.price * (U - Math.max(d, x.deal ?? 0)))), low = (x) => Math.min(own(x), Math.max((x.min ?? 0) * U, x.price * Math.min(least, U - (x.deal ?? 0))));
    let best = 0; for (let m = 0; m < 1 << E.length; m++) { let k = 0; for (let q = m; q; q &= q - 1) k++; const d = step(st, k); let t = 0; for (let i = 0; i < E.length; i++) t += (m >> i) & 1 ? v(E[i], d) : low(E[i]); if (t > best) best = t; } for (const x of items) if (x.counts === false) best += own(x); return Math.floor((best + U / 2) / U); };
  let w = 0; for (let i = 0; i < M * .15; i++) { const it = make(int(0, 10)), st = of(K), least = of([2500, 5000]); if (svPrice(it, st, least).pay !== slow(it, st, least)) w++; } say("The sum equals the answer found by trying every possible way", M * .15, w);
  let a = 0, b = 0, c = 0, d = 0, e = 0;
  for (let i = 0; i < M; i++) {
    const it = make(int(1, 24)), st = of(K), least = of([2500, 2500, 5000]), g = of(["goods", "regular"]), t = of(["free", "plus", "pro", "max"]), p = svPrice(it, st, least), last = it[it.length - 1], was = svPrice(it.slice(0, -1), st, least);
    const plain = Math.floor((it.reduce((s, x) => s + x.price * (U - (x.deal ?? 0)), 0) + U / 2) / U); if (p.pay > plain || p.pay > p.normal) a++;
    const x = p.pay - was.pay; if (x < Math.floor((last.price * Math.min(least, U - (last.deal ?? 0))) / U) || x > last.price) b++;
    if (p.lines.reduce((s, y) => s + y, 0) !== p.pay || p.lines.some((y, k) => y > it[k].price || y < Math.min(it[k].min ?? 0, Math.floor((it[k].price * (U - (it[k].deal ?? 0))) / U)))) c++;
    const cut = svCut(p, g, t, 2500); if (cut < 0 || cut > 2500 || cut * U > p.beyond_dearest * SAVER_REGISTER.cut.rates_bps[g][t] || (p.by_saver <= 0 && cut)) d++;
    let left = it.slice(), paid = p.pay, now = cut, ok = true; while (left.length) { left.splice(int(0, left.length - 1), 1); const q = svPrice(left, st, least), back = paid - q.pay, nc = svCut(q, g, t, 2500, now); if (back < 0 || nc > now) ok = false; paid -= back; now = nc; } if (!ok || paid !== 0) e++;
  }
  say("Never above the normal price, other discounts included", M, a); say("A thing added costs at least its least share and never more than its price", M, b); say("The lines add up; no lowest price is passed", M, c);
  say("The cut is never above its rate, its ceiling or the price; no saving, no cut", M, d); say("Given back one by one in any order: exact to the end, and the cut never goes up", M, e);
}
if (bad) { console.error(`${bad} wrong: LynkSaver must not be released`); process.exit(1); } console.log("0 wrong");
