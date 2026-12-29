"""LynkCCTV's eyes on the site's own computer (CCTV UPDATE, master blueprint section 89): runs a model of catalog/eyes.v1.json on the
pictures of the site's cameras. Every rule is core/eyes.py. A model is loaded only when its file has the register's fingerprint; it is
installed once by tools/eyes/install_model.py and never downloaded here. Pictures are looked at in memory and never kept or sent.
Needs numpy and onnxruntime on that computer."""
import hashlib
import os
import time

from core import eyes as E
from core import looks as K


class Eyes:
    def __init__(self, mid="yolox-nano", folder=None, threads=1):
        import numpy
        import onnxruntime
        self.np, self.m = numpy, E.model(mid)
        path = os.path.join(folder or os.environ.get("LYNK_EYES_DIR", ""), self.m["file"])
        with open(path, "rb") as f:
            data = f.read()
        if hashlib.sha256(data).hexdigest() != self.m["sha256"]:
            raise E.Refused(f"{mid}: the file is not the one in the register")
        so = onnxruntime.SessionOptions()
        so.intra_op_num_threads = threads
        self.run_ = onnxruntime.InferenceSession(data, so, providers=["CPUExecutionProvider"])
        self.name, side = self.run_.get_inputs()[0].name, self.m["input"]
        grid, step = [], []
        for s in self.m["strides"]:
            n = side // s
            y, x = numpy.mgrid[:n, :n]
            grid.append(numpy.stack([x, y], -1).reshape(-1, 2))
            step.append(numpy.full((n * n, 1), s))
        self.grid, self.step = numpy.concatenate(grid), numpy.concatenate(step)

    def _size(self, im, w, h):
        """A picture in another size, each new point mixed from its four neighbours."""
        np, (H, W) = self.np, im.shape[:2]
        x, y = np.clip((np.arange(w) + .5) * W / w - .5, 0, W - 1), np.clip((np.arange(h) + .5) * H / h - .5, 0, H - 1)
        x0, y0 = x.astype(np.int64), y.astype(np.int64)
        x1, y1, fx, fy = np.minimum(x0 + 1, W - 1), np.minimum(y0 + 1, H - 1), (x - x0)[None, :, None].astype(np.float32), (y - y0)[:, None, None].astype(np.float32)
        a, b = im[y0].astype(np.float32), im[y1].astype(np.float32)
        return (a[:, x0] * (1 - fx) + a[:, x1] * fx) * (1 - fy) + (b[:, x0] * (1 - fx) + b[:, x1] * fx) * fy

    def look(self, picture, part=None):
        """What is in a picture (rows, columns, blue-green-red), or in one part of it: [{box, kind, sure}] in the picture's own pixels."""
        np = self.np
        x0, y0, x1, y1 = part or (0, 0, picture.shape[1], picture.shape[0])
        im, side = picture[y0:y1, x0:x1], self.m["input"]
        r = min(side / im.shape[0], side / im.shape[1])
        w, h = max(1, int(im.shape[1] * r)), max(1, int(im.shape[0] * r))
        field = np.full((side, side, 3), 114, np.float32)
        field[:h, :w] = self._size(im, w, h)
        o = self.run_.run(None, {self.name: field.transpose(2, 0, 1)[None]})[0][0]
        mid, size, sure = (o[:, :2] + self.grid) * self.step, np.exp(o[:, 2:4]) * self.step, o[:, 4:5] * o[:, 5:]
        out = []
        for i in np.nonzero(sure.max(1) * 100 >= E.LOOK["sure"])[0]:
            c = int(sure[i].argmax())
            kind = E.kind_of(self.m["trained_on"], c)
            if kind:
                a, b = (mid[i] - size[i] / 2) / r, (mid[i] + size[i] / 2) / r
                box = (max(x0, x0 + int(a[0])), max(y0, y0 + int(a[1])), min(x1, x0 + int(b[0])), min(y1, y0 + int(b[1])))
                if box[2] > box[0] and box[3] > box[1]:
                    out.append({"box": box, "kind": kind, "sub": E.sub_of(self.m["trained_on"], c), "sure": int(sure[i, c] * 100)})
        return E.one_each(out)

    def light(self, picture):
        """The picture as a few cells of light, to see where something moved without looking at what it is."""
        np, (cw, ch) = self.np, E.LOOK["cells"]
        grey = picture.mean(2)
        ys, xs = np.linspace(0, grey.shape[0], ch + 1).astype(int), np.linspace(0, grey.shape[1], cw + 1).astype(int)
        s = np.add.reduceat(np.add.reduceat(grey, ys[:-1], 0), xs[:-1], 1) / (np.diff(ys)[:, None] * np.diff(xs)[None, :])
        return s.astype(int).tolist()

    def looks(self, picture, found):
        """Each thing with its colours (core/looks.py): its look, and the one colour a person would say. Nothing when the camera sees no colours."""
        h, w = picture.shape[:2]
        rgb = lambda x, y: tuple(int(v) for v in picture[min(h - 1, y), min(w - 1, x)][::-1])
        if not K.has_colour([[rgb(x, y) for x in range(w // 64, w, max(1, w // 32))] for y in range(h // 36, h, max(1, h // 18))]):
            return found
        for f in found:
            f["look"] = K.look([[rgb(x, y) for x, y in row] for row in K.points(f["box"], f["kind"] == "person")])
            f["colour"] = K.name_of(f["look"], f["kind"] == "person")
        return found

    def of_picture(self, picture):
        """Search by a picture somebody has: the biggest thing in it, with its kind and look; None when nothing known is there."""
        got = self.looks(picture, self.look(picture))
        return max(got, key=lambda f: (f["box"][2] - f["box"][0]) * (f["box"][3] - f["box"][1]), default=None)

    def test(self, picture, times=20):
        """How long nine out of ten looks take on this computer, in whole milliseconds rounded up."""
        t = []
        for _ in range(times):
            a = time.perf_counter()
            self.look(picture)
            t.append(time.perf_counter() - a)
        return int(sorted(t)[times * 9 // 10] * 1000) + 1


class Watch:
    """One camera: looks only where something moved, goes on looking while something is there, and at the whole picture now and then."""

    def __init__(self, eyes, camera):
        self.eyes, self.camera, self.tracks, self.lying = eyes, camera, E.Tracks(), E.Lying()
        self.before, self.whole, self.looks, self.frames = None, None, 0, 0

    def frame(self, picture, t):
        self.frames += 1
        h, w = picture.shape[:2]
        now = self.eyes.light(picture)
        part = E.look_at(E.moved(self.before, now), w, h) if self.before else (0, 0, w, h)
        self.before = now
        if self.whole is None or t - self.whole >= E.LOOK["rest_s"] or (part is None and self.tracks.waiting(t)):
            part = (0, 0, w, h)
        if part is None:
            return []
        if part == (0, 0, w, h):
            self.whole = t
        self.looks += 1
        m = self.eyes.m
        return E.sights(self.camera, E.on_trial(self.lying.join(self.tracks.join(self.eyes.looks(picture, self.eyes.look(picture, part)), t), t)), t, w, h, f"{m['id']} {m['version']}")
