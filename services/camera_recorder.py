"""Records a site's cameras on its own computer (CCTV UPDATE, master blueprint section 89, section B recording): the camera's own pictures
go into ordinary video files, untouched (core/video.py), in pieces of a few seconds. Each finished piece has its fingerprint and joins
LiveCameras once (ts/src/camlive.ts addPiece, sealed onto the one before). A line that drops is opened again by itself, and the minute it
was gone is told, never hidden. A wrong password stops the trying, because a camera may lock itself."""
import hashlib
import json
import os
import re
import threading
import time

from core import onvif as O
from core import signed_media as S
from core import video as V
from services.camera_connect import Stream

with open(os.path.join(O.ROOT, "catalog", "cctv.v1.json"), encoding="utf-8") as _f:
    RECORD = json.load(_f)["record"]


class Recorder:
    """One camera's recording. told(kind, facts): "piece" {camera, start, end, bytes, digest, file, lost,
    signed: what the camera's own signature says about the groups that ended in it, or None, signer}, "ok" and "offline" {camera, why}.
    Times are the recorder's own clock in whole seconds, the way every other service counts them."""
    def __init__(self, camera, connection, url, folder, told, now=time.time, piece_s=None, trusted=None):
        if not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", camera):
            raise ValueError("a camera's own id")
        self.camera, self.con, self.url, self.told, self.now = camera, connection, url, told, now
        self.dir, self.piece_s, self.stop_, self.state = os.path.join(folder, camera), piece_s or RECORD["piece_s"], threading.Event(), ""
        self.on, self.trusted, self.signs = None, trusted, None
        os.makedirs(self.dir, exist_ok=True)
        for name in os.listdir(self.dir):                # what was being written when the power went is not a whole piece
            if name.endswith(".part"):
                os.replace(os.path.join(self.dir, name), os.path.join(self.dir, name[:-5] + ".cut"))

    def stop(self):
        """Ends at once; what is being written becomes a whole piece."""
        self.stop_.set()
        if self.on:
            self.on.hang_up()

    def _say(self, state, why=""):
        if state != self.state:
            self.state = state
            self.told(state, {"camera": self.camera, "why": why})

    def run(self):
        tries = 0
        while not self.stop_.is_set():
            got = False
            try:
                with Stream(self.con, self.url, quiet_s=RECORD["quiet_s"]) as s:
                    self.on = s
                    for _ in self._pieces(s):
                        got, tries = True, 0
                        self._say("ok")
            except O.Trouble as e:
                if self.stop_.is_set():
                    break
                self._say("offline", e.why)
                if e.why in ("wrong_password", "no_password", "not_home"):
                    return e.why                          # only a person can put this right
            except V.BadVideo:
                self._say("offline", "no_stream")
            if self.stop_.is_set():
                break
            again = RECORD["again_s"]
            self.stop_.wait(again[0] if got else again[min(tries, len(again) - 1)])
            tries += 1
        return "stopped"

    def _pieces(self, s):
        """Writes one file after another, each beginning with a picture that stands by itself, so each plays alone. Gives after each picture."""
        P, part, rate = V.Pictures(s.track["codec"]), None, s.track["rate"]
        self.signs = S.Check(s.track["codec"], self.trusted)
        try:
            while not self.stop_.is_set():
                for x in P.feed(s.packet()):
                    if part and x["whole"] and x["t"] - part["first"] >= self.piece_s * rate:
                        self._close(part, x["t"], rate)
                        part = None
                    if part is None:
                        if not x["whole"]:
                            continue
                        begun = int(self.now())
                        name = os.path.join(self.dir, f"{begun}.mp4")
                        while os.path.exists(name) or os.path.exists(name + ".part"):
                            name = name[:-4] + "a.mp4"
                        f = open(name + ".part", "wb")
                        part = {"file": name, "f": f, "sum": hashlib.sha256(), "bytes": 0, "first": x["t"], "begun": begun, "wait": [], "n": 0, "at": 0, "lost": P.lost, "P": P}
                        self._write(part, V.start(P.codec, P.sets, rate))
                    if part["wait"] and x["t"] < part["wait"][-1]["t"]:
                        raise V.BadVideo("the camera's clock went back")
                    if part["wait"] and x["t"] - part["wait"][0]["t"] >= rate:
                        self._flush(part, x["t"])             # once a second, so a cut in the power loses a second and no more
                    part["wait"].append(x)
                    for n in x["parts"]:
                        self.signs.feed(n)
                    yield x
        finally:
            if part:
                last = part["wait"][-1]["t"] if part["wait"] else part["first"] + part["at"]
                self._close(part, last + rate // 25, rate)

    @staticmethod
    def _write(part, d):
        part["f"].write(d)
        part["sum"].update(d)
        part["bytes"] += len(d)

    def _flush(self, part, until):
        W = part["wait"]
        if W:
            part["n"] += 1
            self._write(part, V.more(part["n"], W[0]["t"] - part["first"], W, until - W[-1]["t"]))
            part["f"].flush()
            part["at"], part["wait"] = until - part["first"], []

    def _close(self, part, until, rate):
        self._flush(part, until)
        os.fsync(part["f"].fileno())
        part["f"].close()
        os.replace(part["file"] + ".part", part["file"])
        long = max(1, -(-(until - part["first"]) // rate))
        self.told("piece", {"camera": self.camera, "start": part["begun"], "end": part["begun"] + long, "bytes": part["bytes"], "digest": part["sum"].hexdigest(), "file": part["file"], "lost": part["P"].lost - part["lost"], **self._signed()})

    def _signed(self):
        c = self.signs
        said = S.worst(c.take())
        return {"signed": said, "signer": {**(c.camera or {"maker": "", "serial": "", "software": ""}), "certificate": c.prints[-1] if c.prints else "", "known": c.known == "trusted"} if said else None}
