"""Every way a provider can be connected (providers/ways.v1.json; owner, 2026-12-24): which boxes staff fill in on the Partner Hub for
an API, files, a feed, a text or email line, a sign-in, a network, a device, an app listing, an open standard or a person, whether a
typed value has the right form, and the safe test each way allows. A test never says more than it proved, and an address a person
typed may only lead out to the public internet, never to LynkOmni's own machines."""
import base64, http.client, ipaddress, json, os, re, socket, ssl, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
_CACHE = {}
FORMS = {"https": r"https://[^\s/@?#]+(/[^\s?#]*)?", "wss": r"wss://[^\s/@?#]+(/[^\s?#]*)?", "host": r"(?=.{4,253}$)([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,63}",
         "port": r"[1-9][0-9]{0,4}", "path": r"/[^\s?#]*", "name": r"[A-Za-z0-9][A-Za-z0-9._:-]{0,127}", "doc": r"LODOC(-[0-9]{4}){3}", "secret": r"[\s\S]{1,8192}"}


def register():
    if "r" not in _CACHE:
        with open(os.path.join(HERE, "ways.v1.json"), encoding="utf-8") as f:
            _CACHE["r"] = json.load(f)
    return _CACHE["r"]


def all_ids():
    return [w["id"] for w in register()["ways"]]


def way(wid):
    return next(w for w in register()["ways"] if w["id"] == wid)


def ways_of(how):
    """The ways a provider offers, in the register's order, from its 'how' values."""
    return [w["id"] for w in register()["ways"] if set(w["covers"]) & set(how)]


def fields(wid, auth):
    w = way(wid)
    out = list(w["fields"])
    if w.get("auth"):
        out += [f for f in register()["auth"][auth] if f["id"] not in {x["id"] for x in out}]
    return out


def good(kind, value):
    if not re.fullmatch(FORMS[kind], value):
        return False
    if kind == "port":
        return int(value) <= 65535
    if kind in ("https", "wss"):
        host = value.split("://", 1)[1].split("/", 1)[0]
        name, _, port = host.partition(":")
        return bool(re.fullmatch(FORMS["host"], name)) and (not port or good("port", port))
    return True


# ---- the test
def public_address(host, port, resolve=socket.getaddrinfo):
    """The address to call, only when every address the name leads to is on the public internet."""
    found = [i[4][0] for i in resolve(host, port, type=socket.SOCK_STREAM)]
    if not found or any(not ipaddress.ip_address(a.split("%")[0]).is_global for a in found):
        raise PermissionError("not a public address")
    return found[0]


def real_call(url, headers, resolve=socket.getaddrinfo, timeout=15):
    """One GET to the checked address itself. A redirect is never followed, so it cannot lead inside."""
    u = urllib.parse.urlsplit(url)
    port = u.port or 443
    sock = socket.create_connection((public_address(u.hostname, port, resolve), port), timeout)
    c = http.client.HTTPSConnection(u.hostname, port, timeout=timeout)
    try:
        safe = ssl.create_default_context()
        safe.minimum_version = ssl.TLSVersion.TLSv1_2          # nothing older is ever accepted
        c.sock = safe.wrap_socket(sock, server_hostname=u.hostname)
        c.request("GET", (u.path or "/") + (f"?{u.query}" if u.query else ""), headers=headers)
        return c.getresponse().status
    finally:
        c.close()
        sock.close()


def real_reach(host, port, timeout=15):
    socket.create_connection((public_address(host, port), port), timeout).close()
    return True


def _call_of(wid, auth, v):
    """The harmless request, and whether it carries the provider's keys. Schemes that sign each request are not guessed."""
    h, sent = {"Accept": "*/*"}, False
    if wid == "api":
        url = v["base_url"].rstrip("/") + v["test_path"]
        sent = True
        if auth == "bearer_secret":
            h["Authorization"] = "Bearer " + v["secret_key"]
        elif auth == "basic":
            h["Authorization"] = "Basic " + base64.b64encode(f"{v['user']}:{v['password']}".encode()).decode()
        elif auth == "api_key_header":
            h[v["header_name"]] = v["api_key"]
        elif auth == "token_header":
            h[v["header_name"]] = v["token"]
        elif auth == "api_key_query":
            url += "?" + urllib.parse.urlencode({v["query_name"]: v["api_key"]})
        else:
            sent = auth == "none"
        return url, h, sent
    if wid == "scim":
        return v["scim_url"].rstrip("/") + "/ServiceProviderConfig", {**h, "Authorization": "Bearer " + v["token"]}, True
    if wid == "oidc":
        return v["issuer_url"].rstrip("/") + "/.well-known/openid-configuration", h, False
    url = v.get("file_url") or v.get("feed_url") or v.get("source_url") or v["access_point_url"]
    if v.get("access_key"):
        h["Authorization"] = "Bearer " + v["access_key"]
    return url, h, wid in ("files", "feed", "open")


def check(wid, auth, v, call=real_call, reach=real_reach):
    """ok with 'keys_accepted' only when the provider took a request that carried the keys; ok with 'partly' when only the address
    or the form was proved. Nothing returned carries a value."""
    test = way(wid)["test"]
    if test == "form":
        return {"ok": True, "detail": "partly"}
    try:
        if test == "reach":
            if "socket_url" in v:
                u = urllib.parse.urlsplit(v["socket_url"])
                host, port = u.hostname, u.port or 443
            else:
                host, port = v["host"], int(v["port"])
            return {"ok": True, "detail": "partly"} if reach(host, port) else {"ok": False, "detail": "provider_said_no"}
        url, h, sent = _call_of(wid, auth, v)
        status = call(url, h)
    except (OSError, PermissionError, http.client.HTTPException, ValueError):   # no answer, not public, or not a usable value
        return {"ok": False, "detail": "provider_said_no"}
    if 200 <= status < 300:
        return {"ok": True, "detail": "keys_accepted" if sent else "partly"}
    if not sent and status in (400, 401, 403, 404, 405):   # it answered, and rightly refuses a request with no keys
        return {"ok": True, "detail": "partly"}
    return {"ok": False, "detail": "provider_said_no"}


def problems():
    from providers import directory
    r, d, out = register(), directory.directory(), []
    covered = [h for w in r["ways"] for h in w["covers"]]
    if len(covered) != len(set(covered)):
        out.append("ways: each 'how' belongs to one way")
    out += [f"ways: 'how' value {h} has no way" for h in d["values"]["how"] if h not in covered]
    out += [f"ways: 'how' value {h} is not in the directory" for h in covered if h not in d["values"]["how"]]
    if set(r["auth"]) != set(d["values"]["auth"]):
        out.append(f"ways: auth differs from the directory: {sorted(set(r['auth']) ^ set(d['values']['auth']))}")
    for w in r["ways"]:
        if w["test"] not in r["tests"] or not w["fields"]:
            out.append(f"way {w['id']}: a known test and at least one box")
    for f in [x for w in r["ways"] for x in w["fields"]] + [x for a in r["auth"].values() for x in a]:
        if f["kind"] not in FORMS or (f["kind"] == "secret") == ("sample" in f) or ("sample" in f and not good(f["kind"], f["sample"])):
            out.append(f"box {f['id']}: a known kind; a sample for every open value and never for a secret")
    out += [f"{p['id']}: no way to connect" for p in d["providers"] if not ways_of(p["how"])]
    return out
