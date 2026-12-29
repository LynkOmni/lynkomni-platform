"""The one door through which a health device asks the cloud (services/health_door.py; MED, section 9C). The last test runs the real
TypeScript classes of the tablets against the real cloud over a network connection. Invented people and figures only (TST-001)."""
import http.server
import json
import os
import shutil
import subprocess
import tempfile
import unittest

os.environ["LYNK_MODE"] = "sandbox"

from identity.device_session import Sessions, sign_request
from identity.offline import DeviceKey
from services import health_door as D
from tests.test_health_automations import Case, T0
from tools import health_door_vectors as V

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Door(Case):
    def setUp(self):
        super().setUp()
        self.d = self.p.health_door

    def enter(self, kind="staff", key=None):
        key = key or DeviceKey()
        code = self.d.invite(self.place, "own", kind)
        body = {"code": code, "key": key.public, "sig": key.sign({"what": "join", "code": code})}
        status, a = self.d.handle("join", json.dumps(body))
        self.assertEqual(status, 200, a)
        return key, a["ok"]["device"], body

    def hello(self, key, device, ts=None, nonce="n1"):
        ts = self.now if ts is None else ts
        return self.d.handle("hello", json.dumps({"device": device, "ts": ts, "nonce": nonce, "sig": key.sign({"what": "hello", "device": device, "ts": ts, "nonce": nonce})}))

    def open(self, kind="staff"):
        key, device, _ = self.enter(kind)
        return key, device, self.hello(key, device)[1]["ok"]["token"]

    def ask(self, k, what, **x):
        body = json.dumps(x)
        ts, nonce, sig = sign_request(k[0], k[2], "POST", D.address(what, body), now=self.now)
        return self.d.handle(what, body, k[2], ts, nonce, sig)

    def test_a_device_joins_once_with_a_code_from_the_owner(self):
        for by in ("nia", "rex", "nobody"):
            with self.assertRaises(PermissionError):
                self.d.invite(self.place, by, "staff")
        with self.assertRaises(ValueError):
            self.d.invite(self.place, "own", "screen")
        key, device, body = self.enter()
        self.assertEqual(self.d.handle("join", json.dumps(body)), (404, {"why": "unknown"}), "a code works once")
        code = self.d.invite(self.place, "cleo", "staff")
        self.assertEqual(self.d.handle("join", json.dumps({"code": code, "key": key.public, "sig": DeviceKey().sign({"what": "join", "code": code})}))[0], 401, "the key must be its own")
        self.now += D.CODE_S
        self.assertEqual(self.d.handle("join", json.dumps({"code": code, "key": key.public, "sig": key.sign({"what": "join", "code": code})}))[0], 404, "ten minutes are over")
        self.assertNotIn(code, str(self.d.db.execute("select * from hd_codes").fetchall()))
        self.assertEqual([x["device"] for x in self.d.devices(self.place, "own")], [device])

    def test_a_request_that_was_changed_copied_or_repeated_is_refused(self):
        k = self.open()
        self.assertEqual(self.ask(k, "names")[0], 200)
        body = json.dumps({"after": 0})
        proof = sign_request(k[0], k[2], "POST", D.address("give", body), now=self.now)
        self.assertEqual(self.d.handle("give", body, k[2], *proof)[0], 200)
        self.assertEqual(self.d.handle("give", body, k[2], *proof)[1]["why"], "proof_replayed")
        proof = sign_request(k[0], k[2], "POST", D.address("give", body), now=self.now)
        self.assertEqual(self.d.handle("give", json.dumps({"after": 5}), k[2], *proof), (401, {"why": "not_this_device", "now": self.now}), "another body")
        self.assertEqual(self.ask(k, "names")[0], 200)
        thief = (DeviceKey(), k[1], k[2])
        self.assertEqual([self.ask(thief, "names")[1]["why"] for _ in range(4)], ["not_this_device"] * 3 + ["session_ended"])
        self.assertEqual(self.ask(k, "names")[1]["why"], "session_ended", "the real one opens a new session by itself")
        self.assertEqual(self.hello(k[0], k[1])[1]["why"], "proof_replayed")
        self.assertEqual(self.hello(k[0], k[1], nonce="n2")[0], 200)
        self.assertEqual(self.hello(k[0], k[1], ts=self.now - 121, nonce="n3"), (401, {"why": "proof_too_old", "now": self.now}), "it is told the time")
        self.assertEqual(self.hello(thief[0], k[1], nonce="n4")[1]["why"], "not_this_device")

    def test_a_lost_tablet_gets_nothing_more_at_once(self):
        k = self.open()
        self.h.end_device(self.place, k[1], "own", now=self.now)
        self.assertEqual(self.ask(k, "names")[1]["why"], "device")
        self.assertEqual(self.hello(k[0], k[1], nonce="n2")[1]["why"], "device")
        self.assertEqual(self.d.devices(self.place, "own"), [])

    def test_the_list_of_devices_is_for_those_who_lead(self):
        k = self.open()
        code = self.ask(k, "device_invite", by="cleo", kind="kiosk", name="  Front   door ")[1]["ok"]
        key = DeviceKey()
        new = self.d.handle("join", json.dumps({"code": code, "key": key.public, "sig": key.sign({"what": "join", "code": code})}))[1]["ok"]
        self.now += 60
        self.assertEqual(self.hello(key, new["device"], nonce="n9")[0], 200)
        first, second = self.ask(k, "devices", by="own")[1]["ok"]
        self.assertEqual((first["device"], first["seen"], first["name"]), (k[1], self.now, ""))
        self.assertEqual((second["name"], second["kind"], second["code"]), ("Front door", "kiosk", new["code"]))
        self.assertEqual(self.ask(k, "devices", by="nia")[1]["why"], "role")
        self.assertEqual(self.ask(k, "device_invite", by="cleo", kind="staff", name="x" * 41)[1]["why"], "name")
        self.assertEqual(self.ask(k, "device_end", by="cleo", device=k[1])[1]["why"], "device_itself")
        self.assertEqual(self.ask(k, "device_end", by="nia", device=new["device"])[1]["why"], "role")
        self.assertEqual(self.ask(k, "device_end", by="cleo", device="hd-other")[0], 404)
        self.assertEqual(self.ask(k, "device_end", by="cleo", device=new["device"])[1], {"ok": None})
        self.assertEqual(self.hello(key, new["device"], nonce="n10")[1]["why"], "device")
        self.assertEqual(len(self.ask(k, "devices", by="own")[1]["ok"]), 1)

    def test_a_kiosk_brings_and_never_reads(self):
        k = self.open("kiosk")
        self.assertEqual(self.ask(k, "take", entries=[])[1], {"ok": {"got": [], "aside": [], "clock_ahead": False}})
        allowed = {w for w, c in self.d.calls.items() if "kiosk" in c[0]}
        self.assertEqual(allowed, {"take", "rules", "hand_name"})
        for w in set(self.d.calls) - allowed:
            self.assertEqual(self.ask(k, w)[1]["why"], "device", w)

    def test_each_person_gets_only_what_their_role_allows(self):
        k = self.open()
        self.a.task(self.place, "missed_visit", "nurse", "R1", "x", self.now)
        self.assertEqual(len(self.ask(k, "tasks", by="nia")[1]["ok"]), 1)
        self.assertEqual(self.ask(k, "tasks", by="rex")[1]["ok"], [])
        self.assertEqual(self.ask(k, "tasks", by="nobody"), (403, {"why": "role", "now": self.now}))
        i = self.ask(k, "tasks", by="nia")[1]["ok"][0]["id"]
        self.assertEqual(self.ask(k, "finish", by="nia", task=i, note=" ")[1]["why"], "note")
        self.assertEqual(self.ask(k, "finish", by="nia", task=i, note="Called")[0], 200)
        self.assertEqual(self.ask(k, "finish", by="nia", task=i, note="Called")[0], 404)
        self.assertEqual(self.ask(k, "asides", by="nia")[1]["why"], "role")
        self.assertEqual(self.ask(k, "link_switch", by="cleo", link="hr-health", on=True)[1]["why"], "role")
        self.assertEqual(self.ask(k, "link_switch", by="own", link="hr-health", on=True)[1], {"ok": True})
        self.assertEqual(self.ask(k, "elsewhere", by="ama", p=self.ann)[1]["why"], "not_shared")

    def test_only_the_exact_fields_and_nothing_strange(self):
        k = self.open()
        for x in ({}, {"by": "nia", "more": 1}, {"by": 7}, {"by": True}):
            self.assertEqual(self.ask(k, "tasks", **x), (400, {"why": "not_right"}))
        self.assertEqual(self.ask(k, "give", after=True)[0], 400, "yes is not a number")
        self.assertEqual(self.ask(k, "erase", by="own")[0], 404)
        self.assertEqual(self.d.handle("names", "not json")[0], 400)
        self.assertEqual(self.d.handle("names", "[]")[0], 400)
        self.assertEqual(self.d.handle("take", " " * (D.LONGEST + 1))[1]["why"], "too_big")
        self.assertEqual(self.d.handle("names", "{}", k[2], "1", "n", "s")[0], 400)

    def test_guessing_emergency_codes_has_an_end(self):
        k = self.open()
        self.assertEqual([self.ask(k, "emergency", by="ama", code="A" * 16, why="Unconscious")[1]["why"] for _ in range(6)], ["unknown"] * 5 + ["wait"])
        self.now += D.GUESS_S + 1
        self.assertEqual(self.ask(k, "emergency", by="ama", code="A" * 16, why="Unconscious")[1]["why"], "unknown")

    def test_a_flood_waits_and_the_next_minute_goes_on(self):
        k = self.open()
        self.assertEqual({self.ask(k, "rules")[0] for _ in range(D.A_MINUTE)}, {200})
        self.assertEqual(self.ask(k, "rules")[0], 429)
        self.now += 60
        self.assertEqual(self.ask(k, "rules")[0], 200)

    def test_our_own_failure_shows_a_number_and_nothing_else(self):
        k = self.open()
        self.d.calls["names"] = (("staff",), {}, lambda d, t, x: 1 / 0)
        with self.assertLogs("lynkomni.health", "ERROR") as log:
            status, a = self.ask(k, "names")
        self.assertEqual((status, set(a), a["why"]), (500, {"why", "ref"}, "ours"))
        self.assertIn(a["ref"], log.output[0])

    def test_what_was_asked_is_counted_and_never_written_down(self):
        k = self.open()
        self.ask(k, "emergency", by="ama", code="SECRETCODE", why="Unconscious person")
        kept = str(self.d.db.execute("select * from hd_count").fetchall())
        self.assertIn("emergency", kept)
        for word in ("SECRET", "Unconscious", "ama"):
            self.assertNotIn(word, kept)

    def test_the_vectors_are_up_to_date(self):
        with open(V.OUT, encoding="utf-8") as f:
            self.assertEqual(json.load(f), V.build(), "run tools/health_door_vectors.py")

    @unittest.skipUnless(shutil.which("node") and os.path.exists(os.path.join(ROOT, "ts", "dist", "src", "meddoor.js")), "needs the built TypeScript")
    def test_the_real_tablet_and_the_real_cloud_over_the_network(self):
        door, test = self.d, self

        class Front(http.server.BaseHTTPRequestHandler):
            def do_POST(self):
                body = self.rfile.read(int(self.headers["content-length"])).decode()
                g = self.headers.get
                status, a = door.handle(self.path.split("/")[-1], body, g("x-token", ""), int(g("x-ts", "0")), g("x-nonce", ""), g("x-sig", ""), now=test.now)
                out = json.dumps(a).encode()
                self.send_response(status)
                self.send_header("content-length", str(len(out)))
                self.end_headers()
                self.wfile.write(out)

            def log_message(self, *a):
                pass

        cust = "01890000-0000-7000-8000-000000000001"
        self.p.shared.set_link("m-clinic", "booking-health", True, "own")
        self.p.health_links._wait("m-clinic", "customer", cust, self.place, "BookingConfirmed", {"booking_id": cust, "kind": "appointment", "place_id": cust, "starts_at": "2027-03-20T08:00:00Z", "customer_id": cust}, self.now)
        self.a.task(self.place, "missed_visit", "nurse", "R1", "x", self.now)
        code = self.d.invite(self.place, "own", "staff")
        self.p.c.store.db.commit()
        # the test's own thread made the database, so the requests are answered in it, one after the other
        srv = http.server.HTTPServer(("127.0.0.1", 0), Front)
        srv.timeout = 0.05
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "day.mjs")
            with open(path, "w", encoding="utf-8") as f:
                f.write(DAY.replace("%SRC%", os.path.join(ROOT, "ts", "dist", "src")))
            run = subprocess.Popen(["node", path, f"http://127.0.0.1:{srv.server_port}", code, self.ben], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            while run.poll() is None:
                srv.handle_request()
            out, err = run.communicate()
        srv.server_close()
        self.assertEqual(run.returncode, 0, err)
        a = json.loads(out)
        self.assertEqual(a["queue"], 0, "everything written on the tablet is in the cloud")
        self.assertIn(a["p"], {op["p"] for _, op in self.h._rows(self.place)})
        self.assertEqual(a["names"], {a["p"]: "Zoe"})
        self.assertEqual(a["people"], 3, "the two of the cloud and the one written here")
        self.assertEqual((a["tasks"], a["left"], a["nurse_asides"], a["links"], a["links_left"]), (1, 0, "role", 1, 0))
        self.assertEqual(self.tasks("missed_visit"), [])
        self.assertEqual(self.p.health_links._pair("m-clinic", "customer", cust), (self.place, self.ben))


DAY = """
import { LiveMed } from "%SRC%/medcare.js";
import { LiveMedDesk, LiveMedNames, LiveMedSync } from "%SRC%/medcloud.js";
import { LiveMedTodo } from "%SRC%/medtodo.js";
import { MedDoor, medDoorJoin, medDoorKey } from "%SRC%/meddoor.js";
const [, , url, code, ben] = process.argv;
const wire = async (what, body, p) => { const r = await fetch(`${url}/health/door/${what}`, { method: "POST", body, headers: p ? { "x-token": p.token, "x-ts": String(p.ts), "x-nonce": p.nonce, "x-sig": p.sig } : {} }); return { status: r.status, answer: await r.json() }; };
const key = await medDoorKey(), me = await medDoorJoin(wire, key, code), door = new MedDoor(me.device, key, wire, () => Date.now());
const M = new LiveMed(me.code, [{ id: "rex", role: "reception" }, { id: "nia", role: "nurse" }], () => Math.floor(Date.now() / 60000));
const S = new LiveMedSync(M, door, () => Date.now()), N = new LiveMedNames(S, M, door), r = M.register("rex", { ref: "v" });
N.hand(r.p, "Zoe", ""); if (!(await S.round())) throw new Error("the first round"); await N.flush();
const T = new LiveMedTodo(door, () => true); await T.load("nia"); const tasks = T.for("nia").length; await T.finish("nia", T.for("nia")[0].id, "Called");
const D = new LiveMedDesk(M, door, () => true), aside = await D.load("nia"), l = await door.overview("rex");
await door.pair("rex", "customer", l.open[0].theirs, ben);
console.log(JSON.stringify({ p: r.p, queue: S.queue().length, names: await door.names(), people: M.patients().length, tasks, left: T.for("nia").length, nurse_asides: aside.why, links: l.open.length, links_left: (await door.overview("rex")).open.length }));
"""

del Case
if __name__ == "__main__":
    unittest.main()
