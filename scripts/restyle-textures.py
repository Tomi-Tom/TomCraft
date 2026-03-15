#!/usr/bin/env python3
"""
Restyle MineOnline block textures:
  - Upscale from 16x16 to 32x32 per face (64x48 → 128x96 cube-net)
  - Shift palette toward warm pastels with subtle copper/pink undertone
  - Add sub-pixel detail via controlled noise and soft interpolation
  - Preserve overall structure and block identity
"""

import os
import sys
import random
from PIL import Image, ImageFilter

SRC_DIR = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'textures', 'blocks', 'original')
OUT_DIR = os.path.join(SRC_DIR, 'restyled')

OLD_S = 16   # original face size
NEW_S = 32   # target face size

# Cube-net face positions (col, row) in a 4x3 grid
FACE_NET = [
    (1, 0),  # top
    (1, 2),  # bottom
    (1, 1),  # front
    (3, 1),  # back
    (0, 1),  # left
    (2, 1),  # right
]

# ─── Palette shift ────────────────────────────────────────────────────────────

def shift_color(r, g, b, a):
    """Shift a color toward warm pastel with subtle copper undertone."""
    if a == 0:
        return (r, g, b, a)

    # Convert to float 0-1
    rf, gf, bf = r / 255.0, g / 255.0, b / 255.0

    # 1. Light desaturation (keep colors alive)
    lum = 0.299 * rf + 0.587 * gf + 0.114 * bf
    desat = 0.20  # lighter desat — keep vibrancy
    rf = rf + (lum - rf) * desat
    gf = gf + (lum - gf) * desat
    bf = bf + (lum - bf) * desat

    # 2. Strong warm shift: push toward pink/salmon
    rf = rf * 1.12
    gf = gf * 0.98
    bf = bf * 0.85

    # 3. Rose/salmon tint (warm pink pastel)
    rose_r, rose_g, rose_b = 0.92, 0.58, 0.55
    tint_strength = 0.18
    rf = rf + (rose_r - rf) * tint_strength
    gf = gf + (rose_g - gf) * tint_strength
    bf = bf + (rose_b - bf) * tint_strength

    # 4. Lighten gently (pastel but not washed out)
    lighten = 0.15
    rf = rf + (1.0 - rf) * lighten
    gf = gf + (1.0 - gf) * lighten
    bf = bf + (1.0 - bf) * lighten

    # Clamp
    rf = max(0.0, min(1.0, rf))
    gf = max(0.0, min(1.0, gf))
    bf = max(0.0, min(1.0, bf))

    return (int(rf * 255), int(gf * 255), int(bf * 255), a)


def apply_palette_shift(img):
    """Apply palette shift to entire image."""
    pixels = img.load()
    w, h = img.size
    for y in range(h):
        for x in range(w):
            px = pixels[x, y]
            if len(px) == 4:
                pixels[x, y] = shift_color(*px)
            else:
                r, g, b = px
                nr, ng, nb, _ = shift_color(r, g, b, 255)
                pixels[x, y] = (nr, ng, nb)
    return img


# ─── Detail enhancement ──────────────────────────────────────────────────────

def add_subpixel_detail(face_img):
    """
    Upscale a 16x16 face to 32x32 with added detail:
    1. Nearest-neighbor upscale to 32x32
    2. Create a smoothed version (bilinear)
    3. Blend: mostly nearest (keep pixel art feel) + some smooth (soften edges)
    4. Add micro-noise for texture richness
    """
    # Nearest neighbor upscale (keep crisp pixels)
    nearest = face_img.resize((NEW_S, NEW_S), Image.NEAREST)

    # Bilinear upscale (smooth version)
    smooth = face_img.resize((NEW_S, NEW_S), Image.BILINEAR)

    # Blend: more smooth for less pixelated look
    blended = Image.blend(nearest, smooth, alpha=0.40)

    # Add micro-noise for richness
    pixels = blended.load()
    for y in range(NEW_S):
        for x in range(NEW_S):
            px = pixels[x, y]
            if len(px) == 4:
                r, g, b, a = px
                if a == 0:
                    continue
            else:
                r, g, b = px
                a = 255

            # Subtle noise: ±6 per channel, biased warm for texture richness
            nr = max(0, min(255, r + random.randint(-4, 6)))
            ng = max(0, min(255, g + random.randint(-4, 4)))
            nb = max(0, min(255, b + random.randint(-6, 3)))

            if len(px) == 4:
                pixels[x, y] = (nr, ng, nb, a)
            else:
                pixels[x, y] = (nr, ng, nb)

    return blended


# ─── Cube-net processing ─────────────────────────────────────────────────────

def extract_face(img, col, row, size):
    """Extract a face from the cube-net at (col, row) position."""
    x = col * size
    y = row * size
    return img.crop((x, y, x + size, y + size))


def place_face(img, face, col, row, size):
    """Place a face into the cube-net at (col, row) position."""
    x = col * size
    y = row * size
    img.paste(face, (x, y))


def process_texture(src_path, out_path):
    """Process a single block texture."""
    img = Image.open(src_path).convert('RGBA')
    w, h = img.size

    # Validate dimensions
    if w != OLD_S * 4 or h != OLD_S * 3:
        print(f"  SKIP (unexpected size {w}x{h})")
        return False

    # Create output cube-net
    out = Image.new('RGBA', (NEW_S * 4, NEW_S * 3), (0, 0, 0, 0))

    # Process each face
    for col, row in FACE_NET:
        face = extract_face(img, col, row, OLD_S)

        # Check if face has any content
        bbox = face.getbbox()
        if bbox is None:
            continue

        # Apply palette shift first (on 16x16)
        face = apply_palette_shift(face)

        # Upscale with detail enhancement (16x16 → 32x32)
        face = add_subpixel_detail(face)

        place_face(out, face, col, row, NEW_S)

    out.save(out_path)
    return True


# ─── Main ─────────────────────────────────────────────────────────────────────

def main():
    os.makedirs(OUT_DIR, exist_ok=True)

    # Get list of textures to process
    if len(sys.argv) > 1:
        names = sys.argv[1:]
    else:
        names = [f[:-4] for f in os.listdir(SRC_DIR)
                 if f.endswith('.png') and os.path.isfile(os.path.join(SRC_DIR, f))]
        names.sort()

    print(f"Processing {len(names)} textures...")
    print(f"  Source: {SRC_DIR}")
    print(f"  Output: {OUT_DIR}")
    print(f"  Face size: {OLD_S}x{OLD_S} → {NEW_S}x{NEW_S}")
    print()

    ok = 0
    for name in names:
        src = os.path.join(SRC_DIR, f"{name}.png")
        out = os.path.join(OUT_DIR, f"{name}.png")
        if not os.path.exists(src):
            print(f"  {name}: NOT FOUND")
            continue
        print(f"  {name}...", end=' ')
        if process_texture(src, out):
            print("OK")
            ok += 1
        print()

    print(f"\nDone: {ok}/{len(names)} textures restyled.")


if __name__ == '__main__':
    main()
