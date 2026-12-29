"""Finds, tries and connects the real cameras of a site (CCTV UPDATE, master blueprint section 89; improvements 19 and 22). Runs only on the
site's own recorder, beside the cameras, never in LynkOmni's cloud. Every rule and every reading is core/onvif.py. The person sees
"Connected" with a real picture behind it, or the one thing to fix. A password is used in memory here and is never in an answer, an
event, a log or an error."""
import hashlib
import os
import re
import socket
import ssl
import time
import uuid
import urllib.error
import urllib.request
from datetime import datetime, timezone
from urllib.parse import unquote, urlsplit

from core import onvif as O

RULES = O.RULES


class _Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):                 # a camera never sends LynkCCTV to another address
        return None


def _quote(v):
    return v.replace("\\", "\\\\").replace('"', '\\"')


def sign(offers, user, password, method, uri, count=1):
    """The answer to a camera's own question (HTTP Digest, RFC 7616): the newer fingerprint when it is offered, the older one otherwise.
    None when only a plain password would do: LynkCCTV never sends one."""
    best = None
    for line in offers.split("\n"):
        if line.lower().startswith("digest "):
            q = {k.lower(): a or b for k, a, b in re.findall(r'(\w+)=(?:"([^"]*)"|([^\s,]+))', line[7:])}
            name = q.get("algorithm", "MD5").upper()
            if name in ("MD5", "SHA-256") and q.get("nonce") and (best is None or name == "SHA-256"):
                best = (name, q)
    if best is None:
        return None
    name, q = best
    f = (lambda s: hashlib.sha256(s.encode()).hexdigest()) if name == "SHA-256" else (lambda s: hashlib.md5(s.encode(), usedforsecurity=False).hexdigest())
    realm, nonce, one, n = q.get("realm", ""), q["nonce"], os.urandom(8).hex(), f"{count:08x}"
    a, b = f(f"{user}:{realm}:{password}"), f(f"{method}:{uri}")
    way = "auth" in [x.strip() for x in q.get("qop", "").split(",")]
    said = f(f"{a}:{nonce}:{n}:{one}:auth:{b}") if way else f(f"{a}:{nonce}:{b}")
    out = f'Digest username="{_quote(user)}", realm="{_quote(realm)}", nonce="{_quote(nonce)}", uri="{uri}", response="{said}"' + (f", algorithm={name}" if "algorithm" in q else "")
    if way:
        out += f', qop=auth, nc={n}, cnonce="{one}"'
    return out + (f', opaque="{_quote(q["opaque"])}"' if q.get("opaque") else "")


class Camera:
    """One camera at one address of the site."""
    def __init__(self, address, user="", password="", nets=(), now=time.time):
        self.address, self.user, self.password, self.nets, self.now = address, user, password, tuple(nets), now
        self.host = urlsplit(address).hostname or ""
        self.offset, self.refused, self.way = 0, False, ""
        if urlsplit(address).scheme not in ("http", "https") or not O.home(self.host, self.nets):
            raise O.Trouble("not_home")
        ctx = ssl.create_default_context()               # a camera signs its own certificate; it is on the site's own network and is remembered by its fingerprint later
        ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
        self.open = urllib.request.build_opener(urllib.request.ProxyHandler({}), _Stay, urllib.request.HTTPSHandler(context=ctx)).open

    def __repr__(self):
        return f"Camera({self.host})"

    def _post(self, url, text, auth=""):
        head = {"Content-Type": "application/soap+xml; charset=utf-8", **({"Authorization": auth} if auth else {})}
        try:
            with self.open(urllib.request.Request(url, text.encode(), head), timeout=RULES["answer_s"]) as r:
                return r.status, "", r.read(RULES["most_bytes"] + 1)
        except urllib.error.HTTPError as e:
            return e.code, "\n".join(e.headers.get_all("WWW-Authenticate") or []), e.read(RULES["most_bytes"] + 1)
        except (OSError, ValueError, urllib.error.URLError):
            raise O.Trouble("no_answer") from None

    def ask(self, url, body, signed=True):
        """One question. The newer way to sign in is tried when the camera asks for it, the older one otherwise; a wrong password is never tried twice."""
        if self.refused:
            raise O.Trouble("wrong_password")
        code, offers, text = self._post(url, O.ask(body, self._token() if signed and self.way == "token" else ""))
        if signed and self.user and self.way != "token":
            path = (urlsplit(url).path or "/") + (f"?{urlsplit(url).query}" if urlsplit(url).query else "")
            digest = sign(offers, self.user, self.password, "POST", path) if code == 401 else None
            if digest:
                self.way = "digest"
                code, _, text = self._post(url, O.ask(body), digest)
            elif code == 401 or self._no(text):
                self.way = "token"
                code, _, text = self._post(url, O.ask(body, self._token()))
        why = self._no(text) or ("wrong_password" if code in (401, 403) else None)
        if code == 423 or why == "locked":
            raise O.Trouble("locked")
        if why == "wrong_password":
            if signed and self.user:
                self.refused = True
            raise O.Trouble("wrong_password" if self.user else "no_password")
        if why or code >= 400:
            raise O.Trouble("no_standard")
        return O.read(text)

    @staticmethod
    def _no(text):
        try:
            return O.fault(O.read(text))
        except O.Trouble:
            return None

    def _token(self):
        made = datetime.fromtimestamp(int(self.now()) + self.offset, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")      # by the camera's own clock, so a wrong clock does not lock anybody out
        return O.token(self.user, self.password, os.urandom(16), made)

    def about(self):
        """Who the camera is, what it can do and where its pictures are."""
        warn = []
        tree = self.ask(self.address, O.CLOCK, signed=False)
        said = O.clock(tree)
        if said is not None:
            self.offset = said - int(self.now())
            if abs(self.offset) > RULES["clock_s"]:
                warn.append("clock_wrong")
        who = O.who(self.ask(self.address, O.WHO))
        try:
            has = O.services(self.ask(self.address, O.WHAT), self.host)
        except O.Trouble as e:
            if e.why != "no_standard":
                raise
            has = O.services(self.ask(self.address, O.WHAT_OLD), self.host)
        new = "media2" in has
        if not new and "media" not in has:
            raise O.Trouble("no_stream")
        if not new:
            warn.append("old_standard")
        at = has["media2" if new else "media"]
        keep, wall = O.pick(O.profiles(self.ask(at, O.profiles_ask(new))))
        for p in (keep, wall):
            p["stream"] = O.stream(self.ask(at, O.stream_ask(new, p["id"])), self.host)
        standards = [x for x, ok in (("T", new), ("S", "media" in has), ("G", {"recording", "replay"} <= set(has)), ("M", "analytics" in has or keep["sees"])) if ok]
        return {**who, "standards": standards, "keep": keep, "wall": wall, "clock_off_s": self.offset, "warnings": warn}

    def picture(self, url, codec):
        """Opens the stream as the recorder will and waits for the first whole picture. How long it took, in milliseconds."""
        start = time.monotonic()
        with Stream(self, url, RULES["picture_s"]) as s:
            while True:
                if O.whole_picture(s.track["codec"], s.packet()):
                    return {"codec": s.track["codec"], "ms": int((time.monotonic() - start) * 1000)}


class Stream:
    """A camera's stream, opened and playing. packet() gives its video, piece by piece. for_s: how long the whole may take; quiet_s: how
    long it may say nothing."""
    def __init__(self, camera, url, for_s=None, quiet_s=None):
        u = urlsplit(url)
        if not O.home(u.hostname or "", camera.nets):
            raise O.Trouble("not_home")
        self.cam, self.url, self.quiet, self.count, self.offers, self.buf, self.talk = camera, url, quiet_s or RULES["picture_s"], 0, "", b"", ""
        self.end = time.monotonic() + for_s if for_s else None
        try:
            self.s = socket.create_connection((u.hostname, u.port or (322 if u.scheme == "rtsps" else 554)), RULES["answer_s"])
        except OSError:
            raise O.Trouble("no_picture") from None
        try:
            if u.scheme == "rtsps":
                ctx = ssl.create_default_context()
                ctx.minimum_version = ssl.TLSVersion.TLSv1_2
                ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
                self.s = ctx.wrap_socket(self.s)
            _, sdp = self._say("DESCRIBE", url, Accept="application/sdp", **self.ALSO)
            self.track = self._pick(sdp, url)
            h, _ = self._say("SETUP", self.track["control"], Transport="RTP/AVP/TCP;unicast;interleaved=0-1", **self.ALSO)
            self.talk = h.get("session", "").split(";")[0].strip()
            m = re.search(r"timeout=(\d{1,4})", h.get("session", ""))
            self.keep_s = max(5, (int(m[1]) if m else 60) // 2)
            self._say("PLAY", url, Session=self.talk, Range="npt=0-", **self.ALSO)
            self.told = time.monotonic()
        except (OSError, O.Trouble) as e:
            self.close()
            raise e if isinstance(e, O.Trouble) else O.Trouble("no_picture") from None

    ALSO = {}

    @staticmethod
    def _pick(sdp, url):
        return O.video(sdp, url)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.close()

    def close(self):
        self.s.close()

    def hang_up(self):
        """Ends the waiting from another thread."""
        try:
            self.s.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass

    def _more(self):
        left = min(self.quiet, self.end - time.monotonic()) if self.end else self.quiet
        if left <= 0 or len(self.buf) > RULES["most_bytes"]:
            raise O.Trouble("no_picture")
        self.s.settimeout(left)
        got = self.s.recv(65_536)
        if not got:
            raise O.Trouble("no_picture")
        self.buf += got

    def _piece(self):
        """The next piece, or None when an answer starts here."""
        while len(self.buf) < 4:
            self._more()
        if self.buf[:1] != b"$":
            return None
        n = int.from_bytes(self.buf[2:4], "big")
        while len(self.buf) < 4 + n:
            self._more()
        out, self.buf = (self.buf[1], self.buf[4:4 + n]), self.buf[4 + n:]
        return out

    def _send(self, method, to, head):
        self.count += 1
        auth = sign(self.offers, self.cam.user, self.cam.password, method, to) if self.offers and self.cam.user else None
        lines = [f"{method} {to} RTSP/1.0", f"CSeq: {self.count}", "User-Agent: LynkCCTV"] + [f"{k}: {v}" for k, v in head.items()] + ([f"Authorization: {auth}"] if auth else [])
        self.s.sendall(("\r\n".join(lines) + "\r\n\r\n").encode())
        return bool(auth)

    def _answer(self):
        while b"\r\n\r\n" not in self.buf:
            self._more()
        top, self.buf = self.buf.split(b"\r\n\r\n", 1)
        code, h = O.answer(top.decode("utf-8", "replace"))
        said = h.get("content-length") or "0"
        n = int(said) if re.fullmatch(r"\d{1,9}", said) else 0
        if n > RULES["most_bytes"]:
            raise O.Trouble("bad_answer")
        while len(self.buf) < n:
            self._more()
        body, self.buf = self.buf[:n], self.buf[n:]
        return code, h, body.decode("utf-8", "replace")

    def _say(self, method, to, **head):
        for turn in (0, 1):
            signed = self._send(method, to, head)
            while self._piece() is not None:
                pass
            code, h, body = self._answer()
            if code == 401 and not turn and not signed and self.cam.user:
                self.offers = h.get("www-authenticate", "")
                continue
            if code in (401, 403):
                raise O.Trouble("wrong_password" if self.cam.user else "no_password")
            if code != 200:
                raise O.Trouble("no_picture")
            return h, body

    def packet(self):
        """The next piece of video. Says now and then that somebody still watches, so the camera does not stop."""
        try:
            while True:
                if time.monotonic() - self.told > self.keep_s:
                    self._send("GET_PARAMETER", self.url, {"Session": self.talk})
                    self.told = time.monotonic()
                p = self._piece()
                if p is None:
                    self._answer()                       # the answer to that
                elif p[0] == 0:
                    return p[1]
        except OSError:
            raise O.Trouble("no_picture") from None


def connect(address, user, password, nets=(), now=time.time):
    """The whole try, in one go: {"ok": True, ...what the camera is, how fast its first picture came...} or {"ok": False, "why", "step", "done"}."""
    done, start = [], time.monotonic()
    try:
        cam = Camera(address, user, password, nets, now)
        about = cam.about()
        done += ["reach", "sign_in", "clock", "stream"]
        first = cam.picture(about["keep"]["stream"], about["keep"]["codec"])
        done.append("picture")
    except O.Trouble as e:
        step = {"not_home": "reach", "no_answer": "reach", "wrong_password": "sign_in", "locked": "sign_in", "no_password": "sign_in"}.get(e.why, "picture" if "stream" in done else "stream")
        return {"ok": False, "why": e.why, "step": step, "done": done}
    if user and first and urlsplit(address).scheme == "http":
        about["warnings"].append("not_private")            # the password itself never travels, but the picture does without a lock on this network
    return {"ok": True, "address": address, **about, "first_picture_ms": first["ms"], "took_ms": int((time.monotonic() - start) * 1000), "done": done}


def connect_video(url, user, password, nets=(), now=time.time):
    """A camera that speaks no standard but gives its video at an address: it can be seen and recorded, and nothing else about it is known."""
    start = time.monotonic()
    u = urlsplit(url)
    try:
        cam = Camera(f"http://{f'[{u.hostname}]' if ':' in (u.hostname or '') else u.hostname}/", user, password, nets, now)
        first = cam.picture(url, "")
        if first["codec"] not in ("h264", "h265"):
            raise O.Trouble("no_stream")
    except O.Trouble as e:
        step = "reach" if e.why == "not_home" else "sign_in" if e.why in ("wrong_password", "no_password") else "stream"
        return {"ok": False, "why": e.why, "step": step, "done": []}
    one = {"id": "video", "codec": first["codec"], "stream": url}
    return {"ok": True, "address": url, "maker": "", "model": "", "software": "", "standards": [], "keep": one, "wall": one, "clock_off_s": 0, "warnings": ["video_only", "not_private"] if u.scheme == "rtsp" else ["video_only"],
            "first_picture_ms": first["ms"], "took_ms": int((time.monotonic() - start) * 1000), "done": ["reach", "sign_in", "stream", "picture"]}


def connect_typed(text, user, password, nets=(), now=time.time):
    """What a person typed when a camera was not found by itself: its number on this network, or the whole address of its video. A name and
    a password inside the address are used, and are not in the answer."""
    text = text.strip()
    try:
        u = urlsplit(text if "://" in text else f"//{text}" if text.count(":") < 2 else f"//[{text.strip('[]')}]")
        host, port = u.hostname or "", u.port
    except ValueError:
        return {"ok": False, "why": "not_home", "step": "reach", "done": []}
    if u.scheme not in ("", "http", "https", "rtsp", "rtsps") or not O.home(host, nets) or re.search(r"[\s\x00-\x1f]", text):
        return {"ok": False, "why": "not_home", "step": "reach", "done": []}
    if u.username and not user:
        user, password = unquote(u.username), unquote(u.password or "")
    if u.scheme.startswith("rtsp"):
        return connect_video(O.own(text, host, (u.scheme,)), user, password, nets, now)
    at = f"[{host}]" if ":" in host else host
    ways = [f"{u.scheme or ('https' if p == 443 else 'http')}://{at}:{p}{u.path if len(u.path) > 1 else '/onvif/device_service'}" for p in ([port] if port else [443] if u.scheme == "https" else RULES["ports"])]
    for way in ways:
        try:
            O.clock(Camera(way, nets=nets, now=now).ask(way, O.CLOCK, signed=False))     # every camera of the standard says the time without a password
        except O.Trouble as e:
            if e.why == "no_answer" or len(ways) > 1:
                continue
        return connect(way, user, password, nets, now)
    return {"ok": False, "why": "no_answer", "step": "reach", "done": []}


def find(nets=(), to=("239.255.255.250", 3702), seconds=None):
    """Every camera that answers the call on this network, each once."""
    out, end = {}, time.monotonic() + (seconds or RULES["find_s"])
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_TTL, 1)      # the call never leaves the site's own network
        ask = O.probe(uuid.uuid4()).encode()
        try:
            s.sendto(ask, to)
            while (left := end - time.monotonic()) > 0:
                s.settimeout(left)
                text, (sender, _) = s.recvfrom(65_535)
                try:
                    for c in O.found(text, sender, nets):
                        out.setdefault(c["id"] or c["address"], c)
                except O.Trouble:
                    continue
        except OSError:
            pass
    return sorted(out.values(), key=lambda c: c["address"])
