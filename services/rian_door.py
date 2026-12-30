"""The owner's page (ts/src/rianowndoor.ts) and the shop's own computer (services/rian_shop.py) on the same machine. The desktop app opens
the door and hands its page the key of this start. It listens to this computer only, answers no other page or name for it, and every action still
passes the owner's role in services/rian_host.py."""
import http.server, json, secrets, threading

from core.rian_chat import CHAT
from core.rian_photo import PHOTO
from core.rian_zap import ZAP
from services import rian_extras, rian_host

MOST = 100_000
NEEDS = {rian_extras.EYE: PHOTO["second"]["memory_gb"], rian_extras.FINDER: ZAP["finder"]["memory_gb"], rian_extras.SEE: CHAT["picture"]["eye"]["memory_gb"], rian_extras.DRAWER: rian_extras.rian_painter.DRAW["model"]["memory_gb"]}   # what this computer is too small for is not offered


class Door:
    """asks: services/rian_asks.py Asks, whose read is the shop's records. sources() -> where the pieces of an optional part come from (services/rian_package.py fetch). origin: the address of the app's own page."""
    def __init__(self, shop, address, origin, sources=lambda: [], port=0, asks=None):
        self.asks = asks
        self.shop, self.address, self.origin, self.sources, self.key, self.last = shop, address, origin, sources, secrets.token_urlsafe(32), {}
        door = self

        class H(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a): pass

            def _head(self, code, size=0):
                self.send_response(code)
                self.send_header("Access-Control-Allow-Origin", door.origin)
                self.send_header("Access-Control-Allow-Headers", "authorization, content-type")
                self.send_header("Access-Control-Allow-Private-Network", "true")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(size))
                self.end_headers()

            def _ours(self):                                                  # another website, or another name pointed at this computer, gets nothing
                return self.headers.get("Origin") == door.origin and self.headers.get("Host") == f"127.0.0.1:{door.port}"

            def do_OPTIONS(self):
                self._head(204 if self._ours() else 404)

            def do_POST(self):
                size = self.headers.get("Content-Length", "")
                given = (self.headers.get("Authorization") or "").encode()
                if self.path != "/own" or not self._ours() or not size.isdigit() or int(size) > MOST or not secrets.compare_digest(given, b"Bearer " + door.key.encode()):
                    return self._head(404)
                try:
                    a = json.loads(self.rfile.read(int(size)))
                    out = door.do(a["person"], a["do"], a.get("args") or {})
                except (KeyError, TypeError, ValueError):
                    out = {"ok": False, "why": "unknown"}
                out = json.dumps(out, ensure_ascii=False).encode()
                self._head(200, len(out))
                self.wfile.write(out)
        self.http = http.server.ThreadingHTTPServer(("127.0.0.1", port), H)
        self.http.daemon_threads = True
        self.port = self.http.server_port
        threading.Thread(target=self.http.serve_forever, daemon=True).start()

    def close(self):
        self.http.shutdown()
        self.http.server_close()

    def do(self, person, do, a):
        s, h = self.shop, self.shop.host
        role = h.people.get(person, {}).get("role")
        if role != "owner":
            return {"ok": False, "why": "role"}
        if do == "asked" and self.asks:                                       # the page waits here; how things stand is not said each time
            return {"ok": True, "ask": self.asks.next()}
        if do == "tell" and self.asks:
            return self.asks.tell(a["id"], a["rows"])
        if do == "turn":
            r = s.switch(role, a["on"] is True, s.host.beside)
            if r["ok"] and h.on:
                s.start(self.address)
        elif do in ("device", "computer"):
            r = h.invite(role, a["name"], a["people"]) if do == "device" else h.invite_computer(role, a["name"])
            if r["ok"]:
                if s.wifi is None:
                    return {"ok": False, "why": "off", "state": self.state()}
                r = {"ok": True, "ticket": rian_host.ticket(r, self.address, s.wifi.server_port)}
        elif do == "remove":
            r = h.remove(role, a["key"])
        elif do == "hours":
            s.line.set_hours(role, *(a["hours"] or (None, None)))
            r = {"ok": True}
        elif do == "extra" and h.extras:
            r = self._extra(role, a["model"], a["what"])
        elif do == "state":
            r = {"ok": True}
        else:
            return {"ok": False, "why": "unknown"}
        return {**r, "state": self.state()}

    def _extra(self, role, model, what):
        extras = self.shop.host.extras
        if what == "stop":
            return extras.stop(role)
        if what == "remove":
            return extras.remove(role, model)
        if what != "get":
            return {"ok": False, "why": "unknown"}
        look = extras.may(model)
        if look["ok"]:                                                        # the download goes on behind the page
            threading.Thread(target=lambda: self.last.update({model: extras.fetch(role, model, self.sources())["why"]}), daemon=True).start()
        return look

    def state(self):
        """What ts/src/rianownview.ts RnOwnState holds."""
        s, h = self.shop, self.shop.host
        weak = not set(rian_host.strong_enough(s.facts())["models"]) & {"flex", "volt"}
        out = {"on": h.on, "weak": weak, "used": (1 if h.on else 0) + h.beside + len(h.computers()), "devices": h.devices(), "computers": h.computers(), "hours": s.line.hours()}
        return {**out, "extras": [r for r in h.extras.rows() if s.facts()["memory_gb"] >= NEEDS.get(r["model"], 0)]} if h.extras else out
