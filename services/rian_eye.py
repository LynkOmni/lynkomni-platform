"""The second reader of photographed bills on a business's own computer (catalog/rian-photo.v1.json second): PaddleOCR-VL (Apache 2.0) run by llama.cpp
(MIT). It starts when a photo comes and stops after a quiet while, so it takes no memory from the shop's other work. The picture goes to this
computer's own program only and is held only while it is read. A phone waits two minutes at most, so whatever
takes longer or goes wrong leaves the first reader's rules alone."""
import base64, json, os, shutil, struct, tarfile, threading, time, urllib.request, zlib

from core.rian_photo import PHOTO
from services.rian_program import Program

S, FILES = PHOTO["second"], ("model.gguf", "mmproj.gguf")


def png(w, h, grey):
    """A grey picture as a PNG file."""
    def part(name, data):
        return struct.pack(">I", len(data)) + name + data + struct.pack(">I", zlib.crc32(name + data))
    raw = bytes(grey)
    return b"\x89PNG\r\n\x1a\n" + part(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 0, 0, 0, 0)) + part(b"IDAT", zlib.compress(b"".join(b"\0" + raw[y * w:(y + 1) * w] for y in range(h)), 6)) + part(b"IEND", b"")


def unpack(path, folder, names=FILES):
    """The reader travels as one plain archive of its two files, as every part with more than one file does; anything else in it is refused."""
    shutil.rmtree(folder, ignore_errors=True)
    if not tarfile.is_tarfile(path):
        return False
    with tarfile.open(path, "r:") as t:
        files = t.getmembers()
        if sorted(f.name for f in files) != sorted(names) or any(not f.isfile() for f in files):
            return False
        os.makedirs(folder)
        for f in files:
            with t.extractfile(f) as src, open(os.path.join(folder, f.name), "wb") as out:
                shutil.copyfileobj(src, out)
    return True


class Eye:
    """file() -> (the archive, its step) that is on the shelf now, or None; facts() as in services/rian_shop.py."""
    def __init__(self, folder, file, facts, make=Program, clock=time.monotonic):
        self.folder, self.file, self.facts, self.make, self.clock = folder, file, facts, make, clock
        self.program, self.step, self.used, self.lock = None, None, 0.0, threading.Lock()

    def here(self):
        return self.file() is not None and self.facts()["memory_gb"] >= S["memory_gb"]

    def _ready(self):
        path, step = self.file()
        if step != self.step:                                                 # a newer one took over on the shelf
            self._stop()
            at = os.path.join(self.folder, f"open-{step}")
            if not all(os.path.isfile(os.path.join(at, f)) for f in FILES) and not unpack(path, at):
                return False
            for n in os.listdir(self.folder):
                if n.startswith("open-") and n != f"open-{step}":
                    shutil.rmtree(os.path.join(self.folder, n), ignore_errors=True)
            self.program, self.step = self.make(os.path.join(at, FILES[0]), eye=os.path.join(at, FILES[1])), step
        return self.program.start(S["start_s"])["ok"]

    def read(self, w, h, grey):
        """All the second reader writes for a picture, or None when it is not here, too slow or stops."""
        if not self.here() or not self.lock.acquire(timeout=S["wait_s"]):
            return None
        try:
            if not self._ready():
                return None
            body = {"messages": [{"role": "user", "content": [{"type": "image_url", "image_url": {"url": "data:image/png;base64," + base64.b64encode(png(w, h, grey)).decode()}}, {"type": "text", "text": "OCR:"}]}], "temperature": 0, "max_tokens": 2000}
            req = urllib.request.Request(f"http://127.0.0.1:{self.program.port}/v1/chat/completions", json.dumps(body).encode(), self.program.headers())
            with self.program.open.open(req, timeout=S["seconds_max"]) as r:
                choice = json.load(r)["choices"][0]
            return choice["message"].get("content") if choice.get("finish_reason") != "length" else None   # one that did not finish may be going round in circles
        except (OSError, ValueError, KeyError, IndexError, TypeError):
            return None
        finally:
            self.used = self.clock()
            self.lock.release()

    def tick(self):
        """Every few seconds: after a quiet while its memory is given back."""
        if self.program is not None and self.program.running() and self.clock() - self.used > S["quiet_s"] and self.lock.acquire(blocking=False):
            try:
                self.program.stop()
            finally:
                self.lock.release()

    def _stop(self):
        if self.program is not None:
            self.program.stop()
        self.program, self.step = None, None

    def stop(self):
        with self.lock:
            self._stop()
