import { createInterface } from "node:readline";
const { LynkOmni, LynkOmniError, trusted, notice, sign } = await import(`${process.env.KIT}/lynkomni.mjs`), E = process.env;
const N = (v) => (v === undefined || v === "" ? undefined : Number(v)), kit = new LynkOmni({ base: E.BASE, business: E.BUSINESS ?? "", tries: N(E.TRIES), firstWaitMs: N(E.FIRST_WAIT), timeoutMs: N(E.TIMEOUT_MS) }), rec = (c) => kit[c.api.replaceAll("-", "_")][c.rec.replaceAll(".", "_")];
const DO = {
  list: (c) => rec(c).list(c.query), get: (c) => rec(c).get(c.id, c.query), read: (c) => rec(c).read(c.query), make: (c) => rec(c).make(c.fields, { repeatKey: c.repeat }), change: (c) => rec(c).change(c.id, c.fields, { repeatKey: c.repeat }),
  each: async (c) => { const ids = []; for await (const r of rec(c).each(c.query)) ids.push(r.id); return ids; }, float: (c) => rec(c).make({ price_minor: 1.5 }), big: (c) => rec(c).make({ lines: [{ n: 2 ** 53 }] }), put: (c) => kit.outbox(c.file).put(c.method, c.path, c.fields), send: (c) => kit.outbox(c.file).send(),
  box: (c) => { const b = kit.outbox(c.file); return { waiting: b.waiting, refused: b.refused }; }, trusted: (c) => trusted(c.secret, c.header, c.body, c.now), notice: (c) => notice(c.secret, c.header, c.body, c.now), show: () => `${JSON.stringify(kit)} ${String(kit)} ${(E.X, JSON.stringify(Object.entries(kit).map(([k]) => k)))}`,
  sign: (c) => sign(c.secret, c.body, c.now), raw: (c) => kit.request(c.method, c.path, { query: c.query, fields: c.fields }),
  watched: async (c) => { const l = []; await kit.with({ business: c.business, tries: c.tries, watch: (t) => { l.push([t.method, t.path, t.status, t.try, t.requestId !== "", t.ms >= 0]); throw new Error("a watcher that breaks"); } })[c.api].sales.list().catch(() => null); return l; },
  own: async (c) => { let n = 0; const k = kit.with({ app: c.app, fetch: (u, o) => { n++; return fetch(u, o); } }), p = await k.pos.sales.list(); return [n, p.records.length]; },
  proxied: async (c) => (await kit.with({ proxy: c.proxy })[c.api].sales.list()).records.length, many: async (c) => (await Promise.all(Array.from({ length: c.n }, () => rec(c).list(c.query)))).length,
};
for await (const line of createInterface({ input: process.stdin })) {
  const c = JSON.parse(line); let out; try { out = { ok: (await DO[c.op](c)) ?? null }; } catch (e) { if (!(e instanceof LynkOmniError)) throw e; out = { error: { status: e.status, code: e.code, message: e.reason, fix: e.fix, fields: e.fields, request_id: e.requestId, text: `${e.message} ${e.stack}` } }; }
  process.stdout.write(`${JSON.stringify(out)}\n`);
}
