"""A camera of the open standard for the tests: it answers the call, the questions and the stream as the standard says, with the faults
real cameras have. Not a real maker's camera."""
import base64
import hashlib
import re
import socket
import struct
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

S = "http://www.w3.org/2003/05/soap-envelope"
TT = "http://www.onvif.org/ver10/schema"


class Sim:
    """new: speaks media version 2. way: "digest", "digest256", "token" (only the older sign-in) or "" (no password). clock: seconds its clock is off."""
    def __init__(self, user="admin", password="right one", way="digest", new=True, clock=0, stream=True, picture=True, elsewhere="", locked=False, broken="", film=None, cut_after=0, takes=True, after="2.2", back=True, speaker=False):
        self.__dict__.update(user=user, password=password, way=way, new=new, clock=clock, stream=stream, picture=picture, elsewhere=elsewhere, locked=locked, broken=broken, film=film, cut_after=cut_after, takes=takes, after=after, back=back, speaker=speaker)
        self.heard = []
        self.software, self.got, self.away = "2.1", b"", False
        self.plays = 0
        self.tries, self.wrong, self.seen, self.closed = 0, 0, [], False
        sim = self

        class H(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_POST(self):
                body = self.rfile.read(int(self.headers["Content-Length"]))
                if self.path == "/new-software":
                    sim.got, sim.software, sim.away = body, sim.after, not sim.back
                    self.send_response(200)
                    self.send_header("Content-Length", "0")
                    self.end_headers()
                    return
                if sim.away:
                    self.close_connection = True
                    return
                text = body.decode()
                code, body, head = sim.answer(text, self.headers.get("Authorization", ""), self.path)
                self.send_response(code)
                for k, v in head:
                    self.send_header(k, v)
                body = body.encode()
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
        self.web = ThreadingHTTPServer(("127.0.0.1", 0), H)
        self.address = f"http://127.0.0.1:{self.web.server_port}/onvif/device_service"
        self.tv = socket.create_server(("127.0.0.1", 0))
        self.udp = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.udp.bind(("127.0.0.1", 0))
        for f in (self.web.serve_forever, self._streams, self._calls):
            threading.Thread(target=f, daemon=True).start()

    def close(self):
        self.closed = True
        self.web.shutdown()
        self.web.server_close()
        self.tv.close()
        self.udp.close()

    # ---- questions
    def _digest(self, auth, method):
        q = dict(re.findall(r'(\w{1,20})="?([^",]{1,400})"?', auth[:4000]))
        f = (lambda s: hashlib.sha256(s.encode()).hexdigest()) if self.way == "digest256" else (lambda s: hashlib.md5(s.encode()).hexdigest())
        a, b = f(f"{self.user}:cam:{self.password}"), f(f"{method}:{q.get('uri', '')}")
        return q.get("response") == f(f"{a}:n1:{q.get('nc')}:{q.get('cnonce')}:auth:{b}")

    def _offer(self):
        old = 'Digest realm="cam", nonce="n1", qop="auth", algorithm=MD5'
        return [("WWW-Authenticate", 'Digest realm="cam", nonce="n1", qop="auth", algorithm=SHA-256')] + ([("WWW-Authenticate", old)] if self.way == "digest" else []) if self.way == "digest256" else [("WWW-Authenticate", old)]

    def answer(self, text, auth, path):
        env = lambda b: f'<x:Envelope xmlns:x="{S}" xmlns:tt="{TT}"><x:Body>{b}</x:Body></x:Envelope>'
        no = lambda v: env(f'<x:Fault><x:Code><x:Value>x:Sender</x:Value><x:Subcode><x:Value>{v}</x:Value></x:Subcode></x:Code></x:Fault>')
        if self.broken:
            return 200, self.broken, []
        if "GetSystemDateAndTime" in text:
            d = datetime.fromtimestamp(datetime.now(timezone.utc).timestamp() + self.clock, timezone.utc)
            return 200, env(f"<R><tt:UTCDateTime><tt:Time><tt:Hour>{d.hour}</tt:Hour><tt:Minute>{d.minute}</tt:Minute><tt:Second>{d.second}</tt:Second></tt:Time><tt:Date><tt:Year>{d.year}</tt:Year><tt:Month>{d.month}</tt:Month><tt:Day>{d.day}</tt:Day></tt:Date></tt:UTCDateTime></R>"), []
        if self.locked:
            return 400, no("ter:Locked"), []
        if self.way:
            ok, tried = False, False
            if self.way.startswith("digest") and auth:
                tried, ok = True, self._digest(auth, "POST")
            elif self.way == "token" and "<w:Security" in text:
                tried, g = True, lambda n: re.search(rf"<{n}(?: [^>]*)?>([^<]*)<", text)[1]
                made = g("u:Created")
                off = abs(datetime.strptime(made, "%Y-%m-%dT%H:%M:%S%z").timestamp() - datetime.now(timezone.utc).timestamp() - self.clock)
                want = base64.b64encode(hashlib.sha1(base64.b64decode(g("w:Nonce")) + made.encode() + self.password.encode()).digest()).decode()
                ok = off < 5 and g("w:Password") == want and g("w:Username") == self.user
            if tried and not ok:
                self.wrong += 1
            if not ok:
                return (401, "", self._offer()) if self.way.startswith("digest") else (400, no("ter:NotAuthorized"), [])
        at = f"http://{self.elsewhere or '127.0.0.1'}:{self.web.server_port}/onvif"
        for name in ("GetDeviceInformation", "GetServices", "GetCapabilities", "GetProfiles", "SetUser", "StartFirmwareUpgrade", "GetStreamUri"):
            if f"<{name}" in text:
                self.seen.append(name)
                break
        if name == "GetDeviceInformation":
            return 200, env(f"<R><Manufacturer>Sample Maker</Manufacturer><Model>Dome 4</Model><FirmwareVersion>{self.software}</FirmwareVersion></R>"), []
        if name == "SetUser":
            if not self.takes:
                return 400, no("ter:PasswordTooWeak"), []
            self.password = text.partition("<Password")[2].partition(">")[2].partition("<")[0]
            return 200, env("<R/>"), []
        if name == "StartFirmwareUpgrade":
            return (200, env(f"<R><UploadUri>http://127.0.0.1:{self.web.server_port}/new-software</UploadUri><UploadDelay>PT0S</UploadDelay><ExpectedDownTime>PT1S</ExpectedDownTime></R>"), []) if self.after else (400, no("ter:ActionNotSupported"), [])
        if name == "GetServices":
            if not self.new:
                return 400, no("ter:ActionNotSupported"), []
            ns = (("20/media", "m2"), ("10/recording", "r"), ("10/replay", "p"), ("20/analytics", "a"))
            return 200, env("".join(f"<Service><Namespace>http://www.onvif.org/ver{v}/wsdl</Namespace><XAddr>{at}/{p}</XAddr></Service>" for v, p in ns)), []
        if name == "GetCapabilities":
            return 200, env(f"<R><tt:Media><tt:XAddr>{at}/m1</tt:XAddr></tt:Media></R>"), []
        if name == "GetProfiles":
            tag = "VideoEncoder" if self.new else "VideoEncoderConfiguration"
            one = lambda i, c, w, h, k: f'<Profiles token="{i}"><tt:{tag}><tt:Encoding>{c}</tt:Encoding><tt:Resolution><tt:Width>{w}</tt:Width><tt:Height>{h}</tt:Height></tt:Resolution><tt:RateControl><tt:BitrateLimit>{k}</tt:BitrateLimit></tt:RateControl></tt:{tag}></Profiles>'
            return 200, env("<R>" + (one("sub", "H264", 640, 360, 400) + one("main", "H265" if self.new else "H264", 2560, 1440, 4000) + one("still", "JPEG", 320, 180, 0) if self.stream else "") + "</R>"), []
        return 200, env(f"<R><tt:Uri>rtsp://{self.elsewhere or '127.0.0.1'}:{self.tv.getsockname()[1]}/{re.search(r'ProfileToken>([^<]*)', text)[1]}</tt:Uri></R>"), []

    # ---- the stream
    def _streams(self):
        while not self.closed:
            try:
                c, _ = self.tv.accept()
            except OSError:
                return
            threading.Thread(target=self._one, args=(c,), daemon=True).start()

    def _one(self, c):
        buf, codec = b"", "H265" if self.new else "H264"
        try:
            while True:
                while True:
                    while buf[:1] == b"$" and len(buf) >= 4 and len(buf) >= 4 + int.from_bytes(buf[2:4], "big"):       # sound for its speaker
                        n = int.from_bytes(buf[2:4], "big")
                        self.heard.append(buf[4:4 + n])
                        buf = buf[4 + n:]
                    if buf[:1] != b"$" and b"\r\n\r\n" in buf:
                        break
                    got = c.recv(4096)
                    if not got:
                        return
                    buf += got
                top, buf = buf.split(b"\r\n\r\n", 1)
                head = top.decode()
                method, n = head.split(" ", 1)[0], re.search(r"CSeq: (\d+)", head)[1]
                auth = re.search(r"Authorization: (.*)", head)
                if self.way and not (auth and self._rtsp(auth[1], method)):
                    c.sendall(f'RTSP/1.0 401 Unauthorized\r\nCSeq: {n}\r\nWWW-Authenticate: Basic realm="cam"\r\nWWW-Authenticate: Digest realm="cam", nonce="n1"\r\n\r\n'.encode())
                    continue
                body = f"v=0\r\nm=audio 0 RTP/AVP 0\r\na=control:track2\r\nm=video 0 RTP/AVP 96\r\na=rtpmap:96 {codec}/90000\r\na=control:track1\r\n" if method == "DESCRIBE" else ""
                if body and self.speaker and "ver20/backchannel" in head:             # only somebody who asks for the way back is told of it
                    body += "m=audio 0 RTP/AVP 0 8\r\na=rtpmap:0 PCMU/8000\r\na=control:track5\r\na=sendonly\r\n"
                c.sendall((f"RTSP/1.0 200 OK\r\nCSeq: {n}\r\nSession: 77;timeout=60\r\nContent-Length: {len(body)}\r\n\r\n{body}").encode())
                if method == "PLAY" and self.film:                        # a real small stream, faster than life, and the line may be cut once
                    self.plays += 1
                    for i, p in enumerate(self.film):
                        if self.cut_after and self.plays == 1 and i == self.cut_after:
                            c.close()
                            return
                        c.sendall(b"$\x00" + struct.pack(">H", len(p)) + p)
                elif method == "PLAY" and self.picture:
                    nal = (lambda k: bytes([k << 1, 1])) if self.new else (lambda k: bytes([k]))
                    for i, k in enumerate((1, 1, 19 if self.new else 5)):            # two pictures that need another one, then a whole one
                        p = struct.pack(">BBHII", 0x80, 96, i, i, 1) + nal(k) + b"\x00" * 20
                        c.sendall(b"$\x00" + struct.pack(">H", len(p)) + p)
        except OSError:
            pass

    def _rtsp(self, auth, method):
        q = dict(re.findall(r'(\w+)="([^"]+)"', auth))
        f = lambda s: hashlib.md5(s.encode()).hexdigest()
        return q.get("response") == f(f"{f(f'{self.user}:cam:{self.password}')}:n1:{f(method + ':' + q['uri'])}")

    # ---- the call
    def _calls(self):
        while not self.closed:
            try:
                text, who = self.udp.recvfrom(65_535)
            except OSError:
                return
            if b"NetworkVideoTransmitter" in text:
                a = (f'<e:Envelope xmlns:e="{S}" xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery" xmlns:a="http://schemas.xmlsoap.org/ws/2004/08/addressing"><e:Body><d:ProbeMatches><d:ProbeMatch>'
                     f"<a:EndpointReference><a:Address>urn:uuid:cam-1</a:Address></a:EndpointReference><d:Scopes>onvif://www.onvif.org/name/Front%20door onvif://www.onvif.org/hardware/Dome4</d:Scopes><d:XAddrs>http://203.0.113.9/onvif {self.address}</d:XAddrs></d:ProbeMatch></d:ProbeMatches></e:Body></e:Envelope>")
                self.udp.sendto(a.encode(), who)
                self.udp.sendto(b"<not a camera", who)
                self.udp.sendto(a.encode(), who)
