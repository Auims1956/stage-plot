"""Clean the traced player SVGs: drop the caption under the figure and tighten the viewBox.

Captions are a last band of ink about 100px tall. Viola and the conductor have no caption.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = Path("/tmp/user-icons")
OUT = ROOT / "src" / "icons" / "assets"
TOKEN = re.compile(r"[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")

NO_CAPTION = {"viola", "conductor"}


def split_subpaths(d: str) -> list[list[str]]:
    tokens = TOKEN.findall(d)
    subs: list[list[str]] = []
    cur: list[str] = []
    for token in tokens:
        if len(token) == 1 and token.isalpha() and token in "Mm" and cur:
            subs.append(cur)
            cur = [token]
        else:
            cur.append(token)
    if cur:
        subs.append(cur)
    return subs


def bbox_of(tokens: list[str], tx: float, ty: float, sx: float, sy: float):
    i = 0
    cx = cy = 0.0
    sx0 = sy0 = 0.0
    cmd = None
    pts: list[tuple[float, float]] = []

    def add(x: float, y: float) -> None:
        pts.append((tx + sx * x, ty + sy * y))

    while i < len(tokens):
        token = tokens[i]
        if len(token) == 1 and token.isalpha():
            cmd = token
            i += 1
            if cmd in "Zz":
                cx, cy = sx0, sy0
            continue
        if cmd is None:
            i += 1
            continue
        if cmd in "Mm":
            x = float(tokens[i])
            y = float(tokens[i + 1])
            i += 2
            if cmd == "m":
                x += cx
                y += cy
            cx, cy = x, y
            sx0, sy0 = cx, cy
            add(cx, cy)
            while i < len(tokens) and not (len(tokens[i]) == 1 and tokens[i].isalpha()):
                x = float(tokens[i])
                y = float(tokens[i + 1])
                i += 2
                if cmd == "m":
                    x += cx
                    y += cy
                cx, cy = x, y
                add(cx, cy)
        elif cmd in "Ll":
            while i < len(tokens) and not (len(tokens[i]) == 1 and tokens[i].isalpha()):
                x = float(tokens[i])
                y = float(tokens[i + 1])
                i += 2
                if cmd == "l":
                    x += cx
                    y += cy
                cx, cy = x, y
                add(cx, cy)
        elif cmd in "Hh":
            while i < len(tokens) and not (len(tokens[i]) == 1 and tokens[i].isalpha()):
                x = float(tokens[i])
                i += 1
                if cmd == "h":
                    x += cx
                cx = x
                add(cx, cy)
        elif cmd in "Vv":
            while i < len(tokens) and not (len(tokens[i]) == 1 and tokens[i].isalpha()):
                y = float(tokens[i])
                i += 1
                if cmd == "v":
                    y += cy
                cy = y
                add(cx, cy)
        elif cmd in "Cc":
            while i < len(tokens) and not (len(tokens[i]) == 1 and tokens[i].isalpha()):
                nums = [float(tokens[i + k]) for k in range(6)]
                i += 6
                if cmd == "c":
                    nums = [nums[0] + cx, nums[1] + cy, nums[2] + cx, nums[3] + cy, nums[4] + cx, nums[5] + cy]
                for k in range(0, 6, 2):
                    add(nums[k], nums[k + 1])
                cx, cy = nums[4], nums[5]
        elif cmd in "QqSs":
            while i < len(tokens) and not (len(tokens[i]) == 1 and tokens[i].isalpha()):
                nums = [float(tokens[i + k]) for k in range(4)]
                i += 4
                if cmd.islower():
                    nums = [nums[k] + (cx if k % 2 == 0 else cy) for k in range(4)]
                add(nums[2], nums[3])
                cx, cy = nums[2], nums[3]
        elif cmd in "Tt":
            while i < len(tokens) and not (len(tokens[i]) == 1 and tokens[i].isalpha()):
                x = float(tokens[i])
                y = float(tokens[i + 1])
                i += 2
                if cmd == "t":
                    x += cx
                    y += cy
                add(x, y)
                cx, cy = x, y
        elif cmd in "Aa":
            while i < len(tokens) and not (len(tokens[i]) == 1 and tokens[i].isalpha()):
                x = float(tokens[i + 5])
                y = float(tokens[i + 6])
                i += 7
                if cmd == "a":
                    x += cx
                    y += cy
                add(x, y)
                cx, cy = x, y
        else:
            i += 1
    if not pts:
        return None
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def caption_start(boxes, width: float, height: float) -> float | None:
    if Path and False:
        return None
    occ = [0] * (int(height) + 3)
    for b in boxes:
        w = b[2] - b[0]
        h = b[3] - b[1]
        if w > width * 0.92 and h > height * 0.7:
            continue
        y0 = max(0, int(b[1]))
        y1 = min(int(height), int(b[3]))
        for y in range(y0, y1 + 1):
            occ[y] = 1
    y = int(height) - 1
    while y > 0 and not occ[y]:
        y -= 1
    ink_end = y
    while y > 0 and occ[y]:
        y -= 1
    ink_start = y + 1
    block_h = ink_end - ink_start + 1
    while y > 0 and not occ[y]:
        y -= 1
    gap = ink_start - (y + 1)
    if 90 <= block_h <= 150 and gap >= 2:
        return float(ink_start)
    return None


def clean(name: str) -> dict:
    text = (SRC / f"{name}.svg").read_text()
    vb = [float(x) for x in re.search(r'viewBox="([^"]+)"', text).group(1).split()]
    gmatch = re.search(r'<g transform="([^"]+)"', text)
    transform = gmatch.group(1)
    m = re.search(r"translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+) ([-\d.]+)\)", transform)
    tx, ty, sx, sy = map(float, m.groups())
    paths = re.findall(r'<path d="([^"]+)"', text)
    all_boxes = []
    parsed = []
    for d in paths:
        subs = split_keep(d)
        parsed.append(subs)
        for sub in subs:
            b = bbox_of(sub, tx, ty, sx, sy)
            all_boxes.append(b)
    cut = None if name in NO_CAPTION else caption_start([b for b in all_boxes if b], vb[2], vb[3])
    # Keep every subpath. Captions sit below `cut`; clipping the viewBox hides them
    # without breaking the compound fill that draws the line art.
    kept_boxes = [b for b in all_boxes if b and (cut is None or b[1] < cut - 1)]
    if not kept_boxes:
        kept_boxes = [b for b in all_boxes if b]
    minx = vb[0]
    miny = vb[1]
    maxx = vb[0] + vb[2]
    maxy = vb[1] + vb[3]
    if cut is not None:
        maxy = min(maxy, cut - 2)
    width = maxx - minx
    height = maxy - miny
    path_markup = "\n".join(f'<path d="{d}"/>' for d in paths)
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{minx:.1f} {miny:.1f} {width:.1f} {height:.1f}" fill="#111111">
<g transform="{transform}">
{path_markup}
</g>
</svg>
'''
    (OUT / f"{name}.svg").write_text(svg)
    return {
        "id": name,
        "viewBox": [round(minx, 1), round(miny, 1), round(width, 1), round(height, 1)],
        "cut": cut,
    }


def split_keep(d: str) -> list[list[str]]:
    return split_subpaths_tokens(d)


def split_subpaths_tokens(d: str) -> list[list[str]]:
    tokens = TOKEN.findall(d)
    subs: list[list[str]] = []
    cur: list[str] = []
    for token in tokens:
        if len(token) == 1 and token.isalpha() and token in "Mm" and cur:
            subs.append(cur)
            cur = [token]
        else:
            cur.append(token)
    if cur:
        subs.append(cur)
    return subs


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    report = []
    for path in sorted(SRC.glob("*.svg")):
        info = clean(path.stem)
        report.append(info)
        print(f"{info['id']:18} cut={info['cut']} viewBox={info['viewBox']}")
    (ROOT / "scripts" / "user-icon-crops.json").write_text(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
