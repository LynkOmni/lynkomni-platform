"""LynkCCTV records a camera of the open standard on the site's own disk (tried on the simulator with a drawn test pattern)."""
import hashlib
import os
import tempfile
import threading
import time
import unittest

from services import camera_connect as C
from services.camera_recorder import RECORD, Recorder
from tests.camera_signer import NOW, Signer, certificate, pem
from tests.camera_sim import Sim
from tests.test_video import boxes, nals, packets

NET = ("127.0.0.0/8",)


class Recording(unittest.TestCase):
    def go(self, until, password="right one", film=None, trusted=None, **k):
        sim = Sim(film=film or packets("h265"), **k)
        self.addCleanup(sim.close)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        con = C.Camera(sim.address, "admin", "right one", NET)
        url = con.about()["keep"]["stream"]
        con.password = password
        told, self.dir = [], tmp.name
        r = Recorder("cc1", con, url, tmp.name, lambda k, f: told.append((k, f)), piece_s=1, trusted=trusted)
        t = threading.Thread(target=r.run, daemon=True)
        t.start()
        end = time.monotonic() + 10
        while not until(told) and time.monotonic() < end and t.is_alive():
            time.sleep(.02)
        r.stop()
        sim.close()
        t.join(5)
        self.assertFalse(t.is_alive())
        return told, sim

    def test_pieces_are_whole_files_with_their_fingerprint(self):
        told, _ = self.go(lambda T: any(k == "piece" for k, _ in T))
        self.assertEqual(told[0], ("ok", {"camera": "cc1", "why": ""}))
        p = next(f for k, f in told if k == "piece")
        d = open(p["file"], "rb").read()
        self.assertEqual((p["bytes"], p["digest"], p["end"] - p["start"], p["lost"]), (len(d), hashlib.sha256(d).hexdigest(), 1, 0))       # ten pictures at ten a second: one second
        names = [n for n, _ in boxes(d)]
        self.assertEqual((names[:2], names[-1]), (["ftyp", "moov"], "mdat"))

    def test_a_line_that_drops_comes_back_by_itself_and_is_told(self):
        told, sim = self.go(lambda T: [k for k, _ in T].count("ok") == 2 and sum(k == "piece" for k, _ in T) >= 2, cut_after=30)
        self.assertEqual([k for k, _ in told if k != "piece"][:3], ["ok", "offline", "ok"])
        self.assertEqual(sim.plays, 2)
        self.assertFalse([n for n in os.listdir(os.path.join(self.dir, "cc1")) if n.endswith(".part")])        # what was seen before the cut is kept as a piece

    def test_a_wrong_password_stops_the_trying(self):
        told, _ = self.go(lambda T: any(k == "offline" for k, _ in T), password="changed since")
        self.assertEqual(told, [("offline", {"camera": "cc1", "why": "wrong_password"})])

    def test_a_camera_that_signs_is_checked_while_it_is_recorded(self):
        root = certificate("Maker")
        signer, film, first = Signer("h265", *certificate("Camera", root)), [], True
        for n in nals("h265"):                               # the test pattern again, with the camera's own message before each next group
            k = n[0] >> 1 & 63
            if 16 <= k <= 21 and not first:
                film.append(signer.close(NOW, NOW + 1))
            if k < 32:
                signer.add(n, 16 <= k <= 21)
                first = False
            film.append(n)
        whole = lambda T: sum(f.get("signed") == "right" for k, f in T if k == "piece") >= 1
        told, _ = self.go(whole, film=packets("h265", parts=film), trusted=pem(root[0]))
        self.assertNotIn("changed", {f.get("signed") for k, f in told if k == "piece"})
        p = next(f for k, f in told if k == "piece" and f["signed"])
        self.assertEqual((p["signed"], p["signer"]["maker"], p["signer"]["known"], len(p["signer"]["certificate"])), ("right", "Acme", True, 64))
        told, _ = self.go(lambda T: any(k == "piece" for k, _ in T))
        self.assertIsNone(next(f for k, f in told if k == "piece")["signed"])      # most cameras do not sign: nothing is claimed

    def test_what_a_power_cut_left_is_never_taken_for_a_whole_piece(self):
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "cc1"))
            open(os.path.join(d, "cc1", "5.mp4.part"), "wb").close()
            Recorder("cc1", None, "", d, None)
            self.assertEqual(os.listdir(os.path.join(d, "cc1")), ["5.mp4.cut"])
            with self.assertRaises(ValueError):
                Recorder("../up", None, "", d, None)
        self.assertEqual(RECORD["again_s"], sorted(RECORD["again_s"]))


if __name__ == "__main__":
    unittest.main()
