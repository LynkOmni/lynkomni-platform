import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PhDevice, PhPost, phReach } from "../src/peoplechat.js";
import type { PhReachIn } from "../src/peoplechat.js";

const V = JSON.parse(readFileSync(new URL("../../../contract/vectors/people-chats.v1.json", import.meta.url).pathname, "utf8")) as { reach: [PhReachIn, [string, string]][] };
let T = 29_600_000;
const world = async (...names: string[]) => { T = 29_600_000; const P = new PhPost(), D: Record<string, PhDevice> = {}; for (const n of names) { P.person(n); D[n] = (await PhDevice.open(n, `${n}-1`, P, () => T))!; } return { P, D }; };
const all = async (D: Record<string, PhDevice>, n = 4): Promise<void> => { for (let i = 0; i < n; i++) for (const d of Object.values(D)) await d.receive(); };
const friends = async (D: Record<string, PhDevice>, a: string, b: string): Promise<void> => { await D[a]!.write(b, "Hello"); await all(D, 1); assert.ok((await D[b]!.answer(a, true)).ok); await all(D, 2); };
const texts = (d: PhDevice, c: string): string[] => d.chats.get(c)!.lines.filter((l) => l.kind === "text").map((l) => (l.back ? "(back)" : l.text));

test("who reaches whom is the same on a device and in the cloud", () => { assert.ok(V.reach.length > 250); for (const [a, want] of V.reach) assert.deepEqual(phReach(a), want); });
test("a stranger asks once and waits; a yes opens the chat, a no is never told", async () => {
  const { P, D } = await world("ana", "bea", "cy"), { ana, bea, cy } = D as Record<string, PhDevice> as { ana: PhDevice; bea: PhDevice; cy: PhDevice }; assert.ok((await ana.write("bea", "Hello, it is Ana")).ok); assert.equal((await ana.write("bea", "Hello?")).why, "wait_for_yes"); await all(D);
  assert.equal(bea.chats.get("ana")!.state, "asks_me"); assert.equal((await bea.write("ana", "x")).why, "answer_first"); assert.ok((await bea.answer("ana", true)).ok); await all(D); assert.equal(ana.chats.get("bea")!.state, "open"); assert.equal(ana.chats.get("bea")!.lines[0]!.state, "accepted"); await bea.write("ana", "Hi Ana"); await all(D); assert.deepEqual(texts(ana, "bea"), ["Hello, it is Ana", "Hi Ana"]);
  await cy.write("bea", "Buy now"); await all(D); await bea.answer("cy", false); await all(D); assert.equal(cy.chats.get("bea")!.state, "asked", "cy sees no answer, not a no"); assert.equal(cy.chats.get("bea")!.lines[0]!.state, "sent"); assert.equal(bea.chats.has("cy"), false);
  assert.equal((await ana.write("nobody", "x")).why, "person"); assert.equal((await ana.write("cy", "x".repeat(301))).why, "long"); assert.ok(P.boxes.length === 0);
});
test("the post office holds nothing readable, and nothing at all once a message arrived", async () => {
  const { P, D } = await world("ana", "bea"); await friends(D, "ana", "bea"); await D["ana"]!.write("bea", "The key is under the mat"); const kept = JSON.stringify(P.boxes); assert.ok(P.boxes.length); assert.ok(!kept.includes("mat") && !Buffer.from(kept, "utf8").toString("base64").includes("mat")); await all(D); assert.equal(P.boxes.length, 0); assert.deepEqual(texts(D["bea"]!, "ana"), ["Hello", "The key is under the mat"]);
  await D["ana"]!.write("bea", "old"); T += 31 * 1440; assert.ok(P.tidy(T) >= 1); assert.equal(P.boxes.length, 0);
});
test("offline: written messages wait and go once, in order; states only ever say what is true", async () => {
  const { D } = await world("ana", "bea"); await friends(D, "ana", "bea"); const a = D["ana"]!, b = D["bea"]!; a.online = false; for (const t of ["1", "2", "3"]) await a.write("bea", t); const L = (): string[] => a.chats.get("bea")!.lines.slice(-3).map((l) => l.state); assert.deepEqual(L(), ["queued", "queued", "queued"]); await a.takeBack("bea", a.chats.get("bea")!.lines.at(-1)!.id); assert.equal(await a.back(), 2); assert.equal(await a.back(), 0); await all(D);
  assert.deepEqual(texts(b, "ana"), ["Hello", "1", "2"]); assert.deepEqual(L().slice(0, 2), ["accepted", "accepted"]); await b.read("ana"); await all(D); assert.deepEqual(L().slice(0, 2), ["confirmed", "confirmed"]); b.showSeen = false; await a.write("bea", "4"); await all(D); await b.read("ana"); await all(D); assert.equal(a.chats.get("bea")!.lines.at(-1)!.state, "accepted", "seen is the reader's own choice");
});
test("take back works for an hour and only on one's own words; disappearing messages leave both sides", async () => {
  const { D } = await world("ana", "bea"); await friends(D, "ana", "bea"); const a = D["ana"]!, b = D["bea"]!; const id = (await a.write("bea", "Oops")).id!; await all(D); assert.equal((await b.takeBack("ana", id)).why, "message"); T += 59; assert.ok((await a.takeBack("bea", id)).ok); await all(D); assert.deepEqual(texts(b, "ana"), ["Hello", "(back)"]);
  const late = (await a.write("bea", "Stay")).id!; await all(D); T += 61; assert.equal((await a.takeBack("bea", late)).why, "late"); assert.equal((await a.keepFor("bea", 3)).why, "days"); await a.keepFor("bea", 1); await all(D); await b.write("ana", "for a day"); await all(D); T += 1440; assert.equal(a.tidy(), 1); assert.equal(b.tidy(), 1); assert.ok(texts(b, "ana").includes("Stay"));
});
test("several devices: each reads all, a new one is announced, and one the post office invents is left out", async () => {
  const { P, D } = await world("ana", "bea"); await friends(D, "ana", "bea"); assert.equal(await PhDevice.open("bea", "bea-x", P, () => T), null, "a second device needs an older one's word"); D["bea2"] = (await PhDevice.open("bea", "bea-2", P, () => T, D["bea"]!))!;
  const before = await D["ana"]!.safety("bea"); assert.equal(before, await D["bea"]!.safety("ana")); await D["ana"]!.write("bea", "to both"); await D["bea"]!.write("ana", "from one"); await all(D); assert.deepEqual(texts(D["bea2"]!, "ana"), ["to both", "from one"]); assert.ok(D["ana"]!.chats.get("bea")!.lines.some((l) => l.kind === "new_device"));
  const spy = new PhPost(); spy.person("bea"); const ghost = (await PhDevice.open("bea", "bea-9", spy, () => T))!; P.publish("bea", { ...spy.devices("bea")[0]!, by: "bea-1", vouch: "AAAA" }, []); void ghost; await D["ana"]!.write("bea", "secret"); assert.ok(!P.boxes.some((x) => x.device === "bea-9"), "nothing is ever sealed for it"); await all(D); assert.ok(texts(D["bea"]!, "ana").includes("secret"));
});
test("block and report: the other side is told nothing, and the desk gets only what the person picked", async () => {
  const { P, D } = await world("ana", "bea"); await friends(D, "ana", "bea"); const a = D["ana"]!, b = D["bea"]!; await a.write("bea", "nice"); const bad = (await a.write("bea", "nasty")).id!; await all(D); assert.ok(b.report("ana", "ana", "abuse", [bad]).ok); assert.deepEqual([P.reports[0]!.texts, P.reports[0]!.desk], [["nasty"], "safety"]);
  const r = await a.write("bea", "still there?"); assert.ok(r.ok); assert.equal(a.chats.get("bea")!.lines.at(-1)!.state, "sent"); await all(D); assert.equal(texts(b, "ana").includes("still there?"), false); assert.equal((await b.write("ana", "x")).why, "blocked"); b.block("ana", false); await a.write("bea", "again"); await all(D); assert.ok(texts(b, "ana").includes("again")); assert.ok(!texts(b, "ana").includes("still there?"));
});
test("a child is reached only by people a parent approved, and nobody else learns why", async () => {
  const P = new PhPost(); T = 29_600_000; P.person("kid", true, ["mum"]); P.person("mum"); P.person("man"); const D: Record<string, PhDevice> = {}; for (const n of ["kid", "mum", "man"]) D[n] = (await PhDevice.open(n, `${n}-1`, P, () => T))!; assert.ok((await D["man"]!.write("kid", "Hi there")).ok); await all(D); assert.equal(D["kid"]!.chats.size, 0); assert.equal(D["man"]!.chats.get("kid")!.lines[0]!.state, "sent"); await friends(D, "mum", "kid"); assert.equal(D["kid"]!.chats.get("mum")!.state, "open");
});
test("a stranger may ask twenty new people a day", async () => {
  const P = new PhPost(); T = 29_600_000; P.person("ana"); const a = (await PhDevice.open("ana", "a", P, () => T))!; for (let i = 0; i < 21; i++) { P.person(`p${i}`); await PhDevice.open(`p${i}`, "d", P, () => T); } const r = []; for (let i = 0; i < 21; i++) r.push((await a.write(`p${i}`, "Hello")).ok); assert.deepEqual([r.filter(Boolean).length, r[20]], [20, false]); assert.equal(a.chats.has("p20"), false); T += 1440; assert.ok((await a.write("p20", "Hello")).ok);
});
test("groups: a yes to come in, everybody reads, who left reads nothing new, and a newcomer nothing old", async () => {
  const { P, D } = await world("ana", "bea", "cy", "di"), { ana, bea, cy, di } = D as unknown as { ana: PhDevice; bea: PhDevice; cy: PhDevice; di: PhDevice }; for (const x of ["bea", "cy", "di"]) await friends(D, "ana", x); const g = (await ana.group("Family")).id!; assert.equal((await ana.invite(g, "zoe")).why, "contact"); for (const x of ["bea", "cy"]) assert.ok((await ana.invite(g, x)).ok); await all(D); assert.equal(bea.chats.get(g)!.state, "invites_me"); assert.equal((await bea.writeIn(g, "x")).why, "group");
  assert.ok((await bea.join(g, true)).ok); await all(D); assert.ok((await cy.join(g, true)).ok); await all(D); await ana.writeIn(g, "Dinner at 7?"); await all(D); await bea.writeIn(g, "Yes"); await cy.writeIn(g, "Me too"); await all(D); for (const d of [ana, bea, cy]) assert.deepEqual(texts(d, g).sort(), ["Dinner at 7?", "Me too", "Yes"]); assert.equal(ana.chats.get(g)!.lines.find((l) => l.text === "Dinner at 7?")!.state, "accepted");
  assert.equal((await bea.remove(g, "cy")).why, "admin"); assert.ok((await ana.remove(g, "cy")).ok); await ana.writeIn(g, "Without Cy"); P.enter(g, "cy"); await all(D); await bea.writeIn(g, "Shh"); await all(D); assert.deepEqual(texts(cy, g).sort(), ["Dinner at 7?", "Me too", "Yes"]); assert.equal(cy.chats.get(g)!.state, "left"); assert.ok(texts(bea, g).includes("Without Cy") && texts(ana, g).includes("Shh"));
  await ana.invite(g, "di"); await all(D); await di.join(g, true); await all(D); await bea.writeIn(g, "Welcome Di"); await all(D); assert.deepEqual(texts(di, g), ["Welcome Di"]); assert.ok((await ana.leave(g)).ok); await all(D); assert.ok(bea.chats.get(g)!.members[0]!.admin, "the oldest member becomes admin"); assert.equal(di.chats.get(g)!.members.length, 2); await bea.writeIn(g, "Only us"); await all(D); assert.ok(!texts(ana, g).includes("Only us") && texts(di, g).includes("Only us"));
});
test("the post office cannot put anybody into a group, and an old invitation has ended", async () => {
  const { P, D } = await world("ana", "bea", "eve"); await friends(D, "ana", "bea"); await friends(D, "ana", "eve"); const a = D["ana"]!, g = (await a.group("Two")).id!; await a.invite(g, "bea"); await all(D); P.enter(g, "eve"); await a.writeIn(g, "private"); await all(D); assert.equal(D["eve"]!.chats.has(g), false); assert.equal(a.chats.get(g)!.members.length, 1); T += 8 * 1440; assert.equal((await D["bea"]!.join(g, true)).why, "ended"); assert.equal(D["bea"]!.chats.has(g), false);
});
