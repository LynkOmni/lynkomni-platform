"""LynkCCTV's door for other apps and AI tools (approved improvement 18; blueprint 89, section 11). A yes to an app (LynkDev's consent) opens
nothing by itself: the owner also chooses which cameras each app may read about, and one tap closes the door for all of them at once. It only
reads: what the cameras are, their alarms, and which pieces of video were sealed. Never the video, a picture, a plate, a name or a face, and never
a silent call for help. Every look is written down by LynkDev's front door, for apps and for AI agents alike."""
from services.improvements import Table
from services.tracking import epoch


class CctvDoor:
    def __init__(s, platform): s.p, s.c, s.t = platform, platform.cctv, Table(platform.c.store.db, "cctv_doors")

    def choose(s, m, app, cameras, role, now=None):
        """The cameras this app may read about, all of them the business's own; none closes the door for it."""
        if role != "owner": raise PermissionError("only the owner chooses what an app may read about")
        if len(set(cameras)) != len(cameras) or any(f"{m}|{c}" not in s.c.cams for c in cameras): raise ValueError("choose cameras of this business, each once")
        if app not in {a["app"] for a in s.p.developers.apps_of(m)}: raise KeyError("the business allowed no such app")
        s.t.put(f"{m}|{app}", {"cameras": list(cameras)}); s._say(m, app, len(cameras))

    def shut(s, m, role):
        """One tap: no app and no AI tool reads anything about a camera any more. Opening it again is choosing again, app by app."""
        if role not in ("owner", "manager"): raise PermissionError("only the owner or a manager switches it off")
        gone = [k.split("|", 1)[1] for k, x in s.t.items() if k.startswith(f"{m}|") and x["cameras"]]
        for app in gone: s.t.put(f"{m}|{app}", {"cameras": []}); s._say(m, app, 0)
        return len(gone)

    def _say(s, m, app, n): s.p.c.store.append(m, "server", "cctv.door", {"app_id": app, "cameras": n})
    def sees(s, m, app): return set((s.t.get(f"{m}|{app}") or {"cameras": []})["cameras"]) if app else set()

    # ---- what it answers -----------------------------------------------------------------------------------------------------------
    def cameras(s, m, app):
        see = s.sees(m, app); place = {e["payload"]["camera_id"]: e["payload"]["place"] for e in s.p.c.store.of(m, "CameraAdded")}
        return [{"id": i, "site": x["site"], "place": place.get(i), "state": x["state"], "since": x["since"]} for i, x in s.c._mine(s.c.cams, m) if i in see]

    def alarms(s, m, app):
        see = s.sees(m, app)
        return [{"id": i, "site": x["site"], "camera": x["camera"], "kind": x["kind"], "level": x["level"], "state": x["state"], "outcome": x["outcome"], "at": x["at"]} for i, x in s.c._mine(s.c.alarms, m) if x["camera"] in see and x["kind"] != "duress"]

    def clips(s, m, app):
        """Sealed pieces every camera of which this app may read about: when, which cameras and the fingerprint, so a copy can be checked."""
        see = s.sees(m, app)
        return [{"id": x["pack_id"], "site": x["site_id"], "cameras": x["camera_ids"], "from_at": x["start"], "to_at": x["end"], "sha256": x["print"], "made_at": int(epoch(e["ts"]))} for e in s.p.c.store.of(m, "VideoPiecePacked") for x in [e["payload"]] if set(x["camera_ids"]) <= see]
