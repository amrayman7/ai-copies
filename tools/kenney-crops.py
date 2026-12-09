#!/usr/bin/env python3
"""Index the tiles in a packed Kenney sheet so a sprite can be picked by number.

The packs ship as one packed PNG with no map file, so this finds every island of
opaque pixels, numbers them in reading order and writes a contact sheet to /tmp.
Run it, look at /tmp/comps.png, then use the printed x,y,w,h for drawImage.

    python3 tools/kenney-crops.py public/assets/kenney/roguelike-indoors.png
"""
import sys
from PIL import Image, ImageDraw

src = sys.argv[1] if len(sys.argv) > 1 else 'public/assets/kenney/roguelike-indoors.png'
im = Image.open(src).convert('RGBA')
W, H = im.size
px = im.load()
seen = [[False] * W for _ in range(H)]
comps = []
for y in range(H):
    for x in range(W):
        if px[x, y][3] > 0 and not seen[y][x]:
            stack = [(x, y)]
            seen[y][x] = True
            minx = maxx = x
            miny = maxy = y
            while stack:
                cx, cy = stack.pop()
                minx, maxx = min(minx, cx), max(maxx, cx)
                miny, maxy = min(miny, cy), max(maxy, cy)
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < W and 0 <= ny < H and not seen[ny][nx] and px[nx, ny][3] > 0:
                        seen[ny][nx] = True
                        stack.append((nx, ny))
            comps.append((minx, miny, maxx - minx + 1, maxy - miny + 1))
comps = [c for c in comps if c[2] >= 10 and c[3] >= 10]
comps.sort(key=lambda c: (c[1] // 20, c[0]))
cell, cols = 72, 12
rows = (len(comps) + cols - 1) // cols
sheet = Image.new('RGBA', (cols * cell, rows * cell), (250, 248, 244, 255))
d = ImageDraw.Draw(sheet)
for i, (x, y, w, h) in enumerate(comps):
    k = max(1, min(3, int(56 / max(w, h))))
    sheet.alpha_composite(im.crop((x, y, x + w, y + h)).resize((w * k, h * k), Image.NEAREST),
                          ((i % cols) * cell + 2, (i // cols) * cell + 2))
    d.text(((i % cols) * cell + 3, (i // cols) * cell + cell - 11), str(i), fill=(20, 20, 20, 255))
sheet.save('/tmp/comps.png')
for i, c in enumerate(comps):
    print(i, *c)
