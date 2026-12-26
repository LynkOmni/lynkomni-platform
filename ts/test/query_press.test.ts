/** Every button of every page, pressed on a used business against the real door of the cloud: whatever a button says it did, the cloud did
 *  too, and nothing a person may press leads nowhere. A new button that needs a filled box gets its words in BOXES. */
import assert from "node:assert/strict";
import test from "node:test";
import { QY_PAGES } from "../src/queryview.js";

process.env["QY_FULL"] = "1"; const { W, device, tick, view } = await import("./query_cloud.js");
const d = device("Ama", "owner", undefined, undefined, "desk", { task: () => "task-1", taskOpen: () => true, ads: () => "LOAD-1" }); await d.link.sync(); const v = view(d.link.world!, d.link), S = d.link.world!.site, L3 = "a.example/1\nb.example/1\nc.example/1";
const BOXES: Record<string, string> = { site: "third.example", follow: "new word\nother word", client: "Big Client", target: "500", fcname: "Colour", fcval: "Red", fcsrc: "", ansaid: "3000", anwho: "Assistant A", anq: "Who bakes?", aimost: "50", aiq: "Who bakes best?", ainame: "Zed Oven", rival: "zed.example", nearword: "bread", hpplace: "4", hpwho: "oven.example", limit: "4", nttext: "New oven", tnword: "lovely", rpfor: "Team", rpnote: "Hi", reviews: Array(6).fill("good bread here").join("\n"), lrclicks: "10", lrcost: "20", lrorders: "2", tglabel: "Autumn", ltto: "news.example info@news.example", lttext: "Hello {site}, our guide may help.", lkrows: `a.example/x; ${S}/rye`, cpa: "a b c d e f g h", cpb: "a b c d e f g h", mvold: `${S}/old1`, mvnew: `${S}/new1`, pva: "120;150", pvb: "120;118", ssin: "2026-12;500", listing: "map.example/me", mcword: "roll", mckinds: "bread: flour\nsushi: rice", mcfrom: L3, ppword: "rye bread", ppfrom: L3, hsrows: "Keyword;Date;Position\nrye bread;2025-04-03;4", hstool: "Third", rows: "Keyword;Searches\nabc;100", words: "a\nb", html: "<html><title>x</title></html>", idseed: "bread", ask: "how many visits", sendto: "a@b.example", fifind: "rye" };
const DONE = ["qy_said_kept", "qy_said_out", "qy_moment", "qy_said_yes", "qy_said_live", "qy_said_undone", "qy_said_site", "qy_said_fix_ask", "qy_sh_count_ok"].map((k) => W[k]!);

test("no button leads nowhere, and what a button says it did the cloud did", async () => {
  const seen = new Set<string>(), wrong: string[] = [];
  for (let round = 0; round < 3; round++) for (const p of [...QY_PAGES, "report"] as const) {
    v.page = p; const acts = [...v.draw().matchAll(/<button[^>]*data-qy="([^"]+)"[^>]*>/g)].map((m) => m[1]!.replace(/&quot;/g, '"').replace(/&amp;/g, "&")).filter((a) => !/^(go|open|who|line|siteout|everything|wholelist)\b/.test(a));
    for (const a of acts) {
      const k = `${p} ${a.split(":")[0]}`; v.page = p; if (seen.has(k) || !v.draw().includes(`data-qy="${a.replace(/&/g, "&amp;")}"`)) continue; seen.add(k); Object.assign(v.f, BOXES); for (const x of d.link.world!.ai.result.look) v.f[`look_${x.id}`] = "4000";
      const live = d.link.world!.live, had = live.changes.length, waits = d.link.waits; v.act(a); const note = v.note, sent = live.changes.length - had + (d.link.waits - waits); v.draw();
      if (note && (note.text === undefined || note.text === W["qy_why_no_door"])) wrong.push(`${k}: ${note.text}`); if (note?.ok && DONE.includes(note.text) && !sent) wrong.push(`${k}: says done, and nothing was sent`);
      d.link.refused.length = 0; await d.link.sync(); await tick(2); for (const c of d.link.world!.live.changes.filter((y) => y.state === "failed")) wrong.push(`${k}: ${c.kind} ${c.why}`); for (const c of d.link.refused) wrong.push(`${k}: ${c.kind} ${c.why}`); d.link.world!.live.changes.length = 0; v.fresh(d.link.world!);
    }
  }
  assert.deepEqual(wrong, []); assert.ok(seen.size > 85, String(seen.size));
});
test("a word that is let go is gone, with its label and its goal", async () => {
  v.page = "setup"; const w = d.link.world!.live.followed(S)[0]!; v.f["ufword"] = w; v.act("unfollow"); assert.equal(v.note!.text, W["qy_said_out"]); await d.link.sync(); assert.ok(!d.link.world!.live.followed(S).includes(w));
});
