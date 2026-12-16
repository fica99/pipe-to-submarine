"""Makes the short sounds of the interactive model: src/sfx/*.mp3. Everything is synthesized, nothing is sampled.
Usage: python audio/demo.py"""
import pathlib, subprocess
import numpy as np
from synth import *

OUT = pathlib.Path(__file__).parent.parent / 'src' / 'sfx'; OUT.mkdir(exist_ok=True)


def save(name, y, db=-3.0, dur=None):
    y = stereo(y)
    if dur: y = y[:, :int(dur * SR)]
    k = min(y.shape[1], int(0.06 * SR)); y = y.copy(); y[:, -k:] *= np.linspace(1, 0, k) ** 2; y = norm(y, 10 ** (db / 20))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-ar', '44100', '-c:a', 'libmp3lame', '-q:a', '6', str(OUT / f'{name}.mp3')], input=y.T.astype(np.float32).tobytes(), check=True)


save('grab', room(add(metal(520, 0.35, decay=0.18, seed=21), bubbles(0.3, 8, 500, 1600, seed=22)[0], 0.03, 0.5), 0.5, 0.2), -9, 0.6)
save('snap', room(add(metal(210, 0.7, decay=0.35, seed=23), boom(140, 60, 0.3), 0.0, 0.8), 0.8, 0.22), -5, 1.0)
save('clang', room(metal(150, 1.8, decay=1.0, seed=24), 1.8, 0.3), -5, 2.0)
save('tick', norm(metal(900, 0.12, decay=0.06, seed=25)), -11)
save('pop', bubbles(0.05, 1, 420, 470, 2.5, seed=26), -6, 0.25)
save('splash', add(water(2.0, seed=27), bubbles(1.3, 70, 220, 1500, seed=28, shape=lambda u: 0.15 + 0.85 * u ** 1.5), 0.2, 0.5), -3)
save('blow', add(add(water(2.4, 60, 3500, 300, 29, 0.25, 0.9), bubbles(2.2, 170, 140, 900, seed=30), 0.0, 0.9), boom(70, 36, 0.8), 0.0, 0.5), -3)
save('hull', room(add(add(creak(0.7, 30, 60, seed=31), whoosh(0.6, 160, 700, seed=32)[0], 0, 0.5), metal(120, 0.9, decay=0.45, seed=33), 0.5, 0.7), 1.2, 0.25), -5, 1.7)
t = np.zeros((2, int(2.6 * SR)))
for i in range(64): u = i / 63; t = add(t, stereo(band(metal(260 + 260 * rng.random(), 0.12, decay=0.05, seed=40 + i), None, 1600)) * np.array([[1 - rng.random() * 0.6], [0.4 + rng.random() * 0.6]]), 0.15 + 2.1 * u ** 0.9 + rng.uniform(-0.03, 0.03), rng.uniform(0.35, 1))
save('tiles', t, -6)
b = np.zeros((2, int(4.3 * SR)))
for i in range(13): b = add(b, room(metal(150 * 2 ** (i / 13), 0.8, decay=0.35, seed=120 + i), 0.8, 0.25), 0.06 + i * 0.094, 0.55)
b = add(b, stereo(crackle(0.9, seed=50)), 0.9, 0.4); b = add(b, whoosh(0.9, 180, 1400, seed=51), 1.75, 0.6); b = add(b, room(add(metal(105, 1.4, decay=0.8, seed=52), boom(110, 45, 0.7), 0, 1), 1.4, 0.3), 2.75, 1.0); b = add(b, room(metal(230, 1.0, decay=0.5, seed=53), 1.0, 0.3), 3.6, 0.8)
save('build', b, -5)
c = add(boom(120, 26, 2.2, 7, 0.6), creak(0.9, 120, 18, seed=60), 0.0, 0.8)
for i in range(16): c = add(c, metal(90 + 420 * rng.random(), 0.8, decay=0.3, seed=70 + i), 0.02 + 0.8 * rng.random() ** 1.7, 0.45 * rng.random() + 0.15)
save('crush', add(room(c, 2.2, 0.28), bubbles(2.0, 160, 130, 900, seed=90, shape=lambda u: u ** 1.4), 0.15, 0.55), -1, 3.4)
save('ping', ping(), -5, 3.9)
print(*[f'{p.name} {p.stat().st_size // 1024}k' for p in sorted(OUT.glob('*.mp3'))])
