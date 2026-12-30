"""Starts, watches and stops the open source program that runs a LynkRian model (llama.cpp's llama-server, MIT) on this very computer: a business's
own or LynkOmni's server. It listens to this computer only, behind a key made for this start, writes no chat to any log, keeps no old questions in
memory (saved prompts once filled a 15 GB machine until it stopped), and starts again after a crash, but not for ever."""
import os, secrets, shutil, socket, subprocess, threading, time, urllib.error, urllib.request

PROGRAM = "llama-server"
STARTS, WITHIN_S = 3, 600                                                     # after this many crashes in this time it stays off and says so


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Program:
    """model: the model's file (services/rian_package.py Shelf.file). at_once: how many questions it answers side by side; each has room words. eye: the file with
    which a model sees pictures, for one that reads them. near: the model writes nothing, it only compares meanings."""
    def __init__(self, model, program=PROGRAM, room=8192, at_once=1, threads=None, clock=time.monotonic, eye=None, near=False):
        self.model, self.program, self.room, self.at_once, self.clock, self.eye, self.near = model, program, room, at_once, clock, eye, near
        self.threads = threads or max(1, (os.cpu_count() or 2) - 1)           # one core stays free for the shop's own work
        self.port, self.key, self.process, self.crashed, self.lock = 0, "", None, [], threading.RLock()
        self.open = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def start(self, wait=180):
        """{"ok", "why"}: "no_program", "no_model", "keeps_stopping" or "machine"."""
        with self.lock:
            if self.running():
                return {"ok": True, "why": None}
            self.stop()
            exe = shutil.which(self.program)
            if not exe or not os.path.isfile(self.model) or self.eye and not os.path.isfile(self.eye):
                return {"ok": False, "why": "no_program" if not exe else "no_model"}
            if len([t for t in self.crashed if self.clock() - t < WITHIN_S]) >= STARTS:
                return {"ok": False, "why": "keeps_stopping"}
            self.port, self.key = free_port(), secrets.token_urlsafe(32)
            env = {**os.environ, "LLAMA_API_KEY": self.key}                   # not among the words of the command, which others on this computer may read
            self.process = subprocess.Popen([exe, "-m", self.model, "--host", "127.0.0.1", "--port", str(self.port), "-c", str(self.room * self.at_once), "-np", str(self.at_once), "-t", str(self.threads),
                                             "--jinja", "--cache-ram", "0", "--no-slots", "--no-webui", *(["--mmproj", self.eye] if self.eye else []), *(["--embedding", "--pooling", "mean", "-b", "2048", "-ub", "2048"] if self.near else [])], env=env, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            until = time.monotonic() + wait
            while time.monotonic() < until and self.process.poll() is None:
                if self._well():
                    return {"ok": True, "why": None}
                time.sleep(0.1)
            self._fell()
            return {"ok": False, "why": "machine"}

    def _well(self):
        try:
            with self.open.open(f"http://127.0.0.1:{self.port}/health", timeout=5) as r:
                return r.status == 200
        except (OSError, urllib.error.URLError):
            return False

    def running(self):
        return self.process is not None and self.process.poll() is None

    def _fell(self):
        self.crashed = [t for t in self.crashed if self.clock() - t < WITHIN_S] + [self.clock()]
        self.stop()

    def watch(self):
        """Called every few seconds: a program that stopped by itself is started again. {"ok", "why"} as start; "off" when nobody started it."""
        with self.lock:
            if self.process is None:
                return {"ok": False, "why": "off"}
            if self.running():
                return {"ok": True, "why": None}
            self._fell()
            return self.start()

    def stop(self):
        with self.lock:
            p, self.process, self.key = self.process, None, ""
            if p is not None and p.poll() is None:
                p.terminate()
                try:
                    p.wait(10)
                except subprocess.TimeoutExpired:
                    p.kill()
                    p.wait()

    def headers(self):
        return {"Content-Type": "application/json", "Authorization": f"Bearer {self.key}"}
