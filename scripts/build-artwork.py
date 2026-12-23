#!/usr/bin/env python3
"""Altiora: build-artwork.py. Makes the web sizes of the river panorama in /images from the master artwork.

The master (campus.png, 2172 x 724) isn't in this repository, because everything here is published.
Run only when the artwork changes, and give the new files a new name so browsers fetch them:

    python3 scripts/build-artwork.py /path/to/campus.png          (needs Pillow 11.3 or later)

wide    the whole panorama: bridge on the left, dome on the right
narrow  the part a phone or small tablet shows, so it never downloads the rest
panel   the dome and the river, for the right side of the forest panel
"""
import os
import sys
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'images')
CROPS = {'wide': (None, [2172, 1448]), 'narrow': ((527, 0, 1757, 724), [1230, 820]), 'panel': ((656, 0, 1890, 724), [1060])}

master = Image.open(sys.argv[1]).convert('RGB')
assert master.size == (2172, 724), f'expected the 2172 x 724 master, got {master.size}'
os.makedirs(OUT, exist_ok=True)
for name, (box, widths) in CROPS.items():
    art = master.crop(box) if box else master
    for w in widths:
        img = art.resize((w, round(art.height * w / art.width)), Image.LANCZOS)
        base = os.path.join(OUT, f'campus-{name}-{w}')
        img.save(base + '.avif', quality=52, speed=3)
        img.save(base + '.webp', quality=70, method=6)
        img.save(base + '.jpg', quality=74, optimize=True, progressive=True)
        print(f'campus-{name}-{w}', img.size, *(f'{ext} {os.path.getsize(base + ext) // 1024} KB' for ext in ('.avif', '.webp', '.jpg')))
