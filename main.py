#!/usr/bin/env python3
"""Deny Everything: a cat caught on the keyboard, drawn with PIL shapes.

One-frame gag, designed to read at thumbnail size: huge orange tabby
sitting on a keyboard, one paw raised in denial (pads to viewer), the
other paw planted on a glowing red DELETE key, wide sideways-glancing
eyes, gibberish glowing on the monitor behind.
"""
import os

from PIL import Image, ImageDraw, ImageFont

S = 2  # supersample factor; final image is 1024x1024
W = 1024

INK = (43, 26, 18)
WALL = (18, 58, 74)
WALL_D = (13, 44, 58)
DESK = (122, 74, 44)
DESK_D = (96, 56, 32)
SCREEN = (184, 243, 255)
SCREEN_D = (120, 214, 240)
FRAME = (24, 30, 44)
TEAL_TXT = (7, 59, 76)
MAGENTA = (196, 30, 110)
ORANGE = (245, 155, 35)
ORANGE_D = (184, 92, 14)
ORANGE_L = (255, 184, 84)
CREAM = (255, 241, 214)
PINK = (255, 143, 171)
PINK_D = (232, 84, 124)
KEY = (232, 237, 245)
KEY_D = (196, 206, 222)
KB = (29, 36, 51)
RED = (230, 57, 70)
GREEN = (46, 160, 90)
WHITE = (255, 255, 255)
BLACK = (20, 16, 14)
COFFEE = (74, 42, 24)

FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSansMono-Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationMono-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
]


def font(size):
    for path in FONT_CANDIDATES:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size * S)
            except Exception:
                pass
    try:
        return ImageFont.load_default(size=size * S)
    except TypeError:
        return ImageFont.load_default()


img = Image.new("RGB", (W * S, W * S), WALL)
d = ImageDraw.Draw(img)


def b(box):
    return [v * S for v in box]


def ell(box, fill, outline=None, width=0):
    d.ellipse(b(box), fill=fill, outline=outline, width=width * S)


def rrect(box, radius, fill, outline=None, width=0):
    d.rounded_rectangle(b(box), radius=radius * S, fill=fill,
                        outline=outline, width=width * S)


def poly(points, fill, outline=None, width=0):
    pts = [(x * S, y * S) for x, y in points]
    d.polygon(pts, fill=fill)
    if outline and width:
        d.line(pts + [pts[0]], fill=outline, width=width * S, joint="curve")


def line(points, fill, width):
    pts = [(x * S, y * S) for x, y in points]
    d.line(pts, fill=fill, width=width * S, joint="curve")
    for x, y in (pts[0], pts[-1]):  # round caps
        r = width * S / 2
        d.ellipse([x - r, y - r, x + r, y + r], fill=fill)


def arc(box, start, end, fill, width):
    d.arc(b(box), start, end, fill=fill, width=width * S)


def text_center(cx, cy, s, size, fill):
    f = font(size)
    d.text((cx * S, cy * S), s, font=f, fill=fill, anchor="mm")


def text_left(x, cy, s, size, fill):
    f = font(size)
    d.text((x * S, cy * S), s, font=f, fill=fill, anchor="lm")


# ---------------------------------------------------------------- room
for i in range(8):  # soft wall bands
    d.rectangle(b([0, i * 90, W, i * 90 + 90]),
                fill=WALL if i % 2 == 0 else WALL_D)
d.rectangle(b([0, 690, W, W]), fill=DESK)
d.rectangle(b([0, 690, W, 716]), fill=DESK_D)

# ------------------------------------------------------------- monitor
rrect([46, 26, 978, 566], 26, FRAME, INK, 6)
rrect([78, 58, 946, 534], 14, SCREEN)
# screen glow gradient strips
for i in range(6):
    d.rectangle(b([78, 58 + i * 80, 946, 58 + (i + 1) * 80]),
                fill=SCREEN if i % 2 == 0 else (168, 234, 252))
# window dots
for i, c in enumerate([RED, (255, 190, 60), GREEN]):
    ell([104 + i * 40, 76, 130 + i * 40, 102], c, INK, 3)
# gibberish the cat just typed -- huge, above the ears
text_center(540, 128, "asdfghjkl;;;;", 74, TEAL_TXT)
text_center(512, 204, "qwertyuiop[]\\", 58, MAGENTA)
# side fragments peeking past the head
text_left(96, 330, "zxcv", 44, TEAL_TXT)
text_left(96, 400, ";;;;", 44, MAGENTA)
text_left(96, 470, "bnm,", 44, TEAL_TXT)
text_left(820, 400, "jkl;", 44, MAGENTA)
text_left(820, 470, "asdf", 44, TEAL_TXT)
# blinking cursor block
d.rectangle(b([884, 96, 922, 152]), fill=TEAL_TXT)
# monitor neck (mostly hidden behind the cat)
d.rectangle(b([462, 566, 562, 700]), fill=FRAME)

# ------------------------------------------------------------ keyboard
poly([(30, 752), (994, 752), (1024, 1024), (0, 1024)], KB, INK, 6)
rows = [
    (768, 812, 13, "1234567890-="),
    (822, 872, 12, "qwertyuiop[]"),
    (882, 938, 11, "asdfghjkl;'"),
]
for y0, y1, n, letters in rows:
    margin = 46
    kw = (W - 2 * margin) / n
    for i in range(n):
        x0 = margin + i * kw + 4
        x1 = margin + (i + 1) * kw - 4
        rrect([x0, y0, x1, y1], 9, KEY, KEY_D, 3)
        if i < len(letters):
            text_center((x0 + x1) / 2, (y0 + y1) / 2 + 2, letters[i], 30,
                        (70, 80, 100))
# bottom row: spacebar + friends
rrect([46, 948, 190, 1006], 10, KEY, KEY_D, 3)
text_center(118, 978, "ctrl", 28, (70, 80, 100))
rrect([206, 948, 560, 1006], 10, KEY, KEY_D, 3)
rrect([576, 948, 700, 1006], 10, KEY, KEY_D, 3)
text_center(638, 978, "alt", 28, (70, 80, 100))
rrect([716, 948, 978, 1006], 10, KEY, KEY_D, 3)

# the DELETE key, glowing red, front-right under the planted paw
for grow, col in [(16, (255, 120, 120)), (8, (255, 80, 90))]:
    rrect([596 - grow, 838 - grow, 906 + grow, 962 + grow], 16, col)
rrect([596, 838, 906, 962], 14, RED, INK, 6)

# ---------------------------------------------------------------- tail
tail = [(322, 896), (214, 946), (122, 918), (104, 838), (146, 786)]
line(tail, INK, 62)
line(tail, ORANGE, 48)
for x, y in [(196, 934), (122, 884), (112, 820)]:
    line([(x - 18, y - 14), (x + 16, y + 18)], ORANGE_D, 13)
ell([120, 758, 176, 814], CREAM, INK, 5)               # tail tip

# ---------------------------------------------------------------- body
ell([262, 618, 762, 946], ORANGE, INK, 8)              # sitting body
ell([396, 668, 628, 920], CREAM)                       # chest bib
ell([238, 760, 430, 946], ORANGE, INK, 7)              # left haunch
ell([594, 760, 786, 946], ORANGE, INK, 7)              # right haunch
for x in (300, 660):                                   # haunch stripes
    arc([x, 790, x + 90, 880], 300, 60, ORANGE_D, 12)
# hind paws splayed on the keys
for box in ([252, 892, 420, 962], [470, 900, 610, 966]):
    ell(box, CREAM, INK, 7)
    cx = (box[0] + box[2]) / 2
    for dx in (-38, 0, 38):
        line([(cx + dx, box[1] + 16), (cx + dx, box[1] + 44)], INK, 6)

# ------------------------------------------- raised paw: "wasn't me!"
line([(348, 726), (238, 648)], INK, 96)
line([(348, 726), (238, 648)], ORANGE, 80)
ell([104, 500, 286, 692], ORANGE, INK, 8)              # raised paw
ell([138, 548, 252, 664], CREAM)                       # palm
ell([168, 592, 224, 648], PINK, PINK_D, 4)             # main pad
for cx, cy in [(146, 552), (196, 532), (246, 552)]:    # toe beans
    ell([cx - 20, cy - 24, cx + 20, cy + 24], PINK, PINK_D, 4)
# denial shake marks beside the raised paw
for x0, y0, x1, y1 in [(66, 520, 40, 486), (84, 596, 48, 596),
                       (70, 668, 42, 700)]:
    line([(x0, y0), (x1, y1)], WHITE, 11)

# --------------------------------- planted paw on the DELETE key
line([(664, 720), (742, 836)], INK, 104)
line([(664, 720), (742, 836)], ORANGE, 88)
for t in (0.35, 0.6):                                  # arm stripes
    x = 664 + (742 - 664) * t
    y = 720 + (836 - 720) * t
    line([(x - 34, y + 6), (x + 30, y - 14)], ORANGE_D, 13)
ell([648, 806, 856, 922], CREAM, INK, 8)               # planted paw
for dx in (-56, -19, 19, 56):                          # toes pressing
    line([(752 + dx, 896), (752 + dx, 858)], INK, 7)
    ell([752 + dx - 17, 884, 752 + dx + 17, 916], PINK, PINK_D, 3)
text_center(788, 944, "DELETE", 34, WHITE)  # label clear of the paw
# click starburst where paw meets key
for x0, y0, x1, y1 in [(622, 820, 588, 786), (880, 820, 916, 788),
                       (752, 786, 752, 744)]:
    line([(x0, y0), (x1, y1)], (255, 210, 63), 12)

# ---------------------------------------------------------------- head
# ears flattened slightly back, tips out -- caught-cat ears
poly([(322, 372), (196, 216), (452, 262)], ORANGE, INK, 8)
poly([(702, 372), (828, 216), (572, 262)], ORANGE, INK, 8)
poly([(316, 340), (244, 252), (404, 282)], PINK)
poly([(708, 340), (780, 252), (620, 282)], PINK)
# cheek fluff
poly([(268, 520), (196, 600), (282, 640)], ORANGE, INK, 7)
poly([(756, 520), (828, 600), (742, 640)], ORANGE, INK, 7)
ell([238, 238, 786, 738], ORANGE, INK, 9)              # huge head
# forehead tabby stripes
for dx, ln in [(-86, 58), (-30, 76), (30, 76), (86, 58)]:
    line([(512 + dx, 268), (512 + dx, 268 + ln)], ORANGE_D, 16)
for side in (-1, 1):                                   # cheek stripes
    for i in range(2):
        y = 520 + i * 52
        line([(512 + side * 238, y), (512 + side * 178, y + 14)],
             ORANGE_D, 13)
# raised innocent brows
arc([330, 372, 478, 452], 195, 345, INK, 12)
arc([546, 372, 694, 452], 195, 345, INK, 12)
# wide eyes, pupils glancing sideways at the viewer
for cx in (404, 620):
    ell([cx - 72, 428, cx + 72, 578], WHITE, INK, 8)
    ell([cx - 68, 448, cx + 8, 558], GREEN)            # iris, shifted left
    ell([cx - 54, 466, cx - 10, 540], BLACK)           # pupil
    ell([cx - 48, 474, cx - 24, 498], WHITE)           # highlight
    ell([cx - 18, 520, cx - 2, 536], WHITE)
# blush
ell([292, 572, 376, 620], (255, 170, 140))
ell([648, 572, 732, 620], (255, 170, 140))
# muzzle, nose, small "who, me?" mouth
ell([388, 552, 636, 716], CREAM)
poly([(478, 588), (546, 588), (512, 628)], PINK_D, INK, 5)
line([(512, 628), (512, 646)], INK, 7)
ell([488, 648, 536, 692], (120, 40, 50), INK, 6)       # tiny open mouth
ell([500, 668, 524, 688], PINK)                        # tongue tip
arc([452, 620, 512, 672], 20, 160, INK, 7)             # mouth corners
arc([512, 620, 572, 672], 20, 160, INK, 7)
# whiskers
for side in (-1, 1):
    for dy, tilt in [(-26, -34), (0, -4), (26, 28)]:
        x0 = 512 + side * 92
        line([(x0, 622 + dy), (512 + side * 268, 622 + dy + tilt)],
             WHITE, 9)
        line([(x0, 622 + dy), (512 + side * 268, 622 + dy + tilt)],
             INK, 3)

# sweat drop of pure innocence
poly([(864, 248), (902, 314), (826, 314)], SCREEN_D, INK, 5)
ell([828, 288, 900, 344], SCREEN_D, INK, 5)
ell([846, 298, 866, 322], WHITE)

# downscale the supersampled canvas for clean picture-book edges
out = img.resize((W, W), Image.LANCZOS)
out_dir = os.environ.get("MAKEFUN_OUTPUT_DIR", "/output")
os.makedirs(out_dir, exist_ok=True)
out.save(os.path.join(out_dir, "entry.png"), optimize=True)
print("wrote", os.path.join(out_dir, "entry.png"))
