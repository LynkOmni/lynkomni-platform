"""A business's own computer as its AI server (LynkRian improvement 1; claude/lynkomni-assist-own-ai.md section 15): the computer runs the model
for the business's own phones, tablets and tills over its own Wi-Fi, also with no internet, and serves nobody else.

- Only the owner switches it on, and only within the plan's number of computers. The computer is checked first and told plainly if it is too weak.
- A device is accepted once: the owner shows a code that works one time and for ten minutes; the code travels sealed, wrong ones lock it.
- Everything on the Wi-Fi is sealed to one receiver (services/sealing.py) and signed by the device's own key; a repeated or changed message is
  refused. The counter needs no clock, because an offline till's clock may be wrong.
- The device never says which role somebody has: the computer knows its people, and each device may speak only for the people it was accepted
  for. Records are read here, by that role, so a person sees only what their role allows.
- When it is off, removed or too busy the device simply uses its other ways (core/rian_choice.py): never a dead end.

Needs a security review before real use (ledger: the attack testers also test this link)."""
import base64, http.server, ipaddress, json, secrets, sqlite3, struct, threading, urllib.request, zlib

from core import rian_choice
from core.emulators import new_code
from identity.offline import DeviceKey, signature_ok
from services import rian_reader, rian_speech, sealing

CODE_S, CODE_TRIES, MAX_BYTES, AT_ONCE, PHOTO_WIDTH, VOICE_S = 600, 5, 2_000_000, 4, 1600, 40
NEEDS = {"flex": {"memory_gb": 8, "disk_gb": 6}, "volt": {"memory_gb": 16, "disk_gb": 12}, "crux": {"memory_gb": 24, "disk_gb": 36}}       # placeholders until each model is tested on real computers


def strong_enough(facts):
    """facts: {"memory_gb", "free_disk_gb"} of this computer. {"models": [...], "short": {model: what is missing}}."""
    short = {m: [k for k, have in (("memory_gb", facts["memory_gb"]), ("disk_gb", facts["free_disk_gb"])) if have < n[k]] for m, n in NEEDS.items()}
    return {"models": [m for m, s in short.items() if not s], "short": {m: s for m, s in short.items() if s}}


def _pack(o):
    return json.dumps(o, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")


class Host:
    """people: {person: {"role", "branch"}}; models: {name: a chat model}; records(role, branch, person, question) -> [{"name", "text"}] reads only what
    that role may see; line: services/rian_line.py Line, for Crux; speech: the file of the speech model; shelves: the models kept here that the
    shop's other devices may copy (services/rian_package.py Shelf)."""
    def __init__(self, db, business, plan, people, models, records, clock, line=None, speech=None, shelves=()):
        self.db, self.business, self.plan, self.people, self.models, self.records, self.clock, self.line = db, business, plan, people, models, records, clock, line
        self.speech, self.shelves = speech, tuple(shelves)
        self.key, self.on, self.code, self.lock, self.room = DeviceKey(), False, None, threading.RLock(), threading.BoundedSemaphore(AT_ONCE)
        self.priv, self.pub = sealing.generate_keypair()                      # in production both keys live in the computer's own key store
        db.execute("create table if not exists rian_devices(key text primary key, seal text not null, name text not null, people text not null, last integer not null, gone integer not null)")
        db.commit()

    # ---- the owner ----
    def switch(self, role, on, computers_on=0):
        """computers_on: how many other computers of this business are on already."""
        if role != "owner":
            return {"ok": False, "why": "role"}
        most = rian_choice.P[self.plan]["own_computers"]
        if on and most is not None and computers_on >= most:
            return {"ok": False, "why": "plan"}
        self.on = on is True
        return {"ok": True}

    def invite(self, role, name, people):
        """The owner lets one device in, for the people who use it. What the QR code on this computer holds; it works once."""
        if role != "owner":
            return {"ok": False, "why": "role"}
        if not self.on:
            return {"ok": False, "why": "off"}
        if not people or any(p not in self.people for p in people):
            return {"ok": False, "why": "people"}
        with self.lock:
            self.code = {"code": new_code(secrets.randbelow(2 ** 29)), "until": self.clock() + CODE_S, "tries": 0, "name": name, "people": sorted(set(people))}
        return {"ok": True, "code": self.code["code"], "seal": self.pub.hex(), "sign": self.key.public, "business": self.business}

    def devices(self):
        return [{"key": k, "name": n, "people": json.loads(p)} for k, n, p in self.db.execute("select key, name, people from rian_devices where gone=0 order by name, key")]

    def remove(self, role, key):
        if role != "owner":
            return {"ok": False, "why": "role"}
        with self.lock:
            n = self.db.execute("update rian_devices set gone=1 where key=? and gone=0", (key,)).rowcount
            self.db.commit()
        return {"ok": n == 1}

    # ---- a message from the Wi-Fi ----
    def handle(self, blob, send):
        """One sealed message in; answers go out through send(sealed bytes), each signed here and bound to the message. Anything that is not from an
        accepted device gets silence: no reason, so a stranger learns nothing."""
        if not self.on or len(blob) > MAX_BYTES:
            return False
        try:
            m = json.loads(sealing.unseal(blob, self.priv))
            body, key = m["body"], m["key"]
            if not signature_ok(key, body, m["sig"]) or body["to"] != self.key.public or body["business"] != self.business:
                return False
            if body["do"] == "join":
                return self._join(key, body, send)
            with self.lock:
                row = self.db.execute("select seal, people, last from rian_devices where key=? and gone=0", (key,)).fetchone()
                if row is None or type(body["n"]) is not int or body["n"] <= row[2] or body["person"] not in json.loads(row[1]) or body["person"] not in self.people:
                    return False
                self.db.execute("update rian_devices set last=? where key=?", (body["n"], key))
                self.db.commit()
        except Exception:                                                     # broken, changed or not ours
            return False
        self._do(body, self._replier(row[0], body["n"], send))
        return True

    def _replier(self, seal_hex, n, send):
        part = [0]

        def reply(**said):
            b = {"re": n, "part": part[0], **said}
            part[0] += 1
            send(sealing.seal(_pack({"body": b, "sig": self.key.sign(b)}), bytes.fromhex(seal_hex)))
        return reply

    def _join(self, key, body, send):
        with self.lock:
            c = self.code
            if c is None or self.clock() > c["until"]:
                return False
            if not secrets.compare_digest(str(body["code"]).encode(), c["code"].encode()):
                c["tries"] += 1
                if c["tries"] >= CODE_TRIES:
                    self.code = None
                return False
            seal_key = bytes.fromhex(body["seal"])
            if len(seal_key) != 32:
                return False
            self.code = None
            self.db.execute("insert or replace into rian_devices values(?,?,?,?,?,0)", (key, body["seal"], c["name"], json.dumps(c["people"]), body["n"]))
            self.db.commit()
        self._replier(body["seal"], body["n"], send)(last=True, ok=True, people=c["people"], models=sorted(self.models))
        return True

    def _do(self, body, reply):
        who, do, a = body["person"], body["do"], body["args"]
        me = self.people[who]
        if do == "ready":
            return reply(last=True, ok=True, models=sorted(self.models) + (["crux"] if self.line else []))
        if do.startswith("crux_") and self.line:
            line = self.line
            with self.lock:
                r = {"crux_add": lambda: line.add(who, a["question"], a["docs"], self.clock(), a.get("urgent") is True), "crux_mine": lambda: {"ok": True, "mine": line.mine(who)},
                     "crux_stop": lambda: {"ok": line.stop(who, a["id"])}, "crux_forget": lambda: {"ok": line.forget(who, a["id"])}}.get(do, lambda: {"ok": False, "why": "unknown"})()
            return reply(last=True, **r)
        if do == "photo":
            return self._photo(a, reply)
        if do == "copies":                                                    # the signed lists; the other device checks LynkOmni's signature itself
            return reply(last=True, ok=True, lists=[m for m in (s.current() for s in self.shelves) if m])
        if do == "part":
            part = next((p for p in (s.give(a.get("want")) for s in self.shelves) if p is not None), None)
            return reply(last=True, ok=part is not None, **({"part_64": base64.b64encode(part).decode()} if part is not None else {"why": "not_here"}))
        if do == "voice":
            return self._voice(a, reply)
        if do != "chat" or a.get("model") not in self.models:
            return reply(last=True, ok=False, why="unknown")
        if not self.room.acquire(blocking=False):
            return reply(last=True, ok=False, why="busy")                     # the device's other ways answer
        try:
            read = self.records(me["role"], me["branch"], who, a["question"])
            p = dict(a["prompt"], messages=[dict(x) for x in a["prompt"]["messages"]])
            if read:
                p["messages"][-1]["content"] = "Records:\n" + "\n".join(f"({r['name']}) {r['text']}" for r in read) + "\n\n" + p["messages"][-1]["content"]
                reply(last=False, records=read)                               # the device checks every figure against them
            for piece in self.models[a["model"]].ask(p):
                reply(last=False, piece=piece)
            reply(last=True, ok=True)
        except (OSError, ValueError):
            reply(last=True, ok=False, why="machine")
        finally:
            self.room.release()

    def _voice(self, a, reply):
        if self.speech is None or not isinstance(a.get("sound"), str):
            return reply(last=True, ok=False, why="no_reader")
        if not self.room.acquire(blocking=False):
            return reply(last=True, ok=False, why="busy")
        try:
            most = VOICE_S * rian_speech.SPEECH["rate"] * 2
            d = zlib.decompressobj()
            raw = d.decompress(base64.b64decode(a["sound"], validate=True), most + 1)
            if len(raw) > most or len(raw) % 2 or not d.eof:
                return reply(last=True, ok=False, why="too_long" if len(raw) > most else "broken")
            reply(last=True, **rian_speech.hear(struct.unpack(f"<{len(raw) // 2}h", raw), a.get("lang"), self.speech))
        except (OSError, ValueError, zlib.error):
            reply(last=True, ok=False, why="machine")
        finally:
            self.room.release()

    def _photo(self, a, reply):
        w, h, lang = a.get("w"), a.get("h"), a.get("lang")
        if not all(type(x) is int and 0 < x <= 20_000 for x in (w, h)) or w * h > rian_reader.MOST_POINTS or not isinstance(a.get("grey"), str):
            return reply(last=True, ok=False, why="too_big")
        if not self.room.acquire(blocking=False):
            return reply(last=True, ok=False, why="busy")
        try:
            d = zlib.decompressobj()
            grey = d.decompress(base64.b64decode(a["grey"], validate=True), w * h + 1)   # never more than the picture says it holds
            if len(grey) != w * h or not d.eof:
                return reply(last=True, ok=False, why="broken")
            r = rian_reader.read_photo(w, h, list(grey), lang)
            reply(last=True, **r)
        except (OSError, ValueError, zlib.error):
            reply(last=True, ok=False, why="machine")
        except Exception:                                                     # a reader that stops never stops the computer
            reply(last=True, ok=False, why="machine")
        finally:
            self.room.release()


class Device:
    """A device's side. send(blob) -> the sealed answers, in order."""
    def __init__(self, invite, send):
        self.invite, self.send, self.key, self.n = invite, send, DeviceKey(), 0
        self.priv, self.pub = sealing.generate_keypair()

    def _ask(self, do, **more):
        self.n += 1
        body = {"to": self.invite["sign"], "business": self.invite["business"], "do": do, "n": self.n, **more}
        part = 0
        for blob in self.send(sealing.seal(_pack({"body": body, "key": self.key.public, "sig": self.key.sign(body)}), bytes.fromhex(self.invite["seal"]))):
            m = json.loads(sealing.unseal(blob, self.priv))
            b = m["body"]
            if not signature_ok(self.invite["sign"], b, m["sig"]) or b["re"] != self.n or b["part"] != part:
                raise ValueError("not from this business's computer")
            part += 1
            yield b
            if b["last"]:
                return
        raise ConnectionError("the computer did not finish")

    def join(self, code):
        return next(self._ask("join", code=code, seal=self.pub.hex()))

    def call(self, person, do, **args):
        return next(self._ask(do, person=person, args=args))

    def photo(self, person, w, h, grey, lang):
        """A photo read by the business's own computer; the phone needs no reader of its own. The rows come back for the person to check
        (core/rian_photo.py to_check): the computer keeps neither the picture nor the words."""
        if w > PHOTO_WIDTH:
            h, grey = rian_reader._size(w, h, grey, PHOTO_WIDTH, w > 2 * PHOTO_WIDTH)
            w = PHOTO_WIDTH
        for step in (1, 8, 16):                                               # a noisy picture keeps fewer shades; the letters stay
            data = base64.b64encode(zlib.compress(bytes(g // step * step for g in grey), 9)).decode()
            if len(data) <= MAX_BYTES * 9 // 10:
                break
        else:
            return {"ok": False, "why": "too_big"}
        return self.call(person, "photo", w=w, h=h, grey=data, lang=lang)

    def part(self, person, want):
        """One part of a model from the shop's own computer, for services/rian_package.py Shelf.fetch, which checks its fingerprint."""
        r = self.call(person, "part", want=want)
        return base64.b64decode(r["part_64"]) if r["ok"] else None

    def voice(self, person, samples, lang):
        """What the person said (16-bit samples, 16,000 a second), as words to look at before they are sent; the computer keeps nothing."""
        if len(samples) > VOICE_S * rian_speech.SPEECH["rate"]:
            return {"ok": False, "why": "too_long"}
        return self.call(person, "voice", sound=base64.b64encode(zlib.compress(struct.pack(f"<{len(samples)}h", *samples), 9)).decode(), lang=lang)

    def chat(self, person, model, question):
        """A model for services/rian_chat_runner.answer; what it was allowed to read is in .read."""
        d = self

        class Far:
            read = []

            def ask(self, prompt, more=None):
                for b in d._ask("chat", person=person, args={"model": model, "question": question, "prompt": prompt}):
                    if "records" in b:
                        self.read.extend(b["records"])
                    elif "piece" in b:
                        yield b["piece"]
                    elif b["last"] and not b["ok"]:
                        raise ConnectionError(b["why"])
        return Far()


# ---- the shop's own Wi-Fi ----
def _home(ip):
    a = ipaddress.ip_address(ip)
    return a.is_private or a.is_loopback


def serve(host, address, port=0):
    """Listens on one address of the business's own network, never on an open one, and answers only addresses of that network."""
    if not _home(address) or ipaddress.ip_address(address).is_unspecified:
        raise ValueError("only an address of the business's own network")

    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a): pass

        def do_POST(self):
            size = int(self.headers.get("Content-Length") or 0)
            if self.path != "/rian" or not _home(self.client_address[0]) or not 0 < size <= MAX_BYTES:
                return self.send_error(404)
            blob, open_ = self.rfile.read(size), [False]

            def send(b):
                if not open_[0]:
                    self.send_response(200); self.send_header("Content-Type", "application/octet-stream"); self.end_headers(); open_[0] = True
                self.wfile.write(len(b).to_bytes(4, "big") + b); self.wfile.flush()
            try:
                if not host.handle(blob, send) and not open_[0]:
                    self.send_error(404)
            except OSError:                                                   # the person tapped Stop or walked out of the Wi-Fi: the work ends too
                self.close_connection = True
    s = http.server.ThreadingHTTPServer((address, port), H)
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


def over_wifi(address, port, timeout=120):
    """The send() of a Device over the shop's Wi-Fi."""
    if not _home(address):
        raise ValueError("only an address of the business's own network")
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))

    def send(blob):
        with opener.open(urllib.request.Request(f"http://{address}:{port}/rian", blob), timeout=timeout) as r:
            while head := r.read(4):
                n = int.from_bytes(head, "big")
                if len(head) < 4 or n > MAX_BYTES or len(b := r.read(n)) < n:
                    raise ConnectionError("cut off")
                yield b
    return send


def connect(path):
    """The host's own small database (encrypted with the device database's key in production: core/devicedb.py)."""
    return sqlite3.connect(path, check_same_thread=False)
