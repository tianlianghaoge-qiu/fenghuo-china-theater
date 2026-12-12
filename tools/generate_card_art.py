#!/usr/bin/env python3
"""Generate original, procedural card illustrations for 烽火 · 中国战场.

No external images or assets are used. Each card gets a deterministic, unique
composite from a small set of hand-drawn geometric primitives: sky, terrain,
silhouettes, smoke, paper maps, halftone and grain.

Usage:
    python tools/generate_card_art.py
"""
from __future__ import annotations

import json
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "web" / "assets" / "cards"
META = OUT / "cards.json"

BASE_W, BASE_H = 512, 320
S = 2
W, H = BASE_W * S, BASE_H * S


def c(rgb, a=255):
    return (int(rgb[0]), int(rgb[1]), int(rgb[2]), int(a))


def mix(a, b, t):
    return tuple(int(a[i] * (1 - t) + b[i] * t) for i in range(3))


FACTIONS = {
    "ccp": {
        "sky": ((13, 17, 15), (53, 40, 31), (165, 92, 55)),
        "accent": (188, 65, 47), "light": (234, 200, 143),
        "ground": (20, 21, 16), "cool": (102, 119, 91),
    },
    "kmt": {
        "sky": ((12, 20, 25), (36, 63, 71), (153, 133, 92)),
        "accent": (71, 123, 139), "light": (219, 197, 150),
        "ground": (18, 22, 19), "cool": (111, 137, 138),
    },
    "japan": {
        "sky": ((25, 18, 15), (73, 48, 33), (176, 110, 71)),
        "accent": (169, 58, 43), "light": (224, 190, 142),
        "ground": (22, 19, 15), "cool": (135, 110, 85),
    },
    "soviet": {
        "sky": ((15, 20, 18), (48, 65, 49), (138, 125, 83)),
        "accent": (167, 57, 47), "light": (221, 194, 133),
        "ground": (17, 21, 16), "cool": (107, 125, 94),
    },
    "usa": {
        "sky": ((12, 20, 26), (40, 67, 78), (157, 137, 95)),
        "accent": (191, 139, 69), "light": (236, 211, 160),
        "ground": (18, 21, 20), "cool": (102, 128, 136),
    },
    "germany": {
        "sky": ((17, 19, 19), (51, 56, 51), (136, 122, 89)),
        "accent": (172, 138, 79), "light": (223, 205, 161),
        "ground": (19, 20, 17), "cool": (116, 122, 109),
    },
    "manchukuo": {
        "sky": ((22, 20, 15), (58, 54, 38), (161, 127, 78)),
        "accent": (185, 133, 62), "light": (231, 205, 151),
        "ground": (22, 21, 16), "cool": (137, 124, 92),
    },
}


def h(name: str) -> int:
    v = 2166136261
    for ch in name:
        v ^= ord(ch)
        v = (v * 16777619) & 0xFFFFFFFF
    return v


def star(draw, cx, cy, r, fill, points=5, inner=0.43):
    pts = []
    for i in range(points * 2):
        ang = -math.pi / 2 + i * math.pi / points
        rr = r if i % 2 == 0 else r * inner
        pts.append((cx + math.cos(ang) * rr, cy + math.sin(ang) * rr))
    draw.polygon(pts, fill=fill)


def gradient(img, top, bottom, horizon):
    px = img.load()
    for y in range(H):
        t = y / max(1, H - 1)
        if t < horizon:
            col = mix(top, bottom, t / max(0.001, horizon))
        else:
            col = mix(bottom, (24, 24, 18), (t - horizon) / max(0.001, 1 - horizon) * 0.7)
        for x in range(W):
            px[x, y] = col


def add_glow(img, x, y, radius, color, strength=90):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for i in range(5, 0, -1):
        rr = radius * i / 5
        a = int(strength * (1 - i / 6))
        d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=c(color, a))
    layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.22))
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def clouds(img, rng, col, horizon):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(rng.randint(3, 6)):
        cx = rng.uniform(-0.1, 1.1) * W
        cy = rng.uniform(0.08, 0.46) * H
        ww = rng.uniform(0.12, 0.38) * W
        hh = rng.uniform(0.012, 0.05) * H
        d.ellipse((cx - ww / 2, cy - hh / 2, cx + ww / 2, cy + hh / 2), fill=c(col, rng.randint(18, 44)))
    layer = layer.filter(ImageFilter.GaussianBlur(18 * S))
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def mountains(draw, rng, pal, horizon, far=False):
    for layer in range(3):
        base = (horizon + layer * 0.035) * H
        if layer == 0:
            col = mix(pal["sky"][2], (104, 87, 64), 0.58)
        elif layer == 1:
            col = mix(pal["ground"], (78, 66, 49), 0.5)
        else:
            col = mix(pal["ground"], (55, 47, 34), 0.5)
        pts = [(-30, H)]
        peaks = []
        step = rng.uniform(0.09, 0.16) * W
        x = -step
        while x < W + step:
            peak = base - rng.uniform(0.10, 0.23) * (1 - layer * 0.18) * H
            peaks.append((x + step * 0.5, peak))
            pts.append((x + step * 0.5, peak))
            x += step
        pts += [(W + 30, H)]
        draw.polygon(pts, fill=c(col, 255))
        # one clean ridge polyline instead of a wireframe of highlights
        if peaks:
            ridge_pts = [(peaks[0][0] - step * 0.55, base)] + peaks + [(peaks[-1][0] + step * 0.55, base)]
            draw.line(ridge_pts, fill=mix(col, pal["light"], 0.26), width=max(1, S), joint="curve")


def city(draw, rng, pal, horizon):
    col = mix(pal["ground"], pal["sky"][2], 0.18)
    x = -0.04
    while x < 1.05:
        bw = rng.uniform(0.025, 0.075)
        bh = rng.uniform(0.07, 0.28)
        top = horizon - bh
        draw.rectangle((x * W, top * H, (x + bw) * W, H), fill=c(col, 255))
        if rng.random() < 0.7:
            for wy in range(int(top * H) + 12, int(H * 0.65), 14):
                for wx in range(int(x * W) + 5, int((x + bw) * W) - 3, 11):
                    if rng.random() < 0.35:
                        draw.rectangle((wx, wy, wx + 3, wy + 4), fill=c(pal["light"], rng.randint(35, 90)))
        x += bw + rng.uniform(0.005, 0.025)
    # distant industrial chimneys
    for _ in range(4):
        cx = rng.uniform(0.05, 0.95) * W
        ch = rng.uniform(0.07, 0.16) * H
        draw.rectangle((cx, horizon * H - ch, cx + 8 * S, horizon * H), fill=c(col, 235))
        draw.rectangle((cx - 2 * S, horizon * H - ch, cx + 10 * S, horizon * H - ch + 3 * S), fill=c(col, 235))


def river(draw, rng, pal, horizon):
    for i in range(6):
        y = horizon + 0.02 + i * 0.022
        col = mix(pal["sky"][2], pal["cool"], 0.4 + i * 0.08)
        draw.polygon([(-10, y * H), (W + 10, y * H + rng.uniform(-5, 5) * S), (W + 10, (y + 0.018) * H), (-10, (y + 0.018) * H)], fill=c(col, 180 - i * 17))
    for _ in range(18):
        x = rng.uniform(0, 1) * W
        y = rng.uniform(horizon + 0.03, 0.72) * H
        draw.line((x, y, x + rng.uniform(0.04, 0.18) * W, y), fill=c(pal["light"], rng.randint(18, 55)), width=max(1, S))


def rail(draw, rng, pal, horizon):
    vx = rng.uniform(0.42, 0.58) * W
    bottom_l, bottom_r = vx - 0.44 * W, vx + 0.44 * W
    draw.polygon([(vx - 0.018 * W, horizon * H), (vx + 0.018 * W, horizon * H), (bottom_r, H), (bottom_l, H)], fill=c((30, 25, 18), 190))
    for t in range(12):
        p = (t / 12) ** 1.7
        y = horizon * H + p * (H - horizon * H) * 0.82
        half = 0.018 * W + p * 0.40 * W
        draw.line((vx - half, y, vx + half, y), fill=c((106, 82, 52), 120 + int(p * 80)), width=max(1, S + int(p * 4 * S)))
    for sign in (-1, 1):
        draw.line((vx + sign * 0.018 * W, horizon * H, vx + sign * 0.44 * W, H), fill=c(pal["light"], 170), width=max(2, 2 * S))


def industry(draw, rng, pal, horizon):
    col = mix(pal["ground"], pal["sky"][2], 0.16)
    y = horizon * H
    for i in range(5):
        x = (0.05 + i * 0.19) * W
        ww = rng.uniform(0.12, 0.19) * W
        hh = rng.uniform(0.07, 0.18) * H
        draw.rectangle((x, y - hh, x + ww, H), fill=c(col, 230))
        for j in range(3):
            cx = x + 0.25 * ww + j * 0.25 * ww
            draw.rectangle((cx - 2 * S, y - hh - rng.uniform(0.04, 0.11) * H, cx + 3 * S, y - hh), fill=c(col, 240))
def haze(img, rng, pal, strength=0.09):
    """A soft atmospheric veil; kept on RGBA so alpha is honoured."""
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(4):
        x = rng.uniform(0.0, 1.0) * W
        y = rng.uniform(0.5, 0.8) * H
        rw = rng.uniform(0.16, 0.42) * W
        rh = rng.uniform(0.03, 0.07) * H
        d.ellipse((x - rw / 2, y - rh / 2, x + rw / 2, y + rh / 2), fill=c(pal["light"], rng.randint(5, 13) + int(strength * 40)))
    layer = layer.filter(ImageFilter.GaussianBlur(16 * S))
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def ground(draw, rng, pal):
    y0 = 0.665
    top = mix(mix(pal["sky"][2], pal["ground"], 0.5), pal["cool"], 0.16)
    bottom = mix(pal["ground"], (58, 48, 34), 0.52)
    for y in range(int(y0 * H), H):
        t = max(0.0, (y - y0 * H) / max(1, H - y0 * H))
        col = mix(top, bottom, t ** 0.92)
        draw.line((0, y, W, y), fill=col, width=1)
    # low ground haze / horizon separation
    for i in range(12):
        y = y0 * H + i * 2 * S
        draw.line((0, y, W, y), fill=mix(pal["cool"], top, 0.55), width=1)
    # scrub and stones; these become foreground texture beneath the silhouettes
    for _ in range(42):
        y = rng.uniform(0.70, 0.995) * H
        x = rng.uniform(0, 0.97) * W
        lw = rng.uniform(0.008, 0.045) * W
        draw.line((x, y, x + lw, y + rng.uniform(-2, 1) * S), fill=c(mix(pal["ground"], pal["cool"], rng.uniform(.25, .7)), 255), width=max(1, S))
    for _ in range(12):
        x = rng.uniform(0.02, 0.98) * W
        y = rng.uniform(0.78, 0.98) * H
        rr = rng.uniform(2, 7) * S
        draw.ellipse((x - rr, y - rr * .55, x + rr, y + rr * .55), fill=c(mix(pal["ground"], (76, 64, 44), .35), 255))


def ridge(draw, rng, pal, side):
    """Large foreground ridge gives mountain scenes depth."""
    if side < 0:
        pts = [(-20, H), (-20, H * rng.uniform(.68, .78)), (W * rng.uniform(.10, .20), H * rng.uniform(.55, .65)), (W * rng.uniform(.24, .34), H * .82), (W * .18, H)]
    else:
        pts = [(W + 20, H), (W + 20, H * rng.uniform(.68, .78)), (W * rng.uniform(.78, .88), H * rng.uniform(.55, .64)), (W * rng.uniform(.64, .74), H * .84), (W * .78, H)]
    draw.polygon(pts, fill=mix(pal["ground"], (57, 50, 38), .55))
    # rim light along the inner slope
    inner = pts[2]
    draw.line((pts[1][0], pts[1][1], inner[0], inner[1]), fill=mix(pal["sky"][2], pal["light"], .38), width=max(1, 2 * S))


def grass(draw, rng, pal):
    for _ in range(70):
        x = rng.uniform(0.03, 0.97) * W
        y = rng.uniform(0.72, 0.98) * H
        hh = rng.uniform(0.012, 0.045) * H
        draw.line((x, y, x + rng.uniform(-6, 8) * S, y - hh), fill=c(mix(pal["ground"], pal["cool"], rng.uniform(.25, .7)), 255), width=max(1, S))


def soldier(draw, x, y, scale, body, accent, rng, crouch=False, rifle=True, flag=False):
    """Simple, readable silhouette. x/y is feet center; scale is total height."""
    s = scale
    head_r = s * 0.072
    head_y = y - s * (0.78 if not crouch else 0.62)
    torso_top = head_y + head_r * 0.9
    torso_bottom = y - s * 0.34
    # legs
    hip = torso_bottom
    stride = s * (0.11 if not crouch else 0.15)
    draw.line((x, hip, x - stride, y), fill=c(body, 255), width=max(2, int(s * 0.065)))
    draw.line((x, hip, x + stride * 0.78, y - (s * 0.02 if not crouch else 0)), fill=c(body, 255), width=max(2, int(s * 0.065)))
    # torso / coat
    draw.polygon([
        (x - s * 0.10, torso_top), (x + s * 0.10, torso_top),
        (x + s * 0.14, torso_bottom), (x - s * 0.14, torso_bottom)
    ], fill=c(body, 255))
    # head / helmet
    draw.ellipse((x - head_r, head_y - head_r, x + head_r, head_y + head_r), fill=c(body, 255))
    draw.chord((x - head_r * 1.4, head_y - head_r * 1.25, x + head_r * 1.4, head_y + head_r * 0.4), 180, 360, fill=c(body, 255))
    # backpack
    draw.rounded_rectangle((x - s * 0.19, torso_top + s * 0.02, x - s * 0.08, torso_bottom - s * 0.02), radius=max(1, int(s * 0.03)), fill=c(body, 230))
    if rifle:
        # rifle from shoulder to front
        draw.line((x + s * 0.09, torso_top + s * 0.05, x + s * 0.34, torso_top + s * 0.15), fill=c(body, 255), width=max(2, int(s * 0.025)))
        draw.line((x + s * 0.32, torso_top + s * 0.14, x + s * 0.40, torso_top + s * 0.06), fill=c(body, 255), width=max(1, int(s * 0.018)))
    if flag:
        fx = x + s * 0.18
        draw.line((fx, torso_top - s * 0.05, fx, torso_top - s * 0.58), fill=c(accent, 190), width=max(1, int(s * 0.018)))
        draw.polygon([(fx, torso_top - s * 0.55), (fx + s * 0.28, torso_top - s * 0.45), (fx, torso_top - s * 0.32)], fill=c(accent, 205))


def sandbags(draw, x, y, scale, body):
    for row in range(3):
        for i in range(4 - row):
            bx = x + (i - (3 - row) / 2) * scale * 0.18
            by = y - row * scale * 0.07
            draw.rounded_rectangle((bx - scale * 0.09, by - scale * 0.05, bx + scale * 0.09, by + scale * 0.05), radius=scale * 0.035, fill=c(body, 210))


def horse_rider(draw, x, y, scale, body, accent, rng):
    s = scale
    # horse body
    draw.ellipse((x - s * 0.28, y - s * 0.48, x + s * 0.28, y - s * 0.27), fill=c(body, 255))
    # neck + head
    draw.polygon([(x + s * 0.20, y - s * 0.44), (x + s * 0.42, y - s * 0.68), (x + s * 0.48, y - s * 0.61), (x + s * 0.30, y - s * 0.35)], fill=c(body, 255))
    draw.polygon([(x + s * 0.43, y - s * 0.68), (x + s * 0.58, y - s * 0.61), (x + s * 0.49, y - s * 0.54)], fill=c(body, 255))
    # legs
    for dx, stride in [(-0.19, -0.18), (-0.10, -0.05), (0.12, 0.16), (0.22, 0.08)]:
        draw.line((x + s * dx, y - s * 0.33, x + s * (dx + stride), y), fill=c(body, 255), width=max(2, int(s * 0.05)))
    # tail
    draw.arc((x - s * 0.38, y - s * 0.47, x - s * 0.22, y - s * 0.24), 100, 300, fill=c(body, 255), width=max(2, int(s * 0.035)))
    # rider
    rx, ry = x - s * 0.01, y - s * 0.50
    draw.ellipse((rx - s * 0.055, ry - s * 0.20, rx + s * 0.055, ry - s * 0.09), fill=c(body, 255))
    draw.polygon([(rx - s * 0.08, ry - s * 0.10), (rx + s * 0.08, ry - s * 0.10), (rx + s * 0.11, ry + s * 0.09), (rx - s * 0.11, ry + s * 0.09)], fill=c(body, 255))
    draw.line((rx + s * 0.04, ry - s * 0.04, rx + s * 0.26, ry - s * 0.12), fill=c(accent, 210), width=max(1, int(s * 0.018)))
    # motion accents are drawn as thin streaks, not opaque blobs
    for _ in range(4):
        dx = rng.uniform(-0.28, 0.2) * s
        dy = rng.uniform(-0.02, 0.03) * s
        draw.line((x + dx, y + dy, x + dx - 0.08 * s, y + dy), fill=c(accent, 70), width=max(1, S))


def tank(draw, x, y, scale, body, accent, rng):
    s = scale
    # tracks
    draw.rounded_rectangle((x - s * 0.42, y - s * 0.16, x + s * 0.42, y - s * 0.02), radius=s * 0.08, fill=c(body, 255))
    for dx in (-0.30, -0.15, 0, 0.15, 0.30):
        draw.ellipse((x + dx * s - s * 0.04, y - s * 0.12, x + dx * s + s * 0.04, y - s * 0.04), fill=c((20, 20, 17), 255))
    # hull
    draw.polygon([(x - s * 0.38, y - s * 0.17), (x + s * 0.36, y - s * 0.17), (x + s * 0.30, y - s * 0.34), (x - s * 0.32, y - s * 0.34)], fill=c(body, 255))
    # turret
    draw.rounded_rectangle((x - s * 0.20, y - s * 0.48, x + s * 0.14, y - s * 0.32), radius=s * 0.04, fill=c(body, 255))
    # barrel
    draw.line((x + s * 0.10, y - s * 0.43, x + s * 0.52, y - s * 0.50), fill=c(body, 255), width=max(2, int(s * 0.035)))
    # muzzle
    draw.ellipse((x + s * 0.49, y - s * 0.53, x + s * 0.55, y - s * 0.47), fill=c(accent, 210))
    for _ in range(3):
        dy = rng.uniform(-0.03, 0.02) * s
        draw.line((x - s * 0.42, y + dy, x - s * 0.6, y + dy - s * 0.02), fill=c(accent, 55), width=max(1, S))


def howitzer(draw, x, y, scale, body, accent, rng):
    s = scale
    # carriage
    draw.polygon([(x - s * 0.35, y), (x + s * 0.30, y), (x + s * 0.22, y - s * 0.17), (x - s * 0.20, y - s * 0.17)], fill=c(body, 255))
    for dx in (-0.22, 0.18):
        draw.ellipse((x + dx * s - s * 0.10, y - s * 0.10, x + dx * s + s * 0.10, y + s * 0.02), outline=c(body, 255), width=max(2, int(s * 0.03)))
    # angled barrel
    bx, by = x - s * 0.02, y - s * 0.18
    ex, ey = x + s * 0.48, y - s * 0.54
    draw.line((bx, by, ex, ey), fill=c(body, 255), width=max(4, int(s * 0.075)))
    draw.line((bx + s * 0.02, by - s * 0.035, ex + s * 0.02, ey - s * 0.035), fill=c(accent, 60), width=max(1, int(s * 0.018)))
    # muzzle glow (small and deliberate, no fake smoke blobs)
    draw.ellipse((ex - s * 0.035, ey - s * 0.035, ex + s * 0.035, ey + s * 0.035), fill=c(mix(accent, (255, 230, 170), 0.4), 210))


def palette_light(accent):
    return mix(accent, (245, 226, 181), 0.55)


def plane(draw, x, y, scale, body, accent, rng):
    s = scale
    # fuselage
    draw.ellipse((x - s * 0.36, y - s * 0.06, x + s * 0.38, y + s * 0.06), fill=c(body, 255))
    # wings
    draw.polygon([(x - s * 0.12, y - s * 0.02), (x - s * 0.42, y - s * 0.22), (x - s * 0.03, y + s * 0.02)], fill=c(body, 255))
    draw.polygon([(x + s * 0.04, y - s * 0.03), (x + s * 0.32, y - s * 0.22), (x + s * 0.16, y + s * 0.02)], fill=c(body, 255))
    # tail
    draw.polygon([(x - s * 0.30, y - s * 0.01), (x - s * 0.48, y - s * 0.18), (x - s * 0.34, y + s * 0.01)], fill=c(body, 255))
    # cockpit
    draw.ellipse((x - s * 0.05, y - s * 0.035, x + s * 0.08, y + s * 0.035), fill=c(accent, 190))
    # contrail
    for i in range(14):
        t = i / 14
        draw.line((x - s * (0.4 + t * 1.7), y + s * (0.02 + t * 0.08), x - s * (0.1 + t * 1.4), y + s * (0.12 + t * 0.16)), fill=c((215, 202, 172), int(24 * (1 - t))), width=max(1, int(s * 0.02)))


def order_map(img, rng, pal, name, air=False):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    # paper sheet
    pw, ph = int(W * 0.62), int(H * 0.46)
    sheet = Image.new("RGBA", (pw, ph), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sheet)
    sd.rounded_rectangle((2, 2, pw - 3, ph - 3), radius=8 * S, fill=c(mix(pal["light"], (246, 236, 210), 0.4), 226))
    # grid
    for x in range(0, pw, int(30 * S)):
        sd.line((x, 0, x, ph), fill=c((54, 47, 34), 26), width=max(1, S))
    for y in range(0, ph, int(30 * S)):
        sd.line((0, y, pw, y), fill=c((54, 47, 34), 26), width=max(1, S))
    # contours
    for _ in range(8):
        cx, cy = rng.uniform(0.15, 0.85) * pw, rng.uniform(0.15, 0.85) * ph
        rr = rng.uniform(0.05, 0.22) * pw
        sd.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), outline=c((73, 65, 45), 42), width=max(1, S))
    # red route arrows
    for _ in range(rng.randint(2, 4)):
        x1, y1 = rng.uniform(0.1, 0.35) * pw, rng.uniform(0.2, 0.8) * ph
        x2, y2 = rng.uniform(0.6, 0.9) * pw, rng.uniform(0.15, 0.8) * ph
        sd.line((x1, y1, x2, y2), fill=c(pal["accent"], 185), width=max(2, 3 * S))
        ang = math.atan2(y2 - y1, x2 - x1)
        for sign in (-1, 1):
            ax = x2 + math.cos(ang + sign * 2.5) * 18 * S
            ay = y2 + math.sin(ang + sign * 2.5) * 18 * S
            sd.line((x2, y2, ax, ay), fill=c(pal["accent"], 185), width=max(2, 3 * S))
    # compass
    ccx, ccy, cr = pw * 0.78, ph * 0.25, 30 * S
    sd.ellipse((ccx - cr, ccy - cr, ccx + cr, ccy + cr), outline=c((54, 47, 34), 110), width=max(1, 2 * S))
    sd.line((ccx - cr * 0.7, ccy, ccx + cr * 0.7, ccy), fill=c((54, 47, 34), 90), width=max(1, S))
    sd.line((ccx, ccy - cr * 0.7, ccx, ccy + cr * 0.7), fill=c((54, 47, 34), 90), width=max(1, S))
    sd.polygon([(ccx, ccy - cr * 0.8), (ccx + cr * 0.18, ccy), (ccx, ccy + cr * 0.8), (ccx - cr * 0.18, ccy)], fill=c(pal["accent"], 150))
    # stamp
    stamp = (pw * 0.18, ph * 0.78)
    sd.ellipse((stamp[0] - 22 * S, stamp[1] - 22 * S, stamp[0] + 22 * S, stamp[1] + 22 * S), outline=c(pal["accent"], 130), width=max(1, 2 * S))
    sd.line((stamp[0] - 12 * S, stamp[1], stamp[0] + 12 * S, stamp[1]), fill=c(pal["accent"], 120), width=max(1, 2 * S))
    # rotate and paste
    angle = rng.uniform(-7, 7)
    sheet = sheet.rotate(angle, resample=Image.BICUBIC, expand=True)
    px = int(W * 0.5 - sheet.width * 0.5 + rng.uniform(-0.03, 0.03) * W)
    py = int(H * 0.58 - sheet.height * 0.08)
    shadow = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
    shadow.putalpha(sheet.getchannel("A").filter(ImageFilter.GaussianBlur(9 * S)).point(lambda a: int(a * 0.45)))
    layer.alpha_composite(shadow, (px + 8 * S, py + 12 * S))
    layer.alpha_composite(sheet, (px, py))
    if air:
        plane(d, W * 0.18, H * 0.20, H * 0.22, mix(pal["ground"], pal["sky"][2], 0.4), pal["accent"], rng)
        plane(d, W * 0.35, H * 0.12, H * 0.12, mix(pal["ground"], pal["sky"][2], 0.4), pal["accent"], rng)
    return layer


def weather(img, rng, kind):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    if kind == "rain":
        for _ in range(170):
            x, y = rng.uniform(0, W), rng.uniform(0, H)
            d.line((x, y, x - 5 * S, y + 18 * S), fill=c((196, 206, 198), rng.randint(14, 40)), width=max(1, S))
    elif kind == "snow":
        for _ in range(110):
            x, y = rng.uniform(0, W), rng.uniform(0, H)
            rr = rng.uniform(0.6, 2.2) * S
            d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=c((230, 224, 204), rng.randint(30, 90)))
    elif kind == "dust":
        for _ in range(80):
            x, y = rng.uniform(0, W), rng.uniform(0.45, 1) * H
            rr = rng.uniform(0.5, 2.0) * S
            d.ellipse((x - rr, y - rr, x + rr, y + rr), fill=c((214, 177, 119), rng.randint(14, 45)))
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def grain(img, rng):
    arr = np.array(img).astype(np.int16)
    noise = np.random.default_rng(rng.randint(0, 999999)).normal(0, 7, arr.shape[:2])
    arr[:, :, :3] = np.clip(arr[:, :, :3] + noise[:, :, None], 0, 255)
    return Image.fromarray(arr.astype(np.uint8), "RGB")


def vignette(img):
    arr = np.asarray(img).astype(np.float32)
    yy, xx = np.ogrid[:H, :W]
    nx = (xx - W / 2) / (W / 2)
    ny = (yy - H / 2) / (H / 2)
    dist = np.sqrt(nx * nx + ny * ny)
    mask = np.clip((dist - 0.55) / 0.65, 0, 1) ** 1.7
    arr *= (1 - mask[:, :, None] * 0.62)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def halftone(img):
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    step = 9 * S
    for y in range(0, H, step):
        for x in range(0, W, step):
            d.ellipse((x, y, x + 1.4 * S, y + 1.4 * S), fill=(20, 20, 16, 10))
    return Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")


def scene_for(card):
    name = card["name"]
    keys = card.get("keywords", [])
    if "rail" in keys or "railway" in name or "铁路" in name:
        return "rail"
    if "mountain" in keys or "山" in name:
        return "mountain"
    if "淞沪" in name or "工事" in name or "城" in name or "南京" in name:
        return "city"
    if "supply" in card["id"] or "补给" in name or "顾问" in name or "工业" in name:
        return "industry"
    if "river" in name or "江" in name or "河" in name:
        return "river"
    if "air" in card["id"] or "空袭" in name or "航空" in name or "飞虎" in name:
        return "air"
    return "plain"


def make_art(card):
    cid = card["id"]
    rng = random.Random(h(cid))
    pal = FACTIONS.get(card.get("faction"), FACTIONS["kmt"])
    img = Image.new("RGB", (W, H), pal["sky"][0])
    gradient(img, pal["sky"][0], pal["sky"][2], 0.56)
    horizon = 0.56 + rng.uniform(-0.035, 0.025)

    sun_x = rng.uniform(0.63, 0.88) * W
    sun_y = rng.uniform(0.20, 0.36) * H
    img = add_glow(img, sun_x, sun_y, rng.uniform(0.08, 0.15) * W, pal["light"], 75)
    d = ImageDraw.Draw(img)
    d.ellipse((sun_x - 0.023 * W, sun_y - 0.023 * W, sun_x + 0.023 * W, sun_y + 0.023 * W), fill=c(pal["light"], 175))
    img = clouds(img, rng, pal["light"], horizon)
    d = ImageDraw.Draw(img)

    # scene: ground first, then terrain silhouettes, so rail/roads are not buried
    scene = scene_for(card)
    ground(d, rng, pal)
    if scene in ("mountain", "plain", "rail", "air", "river", "industry"):
        mountains(d, rng, pal, horizon)
    if scene == "city":
        mountains(d, rng, pal, horizon - 0.02)
        city(d, rng, pal, horizon)
    if scene == "industry":
        industry(d, rng, pal, horizon)
        grass(d, rng, pal)
    if scene == "river":
        river(d, rng, pal, horizon)
        grass(d, rng, pal)
    if scene == "rail":
        rail(d, rng, pal, horizon)
        grass(d, rng, pal)
    if scene == "mountain":
        ridge(d, rng, pal, -1)
        ridge(d, rng, pal, 1)
        grass(d, rng, pal)
    if scene in ("plain", "air"):
        grass(d, rng, pal)

    # foreground subjects
    body = mix(pal["ground"], (8, 8, 6), 0.55)
    accent = pal["accent"]
    if card["kind"] == "unit":
        typ = card.get("type")
        if typ == "cavalry":
            horse_rider(d, W * rng.uniform(0.44, 0.54), H * 0.96, H * rng.uniform(0.54, 0.62), body, accent, rng)
        elif typ == "armor":
            tank(d, W * rng.uniform(0.36, 0.48), H * 0.93, H * rng.uniform(0.56, 0.68), body, accent, rng)
            if rng.random() < 0.55:
                tank(d, W * rng.uniform(0.68, 0.82), H * 0.86, H * rng.uniform(0.26, 0.34), mix(body, pal["sky"][2], 0.2), accent, rng)
        elif typ == "artillery":
            howitzer(d, W * rng.uniform(0.40, 0.58), H * 0.95, H * rng.uniform(0.55, 0.68), body, accent, rng)
        else:
            n = rng.choice([2, 3, 3, 4])
            for i in range(n):
                sx = W * (0.24 + i * 0.17 + rng.uniform(-0.03, 0.03))
                sy = H * (0.93 + rng.uniform(-0.02, 0.02))
                sc = H * rng.uniform(0.36, 0.5)
                soldier(d, sx, sy, sc, body, accent, rng,
                        crouch=(i == 0 and n > 2), flag=(i == n - 1 and rng.random() < 0.55))
            if "taunt" in card.get("keywords", []):
                sandbags(d, W * 0.50, H * 0.94, H * 0.34, body)
            if "stealth" in card.get("keywords", []):
                # wind/ink veil
                veil = Image.new("RGBA", (W, H), (0, 0, 0, 0))
                vd = ImageDraw.Draw(veil)
                for _ in range(8):
                    vx = rng.uniform(0, 1) * W
                    vy = rng.uniform(0.45, 0.95) * H
                    vd.ellipse((vx - 0.15 * W, vy - 0.06 * H, vx + 0.15 * W, vy + 0.06 * H), fill=c(pal["cool"], 18))
                veil = veil.filter(ImageFilter.GaussianBlur(12 * S))
                img = Image.alpha_composite(img.convert("RGBA"), veil).convert("RGB")
                d = ImageDraw.Draw(img)
        # flag / marker accent
        if "charge" in card.get("keywords", []):
            for _ in range(9):
                x = rng.uniform(0.2, 0.9) * W
                y = rng.uniform(0.55, 0.9) * H
                d.line((x, y, x + 0.08 * W, y - 0.02 * H), fill=c(accent, rng.randint(20, 55)), width=max(1, 2 * S))
        if "bombard" in card.get("keywords", []):
            for _ in range(3):
                x = rng.uniform(0.55, 0.85) * W
                y = rng.uniform(0.45, 0.6) * H
                d.line((x, y, x + 0.14 * W, y - 0.03 * H), fill=c(accent, 55), width=max(1, 2 * S))
    else:
        # order map table
        air = "air" in cid or "空袭" in card["name"] or "航空" in card["name"]
        if air:
            plane(d, W * 0.22, H * 0.18, H * 0.15, body, accent, rng)
            plane(d, W * 0.42, H * 0.11, H * 0.10, mix(body, pal["sky"][2], 0.2), accent, rng)
        overlay = order_map(img, rng, pal, card["name"], air=air)
        img = Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")
        d = ImageDraw.Draw(img)
        if "sweep" in cid or "扫荡" in card["name"]:
            for _ in range(3):
                x = rng.uniform(0.2, 0.8) * W
                y = rng.uniform(0.35, 0.65) * H
                d.line((x, y, x + rng.uniform(0.08, 0.2) * W, y - 0.02 * H), fill=c(pal["accent"], 48), width=max(1, 2 * S))

    # atmosphere
    img = haze(img, rng, pal, 0.075)
    weather_kind = ["dust", "rain", "snow"][rng.randrange(3)] if rng.random() < 0.55 else "dust"
    if scene == "river" and weather_kind == "snow":
        weather_kind = "rain"
    img = weather(img, rng, weather_kind)
    img = grain(img, rng)
    img = halftone(img)
    img = vignette(img)
    img = ImageEnhance.Brightness(img).enhance(1.3)
    img = ImageEnhance.Contrast(img).enhance(1.08)
    img = ImageEnhance.Color(img).enhance(1.02)
    img = img.filter(ImageFilter.UnsharpMask(radius=1.2 * S, percent=70, threshold=3))
    return img.resize((BASE_W, BASE_H), Image.LANCZOS)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    cards = json.loads(META.read_text(encoding="utf-8"))
    for i, card in enumerate(cards):
        img = make_art(card)
        img.save(OUT / f"{card['id']}.webp", "WEBP", quality=86, method=6)
        print(f"[{i + 1:02d}/{len(cards)}] {card['id']} {card['name']}")
    # generic fallback
    fallback = dict(cards[0])
    fallback["id"] = "_fallback"
    fallback["name"] = "unknown"
    make_art(fallback).save(OUT / "_fallback.webp", "WEBP", quality=86, method=6)
    print("done")


if __name__ == "__main__":
    main()
