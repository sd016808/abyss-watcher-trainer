"""Bake the smoky whirlwind shuriken sprites (white + gold) so the game draws one
rotated texture per disc instead of ~25 anti-aliased arcs.
Texture: 192x192, centre (96,96); disc radius 45 px (= SHURIKEN_R / GOLD_R)."""
import numpy as np, cv2, sys
S = 192; C = S / 2; R = 45.0
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
dx, dy = xx - C + 0.5, yy - C + 0.5
rad = np.sqrt(dx * dx + dy * dy); ang = np.arctan2(dy, dx)

def build(base, gold):
    col = np.zeros((S, S, 3), np.float32); alpha = np.zeros((S, S), np.float32)
    def over(a, c):
        nonlocal col, alpha
        a = np.clip(a, 0, 1)
        out_a = a + alpha * (1 - a)
        col = (np.array(c, np.float32)[None, None, :] * a[..., None] + col * (alpha * (1 - a))[..., None]) / np.maximum(out_a, 1e-6)[..., None]
        alpha = out_a
    base = np.array(base, np.float32)
    # soft haze
    hz = R * (1.8 if gold else 1.3)
    over(np.exp(-(rad / hz) ** 2 * 2.2) * (0.55 if gold else 0.32), base)
    # dim body
    over((rad <= R * 1.05) * 0.32, base * 0.56)
    # swirl bands (5 layers x 2 arms, plus bright tips)
    for layer in range(5):
        lr = R * (0.35 + 0.15 * layer); w = 4.5 - layer * 0.5; la = 0.25 + 0.12 * layer
        for k in range(2):
            a0 = k * np.pi + layer * 0.9
            d_ang = np.mod(ang - a0, 2 * np.pi)
            ring = np.clip(1 - np.abs(rad - lr) / (w * 0.5 + 0.6), 0, 1)
            over(ring * (d_ang <= 2.1) * la, base)
            over(np.clip(1 - np.abs(rad - lr) / 1.6, 0, 1) * ((d_ang >= 1.6) & (d_ang <= 2.1)) * min(1, la * 1.4), (1, 1, 1))
    # rim + outer partial ring + dark hub
    over(np.clip(1 - np.abs(rad - R) / 1.6, 0, 1) * 0.55, (1, 1, 1))
    over(np.clip(1 - np.abs(rad - (R + 4)) / 2.0, 0, 1) * (np.mod(ang, 2 * np.pi) <= 3.6) * 0.35, base)
    over(np.clip((R * 0.2 - rad) / 1.2 + 0.5, 0, 1) * 0.8, base * 0.3)
    if gold:
        for k in range(12):
            a1 = k * 2 * np.pi / 12
            over(np.clip(1 - np.abs(rad - (R + 10)) / 1.6, 0, 1) * (np.mod(ang - a1, 2 * np.pi) <= 0.26) * 0.68, (1.0, 0.91, 0.65))
    img = np.dstack([col[..., 2], col[..., 1], col[..., 0], alpha]) * 255
    return np.clip(img, 0, 255).astype(np.uint8)

out = sys.argv[1]
cv2.imwrite(out + "/disc_white.png", build((0.86, 0.9, 0.95), False))
cv2.imwrite(out + "/disc_gold.png", build((1.0, 0.8, 0.36), True))
print("ok")
