# -*- coding: utf-8 -*-
"""
Build the rectangular sand-swept stone hall background procedurally (original art).
Output: assets/bg_stage.png (1600x900)
"""
import cv2
import numpy as np
import os
import math

ROOT = r"D:\code\LostArkGame"
OUT = os.path.join(ROOT, "assets", "bg_stage.png")
WORK = os.path.join(ROOT, "assets", "ref", "work")
os.makedirs(WORK, exist_ok=True)

W, H = 1600, 900
# Playable room (logical coords shared with game.gd)
ROOM_X, ROOM_Y, ROOM_W, ROOM_H = 266, 88, 1068, 668
BORDER = 14
ARENA_X0, ARENA_Y0, ARENA_X1, ARENA_Y1 = 280, 102, 1320, 742

# ---------------------------------------------------------------------------
# 1) Procedural stone floor (original art, no video pixels)
# ---------------------------------------------------------------------------
rng0 = np.random.default_rng(4242)


def fbm(h, w, scales, seed):
    r = np.random.default_rng(seed)
    acc = np.zeros((h, w), np.float32)
    amp_total = 0.0
    for sc, amp in scales:
        small = r.random((max(2, h // sc), max(2, w // sc))).astype(np.float32)
        acc += cv2.resize(small, (w, h), interpolation=cv2.INTER_CUBIC) * amp
        amp_total += amp
    return acc / amp_total


n1 = fbm(ROOM_H, ROOM_W, [(96, 1.0), (32, 0.6), (8, 0.35), (2, 0.2)], 11)
base = np.array([40, 44, 50], np.float32)  # BGR warm charcoal stone
floor_f = np.ones((ROOM_H, ROOM_W, 3), np.float32) * base
floor_f *= (0.72 + 0.55 * n1)[..., None]

# flagstones: staggered rows, per-stone tint, dark seams with a light bevel
TILE_H = 74
yrow = 0
row = 0
seam = np.zeros((ROOM_H, ROOM_W), np.float32)
bevel = np.zeros((ROOM_H, ROOM_W), np.float32)
while yrow < ROOM_H:
    th = TILE_H
    off = (row % 2) * 48 + int(rng0.integers(-10, 10))
    x = -off
    while x < ROOM_W:
        tw = int(rng0.integers(82, 132))
        x0, x1 = max(0, x), min(ROOM_W, x + tw)
        y0, y1 = yrow, min(ROOM_H, yrow + th)
        if x1 > x0:
            tint = rng0.uniform(0.84, 1.14)
            warm = rng0.uniform(-4, 6)
            floor_f[y0:y1, x0:x1] *= tint
            floor_f[y0:y1, x0:x1, 2] += warm
            cv2.rectangle(seam, (x0, y0), (x1 - 1, y1 - 1), 1.0, 2)
            cv2.line(bevel, (x0 + 2, y0 + 2), (x1 - 3, y0 + 2), 1.0, 1)
            cv2.line(bevel, (x0 + 2, y0 + 2), (x0 + 2, y1 - 3), 1.0, 1)
        x += tw
    yrow += th
    row += 1
seam = cv2.GaussianBlur(seam, (0, 0), 0.9)
floor_f *= (1 - 0.62 * np.clip(seam, 0, 1))[..., None]
floor_f += (cv2.GaussianBlur(bevel, (0, 0), 0.6) * 10.0)[..., None]

# cracks
crack = np.zeros((ROOM_H, ROOM_W), np.uint8)
for k in range(26):
    px, py = rng0.uniform(0, ROOM_W), rng0.uniform(0, ROOM_H)
    ang = rng0.uniform(0, math.tau)
    pts = []
    for j in range(int(rng0.integers(6, 16))):
        pts.append((int(px), int(py)))
        ang += rng0.normal(0, 0.55)
        stepl = rng0.uniform(6, 16)
        px += math.cos(ang) * stepl
        py += math.sin(ang) * stepl
    cv2.polylines(crack, [np.array(pts, np.int32)], False, 255, 1, cv2.LINE_AA)
floor_f *= (1 - 0.45 * crack.astype(np.float32) / 255.0)[..., None]

# drifting sand patches (the hall is half-buried in sand)
sand = fbm(ROOM_H, ROOM_W, [(160, 1.0), (60, 0.5), (14, 0.25)], 77)
sand = np.clip((sand - 0.52) / 0.2, 0, 1) ** 1.4
sand_col = np.array([84, 112, 138], np.float32)  # BGR tan
floor_f = floor_f * (1 - sand[..., None] * 0.42) + sand_col * sand[..., None] * 0.42

floor = np.clip(floor_f, 0, 255).astype(np.uint8)

# ---------------------------------------------------------------------------
# 2) Original crimson rune circles inlaid in the floor
# ---------------------------------------------------------------------------
SS = 3
overlay = np.zeros((ROOM_H * SS, ROOM_W * SS, 4), np.uint8)
ccx, ccy = ROOM_W // 2, ROOM_H // 2
_center = [ccx, ccy]


def P(x, y):
    return (int(round((_center[0] + x) * SS)), int(round((_center[1] + y) * SS)))


def line(x1, y1, x2, y2, color=(62, 38, 158, 150), th=2.0):
    c = (color[0], color[1], color[2], color[3])
    cv2.line(overlay, P(x1, y1), P(x2, y2), c, max(1, int(round(th * SS))), cv2.LINE_AA)


def circle(x, y, r, color=(62, 38, 158, 165), th=2.0):
    cv2.circle(overlay, P(x, y), int(round(r * SS)), (color[0], color[1], color[2], color[3]), max(1, int(round(th * SS))), cv2.LINE_AA)


def poly(pts, color=(62, 38, 158, 165), th=2.0, close=True):
    arr = np.array([P(x, y) for x, y in pts], np.int32)
    cv2.polylines(overlay, [arr], close, (color[0], color[1], color[2], color[3]), max(1, int(round(th * SS))), cv2.LINE_AA)


def star(x, y, r, points, inner, color=(68, 42, 170, 175), th=2.0, rot=-math.pi / 2):
    pts = []
    for i in range(points * 2):
        a = rot + i * math.pi / points
        rr = r if i % 2 == 0 else inner
        pts.append((x + math.cos(a) * rr, y + math.sin(a) * rr))
    poly(pts, color, th)


# smaller satellite seals in the four quadrants (original geometric design)
for (qx, qy, qr) in [(-330, -170, 88), (330, -170, 88), (-330, 170, 88), (330, 170, 88)]:
    dim = (52, 32, 128, 120)
    circle(qx, qy, qr, dim, 1.6)
    circle(qx, qy, qr * 0.78, dim, 1.0)
    star(qx, qy, qr * 0.72, 6, qr * 0.36, dim, 1.4)
    circle(qx, qy, qr * 0.22, dim, 1.2)
# connecting arcs between seals and the centre
for (qx, qy) in [(-330, -170), (330, -170), (-330, 170), (330, 170)]:
    line(qx * 0.3, qy * 0.3, qx * 0.72, qy * 0.72, (52, 32, 128, 90), 1.2)

# dark translucent base to blend the patch zone
rad_mask = np.zeros((ROOM_H, ROOM_W, 4), np.uint8)
cv2.circle(rad_mask, (ccx, ccy), 132, (28, 18, 22, 150), -1, cv2.LINE_AA)
cv2.circle(rad_mask, (ccx, ccy), 164, (28, 18, 22, 70), -1, cv2.LINE_AA)
rad_mask = cv2.resize(rad_mask, (ROOM_W, ROOM_H), interpolation=cv2.INTER_AREA)  # alpha only matters

# big rings
for r, th in [(133, 2.0), (120, 1.6), (108, 1.2), (95, 1.8), (62, 1.4), (41, 1.6)]:
    circle(0, 0, r, th=th)
# radial ticks
for i in range(48):
    a = i * math.tau / 48
    r1 = 121 if i % 3 else 114
    r2 = 131
    line(math.cos(a) * r1, math.sin(a) * r1, math.cos(a) * r2, math.sin(a) * r2, th=1.2)
# 8 point star + rotated square
star(0, 0, 98, 8, 42, th=2.2, rot=-math.pi / 2)
poly([(math.cos(math.pi / 4 + i * math.pi / 2) * 62, math.sin(math.pi / 4 + i * math.pi / 2) * 62) for i in range(4)], th=1.8)
# little diamonds on cardinal points
for i in range(8):
    a = i * math.tau / 8 - math.pi / 2
    px, py = math.cos(a) * 74, math.sin(a) * 74
    star(px, py, 6, 4, 2.2, th=1.3, rot=a)
# outer notches
for i in range(16):
    a = i * math.tau / 16 + 0.1
    px, py = math.cos(a) * 138, math.sin(a) * 138
    star(px, py, 5, 4, 1.8, th=1.4, rot=a)

# downsample overlay and alpha composite
overlay = cv2.resize(overlay, (ROOM_W, ROOM_H), interpolation=cv2.INTER_AREA)
oa = overlay[..., 3:4].astype(np.float32) / 255.0
ob = overlay[..., :3].astype(np.float32)
# glow: blur layer additive
glow = cv2.GaussianBlur(ob * oa, (0, 0), 3.2)
floor_f = floor.astype(np.float32)
floor_f = floor_f + glow * 0.24
# blend crisp lines (screen-like)
floor_f = floor_f * (1 - oa * 0.62) + (ob * 0.82 + floor_f * 0.3) * oa * 0.62
floor = np.clip(floor_f, 0, 255).astype(np.uint8)

# darken edges of floor a little to seat it into the room
yy, xx = np.mgrid[0:ROOM_H, 0:ROOM_W].astype(np.float32)
nx = (xx / (ROOM_W - 1) - 0.5) * 2
ny = (yy / (ROOM_H - 1) - 0.5) * 2
edge = np.clip((np.maximum(np.abs(nx) / 0.95, np.abs(ny) / 0.95) - 0.62) / 0.38, 0, 1)
floor = (floor.astype(np.float32) * (1 - edge[..., None] * 0.34)).astype(np.uint8)

cv2.imwrite(os.path.join(WORK, "floor_clean.png"), floor)

# ---------------------------------------------------------------------------
# 3) Compose the 1600x900 stage: dark gothic interior, stone frame, floor.
#    (OpenCV uses BGR; helper C(r,g,b) converts.)
# ---------------------------------------------------------------------------
def C(r, g, b):
    return (b, g, r)

rng = np.random.default_rng(20261219)
bg = np.zeros((H, W, 3), np.float32)

# ambient backdrop: procedural dark stone (no video pixels)
amb_n = fbm(H, W, [(120, 1.0), (40, 0.5), (10, 0.25)], 5)
bg = (np.array([9, 10, 12], np.float32) + (amb_n * 16.0)[..., None]).astype(np.float32)


def add_glow(img, cx, cy, rx, ry, color, strength):
    yy2, xx2 = np.mgrid[0:H, 0:W].astype(np.float32)
    d = ((xx2 - cx) / rx) ** 2 + ((yy2 - cy) / ry) ** 2
    g = np.exp(-d * 2.0) * strength
    for c in range(3):
        img[..., c] += g * color[c]
    return img


# crimson smoulder at the sides, warm torchlight around the room
bg = add_glow(bg, 92, 480, 360, 560, C(118, 24, 24), 0.42)
bg = add_glow(bg, 1508, 480, 360, 560, C(118, 24, 24), 0.42)
bg = add_glow(bg, 800, 430, 720, 520, C(110, 64, 38), 0.25)

# stone-block masonry seams in the margins
for y in range(36, 900, 70):
    cv2.line(bg, (0, y), (262, y), C(30, 24, 21), 1, cv2.LINE_AA)
    cv2.line(bg, (1338, y), (1600, y), C(30, 24, 21), 1, cv2.LINE_AA)
for x in [74, 152, 157, 1440, 1448, 1528]:
    cv2.line(bg, (x, 0), (x, 900), C(27, 22, 20), 1, cv2.LINE_AA)


def arch(cx, base_y, w, h, col, th=2):
    pts_l, pts_r = [], []
    for i in range(22):
        t = i / 21.0
        ox = (0.5 - 0.5 * math.cos(t * math.pi)) * w * 0.5
        oy = -h * (0.55 * (1 - (1 - t) ** 1.8) + 0.45 * t)
        pts_l.append((int(cx - ox), int(base_y + oy)))
        pts_r.append((int(cx + ox), int(base_y + oy)))
    cv2.polylines(bg, [np.array(pts_l, np.int32)], False, col, th, cv2.LINE_AA)
    cv2.polylines(bg, [np.array(pts_r, np.int32)], False, col, th, cv2.LINE_AA)
    for sx in (-w // 2, w // 2):
        cv2.line(bg, (cx + sx, base_y), (cx + sx, base_y - 330), col, th, cv2.LINE_AA)
    # small finial
    cv2.circle(bg, (cx, int(base_y - h - 320)), 5, col, th, cv2.LINE_AA)


arch(132, 780, 154, 430, C(58, 43, 34), 2)
arch(1468, 780, 154, 430, C(58, 43, 34), 2)
arch(132, 780, 100, 300, C(38, 29, 24), 1)
arch(1468, 780, 100, 300, C(38, 29, 24), 1)

bg = np.clip(bg, 0, 255).astype(np.uint8)

# ---------------------------------------------------------------------------
# 4) Stone frame / cornices around the room
# ---------------------------------------------------------------------------
FX0, FY0, FX1, FY1 = 254, 76, 1346, 834

# soft drop shadow around the frame
shadow = np.zeros((H, W), np.float32)
cv2.rectangle(shadow, (FX0 - 30, FY0 - 22), (FX1 + 30, FY1 + 34), 1.0, -1)
shadow = cv2.GaussianBlur(shadow, (0, 0), 28) * 0.86
bg = (bg.astype(np.float32) * (1 - shadow[..., None])).astype(np.uint8)

# frame base + bevels (dark bronze / weathered stone)
cv2.rectangle(bg, (FX0, FY0), (FX1, FY1), C(19, 14, 12), -1)
cv2.rectangle(bg, (FX0, FY0), (FX1, FY1), C(82, 62, 41), 2, cv2.LINE_AA)
cv2.rectangle(bg, (FX0 + 3, FY0 + 3), (FX1 - 3, FY1 - 3), C(48, 36, 26), 2, cv2.LINE_AA)
cv2.rectangle(bg, (FX0 + 7, FY0 + 7), (FX1 - 7, FY1 - 7), C(9, 8, 8), 3, cv2.LINE_AA)
cv2.rectangle(bg, (FX0 + 11, FY0 + 11), (FX1 - 11, FY1 - 11), C(52, 39, 28), 1, cv2.LINE_AA)
# inner fillet around the floor
cv2.rectangle(bg, (ROOM_X - 2, ROOM_Y - 2), (ROOM_X + ROOM_W + 1, ROOM_Y + ROOM_H + 1), C(132, 98, 58), 2, cv2.LINE_AA)
cv2.rectangle(bg, (ROOM_X - 5, ROOM_Y - 5), (ROOM_X + ROOM_W + 4, ROOM_Y + ROOM_H + 4), C(42, 31, 21), 1, cv2.LINE_AA)

# put the extracted + patched floor
bg[ROOM_Y:ROOM_Y + ROOM_H, ROOM_X:ROOM_X + ROOM_W] = floor

# inner shadow at floor edges (cast by the walls)
sh = np.zeros((ROOM_H, ROOM_W), np.float32)
sh[:, :20] = np.linspace(0.55, 0, 20)
sh[:, -20:] = np.linspace(0, 0.55, 20)
sh[:20, :] += np.linspace(0.5, 0, 20)[:, None]
sh[-20:, :] += np.linspace(0, 0.58, 20)[:, None]
sh = np.clip(sh, 0, 0.84)[..., None]
region = bg[ROOM_Y:ROOM_Y + ROOM_H, ROOM_X:ROOM_X + ROOM_W].astype(np.float32)
bg[ROOM_Y:ROOM_Y + ROOM_H, ROOM_X:ROOM_X + ROOM_W] = (region * (1 - sh)).astype(np.uint8)

# corner bosses (dark bronze diamonds with a tiny crimson gem)
for cx, cy in [(FX0 + 17, FY0 + 17), (FX1 - 17, FY0 + 17), (FX0 + 17, FY1 - 17), (FX1 - 17, FY1 - 17)]:
    cv2.circle(bg, (cx, cy), 18, C(13, 10, 9), -1, cv2.LINE_AA)
    cv2.circle(bg, (cx, cy), 18, C(132, 100, 59), 2, cv2.LINE_AA)
    cv2.circle(bg, (cx, cy), 12, C(35, 26, 19), -1, cv2.LINE_AA)
    cv2.circle(bg, (cx, cy), 12, C(196, 150, 89), 1, cv2.LINE_AA)
    pts = np.array([[cx, cy - 6], [cx + 6, cy], [cx, cy + 6], [cx - 6, cy]], np.int32)
    cv2.fillPoly(bg, [pts], C(92, 30, 36), cv2.LINE_AA)
    cv2.polylines(bg, [pts], True, C(240, 184, 118), 1, cv2.LINE_AA)

# north cornice above the floor: gothic stone dentils
nx0, nx1 = FX0 + 27, FX1 - 27
for x in range(nx0, nx1 - 13, 27):
    pts = np.array([[x, FY0 + 1], [x + 13, FY0 + 14], [x + 27, FY0 + 1]], np.int32)
    cv2.fillPoly(bg, [pts], C(38, 29, 22), cv2.LINE_AA)
    cv2.polylines(bg, [pts], True, C(92, 70, 46), 1, cv2.LINE_AA)
    cv2.line(bg, (x + 13, FY0 + 8), (x + 13, FY0 + 14), C(14, 11, 9), 2, cv2.LINE_AA)

# ---------------------------------------------------------------------------
# 5) South parapet: carved gothic balustrade below the floor
# ---------------------------------------------------------------------------
PY0, PY1 = ROOM_Y + ROOM_H, FY1
bg_arr = bg
for y in range(PY0, PY1):
    t = (y - PY0) / max(1, PY1 - PY0)
    col = np.array([16, 19, 26], np.float32) * (1 - t) + np.array([7, 8, 9], np.float32) * t  # BGR
    bg_arr[y, FX0:FX1 + 1] = col.astype(np.uint8)

bx0, bx1 = FX0 + 22, FX1 - 22
step = 45
for i, x in enumerate(range(bx0, bx1 - step + 1, step)):
    pts = np.array([[x + 4, PY0 + 10], [x + step // 2, PY0 + 5], [x + step - 4, PY0 + 10],
                    [x + step - 5, PY0 + 39], [x + step // 2, PY0 + 49], [x + 5, PY0 + 39]], np.int32)
    cv2.fillPoly(bg_arr, [pts], C(15, 12, 11), cv2.LINE_AA)
    cv2.polylines(bg_arr, [pts], True, C(86, 65, 43), 1, cv2.LINE_AA)
    cv2.line(bg_arr, (x + step // 2, PY0 + 7), (x + step // 2, PY0 + 45), C(48, 37, 28), 1, cv2.LINE_AA)
    cv2.circle(bg_arr, (x + step // 2, PY0 + 21), 2, C(172, 128, 72), -1, cv2.LINE_AA)
    # small flanking leaves
    for sx in (-1, 1):
        cv2.line(bg_arr, (x + step // 2 + sx * 12, PY0 + 20), (x + step // 2 + sx * 7, PY0 + 30), C(66, 50, 34), 1, cv2.LINE_AA)

cv2.line(bg_arr, (FX0, PY0 + 1), (FX1, PY0 + 1), C(142, 108, 64), 2, cv2.LINE_AA)
cv2.line(bg_arr, (FX0, PY0 + 5), (FX1, PY0 + 5), C(45, 34, 25), 2, cv2.LINE_AA)
cv2.line(bg_arr, (FX0, PY1 - 2), (FX1, PY1 - 2), C(69, 52, 35), 2, cv2.LINE_AA)

# gothic pilasters on the outer frame (repeating bronze diamonds)
for x in [FX0 + 16, FX1 - 16]:
    for y in range(FY0 + 44, PY0 - 14, 46):
        pts = np.array([[x, y - 9], [x + 7, y], [x, y + 9], [x - 7, y]], np.int32)
        cv2.fillPoly(bg_arr, [pts], C(46, 34, 24), cv2.LINE_AA)
        cv2.polylines(bg_arr, [pts], True, C(128, 96, 58), 1, cv2.LINE_AA)
        cv2.circle(bg_arr, (x, y), 1, C(214, 168, 102), -1, cv2.LINE_AA)

# top/bottom cinematic darkening so HUD reads clearly
grad_top = np.clip(1 - np.linspace(0, 1, 100) / 0.6, 0, 1) ** 1.25
bg_arr[0:100] = (bg_arr[0:100].astype(np.float32) * (1 - grad_top[:, None, None] * 0.66)).astype(np.uint8)
grad_bot = np.clip((np.linspace(0, 1, 92) - 0.1) / 0.9, 0, 1) ** 1.1
bg_arr[H - 92:H] = (bg_arr[H - 92:H].astype(np.float32) * (1 - grad_bot[:, None, None] * 0.76)).astype(np.uint8)

# gentle vignette on far left/right
side = np.clip((np.abs(np.linspace(-1, 1, W)) - 0.74) / 0.26, 0, 1)[None, :, None]
bg_arr = (bg_arr.astype(np.float32) * (1 - side * 0.48)).astype(np.uint8)

# fine grain to unify the floor with the drawn frame
grain = rng.normal(0, 3.0, (H, W, 1)).astype(np.float32)
bg_arr = np.clip(bg_arr.astype(np.float32) + grain, 0, 255).astype(np.uint8)

cv2.imwrite(OUT, bg_arr)
cv2.imwrite(os.path.join(WORK, "bg_preview.jpg"), bg_arr, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
print("wrote", OUT, "floor center", (ccx, ccy))

