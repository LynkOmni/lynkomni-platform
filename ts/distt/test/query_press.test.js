/** Every button of every page, pressed on a used business against the real door of the cloud: whatever a button says it did, the cloud did
 *  too, and nothing a person may press leads nowhere. A new button that needs a filled box gets its words in BOXES. */
import assert from "node:assert/strict";
import test from "node:test";
import { QY_PAGES } from "../src/queryview.js";
process.env["QY_FULL"] = "1";
const { W, device, say, tick, view } = await import("./query_cloud.js");
const S = "ama-cafe.example", L3 = "a.example/1\nb.example/1\nc.example/1";
const BOXES = { site: "third.example", follow: "new word\nother word", client: "Big Client", target: "500", fcname: "Colour", fcval: "Red", fcsrc: "", ansaid: "3000", anwho: "Assistant A", anq: "Who bakes?", aimost: "50", aiq: "Who bakes best?", ainame: "Zed Oven", rival: "zed.example", nearword: "bread", hpplace: "4", hpwho: "oven.example", limit: "4", nttext: "New oven", tnword: "lovely", rpfor: "Team", rpnote: "Hi", reviews: Array(6).fill("good bread here").join("\n"), lrclicks: "10", lrcost: "20", lrorders: "2", tglabel: "Autumn", ltto: "news.example info@news.example", lttext: "Hello {site}, our guide may help.", lkrows: `a.example/x; ${S}/rye`, cpa: "a b c d e f g h", cpb: "a b c d e f g h", mvold: `${S}/old1`, mvnew: `${S}/new1`, pva: "120;150", pvb: "120;118", ssin: "2026-12;500", listing: "map.example/me", mcword: "roll", mckinds: "bread: flour\nsushi: rice", mcfrom: L3, ppword: "rye bread", ppfrom: L3, hsrows: "Keyword;Date;Position\nrye bread;2025-04-03;4", hstool: "Third", rows: "Keyword;Searches\nabc;100", words: "a\nb", html: "<html><title>x</title></html>", idseed: "bread", ask: "how many visits", sendto: "a@b.example", fifind: "rye" };
const DONE = ["qy_said_kept", "qy_said_out", "qy_moment", "qy_said_yes", "qy_said_live", "qy_said_undone", "qy_said_site", "qy_said_fix_ask", "qy_sh_count_ok"].map((k) => W[k]);
/** Presses each kind of button once on each page; gives how many, and everything that went wrong. */
async function press(d, rounds = 3) {
    assert.equal(await d.link.sync(), "fresh");
    const v = view(d.link.world, d.link), seen = new Set(), wrong = [];
    for (let round = 0; round < rounds; round++)
        for (const p of [...QY_PAGES, "report"]) {
            v.page = p;
            const acts = [...v.draw().matchAll(/<button[^>]*data-qy="([^"]+)"[^>]*>/g)].map((m) => m[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&")).filter((a) => !/^(go|open|who|line|siteout|everything|wholelist)\b/.test(a));
            if (v.page !== p)
                continue; // a page this person does not have
            for (const a of acts) {
                const k = `${p} ${a.split(":")[0]}`;
                v.page = p;
                if (seen.has(k) || !v.draw().includes(`data-qy="${a.replace(/&/g, "&amp;")}"`))
                    continue;
                seen.add(k);
                Object.assign(v.f, BOXES);
                for (const x of d.link.world.ai.result.look)
                    v.f[`look_${x.id}`] = "4000";
                const live = d.link.world.live, had = live.changes.length, waits = d.link.waits;
                v.act(a);
                const note = v.note, sent = live.changes.length - had + (d.link.waits - waits);
                v.draw();
                if (note && (note.text === undefined || [W["qy_why_no_door"], W["qy_why_not_allowed"], W["qy_why_only_owner"]].includes(note.text)))
                    wrong.push(`${k}: ${note.text}`);
                if (note?.ok && DONE.includes(note.text) && !sent)
                    wrong.push(`${k}: says done, and nothing was sent`);
                d.link.refused.length = 0;
                if (await d.link.sync() === "closed") {
                    wrong.push(`${k}: closed`);
                    return { n: seen.size, wrong, kinds: seen };
                }
                await tick(2);
                for (const c of d.link.world.live.changes.filter((y) => y.state === "failed" && y.why !== "not_clear"))
                    wrong.push(`${k}: ${c.kind} ${c.why}`);
                for (const c of d.link.refused)
                    wrong.push(`${k}: ${c.kind} ${c.why}`);
                d.link.world.live.changes.length = 0;
                v.fresh(d.link.world);
            }
        }
    return { n: seen.size, wrong, kinds: seen };
}
/** "not_clear" is an honest answer: LynkAssist found nothing true that fits. */
const doors = { task: () => "task-1", taskOpen: () => true, ads: () => "LOAD-1" };
test("a reader and a client's person find no button that is refused, and change nothing", async () => {
    await say({ sql: `insert into qy_client values('m','c1','Hill Tea',1)` });
    for (const role of ["viewer", "client"]) {
        if (role === "client")
            await say({ sql: `update qy_site set client='c1' where site='${S}'` });
        const r = await press(device("Vera", role, undefined, undefined, `desk-${role}`, doors));
        assert.deepEqual(r.wrong, [], role);
        assert.ok(r.n > 8, `${role} ${r.n}`);
    }
    await say({ sql: "update qy_site set client=null where client='c1'" });
});
test("staff and a manager find no button that is refused", async () => {
    for (const [who, role] of [["Keza", "staff"], ["Joel", "manager"]]) {
        const r = await press(device(who, role, undefined, undefined, `desk-${role}`, doors));
        assert.deepEqual(r.wrong, [], role);
        assert.ok(r.n > 50, `${role} ${r.n}`);
    }
});
test("no button of the owner leads nowhere, and what a button says it did the cloud did", async () => {
    const r = await press(device("Ama", "owner", undefined, undefined, "desk", doors));
    assert.deepEqual(r.wrong, []);
    assert.ok(r.n > 60, String(r.n));
});
test("a business that begins on Free finds no button that leads nowhere", async () => {
    const a = device("Ben@new", "owner", undefined, undefined, "ben", doors);
    await a.link.sync();
    const v = view(a.link.world, a.link);
    v.f["site"] = "good-oven.example";
    v.act("site");
    await a.link.sync();
    BOXES["site"] = "second.example";
    const r = await press(device("Ben@new", "owner", undefined, undefined, "ben-2", doors)), full = r.wrong.filter((x) => !/plan_limit$/.test(x));
    assert.deepEqual(full, []);
    assert.ok(r.n > 40, String(r.n));
});
test("a word that is let go is gone, with its label and its goal", async () => {
    const d = device("Ama", "owner", undefined, undefined, "desk-9");
    await d.link.sync();
    const v = view(d.link.world, d.link);
    v.page = "setup";
    const w = d.link.world.live.followed(S)[0];
    v.f["ufword"] = w;
    v.act("unfollow");
    assert.equal(v.note.text, W["qy_said_out"]);
    await d.link.sync();
    assert.ok(!d.link.world.live.followed(S).includes(w));
});
test("when Google lets LynkQuery in no more, Set up says so and how to put it right", async () => {
    await say({ sql: "update qy_site set google_ref='secret://g' where site='ama-cafe.example'" });
    await say({ sql: "insert or replace into qy_google values('m','ama-cafe.example','sc-domain:ama-cafe.example','key','2026-12-20')" });
    const d = device("Ama", "owner", undefined, undefined, "desk-google", doors);
    await d.link.sync();
    const v = view(d.link.world, d.link);
    v.page = "setup";
    assert.ok(v.draw().includes(W["qy_ai_key"].replace("{me}", "LynkQuery")));
});
