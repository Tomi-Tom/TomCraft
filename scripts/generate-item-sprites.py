#!/usr/bin/env python3
"""
Generate 32x32 pixel art item sprites for MineOnline tools & materials.
Pastel warm palette matching restyled block textures.
"""

import os
from PIL import Image, ImageDraw

OUT_DIR = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'textures', 'items')

S = 32  # sprite size

# ─── Pastel material colors (matching restyled block palette) ─────────────────

MATERIALS = {
    'wooden': {
        'head':      (190, 160, 120),  # warm pastel wood
        'head_dark': (160, 130, 95),
        'head_hi':   (210, 185, 150),
    },
    'stone': {
        'head':      (170, 165, 160),  # warm gray pastel
        'head_dark': (140, 135, 130),
        'head_hi':   (195, 190, 185),
    },
    'iron': {
        'head':      (210, 208, 205),  # light warm silver
        'head_dark': (175, 172, 168),
        'head_hi':   (235, 232, 228),
    },
    'gold': {
        'head':      (230, 200, 130),  # pastel gold
        'head_dark': (200, 170, 100),
        'head_hi':   (245, 225, 170),
    },
    'diamond': {
        'head':      (160, 220, 215),  # pastel cyan/teal
        'head_dark': (130, 190, 185),
        'head_hi':   (190, 240, 235),
    },
}

# Handle colors
HANDLE = (175, 140, 100)       # warm pastel wood handle
HANDLE_DARK = (150, 118, 82)
HANDLE_HI = (200, 168, 130)

# Outline
OUTLINE = (100, 80, 65)


def px(draw, x, y, color):
    """Draw a single pixel."""
    if 0 <= x < S and 0 <= y < S:
        draw.point((x, y), fill=color)


def draw_outline_px(draw, x, y):
    px(draw, x, y, OUTLINE)


# ─── Tool shapes ──────────────────────────────────────────────────────────────

def draw_pickaxe(draw, mat):
    """Pickaxe: T-shaped head on stick."""
    h, hd, hh = HANDLE, HANDLE_DARK, HANDLE_HI
    m, md, mh = mat['head'], mat['head_dark'], mat['head_hi']

    # Handle (diagonal from bottom-left to center)
    for i in range(12):
        x, y = 10 + i, 28 - i
        px(draw, x, y, h)
        px(draw, x + 1, y, hd)
        px(draw, x, y - 1, hh)

    # Pickaxe head (horizontal bar at top)
    for x in range(8, 26):
        for dy in range(4):
            y = 12 + dy
            if dy == 0:
                px(draw, x, y, mh)
            elif dy == 3:
                px(draw, x, y, md)
            else:
                px(draw, x, y, m)

    # Head outline
    for x in range(7, 27):
        draw_outline_px(draw, x, 11)
        draw_outline_px(draw, x, 16)
    for y in range(11, 17):
        draw_outline_px(draw, 7, y)
        draw_outline_px(draw, 26, y)

    # Curved tips
    for dy in range(2):
        px(draw, 8, 16 + dy, md)
        px(draw, 9, 16 + dy, m)
        px(draw, 24, 16 + dy, md)
        px(draw, 25, 16 + dy, m)


def draw_axe(draw, mat):
    """Axe: blade on one side of stick."""
    h, hd, hh = HANDLE, HANDLE_DARK, HANDLE_HI
    m, md, mh = mat['head'], mat['head_dark'], mat['head_hi']

    # Handle (diagonal)
    for i in range(14):
        x, y = 9 + i, 29 - i
        px(draw, x, y, h)
        px(draw, x + 1, y, hd)
        px(draw, x, y - 1, hh)

    # Axe head (right side, blocky shape)
    head_pixels = []
    for y in range(8, 20):
        width = 5 + min(y - 8, 19 - y) * 1
        for x in range(18, 18 + width):
            if x < S:
                head_pixels.append((x, y))

    for x, y in head_pixels:
        if y == 8 or x == max(px2 for px2, py2 in head_pixels if py2 == y):
            px(draw, x, y, mh)
        elif y == 19 or x == 18:
            px(draw, x, y, md)
        else:
            px(draw, x, y, m)

    # Outline
    for x, y in head_pixels:
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            nx, ny = x + dx, y + dy
            if (nx, ny) not in head_pixels:
                draw_outline_px(draw, nx, ny)


def draw_shovel(draw, mat):
    """Shovel: rounded blade at end of stick."""
    h, hd, hh = HANDLE, HANDLE_DARK, HANDLE_HI
    m, md, mh = mat['head'], mat['head_dark'], mat['head_hi']

    # Handle (diagonal, longer)
    for i in range(16):
        x, y = 10 + i, 30 - i
        px(draw, x, y, h)
        px(draw, x + 1, y, hd)
        px(draw, x, y - 1, hh)

    # Shovel blade (rounded rectangle at top-right)
    blade = []
    cx, cy = 22, 10
    for y in range(5, 16):
        for x in range(18, 27):
            # Rounded corners
            dx, dy = abs(x - cx), abs(y - cy)
            if dx + dy <= 9 and dx <= 5 and dy <= 6:
                blade.append((x, y))

    for x, y in blade:
        if y <= 6:
            px(draw, x, y, mh)
        elif y >= 14:
            px(draw, x, y, md)
        elif x >= 25:
            px(draw, x, y, md)
        else:
            px(draw, x, y, m)

    for x, y in blade:
        for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            nx, ny = x + dx, y + dy
            if (nx, ny) not in blade:
                draw_outline_px(draw, nx, ny)


def draw_sword(draw, mat):
    """Sword: blade with crossguard and handle."""
    h, hd, hh = HANDLE, HANDLE_DARK, HANDLE_HI
    m, md, mh = mat['head'], mat['head_dark'], mat['head_hi']

    # Handle (bottom, short)
    for i in range(5):
        x, y = 10 + i, 28 - i
        px(draw, x, y, h)
        px(draw, x + 1, y, hd)
        px(draw, x, y - 1, hh)

    # Crossguard
    guard = (140, 115, 85)
    guard_hi = (165, 140, 110)
    for i in range(7):
        gx, gy = 12 + i, 25 - i
        px(draw, gx, gy, guard)
        px(draw, gx + 1, gy, guard_hi)
        px(draw, gx - 1, gy, guard)

    # Blade (diagonal, thin and long)
    for i in range(14):
        x, y = 15 + i, 22 - i
        px(draw, x, y, m)
        px(draw, x + 1, y, mh)
        px(draw, x, y + 1, md)
        # Outline
        draw_outline_px(draw, x - 1, y)
        draw_outline_px(draw, x + 2, y)
        draw_outline_px(draw, x, y + 2)

    # Tip
    px(draw, 29, 8, mh)
    draw_outline_px(draw, 30, 7)
    draw_outline_px(draw, 30, 8)
    draw_outline_px(draw, 29, 7)


# ─── Material items ───────────────────────────────────────────────────────────

def draw_stick(draw):
    """Simple stick."""
    for i in range(18):
        x, y = 10 + i, 28 - i
        px(draw, x, y, HANDLE)
        px(draw, x + 1, y, HANDLE_DARK)
        px(draw, x, y - 1, HANDLE_HI)
        draw_outline_px(draw, x - 1, y + 1)
        draw_outline_px(draw, x + 2, y - 1)


def draw_coal(draw):
    """Coal chunk."""
    coal = (75, 70, 68)
    coal_hi = (100, 95, 90)
    coal_dk = (50, 45, 43)

    shape = []
    for y in range(10, 24):
        for x in range(10, 24):
            dx, dy = abs(x - 16), abs(y - 16)
            if dx + dy <= 10 and dx <= 7 and dy <= 7:
                shape.append((x, y))

    import random
    random.seed(42)
    for x, y in shape:
        r = random.random()
        if r < 0.15:
            px(draw, x, y, coal_hi)
        elif r < 0.3:
            px(draw, x, y, coal_dk)
        else:
            px(draw, x, y, coal)

    for x, y in shape:
        for ddx, ddy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            nx, ny = x + ddx, y + ddy
            if (nx, ny) not in shape:
                draw_outline_px(draw, nx, ny)


def draw_ingot(draw, color, color_hi, color_dk):
    """Ingot bar shape."""
    # Trapezoidal ingot
    rows = [
        (11, 21, 10),  # top row (narrow)
        (11, 21, 11),
        (10, 22, 12),
        (10, 22, 13),
        (10, 22, 14),
        (9, 23, 15),   # bottom rows (wider)
        (9, 23, 16),
        (9, 23, 17),
        (9, 23, 18),
        (10, 22, 19),
        (10, 22, 20),
    ]

    shape = []
    for x_start, x_end, y in rows:
        for x in range(x_start, x_end + 1):
            shape.append((x, y))

    for x, y in shape:
        if y <= 11:
            px(draw, x, y, color_hi)
        elif y >= 19:
            px(draw, x, y, color_dk)
        elif x <= 10:
            px(draw, x, y, color_dk)
        elif x >= 21:
            px(draw, x, y, color_hi)
        else:
            px(draw, x, y, color)

    for x, y in shape:
        for ddx, ddy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            nx, ny = x + ddx, y + ddy
            if (nx, ny) not in shape:
                draw_outline_px(draw, nx, ny)


def draw_diamond_gem(draw):
    """Diamond gem shape."""
    c = (160, 220, 215)
    ch = (200, 240, 238)
    cd = (120, 185, 180)

    # Diamond shape (octagon-ish)
    rows = [
        (14, 18, 8),
        (13, 19, 9),
        (12, 20, 10),
        (11, 21, 11),
        (10, 22, 12),
        (10, 22, 13),
        (10, 22, 14),
        (11, 21, 15),
        (12, 20, 16),
        (12, 20, 17),
        (13, 19, 18),
        (13, 19, 19),
        (14, 18, 20),
        (15, 17, 21),
        (15, 17, 22),
        (16, 16, 23),
    ]

    shape = []
    for x_start, x_end, y in rows:
        for x in range(x_start, x_end + 1):
            shape.append((x, y))

    for x, y in shape:
        if y <= 10:
            px(draw, x, y, ch)
        elif x <= 12:
            px(draw, x, y, cd)
        elif x >= 20:
            px(draw, x, y, ch)
        else:
            px(draw, x, y, c)

    for x, y in shape:
        for ddx, ddy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
            nx, ny = x + ddx, y + ddy
            if (nx, ny) not in shape:
                draw_outline_px(draw, nx, ny)


# ─── Main ─────────────────────────────────────────────────────────────────────

TOOL_SHAPES = {
    'pickaxe': draw_pickaxe,
    'axe': draw_axe,
    'shovel': draw_shovel,
    'sword': draw_sword,
}

def generate_tool(material_name, tool_name):
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    mat = MATERIALS[material_name]
    TOOL_SHAPES[tool_name](draw, mat)
    return img


def generate_material_item(name):
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    if name == 'stick':
        draw_stick(draw)
    elif name == 'coal':
        draw_coal(draw)
    elif name == 'iron_ingot':
        draw_ingot(draw, (210, 208, 205), (235, 232, 228), (175, 172, 168))
    elif name == 'gold_ingot':
        draw_ingot(draw, (230, 200, 130), (245, 225, 170), (200, 170, 100))
    elif name == 'diamond':
        draw_diamond_gem(draw)

    return img


def main():
    os.makedirs(OUT_DIR, exist_ok=True)

    count = 0

    # Generate tools (5 materials × 4 types)
    for mat_name in MATERIALS:
        for tool_name in TOOL_SHAPES:
            filename = f"{mat_name}_{tool_name}.png"
            img = generate_tool(mat_name, tool_name)
            img.save(os.path.join(OUT_DIR, filename))
            print(f"  {filename}")
            count += 1

    # Generate material items
    for item_name in ['stick', 'coal', 'iron_ingot', 'gold_ingot', 'diamond']:
        filename = f"{item_name}.png"
        img = generate_material_item(item_name)
        img.save(os.path.join(OUT_DIR, filename))
        print(f"  {filename}")
        count += 1

    print(f"\nDone: {count} item sprites generated in {OUT_DIR}")


if __name__ == '__main__':
    main()
