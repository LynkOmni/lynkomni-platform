"""A camera's own recognition (ONVIF scene description) becomes the same sights as LynkCCTV's own eyes. Worked by hand."""
import unittest

from core import onvif_meta as M

HEAD = '<tt:MetadataStream xmlns:tt="http://www.onvif.org/ver10/schema"><tt:VideoAnalytics>'
TAIL = "</tt:VideoAnalytics></tt:MetadataStream>"


def scene(objects, extra=""):
    return f'{HEAD}<tt:Frame UtcTime="2026-12-25T21:00:00Z">{extra}{objects}</tt:Frame>{TAIL}'


def thing(oid, cls, box='left="-0.2" top="0.5" right="0.2" bottom="-0.8"'):
    return f'<tt:Object ObjectId="{oid}"><tt:Appearance><tt:Shape><tt:BoundingBox {box}/></tt:Shape><tt:Class>{cls}</tt:Class></tt:Appearance></tt:Object>'


class Scenes(unittest.TestCase):
    def test_a_person_stands_where_the_feet_are(self):
        # the middle of -0.2 and 0.2 is the middle of the picture: 5000. The lower edge -0.8 is nine tenths of the way down: 9000
        s = M.sights("cc1", scene(thing(12, '<tt:Type Likelihood="0.93">Human</tt:Type>')), "Maker X1")
        self.assertEqual(s, [{"id": "cc1:1798232400:c12", "camera": "cc1", "t": 1_798_232_400, "track": "c12", "kind": "person", "at": [5000, 9000], "sure": 93, "by": "Maker X1"}])

    def test_the_surest_kind_counts_and_older_cameras_are_read_too(self):
        self.assertEqual([x["kind"] for x in M.sights("c", scene(thing(1, '<tt:Type Likelihood="0.3">Human</tt:Type><tt:Type Likelihood="0.6">Animal</tt:Type>')), "m")], ["animal"])
        old = thing(2, "<tt:ClassCandidate><tt:Type>Vehical</tt:Type><tt:Likelihood>0.8</tt:Likelihood></tt:ClassCandidate>")
        self.assertEqual([(x["kind"], x["sure"]) for x in M.sights("c", scene(old), "m")], [("vehicle", 80)])

    def test_a_picture_measured_in_pixels_is_moved_into_place(self):
        # 320 by 240 counted down: x * 0.00625 - 1 and y * -0.00834 + 1. The feet at 160, 240 are the middle of the lower edge
        t = '<tt:Transformation><tt:Translate x="-1.0" y="1.0"/><tt:Scale x="0.00625" y="-0.00834"/></tt:Transformation>'
        s = M.sights("c", scene(thing(1, '<tt:Type Likelihood="0.9">Human</tt:Type>', 'left="140" top="100" right="180" bottom="240"'), t), "m")[0]
        self.assertEqual(s["at"], [5000, 10_000])                                          # 160 * 0.00625 = 1; 240 * 0.00834 = 2.0016, just under the edge, so the edge

    def test_what_nobody_asked_about_and_what_is_unknown_is_left_out(self):
        s = scene(thing(1, '<tt:Type Likelihood="0.99">Face</tt:Type>') + '<tt:Object ObjectId="2"/>')
        self.assertEqual(M.sights("c", s, "m"), [])

    def test_bad_text_is_refused(self):
        for bad in ("<a", '<!DOCTYPE a [<!ENTITY b "c">]><a/>', "<a>" + " " * M.MOST_BYTES + "</a>", scene(thing(1, '<tt:Type Likelihood="7">Human</tt:Type>')), scene(thing(1, '<tt:Type Likelihood="0.9">Human</tt:Type>', 'left="x" top="0" right="0" bottom="0"')), scene("").replace("2026-12-25T21:00:00Z", "tomorrow")):
            with self.assertRaises(M.BadScene, msg=bad[:40]):
                M.sights("c", bad, "m")


if __name__ == "__main__":
    unittest.main()
