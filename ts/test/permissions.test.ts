import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ACCESS_KINDS, AccessGate, deviceAccessHtml, permissionsPageHtml, pmDecide, pmRights, pmOwnProblems, pmOwnRights, pmRoleChange, pmWorkSays, teamRolesHtml } from "../src/permissions.js";
import type { Access, AccessState, DeviceKind, Where } from "../src/permissions.js";

const root = `${process.cwd()}/..`;
const vec = JSON.parse(readFileSync(`${root}/contract/vectors/permissions.v1.json`, "utf8")) as {
  decide: { kind: Access; device: DeviceKind; screen: string | null; state: AccessState; where: Where; out: string }[];
  own: { actor: string; actor_role: string; target: string; target_role: string; new_role: string; out: string | null }[]; built: { role: { name: string; base: string; perms: Record<string, string[]> }; taken: string[]; problems: string[]; rights: Record<string, string[]> }[];
  roles: { actor: string; actor_role: string; target: string; target_role: string; new_role: string; out: string | null }[];
};
const t = (k: string, v?: Record<string, string | number>): string => `${k}${v ? JSON.stringify(v) : ""}`;

test("what happens when a feature needs an access agrees with the Python reference", () => {
  assert.ok(vec.decide.length >= 300);
  for (const c of vec.decide) assert.equal(pmDecide(c.kind, c.device, c.screen, c.state, c.where), c.out, JSON.stringify(c));
});

test("who may change whose role agrees with the Python reference", () => {
  assert.ok(vec.roles.length >= 50);
  for (const c of vec.own) assert.equal(pmRoleChange(c.actor, c.actor_role, c.target, c.target_role, c.new_role, ["own:1"]), c.out, JSON.stringify(c));
  for (const b of vec.built) { assert.deepEqual(pmOwnProblems(b.role, b.taken), b.problems, JSON.stringify(b.role)); for (const [a, r] of Object.entries(b.rights)) assert.deepEqual(pmOwnRights(b.role, a), r); }
  for (const c of vec.roles) assert.equal(pmRoleChange(c.actor, c.actor_role, c.target, c.target_role, c.new_role), c.out, JSON.stringify(c));
});

test("nothing is asked on a protected screen, and a button phone always gets the other way", () => {
  for (const k of ACCESS_KINDS) {
    assert.equal(pmDecide(k, "own", "payment", "ask"), "later");
    assert.equal(pmDecide(k, "button_phone", null, "ask"), "instead");
  }
});

test("the Permissions page shows every access with its reason and state; staff are never asked on a shared device", () => {
  const html = permissionsPageHtml(t, { camera: "blocked", location: "allowed" });
  for (const k of ACCESS_KINDS) { assert.ok(html.includes(`pm_k_${k}`)); assert.ok(html.includes(`pm_why_${k}`)); }
  assert.ok(html.includes('data-pm="ask:microphone"') && !html.includes('data-pm="ask:camera"'));
  const dev = deviceAccessHtml(t, { camera: true }, false);
  assert.ok(dev.includes("disabled") && dev.includes("checked"));
});

test("the team table never offers a person their own role or a manager the owner role", () => {
  const people = [{ id: "o", name: "Grace", role: "owner" }, { id: "m", name: "Eric", role: "manager" }, { id: "s", name: "Aline", role: "staff" }];
  const asManager = teamRolesHtml(t, people, people[1]!, "s", ["acc", "inv"]);
  assert.ok(!asManager.includes('data-pm-in="role:m"') && !asManager.includes('data-pm-in="role:o"') && asManager.includes('data-pm-in="role:s"'));
  assert.ok(!/role:s"[^]*?value="owner"/.test(asManager.split("</select>")[0] ?? ""));
  assert.deepEqual([...pmRights("auditor", "acc")], ["view", "export"]);
});

test("a shared device the manager has not switched on asks nothing and sends the person to the manager", async () => {
  const g = new AccessGate({ root: () => null, t: () => t, device: "shared", state: async () => "ask", deviceOn: () => ({}) });
  assert.equal(await g.need("camera"), "manager");
  const on = new AccessGate({ root: () => null, t: () => t, device: "shared", state: async () => "ask", deviceOn: () => ({ camera: true }) });
  assert.equal(await on.need("camera"), "use");
});

test("a position at work: every case agrees with the Python reference, and nothing is kept unless all four things are true", () => {
  const V = vec as unknown as { work: string[] };
  assert.equal(V.work.length, 48); let kept = 0;
  for (const l of V.work) {
    const [d, c, o, scope, open, out] = l.split("|") as [string, string, string, "always" | "while_using" | "none", string, string];
    assert.equal(pmWorkSays(d === "1", c === "1", o === "1", scope, open === "1"), out, l);
    if (["yes", "only_while_open"].includes(out)) { kept++; assert.ok(d === "1" && c === "1" && o === "1" && scope !== "none", l); }
  }
  assert.equal(kept, 3);
});
