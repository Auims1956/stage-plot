"""Detailed top-down line icons for the instruments that are not in the traced set.

Coordinates are inches. A chair is exactly 24 inches wide. Standing shoulders match
the traced players (about 17.3 inches, 0.72 of the chair).
"""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src" / "icons" / "assets"
STROKE = 0.42

def n(v: float) -> str:
    return f"{v:.2f}".rstrip("0").rstrip(".")


class C:
    def __init__(self) -> None:
        self.parts: list[str] = []
        self.minx = 1e9
        self.miny = 1e9
        self.maxx = -1e9
        self.maxy = -1e9

    def mark(self, x: float, y: float) -> None:
        self.minx = min(self.minx, x)
        self.miny = min(self.miny, y)
        self.maxx = max(self.maxx, x)
        self.maxy = max(self.maxy, y)

    def path(self, d: str, pts: list[tuple[float, float]]) -> None:
        for x, y in pts:
            self.mark(x, y)
        self.parts.append(f'<path d="{d}"/>')

    def circle(self, cx: float, cy: float, r: float) -> None:
        self.mark(cx - r, cy - r)
        self.mark(cx + r, cy + r)
        self.parts.append(f'<circle cx="{n(cx)}" cy="{n(cy)}" r="{n(r)}"/>')

    def ellipse(self, cx: float, cy: float, rx: float, ry: float) -> None:
        self.mark(cx - rx, cy - ry)
        self.mark(cx + rx, cy + ry)
        self.parts.append(f'<ellipse cx="{n(cx)}" cy="{n(cy)}" rx="{n(rx)}" ry="{n(ry)}"/>')

    def rect(self, x: float, y: float, w: float, h: float, rx: float = 0) -> None:
        self.mark(x, y)
        self.mark(x + w, y + h)
        self.parts.append(
            f'<rect x="{n(x)}" y="{n(y)}" width="{n(w)}" height="{n(h)}" rx="{n(rx)}"/>'
        )

    def line(self, x1: float, y1: float, x2: float, y2: float) -> None:
        self.mark(x1, y1)
        self.mark(x2, y2)
        self.parts.append(
            f'<line x1="{n(x1)}" y1="{n(y1)}" x2="{n(x2)}" y2="{n(y2)}"/>'
        )

    def svg(self, anchor: tuple[float, float]) -> tuple[str, dict]:
        pad = STROKE + 0.8
        minx = self.minx - pad
        miny = self.miny - pad
        w = self.maxx - self.minx + pad * 2
        h = self.maxy - self.miny + pad * 2
        body = "\n".join(self.parts)
        svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n(w)} {n(h)}" fill="none" stroke="#161616" stroke-width="{STROKE}" stroke-linecap="round" stroke-linejoin="round">
<g transform="translate({n(-minx)} {n(-miny)})">
{body}
</g>
</svg>
'''
        meta = {
            "vbW": round(w, 2),
            "vbH": round(h, 2),
            "anchorX": round(anchor[0] - minx, 2),
            "anchorY": round(anchor[1] - miny, 2),
        }
        return svg, meta


def seated(c: C, cx: float, seat: float, hair: str = "short") -> None:
    left, right = cx - 12, cx + 12
    c.line(left, seat - 2, left, seat - 14)
    c.line(right, seat - 2, right, seat - 14)
    c.path(
        f"M {n(left)} {n(seat-14)} Q {n(cx)} {n(seat-18.2)} {n(right)} {n(seat-14)}",
        [(left, seat - 14), (cx, seat - 18.2), (right, seat - 14)],
    )
    c.path(
        f"M {n(left+1.4)} {n(seat-12.2)} Q {n(cx)} {n(seat-15.4)} {n(right-1.4)} {n(seat-12.2)}",
        [(left + 1.4, seat - 12.2), (right - 1.4, seat - 12.2)],
    )
    c.rect(left + 1.1, seat - 6, 21.8, 16, 1.4)
    c.line(left + 3, seat + 10, left + 2.2, seat + 16)
    c.line(right - 3, seat + 10, right - 2.2, seat + 16)
    # head, ears, face
    c.circle(cx, seat - 9.4, 3.7)
    c.path(
        f"M {n(cx-3.5)} {n(seat-9.2)} q -2.1 1.1 0 2.6",
        [(cx - 5.4, seat - 8), (cx - 3.5, seat - 6.6)],
    )
    c.path(
        f"M {n(cx+3.5)} {n(seat-9.2)} q 2.1 1.1 0 2.6",
        [(cx + 5.4, seat - 8), (cx + 3.5, seat - 6.6)],
    )
    c.circle(cx - 1.15, seat - 9.7, 0.28)
    c.circle(cx + 1.15, seat - 9.7, 0.28)
    c.path(
        f"M {n(cx)} {n(seat-8.7)} q 0.5 0.7 0 1.2",
        [(cx, seat - 8.7), (cx, seat - 7.5)],
    )
    if hair == "pony":
        c.path(
            f"M {n(cx+1.2)} {n(seat-12.2)} q 10 -12 4 1",
            [(cx + 1.2, seat - 12.2), (cx + 11, seat - 18), (cx + 5.2, seat - 11)],
        )
        c.circle(cx + 10.2, seat - 16.6, 1.15)
    else:
        c.path(
            f"M {n(cx-3.4)} {n(seat-12)} Q {n(cx)} {n(seat-14.6)} {n(cx+3.4)} {n(seat-12)}",
            [(cx - 3.4, seat - 12), (cx, seat - 14.6), (cx + 3.4, seat - 12)],
        )
    c.line(cx - 1.1, seat - 5.8, cx - 1.1, seat - 2.6)
    c.line(cx + 1.1, seat - 5.8, cx + 1.1, seat - 2.6)
    # shoulders 17.3 in
    c.path(
        f"M {n(cx-8.65)} {n(seat-1.4)} Q {n(cx)} {n(seat+3.3)} {n(cx+8.65)} {n(seat-1.4)}",
        [(cx - 8.65, seat - 1.4), (cx, seat + 3.3), (cx + 8.65, seat - 1.4)],
    )
    c.path(
        f"M {n(cx-6.6)} {n(seat-0.2)} L {n(cx-5.2)} {n(seat+9.2)} Q {n(cx)} {n(seat+12.4)} {n(cx+5.2)} {n(seat+9.2)} L {n(cx+6.6)} {n(seat-0.2)}",
        [(cx - 6.6, seat - 0.2), (cx - 5.2, seat + 9.2), (cx + 5.2, seat + 9.2), (cx + 6.6, seat - 0.2)],
    )
    c.line(cx, seat + 1, cx, seat + 8)
    # arms
    c.path(
        f"M {n(cx-8.2)} {n(seat+0.6)} Q {n(cx-12.4)} {n(seat+8)} {n(cx-7.2)} {n(seat+13)}",
        [(cx - 8.2, seat + 0.6), (cx - 12.4, seat + 8), (cx - 7.2, seat + 13)],
    )
    c.path(
        f"M {n(cx+8.2)} {n(seat+0.6)} Q {n(cx+12.4)} {n(seat+8)} {n(cx+7.2)} {n(seat+13)}",
        [(cx + 8.2, seat + 0.6), (cx + 12.4, seat + 8), (cx + 7.2, seat + 13)],
    )
    c.circle(cx - 7.2, seat + 13.4, 1.15)
    c.circle(cx + 7.2, seat + 13.4, 1.15)
    # legs and shoes
    c.path(
        f"M {n(cx-4.4)} {n(seat+10)} Q {n(cx-7)} {n(seat+22)} {n(cx-5.2)} {n(seat+29)}",
        [(cx - 4.4, seat + 10), (cx - 7, seat + 22), (cx - 5.2, seat + 29)],
    )
    c.path(
        f"M {n(cx+4.4)} {n(seat+10)} Q {n(cx+7)} {n(seat+22)} {n(cx+5.2)} {n(seat+29)}",
        [(cx + 4.4, seat + 10), (cx + 7, seat + 22), (cx + 5.2, seat + 29)],
    )
    c.ellipse(cx - 6.1, seat + 31.4, 4.3, 2.3)
    c.ellipse(cx + 6.1, seat + 31.4, 4.3, 2.3)
    c.line(cx - 8.2, seat + 31.2, cx - 3.8, seat + 31.6)
    c.line(cx + 3.8, seat + 31.2, cx + 8.4, seat + 31.6)


def standing(c: C, cx: float, shoulder: float) -> None:
    head = shoulder - 8.4
    c.circle(cx, head, 3.7)
    c.path(
        f"M {n(cx-3.4)} {n(head-2.6)} Q {n(cx)} {n(head-5.2)} {n(cx+3.4)} {n(head-2.6)}",
        [(cx - 3.4, head - 2.6), (cx, head - 5.2), (cx + 3.4, head - 2.6)],
    )
    c.circle(cx - 1.15, head - 0.2, 0.28)
    c.circle(cx + 1.15, head - 0.2, 0.28)
    c.path(
        f"M {n(cx-8.65)} {n(shoulder)} Q {n(cx)} {n(shoulder+3.4)} {n(cx+8.65)} {n(shoulder)}",
        [(cx - 8.65, shoulder), (cx, shoulder + 3.4), (cx + 8.65, shoulder)],
    )
    hip = shoulder + 11
    c.path(
        f"M {n(cx-6.4)} {n(shoulder+1)} L {n(cx-4.8)} {n(hip)} Q {n(cx)} {n(hip+2.4)} {n(cx+4.8)} {n(hip)} L {n(cx+6.4)} {n(shoulder+1)}",
        [(cx - 6.4, shoulder + 1), (cx - 4.8, hip), (cx + 4.8, hip), (cx + 6.4, shoulder + 1)],
    )
    c.line(cx, shoulder + 2, cx, hip)
    foot = shoulder + 30
    c.line(cx - 3.2, hip, cx - 3.6, foot - 2)
    c.line(cx + 3.2, hip, cx + 3.6, foot - 2)
    c.ellipse(cx - 4.4, foot, 4.1, 2.2)
    c.ellipse(cx + 4.4, foot, 4.1, 2.2)


def stand(c: C, width: float, depth: float, ox: float = 0, oy: float = 0) -> None:
    """Top-down music stand: desk, ledge, and three legs seen from above."""
    x = ox - width / 2
    c.rect(x, oy, width, depth, 0.5)
    c.line(x + 0.7, oy + 1.15, x + width - 0.7, oy + 1.15)
    c.line(x + 0.9, oy + depth - 0.7, x + width - 0.9, oy + depth - 0.7)
    hub_x, hub_y = ox, oy + depth * 0.55
    c.circle(hub_x, hub_y, 0.85)
    for ang, length in ((-2.4, width * 0.62), (2.4, width * 0.62), (0, depth * 1.15)):
        c.line(hub_x, hub_y, hub_x + ang, hub_y + length)
        c.circle(hub_x + ang, hub_y + length, 0.55)


def save(name: str, svg: str) -> None:
    (OUT / f"{name}.svg").write_text(svg)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    metas = {}

    def emit(name: str, draw, anchor, scale, span_units, span_feet, base=0):
        c = C()
        draw(c)
        svg, box = c.svg(anchor)
        save(name, svg)
        metas[name] = {
            **box,
            "scale": scale,
            "spanUnits": span_units,
            "spanFeet": span_feet,
            "baseRotation": base,
            "chairUnits": 24 if scale == "chair" else 0,
            "shoulderUnits": 17.3,
        }

    def horn(c: C) -> None:
        seated(c, 0, 0)
        c.circle(-1, 7, 6.4)
        c.circle(-1, 7, 3.5)
        c.circle(-1, 7, 1.3)
        c.path("M -5.2 2.4 Q -14 -6 -8.5 -13", [(-5.2, 2.4), (-14, -6), (-8.5, -13)])
        c.ellipse(-7.6, -14.2, 3.6, 2.6)
        c.circle(-6.2, -13.2, 0.7)

    def generic(c: C) -> None:
        seated(c, 0, 0)

    def harp(c: C) -> None:
        seated(c, 6, 0, "pony")
        c.path(
            "M 0 -2 C -16 -8 -30 8 -26 34 C -24 48 -12 54 -2 42",
            [(0, -2), (-30, 8), (-26, 34), (-2, 42)],
        )
        c.path(
            "M -1 2 C -12 10 -14 30 -4 42",
            [(-1, 2), (-14, 20), (-4, 42)],
        )
        for t in (0.15, 0.3, 0.45, 0.6, 0.75, 0.9):
            y = 2 + t * 36
            c.line(-2 - t * 4, y, -22 + t * 8, y + 3)
        for x, y in ((-8, 46), (-14, 48), (-20, 46), (-16, 42)):
            c.circle(x, y, 1.05)

    def piano(c: C) -> None:
        seated(c, 0, 0)
        c.rect(-18, -2, 36, 10, 1)
        c.rect(-29, -18, 58, 7, 0.4)
        for i in range(-24, 25, 3):
            c.line(i, -17.6, i, -12.2)
        c.path(
            "M -29 -18 L -36 -78 Q -16 -128 6 -132 Q 28 -118 29 -62 L 29 -18",
            [(-29, -18), (-36, -78), (-16, -128), (6, -132), (28, -118), (29, -18)],
        )
        c.path("M -22 -22 Q -24 -80 4 -118", [(-22, -22), (-24, -80), (4, -118)])
        c.line(-8, -24, 12, -112)
        c.line(-29, -18, 29, -18)

    def celeste(c: C) -> None:
        seated(c, 0, 0)
        c.rect(-26, 16, 52, 24, 1.2)
        c.rect(-22, 18.5, 44, 6, 0.3)
        for i in range(-18, 19, 3):
            c.line(i, 19, i, 24)
        c.line(-18, 28, 18, 28)
        c.line(-22, 34, 22, 34)

    def timpani(c: C) -> None:
        standing(c, 0, 0)
        c.path("M -7 4 Q -16 10 -9 16", [(-7, 4), (-16, 10), (-9, 16)])
        c.path("M 7 4 Q 16 10 9 16", [(7, 4), (16, 10), (9, 16)])
        for x, y, r in ((-36, 12, 16), (-14, 30, 14.5), (16, 32, 13), (38, 14, 11.5)):
            c.circle(x, y, r)
            c.circle(x, y, r - 1.6)
            c.circle(x, y - r * 0.15, r * 0.28)

    def music(c: C) -> None:
        stand(c, 20, 8)

    def score(c: C) -> None:
        stand(c, 30, 10)

    def podium(c: C) -> None:
        c.rect(-18, -21, 36, 42, 1.2)
        c.rect(-15.2, -18.2, 30.4, 36.4, 0.6)
        c.line(-15.2, -15.5, 15.2, -15.5)
        c.line(-15.2, -15.5, -15.2, 12)
        c.line(15.2, -15.5, 15.2, 12)

    emit("horn", horn, (0, 0), "chair", 24, 2)
    emit("generic", generic, (0, 0), "chair", 24, 2)
    emit("harp", harp, (6, 0), "chair", 24, 2)
    emit("piano", piano, (0, 0), "chair", 24, 2)
    emit("celeste", celeste, (0, 0), "chair", 24, 2)
    emit("timpani", timpani, (0, 2), "shoulder", 17.3, round(616 / 856.17 * 2, 4))
    emit("music-stand", music, (0, 4), "span", 20, 20 / 12)
    emit("conductor-stand", score, (0, 5), "span", 30, 30 / 12)
    emit("podium", podium, (0, 0), "span", 36, 3)
    print("custom icons", len(metas))
    import json
    (ROOT / "scripts" / "custom-metrics.json").write_text(json.dumps(metas, indent=2))


if __name__ == "__main__":
    main()
