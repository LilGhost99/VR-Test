"""Draws the game's icon (32x32 pixel art: something looking in through the closing elevator doors) into icons/."""
import os
from PIL import Image
R = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'icons'); os.makedirs(R, exist_ok=True)
N = 32
im = Image.new('RGB', (N, N), '#14160f'); p = im.load()
def box(x0, y0, x1, y1, c):
    c = tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1): p[x, y] = c
# frame
box(1, 1, 30, 30, '#3c4136'); box(1, 1, 30, 1, '#5c6354'); box(1, 1, 1, 30, '#50564a')
# floor display
box(12, 2, 19, 5, '#0c0a07'); box(14, 3, 14, 4, '#ff8a1e'); box(16, 3, 17, 4, '#ff8a1e')
# dark gap
box(3, 7, 28, 30, '#050504')
# doors
for x0, x1, inner in ((3, 9, 9), (22, 28, 22)):
    box(x0, 7, x1, 30, '#747b68'); box(x0, 7, x1, 7, '#8f9681'); box(inner, 7, inner, 30, '#a3aa93')
    box(x0 + 2, 11, x1 - 2, 19, '#20231b'); box(x0 + 2, 11, x1 - 2, 11, '#454a3d')
    box(x0 + 1, 24, x1 - 1, 24, '#5f6555'); box(x0 + 1, 27, x1 - 1, 27, '#5f6555')
# the thing: pale face, hollow eyes, too many teeth
box(12, 10, 19, 23, '#b9b197'); box(11, 12, 20, 20, '#b9b197'); box(12, 9, 19, 9, '#2a1d16'); box(11, 10, 12, 11, '#2a1d16'); box(19, 10, 20, 11, '#2a1d16')
box(12, 13, 14, 15, '#120807'); box(17, 13, 19, 15, '#120807'); box(13, 14, 13, 14, '#ff3a22'); box(18, 14, 18, 14, '#ff3a22')
box(12, 18, 19, 21, '#3a0a08')
for x in (12, 14, 16, 18): p[x, 18] = (232, 226, 205); p[x + 1, 21] = (232, 226, 205)
box(12, 24, 19, 30, '#1c1f18')
# fingers round the right door, blood under them
for y in (17, 19, 21, 23): box(20, y, 23, y, '#cfc6a8')
box(23, 24, 23, 28, '#8e1712'); box(24, 22, 24, 25, '#8e1712'); box(22, 24, 22, 26, '#8e1712')
for s in (512, 192, 180, 48, 32):
    big = im.resize((s // N * N or N,) * 2, Image.NEAREST) if s % N else im.resize((s, s), Image.NEAREST)
    if s % N: big = im.resize((N * 8, N * 8), Image.NEAREST).resize((s, s), Image.LANCZOS)
    big.save(os.path.join(R, f'icon-{s}.png'))
im.resize((256, 256), Image.NEAREST).save(os.path.join(os.path.dirname(R), 'favicon.ico'), sizes=[(16, 16), (32, 32), (48, 48)])
