"""Backup power (core/power.py, services/backup_power.py; master blueprint 89.9): the shared cases, a made-up unit on a real socket, and who
is told."""
import os, socket, subprocess, sys, threading, unittest
from core import power as P
from services import backup_power as B

ROOT, T0 = os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 1_800_000_000
on = lambda t=T0, **k: {**dict(t=t, source="battery", percent=60, minutes=40, low=False, worn=False), **k}


def unit(values, community=b"yard", wrong_id=False):
    """A made-up unit: answers one question the way RFC 1628 units do; a value it does not have is "no such object" (0x80)."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.bind(("127.0.0.1", 0)); s.settimeout(3)
    def run():
        try:
            raw, who = s.recvfrom(4096); ver, com, pdu = B._all(B._read(raw, 0)[1]); rid, _, _, rows = B._all(pdu[1]); asked = {B._oid(o)[2:]: n for n, o in B.ASK.items()}
            if com[1] != community: return
            out = b"".join(B._tlv(0x30, B._tlv(6, oid) + (B._int(values[asked[oid]]) if asked[oid] in values else B._tlv(0x80, b""))) for _, row in B._all(rows[1]) for (_, oid) in [B._all(row)[0]])
            n = int.from_bytes(rid[1], "big") + wrong_id
            s.sendto(B._tlv(0x30, B._int(1) + B._tlv(4, com[1]) + B._tlv(0xA2, B._int(n) + B._int(0) + B._int(0) + B._tlv(0x30, out))), who)
        except OSError: pass
        finally: s.close()
    threading.Thread(target=run, daemon=True).start(); return s.getsockname()[1]


class Power(unittest.TestCase):
    def test_the_shared_cases_are_current(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "power_vectors.py"), "--check"], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout)

    def test_the_question_is_written_as_the_standard_says(self):
        self.assertEqual(B._oid((1, 3, 6, 1, 4, 1, 2680, 1)).hex(), "0608" + "2b06010401947801")      # 2680 = 20 x 128 + 120: 0x94 0x78
        q = B.question("public", 1, ("battery",)).hex(); row = "060a2b060102012101020100" + "0500"                    # by hand: the object 1.3.6.1.2.1.33.1.2.1.0 and an empty value
        self.assertEqual(q, "3028" + "020101" + "04067075626c6963" + "a01b" + "020101" + "020100" + "020100" + "3010" + "300e" + row)      # 0x1b = 3 numbers of 3 bytes and a list of 18; 0x28 = 3 + 8 + 29

    def test_a_unit_on_the_network_is_read(self):
        r = B.ask("127.0.0.1", "yard", T0, unit({"battery": 2, "minutes": 40, "percent": 60, "output": 5, "test": 1})); self.assertEqual(r, on())
        r = B.ask("127.0.0.1", "yard", T0, unit({"battery": 3, "output": 5})); self.assertEqual((r["percent"], r["minutes"], P.state(r, T0)), (None, None, "low"))      # it says itself that it is nearly empty
        r = B.ask("127.0.0.1", "yard", T0, unit({"output": 3, "test": 3})); self.assertEqual(P.state(r, T0), "worn")

    def test_no_answer_and_a_wrong_answer_are_never_fine(self):
        for port in (unit({"output": 3}, community=b"other"), unit({"output": 3}, wrong_id=True), unit({"percent": 50})): self.assertIsNone(B.ask("127.0.0.1", "yard", T0, port, wait_s=.2, tries=1))
        for raw in (b"", b"\x30", b"\x30\x84\xff\xff\xff\xff", b"\x30\x03\x02\x01\x01", os.urandom(60)): self.assertIsNone(B.answer(raw, 5))

    def test_the_sites_people_hear_it_once_for_each_power_cut(self):
        from services.platform import Platform
        p = Platform(); m = "0b8f2c34-5d6e-4f70-8a91-b2c3d4e5f607"; p.business.create(m, "Harbour", "shop", "XX", "USD", now=T0); p.billing.set_plan(m, "lynkcctv", "plus"); p.billing.set_plan(m, "lynkgate", "plus")
        p.cctv.site(m, "s1", ["u-ama"]); p.gate.site(m, "g1", ["u-kofi"]); told = lambda who: [l["kind"] for l in p.notifier.lines.values() if l["person"] == who]
        def say(t, r):
            p.cctv.heard(m, "s1", now=t, power=r); p.gate.heard(m, "g1", now=t, power=r); p.flow.tick("minutely", [m], now=t)
        say(T0, on()); self.assertEqual(told("u-ama"), []); say(T0 + 60, on(T0 + 60, percent=20)); say(T0 + 120, on(T0 + 120, percent=15)); self.assertEqual((told("u-ama"), told("u-kofi")), (["site_power_low"], ["site_power_low"]))
        say(T0 + 180, on(T0 + 180, source="mains", percent=15)); say(T0 + 240, on(T0 + 240, percent=10)); self.assertEqual(len(told("u-ama")), 2, "a new cut is told again")
        say(T0 + 300, on(T0, percent=90)); self.assertEqual(p.cctv._site(m, "s1")["power"]["percent"], 10, "an older word changes nothing"); say(T0 + 310, {"t": T0 + 310, "source": "wind"}); self.assertEqual(p.cctv._site(m, "s1")["power"]["percent"], 10)


if __name__ == "__main__":
    unittest.main()
