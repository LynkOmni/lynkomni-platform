"""One map everywhere (owner, 25 December 2026; catalog/map-places.v1.json): every map of every service is the full LynkMap, with its five
colours and the settings that fit the service. A new map that is not in the register, or a map a service draws by itself, fails here."""
import glob, json, os, re, unittest

from core import build_sections, lanes

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read(*p):
    with open(os.path.join(ROOT, *p), encoding="utf-8") as f:
        return f.read()


REG, MAP = json.loads(read("catalog", "map-places.v1.json")), json.loads(read("catalog", "map.v1.json"))
LINKS = {x["id"]: x for x in json.loads(read("catalog", "connections.v1.json"))["links"] if x["to"] == "lynkmap"}
CODE = [os.path.relpath(p, ROOT) for p in glob.glob(os.path.join(ROOT, "ts", "src", "*.ts")) + glob.glob(os.path.join(ROOT, "web", "emulators", "*", "app.ts"))]
OWN = {"ts/src/mapview.ts", "ts/src/fleetmap.ts", "ts/src/pagemap.ts", "ts/src/placemap.ts", REG["part"]["file"]}          # LynkMap's own screen, the first shared part, and the full frame


class MapPlaces(unittest.TestCase):
    def test_every_link_to_lynkmap_has_its_place_and_its_session(self):
        self.assertEqual(set(REG["places"]), {i for i in LINKS if i.endswith("-map")})
        for i, p in REG["places"].items():
            self.assertEqual((p["service"], p["section"]), (LINKS[i]["from"], LINKS[i]["build_section"]), i)
        for i, p in list(REG["places"].items()) + [(x["id"], x) for x in REG["to_link"]]:
            self.assertIn(p["session"], lanes.SESSIONS, i)
            self.assertTrue(p["own"] and set(p["own"]) <= set(REG["own_settings"]), i)
        self.assertFalse({x["id"] for x in REG["to_link"]} & set(LINKS), "a linked map moves from to_link to places")

    def test_every_map_has_all_the_colours_and_ways_to_see_it(self):
        self.assertEqual(REG["every_map"]["colours"], MAP["styles"])
        view = read("ts", "src", "mapview.ts") + read("ts", "src", "mapframe.ts")
        for k in REG["every_map"]["easier_to_see"]:
            self.assertIn(f'"{k}"', view, k)

    def test_nobody_draws_a_map_of_their_own(self):
        for f in CODE:
            src = read(f)
            if f not in OWN:
                self.assertNotRegex(src, r"new (?:MapUi|MpScene)\(\s*(?!\))[^)]*canvas|new MapUi\(", f"{f}: a service hands its marks to LynkMap's shared frame, it never builds a map")
            self.assertNotRegex(src, r"(?i)from \"(?:leaflet|maplibre|mapbox|@googlemaps)", f)

    def test_every_screen_with_a_map_is_in_the_register(self):
        listed = {s for p in REG["places"].values() for s in p.get("screens", ())}
        for f in CODE:
            if f not in OWN and re.search(r"new (?:FleetMap|MapFrame|PageMap|PlaceMap)\(", read(f)):
                self.assertIn(f, listed, f"{f} shows a map: add it to its service's place in catalog/map-places.v1.json")
        for s in listed:
            self.assertTrue(os.path.isfile(os.path.join(ROOT, s)), s)

    def test_built_means_the_full_map_and_nothing_locks_before_it(self):
        self.assertEqual(REG["part"]["built"], os.path.isfile(os.path.join(ROOT, REG["part"]["file"])), "say built the moment the shared frame is there")
        for i, p in REG["places"].items():
            self.assertIn(p["state"], ("due", "built"), i)
            if p["state"] == "built":
                self.assertTrue(REG["part"]["built"] and p.get("screens"), i)
                for s in p["screens"]:
                    self.assertRegex(read(s), r"new (?:MapFrame|FleetMap|PageMap|PlaceMap)\(", f"{i}: {s} is not on the full map")
                src = read("ts", "src", "fleetmap.ts") + read("ts", "src", "maptools.ts")     # measuring and kept areas are on every map by themselves; the rest is what the page offers
                for own, word in (("replay", "replay"), ("layers", "layers"), ("zones", "zones")):
                    if own in p["own"]:
                        self.assertTrue(all(word in read(x) for x in p["screens"]) and word in src, f"{i}: {own} is missing")
            else:
                self.assertNotEqual(build_sections.status(p["section"]), "locked", f"section {p['section']} is locked while {i} is due")


if __name__ == "__main__":
    unittest.main()
