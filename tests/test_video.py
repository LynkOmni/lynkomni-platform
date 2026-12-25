"""A camera's stream becomes an ordinary video file, picture for picture (LynkCCTV). The two small streams were made with a test pattern."""
import base64
import json
import os
import struct
import unittest

from core import video as V

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "video_samples.v1.json"), encoding="utf-8") as f:
    SAMPLES = json.load(f)


def nals(codec):
    d = base64.b64decode(SAMPLES[codec])
    return [n.rstrip(b"\x00") for n in d.replace(b"\x00\x00\x00\x01", b"\x00\x00\x01").split(b"\x00\x00\x01") if n]


def packets(codec, most=300, seq=65_530, parts=None):
    """The stream as a camera sends it: big parts cut in pieces, the last piece of a picture marked, 10 pictures a second."""
    out, t, L = [], 0xFFFFFFFF - 20_000, parts or nals(codec)
    for i, n in enumerate(L):
        k = n[0] & 31 if codec == "h264" else (n[0] >> 1) & 63
        pic = k in (1, 5) if codec == "h264" else k < 32
        head = 1 if codec == "h264" else 2
        if len(n) <= most:
            bodies = [n]
        else:
            cut = [n[head + j:head + j + most] for j in range(0, len(n) - head, most)]
            bodies = []
            for j, c in enumerate(cut):
                f = (128 if j == 0 else 0) | (64 if j == len(cut) - 1 else 0) | k
                bodies.append((bytes([(n[0] & 224) | 28, f]) if codec == "h264" else bytes([(n[0] & 129) | 49 << 1, n[1], f])) + c)
        for j, b in enumerate(bodies):
            out.append(struct.pack(">BBHII", 0x80, 96 | (128 if pic and j == len(bodies) - 1 else 0), seq & 0xFFFF, t & 0xFFFFFFFF, 1) + b)
            seq += 1
        if pic:
            t += 9_000
    return out


def boxes(d):
    out, i = [], 0
    while i < len(d):
        n = int.from_bytes(d[i:i + 4], "big")
        out.append((d[i + 4:i + 8].decode(), d[i + 8:i + n]))
        i += n
    return out


class Video(unittest.TestCase):
    def test_every_picture_comes_out_exactly_as_it_went_in(self):
        for codec in ("h264", "h265"):
            p = V.Pictures(codec)
            got = [x for k in packets(codec) for x in p.feed(k)]
            self.assertEqual((len(got), p.lost), (20, 0), codec)
            self.assertEqual([i for i, x in enumerate(got) if x["whole"]], [0, 10])
            self.assertEqual({b["t"] - a["t"] for a, b in zip(got, got[1:])}, {9_000})             # also when the camera's clock and count went round
            kept = [n for x in got for n in x["parts"]]
            self.assertTrue(set(kept) <= set(nals(codec)))
            self.assertEqual(V.size(codec, p.sets["sps"]), (320, 180), codec)

    def test_a_picture_with_a_missing_piece_is_left_out_and_counted(self):
        L = packets("h264")
        cut = next(i for i, k in enumerate(L) if k[12] & 31 == 28 and not k[13] & 192)               # a piece from the middle
        p = V.Pictures("h264")
        got = [x for k in L[:cut] + L[cut + 1:] for x in p.feed(k)]
        self.assertEqual((len(got), p.lost), (19, 1))
        late = V.Pictures("h264")
        self.assertEqual(len([x for k in L + [L[3]] for x in late.feed(k)]), 20)                     # an old packet again changes nothing

    def test_the_file_holds_the_pictures_and_their_times(self):
        for codec, mark in (("h264", b"avc1"), ("h265", b"hvc1")):
            p = V.Pictures(codec)
            got = [x for k in packets(codec) for x in p.feed(k)]
            d = V.start(codec, p.sets) + V.more(1, 0, got[:10], 9_000) + V.more(2, 90_000, got[10:], 9_000)
            B = boxes(d)
            self.assertEqual([n for n, _ in B], ["ftyp", "moov", "moof", "mdat", "moof", "mdat"])
            self.assertIn(mark, B[1][1])
            first = b"".join(struct.pack(">I", len(n)) + n for x in got[:10] for n in x["parts"])
            self.assertEqual(B[3][1], first)                                                          # not one byte changed
            at = int.from_bytes(B[2][1][B[2][1].index(b"trun") + 12:][:4], "big")                      # where the pictures begin, counted from the head
            self.assertEqual(at, len(B[2][1]) + 8 + 8)

    def test_bad_streams_never_break_it(self):
        p = V.Pictures("h264")
        for bad in (b"", b"\x00" * 40, b"\x80" + b"\xff" * 11, struct.pack(">BBHII", 0x90, 96, 1, 1, 1), struct.pack(">BBHII", 0x80, 224, 2, 1, 1) + b"\x18\xff\xff\x00", struct.pack(">BBHII", 0x80, 224, 3, 1, 1) + b"\x7c\x05\x00"):
            self.assertEqual(p.feed(bad), [])
        with self.assertRaises(V.BadVideo):
            V.start("h264", {})
        with self.assertRaises(V.BadVideo):
            V.size("h264", b"\x67\x64\x00\x1f")
        with self.assertRaises(V.BadVideo):
            V.Pictures("vp9")


if __name__ == "__main__":
    unittest.main()
