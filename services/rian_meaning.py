"""The meaning finder of LynkRian Zap on the shop's own computer: how near a question is in meaning to every ready one, so that Zap can offer a choice
where its own words find nothing (core/rian_zap.py meant). A small free model reads both; it writes nothing, nothing asked is kept, and
without it Zap works as before. Finder runs the model with llama.cpp (MIT) on this computer only, when it is needed."""
import json, threading, time, urllib.request

from core.rian_zap import ZAP
from services.rian_program import Program

F, MOST = ZAP["finder"], 50                                                                     # the nearest ways of asking that go back; the device needs only a few


def _unit(v):
    size = sum(x * x for x in v) ** 0.5
    return [x / size for x in v] if size else None


class Finder:
    """file() -> (the model's file, its step) that is on the shelf now, or None; facts() as in services/rian_shop.py. It starts with a question and stops
    after a quiet while, so it takes no memory from the shop's other work."""
    def __init__(self, file, facts, make=Program, clock=time.monotonic):
        self.file, self.facts, self.make, self.clock = file, facts, make, clock
        self.program, self.running_step, self.used, self.lock = None, None, 0.0, threading.Lock()

    def here(self):
        return self.file() is not None and self.facts()["memory_gb"] >= F["memory_gb"]

    def step(self):
        """Which version is on the shelf: what another version read is not compared with this one."""
        now = self.file()
        return now[1] if now else None

    def encode(self, texts):
        """One list of numbers for each text. An error when it is not here, busy too long or does not start."""
        if not self.here() or not self.lock.acquire(timeout=F["wait_s"]):
            raise OSError("the finder is not free")
        try:
            path, step = self.file()
            if step != self.running_step:                                     # a newer one took over on the shelf
                self._stop()
                self.program, self.running_step = self.make(path, near=True), step
            if not self.program.start(F["start_s"])["ok"]:
                raise OSError("the finder does not start")
            out = []
            for i in range(0, len(texts), F["at_once"]):
                part = texts[i:i + F["at_once"]]
                req = urllib.request.Request(f"http://127.0.0.1:{self.program.port}/v1/embeddings", json.dumps({"input": part}).encode(), self.program.headers())
                with self.program.open.open(req, timeout=F["seconds_max"]) as r:
                    rows = {d["index"]: d["embedding"] for d in json.load(r)["data"]}
                out += [rows[n] for n in range(len(part))]
            return out
        finally:
            self.used = self.clock()
            self.lock.release()

    def tick(self):
        """Every few seconds: after a quiet while its memory is given back."""
        if self.program is not None and self.program.running() and self.clock() - self.used > F["quiet_s"] and self.lock.acquire(blocking=False):
            try:
                self.program.stop()
            finally:
                self.lock.release()

    def _stop(self):
        if self.program is not None:
            self.program.stop()
        self.program, self.running_step = None, None

    def stop(self):
        with self.lock:
            self._stop()


class Meaning:
    """encode([text]) -> one list of numbers each. packs: {language: the entries of the signed help pack}. A language is read once, on its first
    question, and again after a new version of the model (step)."""
    def __init__(self, encode, packs, here=lambda: True, step=lambda: 0):
        self.encode, self.packs, self.here, self.step, self.ready, self.of = encode, packs, here, step, {}, None

    def _ways(self, lang):
        if self.of != self.step():
            self.of, self.ready = self.step(), {}
        if lang not in self.ready:
            ways = [(e["id"], n, q) for e in self.packs[lang] for n, q in enumerate(e["qs"])]
            read = self.encode([q for _, _, q in ways])
            if len(read) != len(ways):
                raise ValueError("the model left something out")
            self.ready[lang] = [(who, n, u) for (who, n, _), v in zip(ways, read) if (u := _unit(v))]
        return self.ready[lang]

    def near(self, question, lang):
        """[[id, which way of asking, hundredths of a percent]], nearest first; empty for a language without a pack."""
        q = question[:ZAP["match"]["question_chars"]].strip() if isinstance(question, str) else ""
        if not q or lang not in self.packs:
            return []
        ways, mine = self._ways(lang), _unit(self.encode([q])[0])
        if mine is None:
            return []
        rows = [[who, n, int(sum(a * b for a, b in zip(mine, u)) * 10000)] for who, n, u in ways]
        return sorted((r for r in rows if r[2] >= ZAP["match"]["meaning"]), key=lambda r: (-r[2], r[0], r[1]))[:MOST]
