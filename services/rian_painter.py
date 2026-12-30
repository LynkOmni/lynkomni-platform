"""Makes one picture at a time on a business's own strong computer with a free open model (catalog/rian-draw.v1.json; stable-diffusion.cpp, MIT). The words
are looked at first and the finished picture is looked at by Volt's own eye before anybody gets it. Nothing is kept: the words and the picture stand
in a folder only this program may read, and only while they are worked on. The program calls no other computer."""
import base64, os, shutil, struct, subprocess, tempfile, threading, zlib

from core import rian_draw

DRAW = rian_draw.DRAW
PROGRAM, FILES = "sd-cli", ("model.gguf", "vae.safetensors", "words.gguf")


def marked(png):
    """The picture with a line in the file itself that says AI made it, or None when it is no PNG. The device writes it on the picture as well."""
    if png[:8] != b"\x89PNG\r\n\x1a\n" or png[12:16] != b"IHDR":
        return None
    said = b"tEXtSoftware\0Made by AI (LynkRian, LynkOmni)"
    out, i = [png[:33], struct.pack(">I", len(said) - 4), said, struct.pack(">I", zlib.crc32(said))], 33
    while i + 12 <= len(png):                                                 # the program's own notes, which hold the words, are left out
        n = struct.unpack(">I", png[i:i + 4])[0]
        if png[i + 4:i + 8] in (b"IDAT", b"IEND", b"PLTE", b"tRNS"):
            out.append(png[i:i + 12 + n])
        i += 12 + n
    return b"".join(out) if out[-1][4:8] == b"IEND" else None


class Painter:
    """files() -> the folder with the three files of the model, or None; facts() as in services/rian_shop.py; seed() -> a whole number."""
    def __init__(self, files, facts, program=PROGRAM, seed=lambda: int.from_bytes(os.urandom(4), "big") >> 1):
        self.files, self.facts, self.program, self.seed = files, facts, program, seed
        self.lock, self.process, self.halt = threading.Lock(), None, False
        self.why = ""                                                         # what the program said when it failed, without the person's words

    def here(self):
        return self.files() is not None and self.facts()["memory_gb"] >= DRAW["model"]["memory_gb"] and shutil.which(self.program) is not None

    def paint(self, words, shape):
        """The PNG of one picture, or None when the program stops, takes too long or is stopped."""
        at, (w, h) = self.files(), DRAW["shapes"][shape]
        if at is None:
            return None
        with tempfile.TemporaryDirectory() as box:
            out, said = os.path.join(box, "picture.png"), [os.path.join(at, f) for f in FILES]
            exe, log = shutil.which(self.program) or self.program, open(os.path.join(box, "log"), "w+b")
            env = {**os.environ, "LD_LIBRARY_PATH": os.pathsep.join(x for x in (os.path.dirname(os.path.realpath(exe)), os.environ.get("LD_LIBRARY_PATH")) if x)}      # its own parts first, not those of the chat program
            self.process = subprocess.Popen([exe, "--diffusion-model", said[0], "--vae", said[1], "--llm", said[2], "-p", words, "-W", str(w), "-H", str(h), "--steps", str(DRAW["model"]["steps"]),
                                             "--cfg-scale", "1.0", "--seed", str(self.seed()), "-o", out], stdout=log, stderr=log, cwd=box, env=env)
            try:
                code = self.process.wait(DRAW["model"]["seconds_max"])
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait()
                log.close()
                return None
            finally:
                self.process = None
            if code != 0 or self.halt or not os.path.isfile(out):
                log.seek(0)
                self.why = f"{code}: " + log.read()[-3000:].decode("utf-8", "replace").replace(words, "...")
                log.close()
                return None
            log.close()
            with open(out, "rb") as f:
                return marked(f.read())

    def stop(self):
        self.halt = True
        p = self.process
        if p is not None:
            p.kill()


def make(painter, model, text, style, shape, flags=(), stage=lambda name: None):
    """{"ok", "png"} or {"ok": False, "why"}: what core/rian_draw.py says, "no_reader", "busy", "not_shown" when no try passed the look, or "machine".
    model: the chat model of this computer that also sees (services/rian_chat_runner.py ChatModel)."""
    look = rian_draw.idea(text, style, shape, flags)
    if not look["ok"]:
        return look
    if painter is None or not painter.here() or not getattr(model, "sees", False):
        return {"ok": False, "why": "no_reader"}
    if not painter.lock.acquire(blocking=False):
        return {"ok": False, "why": "busy"}
    try:
        painter.halt = False
        plain = {"temperature": 0, "max_tokens": 300}
        stage("words")
        scene = rian_draw.read("".join(model.ask(rian_draw.ask(text), plain)))
        if not scene["ok"]:
            return scene
        for _ in range(DRAW["tries"]):
            stage("making")
            png = painter.paint(rian_draw.words(scene["scene"], style), shape)
            if png is None:
                return {"ok": False, "why": "machine"}
            stage("looking")
            if rian_draw.fine("".join(model.ask({**rian_draw.look(), "picture": "data:image/png;base64," + base64.b64encode(png).decode()}, plain))):
                return {"ok": True, "png": png}
        return {"ok": False, "why": "not_shown"}
    except (OSError, ValueError):
        return {"ok": False, "why": "machine"}
    finally:
        painter.lock.release()
