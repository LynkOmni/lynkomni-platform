/** The small sum in front of a password, and EML-40: a flood of stolen passwords beside the people who really sign in. Made-up names; the clock is a stand-in. */
import { test } from "node:test"; import assert from "node:assert/strict"; import { createHash } from "node:crypto";
import { digest, hexOf, solve, solved } from "../src/puzzle.js"; import { SignIn, totp, type Where } from "../src/signin.js"; import { FileSql } from "../hosts/node/store.js"; import { webAsk } from "../app/net.js"; import { utf8 } from "../src/bytes.js";
const T = Date.UTC(2026, 11, 1), MIN = 60_000, DAY = 86_400_000, PASS = (i: number): string => `four plain words ${i}`, one = async (f: () => Promise<unknown>): Promise<string> => { try { await f(); return "in"; } catch (e) { return `${(e as { code: string }).code} ${(e as { detail?: string }).detail ?? ""}`.trim(); } };
const from = (net: string, known = ""): Where => ({ device: "Chrome on Android", known, net });
/** What the app does with the server's answer, by itself. */
const answer = async (said: string, password: string): Promise<string> => { const d = said.slice("puzzle ".length), i = d.indexOf("."), seed = d.slice(i + 1); return `${seed}.${await solve(seed, password, Number(d.slice(0, i)), async () => undefined)}`; };

test("the sum is the published one, and one answer serves one password", async () => {
  for (const t of ["", "abc", "a".repeat(55), "b".repeat(56), "c".repeat(64), "d".repeat(200)]) assert.equal(hexOf(digest(t)), createHash("sha256").update(utf8(t)).digest("hex"));
  const a = await solve("15-seed", "pässwörd 価", 12, async () => undefined); assert.equal(solved("15-seed", "pässwörd 価", a, 12), true); assert.equal(solved("15-seed", "another", a, 12), false); assert.equal(solved("15-other", "pässwörd 価", a, 12), false); assert.equal(solved("15-seed", "pässwörd 価", "", 0), false);
});
test("a crowd that guesses one name never shuts its owner out, and an answer can't be borrowed", async () => {
  const si = new SignIn(new FileSql(":memory:"), { site: "https://mail.example.test", app: "Mail", rule: () => [] }), inv = await si.add("l1", "ama@example.test", { company: "c", person: "p" }, T), o = await si.first(inv, PASS(1), from("home"), T), s = (await si.session(o.token, T))!, a = si.startTotp(s, T); await si.finishTotp(s, await totp(a.secret, Math.floor(T / 30_000)), T); let now = T + MIN;
  for (let i = 0; i < 10; i++) { assert.equal(await one(() => si.password("ama@example.test", `guess ${i}`, from(`n${i}`), now)), "name_or_password_wrong"); now += MIN; }
  const said = await one(() => si.password("ama@example.test", PASS(1), from("cafe"), now)); assert.match(said, /^puzzle 15\.15-[0-9a-f]{32}$/); const work = await answer(said, PASS(1));
  assert.equal(await one(() => si.password("ama@example.test", PASS(1), from("home", o.device), now)), "in", "her own phone is never asked"); si["s"].run("UPDATE tries SET n = 10 WHERE key LIKE 'all:%'"); for (let i = 0; i < 10; i++) si["guessed"]("ama@example.test", `m${i}`, now);
  for (const [w, p, x] of [["street", PASS(1), work], ["cafe", "guess 99", work], ["cafe", PASS(1), work.replace("15-", "16-")], ["cafe", PASS(1), work.replace(/\..*/, ".zz")], ["cafe", PASS(1), "."]] as const) assert.match(await one(() => si.password("ama@example.test", p, from(w), now, x)), /^puzzle /, `${w} ${p}`);
  assert.match(await one(() => si.password("ama@example.test", PASS(1), from("cafe"), now + 21 * MIN, work)), /^puzzle /, "it is over after twenty minutes"); assert.equal(await one(() => si.password("ama@example.test", PASS(1), from("cafe"), now + 5 * MIN, work)), "in");
});
test("the app works the sum out by itself, and the person types their password once", async () => {
  const real = globalThis.fetch, asked: Record<string, unknown>[] = []; globalThis.fetch = (async (_u: string, o: { body: string }) => { const b = JSON.parse(o.body) as Record<string, unknown>; asked.push(b); const w = String(b["work"] ?? ""), ok = w.startsWith("15-abc.") && solved("15-abc", "my words", w.slice(7), 12); return { json: async () => ok ? { v: { next: "second" } } : { error: "puzzle", detail: "12.15-abc" } }; }) as unknown as typeof fetch;
  try { assert.deepEqual(await webAsk("/api/")("in.password", { name: "ama", password: "my words" }), { v: { next: "second" } }); assert.equal(asked.length, 2); } finally { globalThis.fetch = real; }
});

/** By hand: the sign-in has 256 parts, and a name always goes to the same one. 100,000,000 tries in a day from 1,000,000 places are 390,625 for each part, 271 or 272 a minute; 10,000 real people are 39 for each part. This runs one part for the whole day at that weight. At most 6 passwords of strangers are looked at in a minute before the sum is asked for,
 *  and whoever works the sum out (here one try in 200) is looked at too: 6 x 1,440 + 1,954 = 10,594 wrong ones at most, instead of 390,625. In every 50th try the thief has a name of ours, and in half of those the right password, stolen elsewhere. Of the 39, 12 come on a new device, 4 of them over a network that the thief uses as well. */
test("EML-40: a hundred million passwords", async () => {
  const minutes = Number(process.env["MINUTES"] ?? 8), all = Math.round(390_625 * minutes / 1440), sql = new FileSql(":memory:"), si = new SignIn(sql, { site: "https://mail.example.test", app: "Mail", rule: () => [] }), P = 39, people: { name: string; pass: string; secret: string; device: string }[] = [];
  for (let i = 0; i < P; i++) { const name = `p${i}@shop${i}.example`, inv = await si.add(`l${i}`, name, { company: "c", person: `p${i}` }, T - DAY), o = await si.first(inv, PASS(i), from(`home${i}`), T - DAY), s = (await si.session(o.token, T - DAY))!, a = si.startTotp(s, T - DAY); await si.finishTotp(s, await totp(a.secret, Math.floor((T - DAY) / 30_000)), T - DAY); people.push({ name, pass: PASS(i), secret: a.secret, device: o.device }); }
  const sessions = (): number => sql.all<{ n: number }>("SELECT count(*) AS n FROM sessions")[0]!.n; let real = 0, slowest = 0, looked = 0, sums = 0, half = 0, asked = 0, bare = 0, n = 0, worst = 0;
  for (let m = 0; m < minutes; m++) {
    const now = T + m * MIN, upTo = Math.round(all * (m + 1) / minutes);
    for (let at = 0; n < upTo; n++, at++) {
      const ours = n % 50 === 0, who = (n / 50) % P, name = ours ? people[who]!.name : `stolen${n}@list.example`, pass = ours && n % 100 === 0 ? people[who]!.pass : `their old password ${n}`, net = `bad${(n * 7919) % 3906}`; const t0 = performance.now(); let said = await one(() => si.password(name, pass, from(net), now + at)); if (said.startsWith("name_or")) bare++; worst = Math.max(worst, said.startsWith("puzzle") ? performance.now() - t0 : 0);
      if (said.startsWith("puzzle") && n % 200 < 2) { sums++; said = await one(async () => si.password(name, pass, from(net), now + at, await answer(said, pass))); } if (said.startsWith("puzzle")) asked++; else looked++; if (said === "in") half++; else assert.match(said, /^(puzzle|name_or_password_wrong|please_wait)/);
    }
    for (let i = 0; i < P; i++) if (Math.floor(i * minutes / P) === m) {      // in the middle of it, somebody who only wants to read their mail
      const p = people[i]!, fresh = i % 13 < 4, w = from(fresh ? i % 13 === 0 ? `bad${i}` : `cafe${i}` : `home${i}`, fresh ? "" : p.device), t0 = performance.now(); let work = "", next: Awaited<ReturnType<SignIn["password"]>> | null = null; for (let k = 0; k < 3 && !next; k++) try { next = await si.password(p.name, p.pass, w, now + 50_000, work); } catch (e) { const x = e as { code: string; detail: string }; if (x.code !== "puzzle") break; work = await answer(`puzzle ${x.detail}`, p.pass); }
      if (next?.next === "second" && (await si.second(next.ticket, { totp: await totp(p.secret, Math.floor((now + 50_000) / 30_000)) }, w, now + 50_000)).token) real++; slowest = Math.max(slowest, performance.now() - t0);
    }
    if (m % 5 === 4) si.tidy(now);
  }
  assert.equal(n, all); assert.equal(real, P, "everybody gets in at the first try"); assert.equal(sessions(), P * 2, "a password alone opens nothing"); assert.ok(bare <= 6 * minutes, `${bare} wrong ones looked at without a sum`); assert.ok(half > 0, "the test itself works: some of the stolen passwords are right"); assert.ok(people.every((_p, i) => i * 100 >= all || si.history(`l${i}`, 500).length > 0)); assert.ok(slowest < 5000, `${Math.round(slowest)} ms`);
  console.log(`# ${all} tries in ${minutes} minutes: ${asked} only got a sum, ${looked} passwords were looked at, ${half} were right and opened nothing; ${real} of ${P} people came in, the slowest in ${Math.round(slowest)} ms; a refused try takes ${worst.toFixed(1)} ms at most`);
});
