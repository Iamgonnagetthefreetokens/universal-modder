#!/usr/bin/env python3
"""Generate all art for the BattleCatsBox WorldBox mod (NML).

Battle Cats-style pixel art, drawn procedurally with Pillow: side-view walk/swim
frames for the cat actors, building frames, power/trait icons, the cat-food drop
and the mod menu icon. Re-run after tweaking colours or geometry; output is
written straight into BattleCatsBox/GameResources and icon.png.

Usage:  python3 tools/make_sprites.py
Requires: Pillow
"""
import os

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, "BattleCatsBox", "GameResources")

# ---------------------------------------------------------------- palettes
ORANGE = (240, 168, 60, 255)
ORANGE_D = (199, 127, 34, 255)
BELLY = (251, 217, 168, 255)
NOSE = (235, 130, 140, 255)
WHITE = (248, 246, 240, 255)
INK = (58, 44, 36, 255)

GRAY = (154, 163, 171, 255)
GRAY_D = (110, 119, 128, 255)
GRAY_B = (215, 220, 224, 255)

BLACK = (92, 96, 104, 255)
BLACK_D = (64, 68, 74, 255)

CALICO_A = (240, 168, 60, 255)
CALICO_B = (92, 96, 104, 255)

GREEN = (122, 190, 110, 255)
RED = (214, 92, 84, 255)
GOLD = (242, 205, 90, 255)
WOOD = (150, 108, 66, 255)
WOOD_D = (112, 80, 48, 255)
STONE = (148, 146, 150, 255)
STONE_D = (112, 110, 114, 255)


def new_img(w, h):
    return Image.new("RGBA", (w, h), (0, 0, 0, 0))


def rect(d, x0, y0, x1, y1, color):
    d.rectangle([x0, y0, x1, y1], fill=color)


def px(d, x, y, color):
    d.rectangle([x, y, x, y], fill=color)


def pline(d, pts, color, width=1):
    """Bresenham-ish pixel line from list of (x, y)."""
    (x0, y0), (x1, y1) = pts[0], pts[-1]
    dx, dy = abs(x1 - x0), abs(y1 - y0)
    sx = 1 if x0 < x1 else -1
    sy = 1 if y0 < y1 else -1
    err = dx - dy
    while True:
        for w in range(width):
            for h in range(width):
                d.rectangle([x0 + w, y0 + h, x0 + w, y0 + h], fill=color)
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 > -dy:
            err -= dy
            x0 += sx
        if e2 < dx:
            err += dx
            y0 += sy


def save(img, *parts):
    path = os.path.join(RES, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path)
    print("wrote", os.path.relpath(path, ROOT))


# ---------------------------------------------------------------- cat body
def draw_cat(size=32, pal=None, phase=0, swim=False, outline=True):
    """Side-view cat, facing right, standing on the bottom row."""
    p = pal or {
        "body": ORANGE, "dark": ORANGE_D, "belly": BELLY,
        "nose": NOSE, "eye": INK, "inner": (252, 196, 128, 255),
    }
    img = new_img(size, size)
    d = ImageDraw.Draw(img)
    s = size / 32.0

    def R(x0, y0, x1, y1, c):
        rect(d, int(x0 * s), int(y0 * s), int(x1 * s), int(y1 * s), c)

    def P(x, y, c):
        px(d, int(x * s), int(y * s), c)

    def L(pts, c, w=1):
        pline(d, [(int(x * s), int(y * s)) for x, y in pts], c, w)

    out = INK if outline else None

    def edge(x0, y0, x1, y1, c=None):
        c = c or out
        if c:
            R(x0 - 1, y0, x1 + 1, y1, c)
            R(x0, y0 - 1, x1, y1 + 1, c)
            R(x0 - 1, y0 - 1, x1 + 1, y1 + 1, c)
            R(x0, y0, x1, y1, p["body"])  # repaint body

    if swim:
        # floating: legs trail, tail paddles, body slightly higher
        leg_off = 2
        tail_pts = [(9, 17), (7, 16), (5, 16), (3, 15)]
        if phase % 2:
            tail_pts = [(9, 18), (7, 18), (5, 17), (3, 17)]
        L(tail_pts, p["body"], 2)
        R(11, 15, 24, 23, p["body"])
        R(13, 19, 22, 23, p["belly"])
        # head up a touch, ears back
        R(22, 10, 29, 20, p["body"])
        L([(23, 11), (25, 6), (27, 11)], p["body"])
        L([(27, 10), (29, 5), (31, 10)], p["body"])
        L([(23, 11), (25, 8), (26, 11)], p["inner"])
        L([(27, 10), (29, 7), (30, 10)], p["inner"])
        R(25, 13, 27, 16, WHITE)
        R(25, 14, 26, 16, p["eye"])
        P(28, 17, p["nose"])
        L([(12, 23), (12, 26)], p["body"], 2)
        L([(18, 23), (18, 26)], p["body"], 2)
        for (x, y) in [(12, 16), (15, 15), (18, 16)]:
            P(x, y, p["dark"])
            P(x, y + 1, p["dark"])
    else:
        # tail, wagging with phase
        tail = [(9, 18), (7, 17), (5, 16), (3, 14)]
        if phase == 1:
            tail = [(9, 18), (7, 18), (5, 17), (3, 16)]
        elif phase == 3:
            tail = [(9, 18), (7, 16), (5, 14), (3, 12)]
        L(tail, p["body"], 2)
        # legs with walk phase
        def leg(x, lift):
            L([(x, 23), (x, 28 - lift)], p["body"], 2)
            if out:
                L([(x - 1, 23), (x - 1, 28 - lift)], out, 1)
        leg(12, 0 if phase in (0, 2) else 2)
        leg(18, 2 if phase in (0, 2) else 0)
        # body + belly
        R(10, 15, 24, 23, p["body"])
        R(12, 19, 22, 23, p["belly"])
        # stripes
        for x in (12, 15, 18):
            P(x, 16, p["dark"])
            P(x, 17, p["dark"])
        # head
        R(22, 11, 29, 21, p["body"])
        L([(22, 12), (24, 7), (26, 12)], p["body"])
        L([(26, 11), (28, 6), (30, 11)], p["body"])
        L([(22, 12), (24, 9), (25, 12)], p["inner"])
        L([(26, 11), (28, 8), (29, 11)], p["inner"])
        # eye + nose + whiskers
        R(25, 14, 27, 17, WHITE)
        R(25, 15, 26, 17, p["eye"])
        P(28, 18, p["nose"])
        P(29, 17, INK)
        L([(29, 19), (31, 18)], INK)
        L([(29, 20), (31, 21)], INK)
    return img


def draw_cat_face(size=32, pal=None, crown=False, heart=False, leaf=False,
                  bomb=False, variants=None):
    """Front-facing cat face for icons."""
    p = pal or {"body": ORANGE, "dark": ORANGE_D, "nose": NOSE,
                "inner": (252, 196, 128, 255), "eye": INK}
    img = new_img(size, size)
    d = ImageDraw.Draw(img)
    s = size / 32.0

    def R(x0, y0, x1, y1, c):
        rect(d, int(x0 * s), int(y0 * s), int(x1 * s), int(y1 * s), c)

    def P(x, y, c):
        px(d, int(x * s), int(y * s), c)

    def L(pts, c, w=1):
        pline(d, [(int(x * s), int(y * s)) for x, y in pts], c, w)

    # ears
    L([(9, 12), (11, 3), (15, 11)], p["body"], 2)
    L([(17, 11), (21, 3), (23, 12)], p["body"], 2)
    L([(10, 11), (11, 6), (13, 11)], p["inner"])
    L([(18, 11), (20, 6), (22, 11)], p["inner"])
    # head
    R(7, 11, 25, 25, p["body"])
    R(11, 19, 21, 24, p.get("belly", BELLY))
    # eyes
    R(10, 14, 14, 18, WHITE)
    R(18, 14, 22, 18, WHITE)
    R(11, 15, 13, 18, p["eye"])
    R(19, 15, 21, 18, p["eye"])
    # nose + mouth
    R(15, 19, 17, 20, p["nose"])
    L([(16, 21), (16, 22)], INK)
    L([(16, 22), (14, 23)], INK)
    L([(16, 22), (18, 23)], INK)
    # whiskers
    L([(6, 19), (3, 18)], INK)
    L([(6, 21), (3, 22)], INK)
    L([(26, 19), (29, 18)], INK)
    L([(26, 21), (29, 22)], INK)
    # stripes on forehead
    P(12, 9, p["dark"])
    P(16, 9, p["dark"])
    P(20, 9, p["dark"])
    if crown:
        L([(9, 4), (11, 1), (13, 4)], GOLD, 2)
        L([(13, 4), (16, 0), (19, 4)], GOLD, 2)
        L([(19, 4), (21, 1), (23, 4)], GOLD, 2)
        P(16, 0, RED)
    if heart:
        R(3, 24, 5, 26, RED)
        R(27, 24, 29, 26, RED)
        R(4, 25, 28, 27, RED)
        R(6, 26, 26, 28, RED)
        R(8, 27, 24, 29, RED)
        R(10, 28, 22, 30, RED)
    if leaf:
        L([(27, 6), (30, 9), (27, 12)], GREEN, 2)
        L([(28, 7), (29, 11)], (90, 150, 80, 255))
    if bomb:
        # tiny bomb with fuse to the lower-left
        R(2, 22, 6, 27, (40, 40, 44, 255))
        R(3, 23, 5, 26, (70, 70, 76, 255))
        L([(4, 22), (3, 19), (5, 18)], (200, 160, 60, 255))
        P(5, 17, (255, 220, 90, 255))
        P(4, 18, (255, 140, 60, 255))
    return img


# ---------------------------------------------------------------- dog body
def draw_dog(size=32, pal=None, phase=0, swim=False, outline=True):
    """Side-view dog, facing right, standing on the bottom row."""
    p = pal or {
        "body": (192, 138, 78, 255), "dark": (150, 104, 58, 255),
        "belly": (226, 196, 158, 255), "nose": (70, 60, 52, 255),
        "inner": (210, 168, 118, 255), "eye": INK,
    }
    img = new_img(size, size)
    d = ImageDraw.Draw(img)
    s = size / 32.0

    def R(x0, y0, x1, y1, c):
        rect(d, int(x0 * s), int(y0 * s), int(x1 * s), int(y1 * s), c)

    def P(x, y, c):
        px(d, int(x * s), int(y * s), c)

    def L(pts, c, w=1):
        pline(d, [(int(x * s), int(y * s)) for x, y in pts], c, w)

    if swim:
        tail = [(9, 17), (6, 17), (3, 16)]
        L(tail, p["body"], 2)
        R(11, 15, 24, 23, p["body"])
        R(13, 19, 22, 23, p["belly"])
        R(22, 10, 29, 20, p["body"])
        L([(22, 11), (24, 7), (26, 11)], p["body"])     # pricked ears
        L([(26, 11), (28, 7), (30, 11)], p["body"])
        L([(22, 11), (24, 9), (25, 11)], p["inner"])
        L([(26, 11), (28, 9), (29, 11)], p["inner"])
        R(25, 13, 27, 16, WHITE)
        R(25, 14, 26, 16, p["eye"])
        # long snout
        R(28, 16, 31, 20, p["body"])
        P(31, 18, p["nose"])
        L([(12, 23), (12, 26)], p["body"], 2)
        L([(18, 23), (18, 26)], p["body"], 2)
    else:
        tail = [(9, 18), (6, 18), (3, 17)]
        if phase == 2:
            tail = [(9, 18), (6, 16), (3, 15)]
        L(tail, p["body"], 2)

        def leg(x, lift):
            L([(x, 23), (x, 28 - lift)], p["body"], 2)

        leg(12, 0 if phase in (0, 2) else 2)
        leg(18, 2 if phase in (0, 2) else 0)
        R(10, 15, 24, 23, p["body"])
        R(12, 19, 22, 23, p["belly"])
        # head with long snout + pricked ears
        R(22, 11, 29, 21, p["body"])
        R(27, 15, 31, 21, p["body"])          # snout
        P(31, 18, p["nose"])
        L([(22, 12), (24, 7), (26, 12)], p["body"])
        L([(26, 11), (28, 7), (30, 11)], p["body"])
        L([(22, 12), (24, 9), (25, 12)], p["inner"])
        L([(26, 11), (28, 9), (29, 11)], p["inner"])
        R(25, 14, 27, 17, WHITE)
        R(25, 15, 26, 17, p["eye"])
        L([(29, 19), (31, 20)], INK)
    return img


def draw_dog_face(size=32, pal=None, crown=False):
    """Front-facing dog face for icons."""
    p = pal or {"body": (192, 138, 78, 255), "dark": (150, 104, 58, 255),
                "nose": (70, 60, 52, 255), "inner": (210, 168, 118, 255),
                "eye": INK}
    img = new_img(size, size)
    d = ImageDraw.Draw(img)
    s = size / 32.0

    def R(x0, y0, x1, y1, c):
        rect(d, int(x0 * s), int(y0 * s), int(x1 * s), int(y1 * s), c)

    def P(x, y, c):
        px(d, int(x * s), int(y * s), c)

    def L(pts, c, w=1):
        pline(d, [(int(x * s), int(y * s)) for x, y in pts], c, w)

    # floppy ears
    L([(8, 12), (6, 4), (12, 12)], p["dark"], 2)
    L([(24, 12), (26, 4), (20, 12)], p["dark"], 2)
    # head
    R(8, 11, 24, 25, p["body"])
    # muzzle
    R(12, 19, 20, 24, p["belly"] if "belly" in p else (226, 196, 158, 255))
    # eyes
    R(10, 14, 13, 17, WHITE)
    R(19, 14, 22, 17, WHITE)
    R(11, 15, 12, 17, p["eye"])
    R(20, 15, 21, 17, p["eye"])
    # nose
    R(15, 19, 17, 21, p["nose"])
    L([(16, 22), (16, 23)], INK)
    # tongue
    R(15, 23, 17, 25, (230, 140, 140, 255))
    if crown:
        L([(9, 4), (11, 1), (13, 4)], GOLD, 2)
        L([(13, 4), (16, 0), (19, 4)], GOLD, 2)
        L([(19, 4), (21, 1), (23, 4)], GOLD, 2)
        P(16, 0, RED)
    return img


# ---------------------------------------------------------------- actors
CAT_PALETTES = {
    "cat": {"body": ORANGE, "dark": ORANGE_D, "belly": BELLY, "nose": NOSE,
            "inner": (252, 196, 128, 255), "eye": INK},
    "tankcat": {"body": GRAY, "dark": GRAY_D, "belly": GRAY_B, "nose": NOSE,
                "inner": (200, 208, 214, 255), "eye": INK},
    "fastcat": {"body": WHITE, "dark": ORANGE, "belly": (255, 255, 255, 255),
                "nose": NOSE, "inner": (252, 200, 130, 255), "eye": RED},
    "snipercat": {"body": BLACK, "dark": BLACK_D, "belly": (140, 144, 150, 255),
                  "nose": NOSE, "inner": (110, 114, 122, 255), "eye": GREEN},
    "bombercat": {"body": CALICO_A, "dark": ORANGE_D, "belly": WHITE,
                  "nose": NOSE, "inner": (252, 196, 128, 255), "eye": INK},
    "megacat": {"body": (222, 150, 50, 255), "dark": (168, 106, 30, 255),
                "belly": (252, 220, 160, 255), "nose": NOSE,
                "inner": (252, 196, 128, 255), "eye": RED},
    "ninjacat": {"body": BLACK, "dark": BLACK_D, "belly": (120, 124, 130, 255),
                 "nose": NOSE, "inner": (96, 100, 108, 255), "eye": GREEN},
}

ACTOR_IDS = ["cat", "tankcat", "fastcat", "snipercat", "bombercat",
             "megacat", "ninjacat"]

DOG_PALETTES = {
    "hound": {"body": (192, 138, 78, 255), "dark": (150, 104, 58, 255),
              "belly": (226, 196, 158, 255), "nose": (70, 60, 52, 255),
              "inner": (210, 168, 118, 255), "eye": INK},
    "bulldog": {"body": (160, 160, 150, 255), "dark": (118, 118, 108, 255),
                "belly": (210, 210, 200, 255), "nose": (70, 60, 52, 255),
                "inner": (180, 180, 170, 255), "eye": INK},
    "greyhound": {"body": (222, 196, 150, 255), "dark": (180, 150, 104, 255),
                  "belly": (244, 226, 200, 255), "nose": (70, 60, 52, 255),
                  "inner": (220, 192, 148, 255), "eye": INK},
}

DOG_IDS = ["hound", "bulldog", "greyhound"]


def gen_actors():
    for cid in ACTOR_IDS:
        pal = CAT_PALETTES[cid]
        base = os.path.join("actors", "species", "other", "battlecats_" + cid)
        for folder in ("main", "child"):
            for i in range(4):
                img = draw_cat(pal=pal, phase=i)
                if folder == "child":
                    small = img.resize((20, 20), Image.NEAREST)
                    canvas = new_img(32, 32)
                    canvas.paste(small, (6, 12), small)
                    img = canvas
                save(img, base, folder, "walk_%d.png" % i)
            for i in range(4):
                img = draw_cat(pal=pal, phase=i, swim=True)
                if folder == "child":
                    small = img.resize((20, 20), Image.NEAREST)
                    canvas = new_img(32, 32)
                    canvas.paste(small, (6, 12), small)
                    img = canvas
                save(img, base, folder, "swim_%d.png" % i)
        # per-cat icon (front face)
        save(draw_cat_face(pal=pal), "ui", "Icons", "iconBattleCats%s.png"
             % cid.capitalize())

    # the dog enemy roster
    for did in DOG_IDS:
        pal = DOG_PALETTES[did]
        base = os.path.join("actors", "species", "other", "battlecats_dog_" + did)
        for folder in ("main", "child"):
            for i in range(4):
                img = draw_dog(pal=pal, phase=i)
                if folder == "child":
                    small = img.resize((20, 20), Image.NEAREST)
                    canvas = new_img(32, 32)
                    canvas.paste(small, (6, 12), small)
                    img = canvas
                save(img, base, folder, "walk_%d.png" % i)
            for i in range(4):
                img = draw_dog(pal=pal, phase=i, swim=True)
                if folder == "child":
                    small = img.resize((20, 20), Image.NEAREST)
                    canvas = new_img(32, 32)
                    canvas.paste(small, (6, 12), small)
                    img = canvas
                save(img, base, folder, "swim_%d.png" % i)
        save(draw_dog_face(pal=pal), "ui", "Icons", "iconBattleCatsDog%s.png"
             % did.capitalize())


# ---------------------------------------------------------------- buildings
def gen_catbase():
    # 4 tiles wide x 3 deep -> 64x48 art, bottom-centre pivot
    main = new_img(64, 48)
    d = ImageDraw.Draw(main)
    # walls
    rect(d, 8, 20, 55, 44, (233, 205, 170, 255))
    rect(d, 8, 20, 55, 24, (244, 224, 196, 255))
    # roof
    d.polygon([(4, 21), (32, 4), (60, 21)], fill=RED)
    d.polygon([(4, 21), (32, 4), (32, 21)], fill=(196, 76, 68, 255))
    # door with cat flap
    rect(d, 26, 32, 38, 44, WOOD)
    d.ellipse([29, 36, 35, 42], fill=(60, 44, 36, 255))
    # window
    rect(d, 42, 28, 50, 36, (150, 190, 220, 255))
    rect(d, 45, 28, 47, 36, WHITE)
    rect(d, 42, 32, 50, 34, WHITE)
    # cat face on the wall
    face = draw_cat_face(32, {"body": ORANGE, "dark": ORANGE_D, "nose": NOSE,
                              "inner": (252, 196, 128, 255), "eye": INK})
    main.paste(face, (12, 22), face)
    # flag
    pline(d, [(32, 4), (32, 0)], WOOD_D, 1)
    rect(d, 33, 0, 40, 6, GOLD)
    save(main, "buildings", "battlecats_catbase", "main_0.png")

    constr = new_img(64, 48)
    d = ImageDraw.Draw(constr)
    rect(d, 8, 20, 55, 44, (214, 208, 196, 255))
    d.polygon([(4, 21), (32, 4), (60, 21)], fill=(180, 174, 162, 255))
    pline(d, [(8, 20), (55, 20), (55, 44), (8, 44), (8, 20)], WOOD_D, 2)
    pline(d, [(4, 21), (32, 4), (60, 21)], WOOD_D, 2)
    pline(d, [(26, 20), (26, 44)], WOOD_D, 1)
    pline(d, [(42, 20), (42, 44)], WOOD_D, 1)
    save(constr, "buildings", "battlecats_catbase", "construction_0.png")

    ruin = new_img(64, 48)
    d = ImageDraw.Draw(ruin)
    rect(d, 4, 34, 22, 44, STONE_D)
    rect(d, 26, 36, 44, 44, STONE)
    rect(d, 48, 32, 58, 44, STONE_D)
    rect(d, 10, 40, 18, 44, (90, 88, 92, 255))
    save(ruin, "buildings", "battlecats_catbase", "ruin_0.png")

    mini = new_img(4, 3)
    for y in range(3):
        for x in range(4):
            px(ImageDraw.Draw(mini), x, y, RED)
    save(mini, "buildings", "battlecats_catbase", "mini_0.png")


def gen_cannon():
    # 2x2 tiles -> 32x32 art
    main = new_img(32, 32)
    d = ImageDraw.Draw(main)
    # wheels
    d.ellipse([4, 26, 10, 32], fill=(70, 60, 52, 255))
    d.ellipse([22, 26, 28, 32], fill=(70, 60, 52, 255))
    # base
    rect(d, 6, 18, 26, 27, WOOD)
    rect(d, 6, 18, 26, 21, WOOD_D)
    # barrel
    rect(d, 14, 6, 26, 18, (120, 124, 130, 255))
    rect(d, 14, 6, 18, 18, (150, 154, 160, 255))
    rect(d, 23, 4, 27, 8, (150, 154, 160, 255))
    # cat ears on the barrel
    d.polygon([(16, 6), (18, 1), (20, 6)], fill=ORANGE)
    d.polygon([(22, 6), (24, 1), (26, 6)], fill=ORANGE)
    # eye on the barrel
    px(d, 20, 12, INK)
    px(d, 21, 12, INK)
    px(d, 20, 13, INK)
    px(d, 21, 13, INK)
    save(main, "buildings", "battlecats_cannon", "main_0.png")

    constr = new_img(32, 32)
    d = ImageDraw.Draw(constr)
    d.ellipse([4, 26, 10, 32], outline=WOOD_D, width=1)
    d.ellipse([22, 26, 28, 32], outline=WOOD_D, width=1)
    rect(d, 6, 18, 26, 27, (200, 190, 170, 255))
    rect(d, 14, 6, 26, 18, (180, 184, 190, 255))
    pline(d, [(6, 18), (26, 18), (26, 27), (6, 27), (6, 18)], WOOD_D, 1)
    pline(d, [(14, 6), (26, 6), (26, 18), (14, 18), (14, 6)], WOOD_D, 1)
    save(constr, "buildings", "battlecats_cannon", "construction_0.png")

    ruin = new_img(32, 32)
    d = ImageDraw.Draw(ruin)
    rect(d, 4, 28, 12, 31, STONE_D)
    rect(d, 18, 26, 28, 31, STONE)
    rect(d, 14, 20, 22, 26, STONE_D)
    save(ruin, "buildings", "battlecats_cannon", "ruin_0.png")

    mini = new_img(2, 2)
    for y in range(2):
        for x in range(2):
            px(ImageDraw.Draw(mini), x, y, (120, 124, 130, 255))
    save(mini, "buildings", "battlecats_cannon", "mini_0.png")


# ---------------------------------------------------------------- icons
def gen_icons():
    # power + tab + kingdom icons
    save(draw_cat_face(pal=CAT_PALETTES["cat"]), "ui", "Icons",
         "iconBattleCatsSpawn.png")
    save(draw_cat_face(pal=CAT_PALETTES["cat"], crown=True), "ui", "Icons",
         "iconBattleCatsTab.png")
    save(draw_cat_face(pal=CAT_PALETTES["cat"], crown=True), "ui", "Icons",
         "iconBattleCatsKingdom.png")

    # cat food rain: fish bowl with drops
    img = new_img(32, 32)
    d = ImageDraw.Draw(img)
    d.ellipse([6, 12, 26, 24], fill=ORANGE)
    d.ellipse([8, 14, 24, 22], fill=(252, 226, 160, 255))
    d.ellipse([12, 16, 20, 20], fill=(240, 140, 60, 255))
    px(d, 15, 18, (255, 240, 200, 255))
    px(d, 17, 17, (255, 240, 200, 255))
    for (x, y) in [(4, 4), (12, 2), (20, 5), (26, 2), (8, 8), (24, 8)]:
        d.ellipse([x, y, x + 3, y + 4], fill=GOLD)
    save(img, "ui", "Icons", "iconBattleCatsFood.png")

    # cannon blast: cannon + explosion
    img = new_img(32, 32)
    c = draw_cannon_icon()
    img.paste(c, (0, 0), c)
    d = ImageDraw.Draw(img)
    for (x, y, r) in [(26, 8, 4), (29, 12, 3), (24, 13, 2)]:
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 190, 70, 255))
        d.ellipse([x - r + 1, y - r + 1, x + r - 1, y + r - 1],
                  fill=(255, 230, 140, 255))
    save(img, "ui", "Icons", "iconBattleCatsBlast.png")

    # cat swarm: three little cats running
    img = new_img(32, 32)
    for i, x in enumerate((3, 13, 23)):
        cat = draw_cat(pal=CAT_PALETTES["cat"], phase=i % 4)
        cat = cat.resize((16, 16), Image.NEAREST)
        img.paste(cat, (x, 14 + (i % 2) * 2), cat)
    save(img, "ui", "Icons", "iconBattleCatsSwarm.png")

    # traits
    save(draw_cat_face(pal=CAT_PALETTES["cat"], leaf=True), "ui", "Icons",
         "iconBattleCatsCatnip.png")
    save(draw_cat_face(pal=CAT_PALETTES["bombercat"], bomb=True), "ui", "Icons",
         "iconBattleCatsBomb.png")
    save(draw_cat_face(pal=CAT_PALETTES["cat"], heart=True), "ui", "Icons",
         "iconBattleCatsPurr.png")

    # new powers: mega cat summon + cannon barrage, and the dog kingdom icon
    save(draw_cat_face(pal=CAT_PALETTES["megacat"], crown=True), "ui", "Icons",
         "iconBattleCatsMega.png")
    img = new_img(32, 32)
    c = draw_cannon_icon()
    img.paste(c, (0, 0), c)
    d = ImageDraw.Draw(img)
    for (x, y, r) in [(6, 4, 3), (24, 2, 3), (14, 26, 3), (27, 24, 2)]:
        d.ellipse([x - r, y - r, x + r, y + r], fill=(255, 190, 70, 255))
        d.ellipse([x - r + 1, y - r + 1, x + r - 1, y + r - 1],
                  fill=(255, 230, 140, 255))
    save(img, "ui", "Icons", "iconBattleCatsBarrage.png")
    save(draw_dog_face(pal=DOG_PALETTES["hound"], crown=True), "ui", "Icons",
         "iconBattleCatsDogKingdom.png")


def draw_cannon_icon():
    img = new_img(32, 32)
    d = ImageDraw.Draw(img)
    rect(d, 8, 20, 24, 27, WOOD)
    rect(d, 12, 8, 24, 20, (120, 124, 130, 255))
    d.polygon([(15, 8), (17, 3), (19, 8)], fill=ORANGE)
    d.polygon([(21, 8), (23, 3), (25, 8)], fill=ORANGE)
    return img


def gen_drop():
    for i in range(2):
        img = new_img(16, 16)
        d = ImageDraw.Draw(img)
        d.ellipse([3, 6, 13, 14], fill=ORANGE)
        d.ellipse([4, 7, 12, 13], fill=(252, 226, 160, 255))
        d.ellipse([6, 9, 10, 12], fill=(240, 140, 60, 255))
        if i == 1:
            d.ellipse([11, 2, 14, 5], fill=(255, 230, 140, 255))
            px(d, 12, 3, (255, 255, 220, 255))
        save(img, "drops", "battlecats_catfood", "catfood_%d.png" % i)


def gen_mod_icon():
    face = draw_cat_face(pal=CAT_PALETTES["cat"], crown=True)
    big = face.resize((256, 256), Image.NEAREST)
    canvas = Image.new("RGBA", (256, 256), (36, 30, 44, 255))
    bg = Image.new("RGBA", (256, 256), (0, 0, 0, 0))
    bd = ImageDraw.Draw(bg)
    bd.ellipse([16, 16, 240, 240], fill=(58, 48, 66, 255))
    canvas = Image.alpha_composite(canvas, bg)
    canvas.paste(big, (0, 0), big)
    canvas.save(os.path.join(ROOT, "BattleCatsBox", "icon.png"))
    print("wrote BattleCatsBox/icon.png")


# ---------------------------------------------------------------- sprites.json
SPRITES_JSON = {
    "Default": {"PixelsPerUnit": 1, "PivotX": 0.5, "PivotY": 0.5},
}
ACTOR_SPRITES_JSON = {
    "Default": {"PixelsPerUnit": 1, "PivotX": 0.5, "PivotY": 0.0},
}
BUILDING_SPRITES_JSON = {
    "Default": {"PixelsPerUnit": 1, "PivotX": 0.5, "PivotY": 0.0},
}


def gen_sprites_json():
    import json

    def write(obj, *parts):
        path = os.path.join(RES, *parts)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            json.dump(obj, f, indent=2)
        print("wrote", os.path.relpath(path, ROOT))

    write(SPRITES_JSON, "ui", "Icons", "sprites.json")
    for cid in ACTOR_IDS + ["dog_" + d for d in DOG_IDS]:
        write(ACTOR_SPRITES_JSON, "actors", "species", "other",
              "battlecats_" + cid, "sprites.json")
        # sprites.json applies per folder; the frames sit in main/ and child/,
        # so each subfolder needs its own bottom-centre pivot.
        for sub in ("main", "child"):
            write(ACTOR_SPRITES_JSON, "actors", "species", "other",
                  "battlecats_" + cid, sub, "sprites.json")
    write(BUILDING_SPRITES_JSON, "buildings", "battlecats_catbase",
          "sprites.json")
    write(BUILDING_SPRITES_JSON, "buildings", "battlecats_cannon",
          "sprites.json")


def gen_preview():
    """A contact sheet so a human can look at the art without installing."""
    rows = []
    label = []
    for cid in ACTOR_IDS:
        row = []
        for i in range(4):
            img = Image.open(os.path.join(
                RES, "actors", "species", "other", "battlecats_" + cid,
                "main", "walk_%d.png" % i)).convert("RGBA")
            row.append(img)
        rows.append(row)
        label.append("battlecats_" + cid + " walk")

    # dog roster row
    for did in DOG_IDS:
        row = []
        for i in range(4):
            img = Image.open(os.path.join(
                RES, "actors", "species", "other", "battlecats_dog_" + did,
                "main", "walk_%d.png" % i)).convert("RGBA")
            row.append(img)
        rows.append(row)
        label.append("battlecats_dog_" + did + " walk")

    icons = []
    for name in ["iconBattleCatsSpawn", "iconBattleCatsFood",
                 "iconBattleCatsBlast", "iconBattleCatsSwarm",
                 "iconBattleCatsMega", "iconBattleCatsBarrage",
                 "iconBattleCatsCatnip", "iconBattleCatsBomb",
                 "iconBattleCatsPurr", "iconBattleCatsTab"]:
        icons.append(Image.open(os.path.join(RES, "ui", "Icons",
                                             name + ".png")).convert("RGBA"))

    W = 32 * 5 + 20
    H = 32 * (len(rows) + 2) + 40 + 32 * 3
    sheet = Image.new("RGBA", (W, H), (30, 26, 38, 255))
    d = ImageDraw.Draw(sheet)
    y = 10
    for i, row in enumerate(rows):
        x = 10
        for img in row:
            sheet.paste(img, (x, y), img)
            x += 32 + 4
        d.text((10, y + 34), label[i], fill=(240, 240, 240, 255))
        y += 32 + 16
    y += 10
    x = 10
    for img in icons:
        sheet.paste(img, (x, y), img)
        x += 32 + 4
        if x > W - 40:
            x = 10
            y += 36
    # buildings + drop
    y += 40
    for path, name in [
        ("buildings/battlecats_catbase/main_0.png", "catbase"),
        ("buildings/battlecats_catbase/construction_0.png", "catbase constr"),
        ("buildings/battlecats_cannon/main_0.png", "cannon"),
        ("drops/battlecats_catfood/catfood_0.png", "catfood"),
    ]:
        img = Image.open(os.path.join(RES, path)).convert("RGBA")
        sheet.paste(img, (10, y), img)
        d.text((10 + img.width + 8, y + 4), name, fill=(240, 240, 240, 255))
        y += img.height + 14
    sheet.save(os.path.join(ROOT, "preview.png"))
    print("wrote preview.png")


if __name__ == "__main__":
    gen_actors()
    gen_catbase()
    gen_cannon()
    gen_icons()
    gen_drop()
    gen_mod_icon()
    gen_sprites_json()
    gen_preview()
    print("done")
