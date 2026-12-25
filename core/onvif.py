"""Speaking to real cameras in the open ONVIF standard (CCTV UPDATE, master blueprint section 89; improvements 19 and 22;
catalog/cctv.v1.json connect). Pure: it writes the questions and reads the answers; services/camera_connect.py carries them. The newest way
(media version 2, Profile T) is used when the camera has it, otherwise the older one (Profile S). A camera's text is never trusted: too
long, not well formed or with a document type inside, it is refused; and an address it names is used only when it is the camera's own."""
import base64
import hashlib
import ipaddress
import json
import os
import re
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from urllib.parse import urlsplit, urlunsplit
from xml.sax.saxutils import escape

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(ROOT, "catalog", "cctv.v1.json"), encoding="utf-8") as _f:
    RULES = json.load(_f)["connect"]

SOAP, WSSE = "http://www.w3.org/2003/05/soap-envelope", "http://docs.oasis-open.org/wss/2004/01/oasis-200401-wss-"
TT, DEVICE = "http://www.onvif.org/ver10/schema", "http://www.onvif.org/ver10/device/wsdl"
MEDIA1, MEDIA2 = "http://www.onvif.org/ver10/media/wsdl", "http://www.onvif.org/ver20/media/wsdl"
SERVICES = {MEDIA2: "media2", MEDIA1: "media", "http://www.onvif.org/ver20/ptz/wsdl": "ptz", "http://www.onvif.org/ver10/recording/wsdl": "recording",
            "http://www.onvif.org/ver10/search/wsdl": "search", "http://www.onvif.org/ver10/replay/wsdl": "replay", "http://www.onvif.org/ver20/analytics/wsdl": "analytics", "http://www.onvif.org/ver10/events/wsdl": "events"}


class Trouble(Exception):
    """One thing to fix, by its name in the register."""
    def __init__(self, why):
        super().__init__(why)
        self.why = why


def _local(e):
    return e.tag.rsplit("}", 1)[-1]


def read(text):
    """A camera's answer as a tree, or Trouble("bad_answer")."""
    if isinstance(text, bytes):
        text = text.decode("utf-8", "replace")
    if len(text) > RULES["most_bytes"] or "<!DOCTYPE" in text or "<!ENTITY" in text:
        raise Trouble("bad_answer")
    try:
        return ET.fromstring(text)
    except ET.ParseError:
        raise Trouble("bad_answer") from None


def _first(tree, *path):
    """The first part under a tree found by its names, whatever prefix the maker used."""
    here = [tree]
    for name in path:
        here = [c for e in here for c in e.iter() if c is not e and _local(c) == name]
        if not here:
            return None
    return here[0]


def _text(tree, *path):
    e = _first(tree, *path)
    return (e.text or "").strip() if e is not None else ""


# ---- questions ---------------------------------------------------------------------------------------------------------------------
def token(user, password, nonce, created):
    """The older cameras' way to sign in (WS-Security). The standard itself fixes this fingerprint; the password never travels."""
    raw = base64.b64encode(hashlib.sha1(nonce + created.encode() + password.encode(), usedforsecurity=False).digest()).decode()
    return (f'<w:Security xmlns:w="{WSSE}wssecurity-secext-1.0.xsd" xmlns:u="{WSSE}wssecurity-utility-1.0.xsd"><w:UsernameToken><w:Username>{escape(user)}</w:Username>'
            f'<w:Password Type="{WSSE}username-token-profile-1.0#PasswordDigest">{raw}</w:Password><w:Nonce EncodingType="{WSSE}soap-message-security-1.0#Base64Binary">{base64.b64encode(nonce).decode()}</w:Nonce>'
            f"<u:Created>{created}</u:Created></w:UsernameToken></w:Security>")


def ask(body, security=""):
    return f'<?xml version="1.0" encoding="UTF-8"?><s:Envelope xmlns:s="{SOAP}"><s:Header>{security}</s:Header><s:Body>{body}</s:Body></s:Envelope>'


CLOCK = f'<GetSystemDateAndTime xmlns="{DEVICE}"/>'
WHO = f'<GetDeviceInformation xmlns="{DEVICE}"/>'
WHAT = f'<GetServices xmlns="{DEVICE}"><IncludeCapability>false</IncludeCapability></GetServices>'
WHAT_OLD = f'<GetCapabilities xmlns="{DEVICE}"><Category>All</Category></GetCapabilities>'


def profiles_ask(new):
    return f'<GetProfiles xmlns="{MEDIA2}"><Type>VideoEncoder</Type><Type>AudioEncoder</Type><Type>PTZ</Type><Type>Metadata</Type></GetProfiles>' if new else f'<GetProfiles xmlns="{MEDIA1}"/>'


def stream_ask(new, profile):
    if new:
        return f'<GetStreamUri xmlns="{MEDIA2}"><Protocol>RtspUnicast</Protocol><ProfileToken>{escape(profile)}</ProfileToken></GetStreamUri>'
    return (f'<GetStreamUri xmlns="{MEDIA1}"><StreamSetup><Stream xmlns="{TT}">RTP-Unicast</Stream><Transport xmlns="{TT}"><Protocol>RTSP</Protocol></Transport></StreamSetup>'
            f"<ProfileToken>{escape(profile)}</ProfileToken></GetStreamUri>")


def user_ask(user, password):
    """A new password for the person LynkCCTV signs in as. The role stays what it was."""
    return f'<SetUser xmlns="{DEVICE}"><User><Username xmlns="{TT}">{escape(user)}</Username><Password xmlns="{TT}">{escape(password)}</Password><UserLevel xmlns="{TT}">Administrator</UserLevel></User></SetUser>'


UPGRADE = f'<StartFirmwareUpgrade xmlns="{DEVICE}"/>'


def upgrade(tree, host):
    """Where the camera wants its new software."""
    return own(_text(tree, "UploadUri"), host, ("http", "https"))


def probe(message_id):
    """The call to every camera of the site's own network (WS-Discovery)."""
    return (f'<?xml version="1.0" encoding="UTF-8"?><s:Envelope xmlns:s="{SOAP}" xmlns:a="http://schemas.xmlsoap.org/ws/2004/08/addressing"><s:Header><a:MessageID>uuid:{message_id}</a:MessageID>'
            '<a:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</a:To><a:Action>http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</a:Action></s:Header>'
            '<s:Body><Probe xmlns="http://schemas.xmlsoap.org/ws/2005/04/discovery"><Types xmlns:dn="http://www.onvif.org/ver10/network/wsdl">dn:NetworkVideoTransmitter</Types></Probe></s:Body></s:Envelope>')


SITE = [ipaddress.ip_network(n) for n in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "169.254.0.0/16", "fc00::/7", "fe80::/10")]


# ---- addresses ---------------------------------------------------------------------------------------------------------------------
def home(host, nets=()):
    """Whether an address is on the site's own network. A name, an outside address, or this computer itself is never one."""
    try:
        ip = ipaddress.ip_address(host.strip("[]"))
    except ValueError:
        return False
    if any(ip in ipaddress.ip_network(n) for n in nets):
        return True
    return any(ip in n for n in SITE) and str(ip) != "169.254.169.254"      # that one belongs to computers rented in the cloud


def own(url, host, schemes):
    """The address a camera named, always on the camera itself: many cameras behind a router name an address nobody can reach, so only the
    port and the path are taken from it. Anything that is not such an address is refused."""
    try:
        u = urlsplit(url.strip())
        port = u.port
    except ValueError:
        raise Trouble("bad_answer") from None
    if u.scheme not in schemes or not u.hostname or re.search(r"[\s\x00-\x1f]", url.strip()):
        raise Trouble("bad_answer")
    at = f"[{host}]" if ":" in host else host
    return urlunsplit((u.scheme, f"{at}:{port}" if port else at, u.path or "/", u.query, ""))


# ---- answers -----------------------------------------------------------------------------------------------------------------------
def fault(tree):
    """What a camera refused, by its name in the register, or None."""
    f = _first(tree, "Fault")
    if f is None:
        return None
    said = " ".join((e.text or "") for e in f.iter()).lower()
    if "locked" in said:
        return "locked"
    return "wrong_password" if any(w in said for w in ("notauthorized", "not authorized", "failedauthentication", "unauthorized")) else "no_standard"


def found(text, sender, nets=()):
    """The cameras in one answer to the call: [{id, address, name, maker}]. Only an answer about the sender itself counts."""
    out = []
    if not home(sender, nets):
        return out
    for m in [e for e in read(text).iter() if _local(e) == "ProbeMatch"]:
        links = [x for x in _text(m, "XAddrs").split() if x.startswith(("http://", "https://"))]
        if not links:
            continue
        mine = next((x for x in links if urlsplit(x).hostname == sender), links[0])
        scopes = [x.rsplit("/", 2) for x in _text(m, "Scopes").split()]
        said = {k[-2].lower(): re.sub(r"[^\w .-]", " ", k[-1].replace("%20", " "))[:60].strip() for k in scopes if len(k) == 3}
        out.append({"id": _text(m, "Address")[:100], "address": own(mine, sender, ("http", "https")), "name": said.get("name", ""), "hardware": said.get("hardware", "")})
    return out


def clock(tree):
    """The camera's own clock in whole seconds, or None when it does not say."""
    e = _first(tree, "UTCDateTime")
    if e is None:
        return None
    try:
        n = [int(_text(e, *p)) for p in (("Date", "Year"), ("Date", "Month"), ("Date", "Day"), ("Time", "Hour"), ("Time", "Minute"), ("Time", "Second"))]
        return int(datetime(*n, tzinfo=timezone.utc).timestamp())
    except ValueError:
        return None


def who(tree):
    return {k: _text(tree, n)[:60] for k, n in (("maker", "Manufacturer"), ("model", "Model"), ("software", "FirmwareVersion"))}


def services(tree, host):
    """Which services the camera has and where: {name: address}, always on the camera itself."""
    out = {}
    for s in [e for e in tree.iter() if _local(e) == "Service"]:
        name = SERVICES.get(_text(s, "Namespace"))
        if name:
            out[name] = own(_text(s, "XAddr"), host, ("http", "https"))
    if not out:                                          # an older camera answers with its abilities
        for tag, name in (("Media", "media"), ("PTZ", "ptz"), ("Analytics", "analytics"), ("Events", "events"), ("Recording", "recording"), ("Replay", "replay")):
            at = _text(tree, tag, "XAddr")
            if at:
                out[name] = own(at, host, ("http", "https"))
    return out


def _int(v):
    return int(v) if re.fullmatch(r"\d{1,9}", v or "") else 0


def profiles(tree):
    """The pictures the camera can send, the biggest first: [{id, codec, width, height, kbps, ptz, sound, sees}]."""
    out = []
    for p in [e for e in tree.iter() if _local(e) == "Profiles" and e.get("token")]:
        v = _first(p, "VideoEncoder") if _first(p, "VideoEncoder") is not None else _first(p, "VideoEncoderConfiguration")
        if v is None:
            continue
        codec = _text(v, "Encoding").upper().replace(".", "")
        kinds = {_local(c) for c in p.iter()}
        out.append({"id": p.get("token"), "codec": {"H264": "h264", "H265": "h265", "HEVC": "h265", "JPEG": "jpeg"}.get(codec, ""), "width": _int(_text(v, "Resolution", "Width")), "height": _int(_text(v, "Resolution", "Height")),
                    "kbps": _int(_text(v, "RateControl", "BitrateLimit")), "ptz": bool(kinds & {"PTZ", "PTZConfiguration"}), "sound": bool(kinds & {"AudioEncoder", "AudioEncoderConfiguration"}), "sees": bool(kinds & {"Metadata", "MetadataConfiguration"})})
    return sorted((p for p in out if p["codec"]), key=lambda p: (-p["width"] * p["height"], -p["kbps"], p["id"]))


def pick(ps):
    """Which picture is kept (the biggest) and which is shown among many (the smallest that is at least 320 wide), so a wall never chokes the line."""
    if not ps:
        raise Trouble("no_stream")
    small = [p for p in ps if p["codec"] != "jpeg" and p["width"] >= 320] or ps
    return ps[0], small[-1]


def stream(tree, host):
    """Where the picture is, always on the camera itself."""
    at = _text(tree, "Uri")
    if not at:
        raise Trouble("no_stream")
    return own(at, host, ("rtsp", "rtsps"))


# ---- the stream itself (RTSP, RFC 2326) ---------------------------------------------------------------------------------------------
def answer(head):
    """The first part of an RTSP answer: (number, {header: value}). Header names in small letters; a second sign-in line joins the first."""
    lines = head.split("\r\n")
    m = re.match(r"RTSP/\d\.\d (\d{3})", lines[0])
    if not m:
        raise Trouble("bad_answer")
    out = {}
    for line in lines[1:]:
        k, sep, v = line.partition(":")
        if sep:
            k = k.strip().lower()
            out[k] = f"{out[k]}\n{v.strip()}" if k in out else v.strip()
    return int(m[1]), out


def video(sdp, base):
    """The video of a stream's description: {codec, control, rate}. A track elsewhere than on the same stream is refused."""
    part, now = {}, False
    for line in sdp.replace("\r", "").split("\n"):
        if line.startswith("m="):
            if now and part.get("codec"):
                break
            now, part = line.startswith("m=video"), {}
        elif now and line.startswith("a=rtpmap:"):
            m = re.match(r"a=rtpmap:\d+ ([\w.-]+)/(\d+)", line)
            if m:
                part.update(codec={"H264": "h264", "H265": "h265", "JPEG": "jpeg"}.get(m[1].upper(), ""), rate=int(m[2]))
        elif now and line.startswith("a=control:"):
            part["control"] = line[10:].strip()
    if not part.get("codec"):
        raise Trouble("no_stream")
    return {"codec": part["codec"], "rate": part["rate"], "control": _track(part.get("control", "*"), base)}


def _track(c, base):
    if c == "*":
        return base
    if c.startswith(("rtsp://", "rtsps://")):
        return own(c, urlsplit(base).hostname, ("rtsp", "rtsps"))
    return base.rstrip("/") + "/" + c.lstrip("/")


def speaker(sdp, base):
    """The way back to the camera's own speaker, when its description offers one in the plain telephone sound every camera of the standard takes
    (G.711 mu-law, 8,000 a second): {"control", "type"} or None."""
    for part in ("\n" + sdp.replace("\r", "")).split("\nm=")[1:]:
        lines = part.split("\n")
        m = re.fullmatch(r"audio \d+(?:/\d+)? \S+((?: \d+)+)", lines[0].strip())
        if not m or "a=sendonly" not in lines:                    # the camera's words: it is "send only" for the one who speaks to it
            continue
        maps = {int(x[1]): x[2].upper() for x in (re.match(r"a=rtpmap:(\d+) ([\w.-]+/\d+)", y) for y in lines) if x}
        kind = next((k for k in map(int, m[1].split()) if maps.get(k, "PCMU/8000" if k == 0 else "") in ("PCMU/8000", "PCMU/8000/1")), None)
        if kind is not None:
            return {"control": _track(next((y[10:].strip() for y in lines if y.startswith("a=control:")), "*"), base), "type": kind}
    return None


def whole_picture(codec, packet):
    """Whether a packet of the stream starts or carries a picture that stands by itself (RTP, RFC 6184 and 7798). None: not a packet."""
    if len(packet) < 14 or packet[0] >> 6 != 2:
        return None
    at = 12 + 4 * (packet[0] & 15)
    if packet[0] & 16:
        if len(packet) < at + 4:
            return None
        at += 4 + 4 * int.from_bytes(packet[at + 2:at + 4], "big")
    d = packet[at:]
    if len(d) < 3:
        return None
    if codec == "jpeg":
        return True
    if codec == "h264":
        kind = d[0] & 31
        if kind == 24:                                   # several small parts in one
            i = 1
            while i + 2 < len(d):
                if d[i + 2] & 31 == 5:
                    return True
                i += 2 + int.from_bytes(d[i:i + 2], "big")
            return False
        return kind == 5 or (kind == 28 and d[1] & 31 == 5)
    kind = (d[0] >> 1) & 63
    return 16 <= kind <= 21 or (kind == 49 and 16 <= d[2] & 63 <= 21)
