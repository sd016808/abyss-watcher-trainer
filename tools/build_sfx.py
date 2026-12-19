# -*- coding: utf-8 -*-
"""Generate small synthesized SFX WAV files for the Godot project."""
import numpy as np, wave, os, math
ROOT = r"D:\code\LostArkGame"
OUT = os.path.join(ROOT, "assets", "sfx")
os.makedirs(OUT, exist_ok=True)
SR = 22050
rng = np.random.default_rng(12345)

def save(name, x):
    x = np.asarray(x, dtype=np.float64)
    m = np.max(np.abs(x)) + 1e-9
    if m > 0.98:
        x = x * (0.98 / m)
    pcm = (np.clip(x, -1, 1) * 32767).astype(np.int16)
    with wave.open(os.path.join(OUT, name + ".wav"), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())

def t_arr(dur):
    return np.arange(int(SR * dur)) / SR

def env(n, attack=0.005, release=0.08, curve=1.0):
    a = max(1, int(SR * attack)); r = max(1, int(SR * release))
    e = np.ones(n)
    e[:min(a, n)] = np.linspace(0, 1, min(a, n)) ** 0.7
    r = min(r, n)
    e[-r:] *= np.linspace(1, 0, r) ** curve
    return e

def sweep(f0, f1, dur, wave_type="sine", vib=0.0):
    t = t_arr(dur); n = len(t)
    f = f0 * (f1 / f0) ** (t / max(dur, 1e-6))
    ph = 2 * np.pi * np.cumsum(f) / SR
    if wave_type == "sine": x = np.sin(ph)
    elif wave_type == "tri": x = 2 / np.pi * np.arcsin(np.sin(ph))
    elif wave_type == "saw": x = 2 * ((ph / (2 * np.pi)) % 1) - 1
    elif wave_type == "square": x = np.sign(np.sin(ph))
    else: x = np.sin(ph)
    if vib > 0:
        x *= 0.75 + 0.25 * np.sin(2 * np.pi * 7 * t)
    return x

def noise(dur, lo=None, hi=None):
    n = int(SR * dur); x = rng.normal(0, 1, n)
    if lo is not None or hi is not None:
        X = np.fft.rfft(x); fr = np.fft.rfftfreq(n, 1 / SR)
        if lo is not None: X[fr < lo] = 0
        if hi is not None: X[fr > hi] = 0
        x = np.fft.irfft(X, n)
    x /= np.max(np.abs(x)) + 1e-9
    return x

def mix(parts, dur):
    out = np.zeros(int(SR * dur))
    for start, sig, gain in parts:
        a = int(SR * start); b = min(len(out), a + len(sig))
        if a < len(out):
            out[a:b] += sig[: b - a] * gain
    return out

def echo(x, delay=0.09, decay=0.32, reps=2):
    out = np.zeros(len(x) + int(SR * delay * reps))
    out[:len(x)] += x
    for i in range(1, reps + 1):
        a = int(SR * delay * i)
        out[a:a + len(x)] += x * (decay ** i)
    return out

# dash: quick whoosh
n = int(SR * 0.18); t = t_arr(0.18)
w = noise(0.18, 500, 3500) * np.sin(np.pi * np.linspace(0, 1, n)) ** 0.8
tone = sweep(430, 950, 0.15, "sine") * env(int(SR * 0.15), 0.005, 0.1)
save("dash", mix([(0, w, 0.20), (0, tone, 0.16)], 0.2))

# dash deny
save("dash_deny", sweep(160, 100, 0.1, "tri") * env(int(SR * 0.1), 0.004, 0.07) * 0.3)

# shuriken throw
n = int(SR * 0.12)
save("throw", mix([(0, noise(0.12, 900, 3800)[:n] * env(n, 0.004, 0.1), 0.12), (0, sweep(700, 420, 0.1, "tri") * env(int(SR * 0.1), 0.003, 0.07), 0.1)], 0.14))

# golden awaken chime
parts = []
for i, f in enumerate([659.25, 987.77, 1318.51]):
    d = 0.42; s = sweep(f, f, d, "sine") * env(int(SR * d), 0.01, 0.3, 1.2)
    s2 = sweep(f, f, d, "tri") * env(int(SR * d), 0.01, 0.3, 1.2)
    parts.append((i * 0.055, s * 0.5 + s2 * 0.35, 0.25))
parts.append((0, noise(0.3, 3000, 8000) * env(int(SR * 0.3), 0.01, 0.25), 0.1))
save("gold", mix(parts, 0.75))

# charge start
save("charge_start", mix([(0, sweep(294, 440, 0.18, "tri") * env(int(SR * 0.18), 0.02, 0.1), 0.22), (0, noise(0.22, 150, 900) * env(int(SR * 0.22), 0.04, 0.15), 0.1)], 0.24))

# charge ticks (3)
for i, f in enumerate([466.16, 554.37, 659.25]):
    d = 0.09
    save(f"charge_tick{i+1}", sweep(f, f * 1.04, d, "tri") * env(int(SR * d), 0.003, 0.06) * 0.24)

# charge ready
d = 0.22
save("charge_ready", mix([(0, sweep(987.77, 1318.51, d, "tri") * env(int(SR * d), 0.004, 0.14), 0.28), (0, noise(0.2, 3500, 9000) * env(int(SR * 0.2), 0.005, 0.15), 0.1)], 0.24))

# charge cancel
save("charge_cancel", sweep(360, 200, 0.14, "tri") * env(int(SR * 0.14), 0.004, 0.08) * 0.26)

# shield throw (fire)
d = 0.22
save("shield_throw", mix([(0, noise(d, 500, 3600) * env(int(SR * d), 0.008, 0.16), 0.24), (0, sweep(300, 760, 0.16, "saw") * env(int(SR * 0.16), 0.005, 0.12), 0.12), (0.02, sweep(1500, 2100, 0.13, "sine") * env(int(SR * 0.13), 0.004, 0.1), 0.08)], 0.25))

# shield land clang
d = 0.22
save("shield_land", mix([(0, noise(d, 300, 1800) * env(int(SR * d), 0.004, 0.16), 0.18), (0, sweep(260, 120, 0.18, "tri") * env(int(SR * 0.18), 0.004, 0.12), 0.24), (0.01, sweep(920, 720, 0.18, "sine") * env(int(SR * 0.18), 0.004, 0.12), 0.08)], 0.24))

# block success
parts = []
for i, f in enumerate([880, 1174.66, 1567.98, 2093]):
    d = 0.35
    s = sweep(f, f, d, "sine") * env(int(SR * d), 0.004, 0.25, 1.2)
    s2 = sweep(f, f, d, "tri") * env(int(SR * d), 0.004, 0.25, 1.2)
    parts.append((i * 0.042, s * 0.55 + s2 * 0.3, 0.3 - i * 0.03))
parts.append((0, sweep(150, 68, 0.22, "sine") * env(int(SR * 0.22), 0.004, 0.15), 0.5))
parts.append((0, noise(0.22, 3000, 10000) * env(int(SR * 0.22), 0.005, 0.18), 0.1))
save("block", mix(parts, 0.65))

# block deny
save("block_deny", sweep(230, 150, 0.09, "tri") * env(int(SR * 0.09), 0.004, 0.06) * 0.26)

# pickup
d1, d2 = 0.15, 0.22
save("pickup", echo(mix([(0, sweep(698.46, 698.46, d1, "tri") * env(int(SR * d1), 0.004, 0.1), 0.26), (0.075, sweep(1046.5, 1046.5, d2, "tri") * env(int(SR * d2), 0.004, 0.16), 0.28), (0, noise(0.12, 3000, 8000) * env(int(SR * 0.12), 0.004, 0.09), 0.06)], 0.32), 0.08, 0.25, 1))

# hurt (shuriken hit)
d = 0.38
save("hurt", mix([(0, sweep(200, 62, 0.3, "sine") * env(int(SR * 0.3), 0.004, 0.22), 0.65), (0, noise(0.2, 300, 2200) * env(int(SR * 0.2), 0.004, 0.14), 0.3), (0.02, sweep(880, 440, 0.16, "tri") * env(int(SR * 0.16), 0.004, 0.1), 0.14)], 0.42))

# crowd control knockback
d = 0.42
save("cc", mix([(0, sweep(150, 48, 0.34, "sine") * env(int(SR * 0.34), 0.004, 0.25), 0.7), (0, noise(0.3, 80, 1200) * env(int(SR * 0.3), 0.004, 0.22), 0.36), (0, sweep(68, 42, 0.32, "saw") * env(int(SR * 0.32), 0.006, 0.2), 0.16), (0.02, sweep(1320, 660, 0.16, "tri") * env(int(SR * 0.16), 0.004, 0.1), 0.1)], 0.46))

# boss hit (big impact)
d = 0.8
parts = [(0, sweep(108, 36, 0.65, "sine") * env(int(SR * 0.65), 0.004, 0.45), 0.95),
         (0, noise(0.6, 60, 1500) * env(int(SR * 0.6), 0.004, 0.42), 0.5),
         (0, sweep(220, 55, 0.4, "saw") * env(int(SR * 0.4), 0.004, 0.28), 0.26),
         (0.02, sweep(1760, 1320, 0.28, "tri") * env(int(SR * 0.28), 0.004, 0.2), 0.1),
         (0.12, sweep(70, 44, 0.6, "saw") * env(int(SR * 0.6), 0.05, 0.35), 0.2)]
save("boss_hit", mix(parts, 0.9))

# death
d = 1.2
parts = [(0, sweep(300, 70, 1.0, "saw") * env(int(SR * 1.0), 0.01, 0.5), 0.3),
         (0.08, sweep(240, 58, 1.0, "saw") * env(int(SR * 1.0), 0.01, 0.5), 0.26),
         (0.16, sweep(400, 100, 0.8, "tri") * env(int(SR * 0.8), 0.01, 0.4), 0.22),
         (0, noise(1.0, 40, 1300) * env(int(SR * 1.0), 0.02, 0.55), 0.34),
         (0, sweep(65, 34, 0.95, "sine") * env(int(SR * 0.95), 0.004, 0.6), 0.6)]
save("death", mix(parts, 1.25))

# victory fanfare
parts = []
for i, f in enumerate([392, 523.25, 659.25, 783.99, 1046.5, 1318.51]):
    d = 1.1
    s1 = sweep(f, f, d, "tri") * env(int(SR * d), 0.012, 0.75, 1.2)
    s2 = sweep(f * 2, f * 2, d, "sine") * env(int(SR * d), 0.012, 0.7, 1.2)
    parts.append((i * 0.115, s1, 0.28 - i * 0.018))
    parts.append((i * 0.115 + 0.02, s2, 0.09 - i * 0.006))
parts.append((0, sweep(98, 49, 1.5, "sine") * env(int(SR * 1.5), 0.03, 0.9), 0.38))
parts.append((0.15, noise(1.1, 4200, 12000) * env(int(SR * 1.1), 0.15, 0.7), 0.06))
save("victory", echo(mix(parts, 1.9), 0.11, 0.18, 1) * 0.22)

# ui click
save("click", sweep(880, 1240, 0.06, "sine") * env(int(SR * 0.06), 0.003, 0.04) * 0.22)

print("sfx done:", len(os.listdir(OUT)))
