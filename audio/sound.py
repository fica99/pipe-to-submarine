"""The sound of the film: the voice, the music cut to the picture, and the noises of the things you see.
Usage: python audio/sound.py <out.wav>     (needs audio/work/voice and audio/work/music, see film/CREDITS.md)
Times follow src/plan.js and src/film.js."""
import sys, re, json, pathlib
import numpy as np, soundfile as sf, librosa, pyloudnorm as pyln
from scipy.ndimage import uniform_filter1d, minimum_filter1d, maximum_filter1d
from synth import *

ROOT = pathlib.Path(__file__).parent; WORK = ROOT / 'work'; DUR = 96.0; N = int(SR * DUR); BEAT = 60 / 119.86; FIRST = 0.06
music, fx, voice = (np.zeros((2, N)) for _ in range(3))


def put(bus, y, at, db=0.0, pan=0.0, fin=0.0, fout=0.0):
    y = stereo(y).copy(); n = y.shape[1]
    if fin: k = min(n, int(fin * SR)); y[:, :k] *= np.sin(np.linspace(0, np.pi / 2, k)) ** 2
    if fout: k = min(n, int(fout * SR)); y[:, -k:] *= np.cos(np.linspace(0, np.pi / 2, k)) ** 2
    i = int(round(at * SR)); a, b = max(0, i), min(N, i + n)
    if b > a: bus[:, a:b] += y[:, a - i:b - i] * 10 ** (db / 20) * np.array([min(1, 1 - pan), min(1, 1 + pan)])[:, None]


# ---------------------------------------------------------------- music: pieces of one track, beat on beat
track, _ = librosa.load(WORK / 'music' / 'deep-8.flac', sr=SR, mono=False)
def tune(f0, f1, b0, db=0.0, lo=None, tail=0.012):
    """Film beats f0..f1 (a beat is 0.5 s) play the track from its beat b0."""
    t = np.arange(int(-0.012 * SR), int(((f1 - f0) * 0.5 + tail) * SR)) / SR; at = (FIRST + b0 * BEAT + t * BEAT / 0.5) * SR
    y = np.stack([np.interp(at, np.arange(len(c)), c) for c in track])
    if lo: y = band(y, None, lo)
    put(music, y, f0 * 0.5 + t[0], db, fin=0.012, fout=max(0.012, tail * 0.9))
tune(0, 28, 4, 4)                # the crane, the dive: plucks alone
tune(28, 46, 32)                 # 14 s: the pipe folds, the drums come in; ribs, titanium, 400 meters
tune(46, 56, 102, 5, lo=1800)    # 23 s: inside the tube everything is dull
tune(56, 70, 64, 1)              # the second hull, the water
tune(70, 72, 126, 3)
tune(72, 78, 128, 1.5)           # 36 s: out of the sea
tune(78, 86, 80)                 # a diesel that cannot breathe
tune(86, 101, 140, -1)           # the reactor
tune(101, 111, 40, 0.5)          # loud
tune(111, 120, 98, 4, tail=1.2)  # quiet; then nothing at all
tune(132, 140, 112, 0, lo=2400)  # under the drawing of the sonar
tune(140, 158, 64, 0.5)          # air, water, the house tour
tune(158, 164, 82, 0.5)
tune(164, 168, 124, 3)
tune(168, 188, 128, 2)           # 84 s: nine letters
tune(188, 192, 186, 3)

# ---------------------------------------------------------------- voice
plan = (ROOT.parent / 'src' / 'plan.js').read_text(encoding='utf-8'); START = {k: float(v) for k, v in re.findall(r'(\w+): ([\d.]+)', re.search(r'VOICE = \{(.*?)\}', plan).group(1))}
for line in json.loads((ROOT.parent / 'src' / 'lines.json').read_text(encoding='utf-8')):
    y, sr = sf.read(WORK / 'voice' / f"{line['id']}.wav"); y = librosa.resample(y if y.ndim == 1 else y.mean(1), orig_sr=sr, target_sr=SR); y = band(y, 75, None); y = y + 0.22 * band(y, 3200, 9000)  # a little more clarity
    e = np.sqrt(uniform_filter1d(y ** 2, int(0.12 * SR))); y = y * np.minimum(1.8, (0.11 / np.maximum(e, 0.02)) ** 0.42)                                                             # even level
    put(voice, y, START[line['id']], 0, fin=0.004, fout=0.02)

# ---------------------------------------------------------------- noises
def hit(y, t, db=0.0, pan=0.0): y = stereo(y); p = int(np.argmax(np.abs(y[:, :int(0.4 * SR)]).max(0))); put(fx, y, t - p / SR, db, pan, fout=0.04)
def run(y, t, db=0.0, pan=0.0, fin=0.05, fout=0.2): put(fx, y, t, db, pan, fin, fout)
R = np.random.default_rng(3)
def clang(t, f=150, db=-10, pan=0.0, d=1.2, wet=0.3, decay=0.7): hit(room(metal(f, d, decay=decay, seed=int(f)), 1.6, wet, seed=int(f)), t, db, pan)
def pop(t, db=-14, pan=0.0, f=430): put(fx, bubbles(0.04, 1, f, f * 1.1, 2.5, seed=int(f + t * 10)), t, db, pan)

# 1. the pipe
run(crackle(0.75, 420, 1), 0.32, -11, -0.3, 0.01, 0.15); run(crackle(0.6, 380, 2), 0.45, -13, 0.35, 0.01, 0.15); clang(0.42, 118, -9, d=1.8, decay=1.1); run(creak(1.2, 14, 22, seed=100), 0.95, -22)
clang(2.2, 300, -13, 0.2, 0.5); run(whoosh(0.9, 900, 240, 0.8, seed=101), 2.25, -13)
HIT = 2.2 + np.sqrt(2 * 6.6 / 17); hit(add(add(water(2.4, seed=102), boom(105, 34, 1.5), 0, 0.9), bubbles(2.0, 150, 160, 1300, seed=103, shape=lambda u: 0.1 + 0.9 * u ** 1.6), 0.25, 0.55), HIT, -2)
for i, t in enumerate([3.46, 3.5, 3.55, 3.6, 3.63, 3.67, 3.72, 3.76, 3.8]): hit(water(0.5, 200, 5000, 900, 110 + i, fall=6), t, -17, 0.5 * (-1) ** i)
run(room(hum(10.6, 46, seed=104), 2, 0.3), 3.6, -25, fin=1.2, fout=0.1); run(bubbles(2.2, 60, 300, 1500, seed=105), 4.2, -22)
for t, f0, f1, d, db in [(8.9, 16, 30, 1.0, -22), (10.2, 18, 40, 1.1, -18), (11.55, 24, 60, 0.7, -12), (12.7, 24, 80, 1.15, -9)]: run(room(creak(d, f0, f1, seed=int(t * 10)), 1.4, 0.35), t, db)
clang(11.62, 92, -8, -0.2, 0.9); clang(12.77, 84, -5, 0.2, 1.2); run(bubbles(0.8, 40, 400, 1600, seed=106), 12.8, -17)
run(whoosh(0.8, 120, 900, 0.95, seed=107), 13.25, -13, fout=0.02)
c = add(boom(130, 25, 2.6, 7, 0.7), creak(0.9, 130, 16, seed=108), 0.0, 0.8)
for i in range(20): c = add(c, metal(80 + 420 * R.random(), 0.9, decay=0.35, seed=200 + i), 0.01 + 0.8 * R.random() ** 1.8, 0.2 + 0.45 * R.random())
hit(add(room(c, 2.6, 0.3), bubbles(2.4, 220, 110, 900, seed=109, shape=lambda u: u ** 1.5), 0.12, 0.6), 14.0, 1)
for i, t in enumerate([14.05, 14.13, 14.2, 14.27]): clang(t, [210, 250, 180, 300][i], -13, -0.4 + i * 0.27, 0.5)
run(creak(1.6, 30, 12, seed=111), 14.9, -18)
# 2. titanium
for i in range(13): clang(16.92 + i * 0.154, 150 * 2 ** (i / 12), -11 + 0.15 * i, -0.5 + i / 12, 0.8, 0.25, 0.4)
run(crackle(1.7, 360, 3), 18.65, -13, 0.1); clang(20.38, 96, -8, d=1.8, decay=1.2)
for i, t in enumerate([20.85, 20.92, 20.99, 21.06]): hit(add(boom(120, 48, 0.5), metal(170 + 30 * i, 0.9, decay=0.5, seed=130 + i), 0, 0.6), t, -6, -0.35 + i * 0.23)
run(room(hum(7.3, 38, seed=112), 2, 0.4), 20.8, -19, fin=0.8, fout=0.3); run(whoosh(1.6, 90, 420, 0.8, seed=113), 20.6, -14)
for t, f0, f1, d, db in [(21.6, 14, 24, 1.2, -13), (23.5, 10, 22, 1.4, -12), (24.8, 12, 20, 1.0, -17), (25.95, 14, 46, 1.1, -7)]: run(room(creak(d, f0, f1, (120, 210, 330, 560), seed=int(t * 10)), 2.2, 0.45), t, db)
hit(metal(330, 0.6, (1, 2, 3, 4), 0.25, 0.4, 114), 26.15, -17); run(whoosh(0.5, 400, 160, 0.5, seed=115), 26.1, -15)
# 3. ballast
for t, f in [(28.62, 110), (28.98, 135), (29.25, 150), (29.62, 105)]: run(whoosh(0.4, 200, 800, 0.85, seed=int(f)), t - 0.36, -17); clang(t, f, -7, d=1.2, decay=0.6)
for i in range(4): hit(metal(1250 * 2 ** (i * 3 / 12), 0.9, (1, 2.7, 5.1), 0.5, 0.35, 140 + i), 29.36 + i * 0.08, -19, -0.3 + i * 0.2)
clang(30.0, 190, -13, d=0.5); run(creak(0.6, 30, 55, seed=116), 30.0, -19)
run(add(water(3.0, 70, 2600, 500, 117, 0.7, 0.6), bubbles(2.8, 260, 130, 800, seed=118), 0, 1.0), 30.3, -10, fin=0.4, fout=0.7); run(hum(3.4, 50, seed=119), 30.8, -26, fin=0.8, fout=0.5)
run(add(water(2.3, 60, 4200, 1500, 120, 0.1, 0.25), bubbles(2.2, 420, 160, 1400, seed=121), 0, 0.9), 33.68, -9, fin=0.06, fout=0.15); run(whoosh(1.9, 100, 2200, 0.97, seed=122), 34.0, -7, fout=0.02)
hit(add(add(water(2.2, seed=123), boom(110, 36, 1.2), 0, 1), water(1.6, 300, 9000, 1500, 124, 0.05, 1.6), 0.2, 0.5), 35.9, -1)
for i in range(3): run(whoosh(0.45, 300, 1500, 0.7, seed=125 + i), 35.95 + i * 0.09, -13, -0.4 + i * 0.4); clang(36.62 + i * 0.09, 220 * 2 ** (i * 4 / 12), -14, -0.4 + i * 0.4, 0.9)
run(band(water(1.6, 500, 9000, 2500, 128, 0.3, 0.8), 600, None), 36.5, -19)
hit(add(add(water(2.6, seed=129), boom(95, 28, 1.8), 0, 1.1), bubbles(1.6, 120, 160, 1100, seed=130), 0.3, 0.5), 37.95, 0)
# 4. power
run(room(hum(5.4, 50, seed=131), 1.5, 0.25), 39.0, -24); run(whoosh(0.45, 900, 250, 0.8, seed=132), 39.95, -15); clang(40.2, 88, -6, d=0.8)
for i in range(13): d = i * 0.095 + 0.0022 * i ** 2.1; hit(add(boom(95, 52, 0.12), band(R.standard_normal(int(0.07 * SR)), 300, 2500) * np.exp(-T(0.07) * 50), 0, 0.5), 40.3 + d, -9 - 0.5 * i)
run(whoosh(0.8, 300, 90, 0.2, seed=133), 41.65, -14); clang(43.18, 130, -15, d=0.4); run(whoosh(0.5, 200, 900, 0.6, seed=134), 43.15, -14)
clang(43.9, 74, -3, d=1.8, decay=1.0); hit(boom(85, 36, 0.9), 43.9, -5)
for i in range(4): clang(43.62 + i * 0.07, 190 + 25 * i, -15, -0.3 + i * 0.2, 0.5)
hit(metal(95, 0.5, (1, 2, 3, 5), 0.2, 0.7, 135), 44.35, -8); hit(boom(70, 40, 0.8), 44.4, -6); run(room(hum(17.2, 60, (1, 2, 3, 5, 7), seed=136), 2, 0.3), 44.4, -24, fin=0.6, fout=0.8)
run(band(water(3.2, 500, 8000, 3000, 137, 0.4, 0.5), 700, None), 44.8, -21); run(bubbles(3.0, 190, 180, 700, seed=138), 44.8, -16)
run(spin(4.2, 45, 420, 139), 46.6, -15, fin=0.3, fout=0.8); run(band(water(2.4, 900, 9000, 4000, 140, 0.5, 0.4), 1200, None), 47.0, -24)
# 5. noise and silence
run(churn(8.4, 6.5, 141), 48.6, -13, -0.3, 0.8, 1.6); run(churn(4.8, 6.5, 142), 51.2, -10, -0.2, 0.5, 1.2)
for i in range(4): hit(add(boom(120, 50, 0.6), metal(105 + 10 * i, 0.7, decay=0.3, seed=143 + i), 0, 0.5), 51.98 + i * 0.06, -7, -0.35 + i * 0.22)
for i in range(13): run(whoosh(0.5, 70, 260, 0.35, seed=150 + i), 51.5 + i * 0.2917, -19, -0.3)
for i in range(120): u = i / 119; hit(band(metal(240 + 320 * R.random(), 0.1, decay=0.045, seed=300 + i), None, 1500), 55.5 + 2.5 * u ** 0.95 + R.uniform(-0.03, 0.03), -18 + R.uniform(-5, 2), R.uniform(-0.7, 0.7))
run(whoosh(2.0, 250, 1400, 0.5, seed=170), 55.2, -17); hit(boom(90, 45, 0.5), 56.3, -11)
run(whoosh(0.6, 700, 180, 0.3, seed=171), 56.95, -15, -0.4); run(whoosh(0.7, 180, 800, 0.85, seed=172), 57.2, -14, -0.3); clang(57.9, 240, -13, -0.2, 1.6, 0.4, 0.9)
run(band(churn(3.6, 1.6, 173), None, 380), 58.0, -23, -0.2, 0.6, 1.4); hit(boom(60, 32, 1.6), 61.9, -9)
# 6. sonar
run(room(hum(8.4, 34, seed=174), 2.5, 0.5), 61.8, -27, fin=1.5, fout=0.6); put(fx, ping(1180), 64.66, -3); put(fx, ping(1180), 67.3, -8, 0.15)
for i in range(26): pop(64.9 + i * 0.085 + R.uniform(-0.02, 0.02), -26 + R.uniform(-3, 2), R.uniform(-0.8, 0.8), 700 + 900 * R.random())
t = T(2.6); run(room(np.sin(2 * np.pi * np.cumsum(150 + 70 * np.sin(2 * np.pi * 0.42 * t) + 26 * np.sin(2 * np.pi * 1.3 * t)) / SR) * np.sin(np.pi * t / 2.6) ** 1.5 + 0.3 * np.sin(2 * np.pi * np.cumsum(300 + 140 * np.sin(2 * np.pi * 0.42 * t)) / SR) * np.sin(np.pi * t / 2.6) ** 2, 3.2, 0.7, 80, 1400, 175), 66.3, -11, 0.2, 0.2, 0.5)  # the whale
# 7. air, home
run(room(hum(12.6, 60, (1, 2, 3, 5), seed=176), 1.5, 0.3), 69.8, -26, fin=0.3, fout=0.8); run(bubbles(4.6, 300, 240, 900, seed=177), 70.1, -17); run(bubbles(2.2, 150, 600, 2200, seed=178), 70.4, -19)
for i in range(3): pop(70.75 + i * 0.12, -10, -0.3 + i * 0.3, 330 * 2 ** (i * 4 / 12))
run(bubbles(1.4, 120, 400, 1800, seed=179, shape=lambda u: u ** 0.7), 74.15, -14)
for t0, f in [(76.35, 260), (77.2, 200), (77.95, 300)]: run(whoosh(0.32, 300, 1200, 0.7, seed=int(f)), t0, -17)
run(band(water(1.5, 1200, 9000, 4000, 180, 0.08, 1.2), 1500, None), 77.35, -19); run(bubbles(1.4, 70, 180, 520, seed=181), 78.0, -14); hit(metal(620, 0.5, (1, 2.4, 4.1), 0.2, 0.5, 182), 78.35, -19); hit(metal(680, 0.5, (1, 2.4, 4.1), 0.2, 0.5, 183), 78.7, -20)
for i in range(4): hit(add(band(metal(310, 0.2, (1, 2.1, 3.3), 0.06, 0.5, 184 + i), None, 1800), metal(880 * 2 ** (i * 2 / 12), 0.6, (1, 2, 4), 0.3, 0.3, 188 + i), 0.02, 0.5), 79.36 + i * 0.09, -11, -0.35 + i * 0.22)
for i in range(70): hit(band(metal(260 + 300 * R.random(), 0.1, decay=0.045, seed=500 + i), None, 1500), 80.7 + 2.0 * i / 69 + R.uniform(-0.03, 0.03), -22 + R.uniform(-4, 2), R.uniform(-0.7, 0.7))
run(whoosh(1.2, 200, 1100, 0.6, seed=192), 80.6, -17)
# 8. SUBMARINE: each letter lands with the sound of its chapter
LET = [metal(140, 1.0, decay=0.5, seed=400), add(creak(0.3, 90, 30, seed=401), metal(190, 0.6, decay=0.25, seed=402), 0, 0.8), metal(230, 1.4, decay=1.0, seed=403), add(water(0.7, fall=5, seed=404)[0], bubbles(0.5, 24, 300, 1200, seed=405)[0], 0, 0.8), add(boom(130, 60, 0.4), band(water(0.6, 900, 9000, 4000, 406, 0.01, 4)[0], 900, None), 0, 0.6), band(boom(110, 55, 0.35), None, 400), ping(1180, 1.6)[0], bubbles(0.6, 40, 500, 1900, seed=407)[0], add(metal(310, 0.4, (1, 2.1, 3.3), 0.1, 0.5, 408), metal(1320, 1.2, (1, 2, 4), 0.5, 0.3, 409), 0.01, 0.5)]
for i, y in enumerate(LET): t = (83.0 + i * 0.125 if i < 8 else 84.0) + 0.2; hit(y, t, -9, (i % 3 - 1) * 0.4); hit(boom(125, 55, 0.35), t, -12)
hit(add(boom(110, 27, 2.4, 6, 0.6), room(metal(98, 2.2, decay=1.4, seed=410), 2.4, 0.35), 0, 0.8), 84.2, -1); run(whoosh(0.9, 160, 1500, 0.95, seed=411), 83.3, -13, fout=0.02)
# 9. the model in your hands
run(whoosh(0.5, 300, 1300, 0.6, seed=412), 87.5, -15); pop(87.98, -10, 0.0, 520); run(creak(0.8, 26, 60, seed=413), 88.1, -17)
for i in range(9): clang(88.2 + i * 0.07, 130 * 2 ** (i * 2 / 12), -14, -0.5 + i * 0.12, 0.6)
run(whoosh(0.9, 160, 900, 0.6, seed=414), 88.05, -13); pop(89.43, -9, 0.0, 480); clang(89.5, 240, -14, d=0.5); run(whoosh(0.8, 200, 700, 0.5, seed=415), 89.8, -18); run(whoosh(0.7, 250, 900, 0.6, seed=416), 91.0, -17); clang(91.75, 120, -7, d=1.0)
pop(92.1, -10, 0.0, 520); run(whoosh(0.8, 900, 180, 0.8, seed=417), 92.15, -13)
for i in range(7): clang(92.45 + i * 0.065, 210 * 2 ** (-i * 2 / 12), -14, 0.4 - i * 0.12, 0.5)
clang(92.92, 100, -5, d=1.4); hit(boom(105, 30, 2.2, 6), 94.0, -4); run(room(hum(4.4, 46, seed=418), 2, 0.4), 91.8, -27, fin=1, fout=1.2)

# ---------------------------------------------------------------- mix
meter = pyln.Meter(SR); lufs = lambda x: meter.integrated_loudness(x.T)
said = np.abs(voice).max(0) > 0.012; said = maximum_filter1d(said.astype(float), int(0.5 * SR)); duck = uniform_filter1d(minimum_filter1d(said, int(0.1 * SR)), int(0.22 * SR))
voice *= 10 ** ((-15.5 - lufs(voice)) / 20); music *= 10 ** ((-17.0 - lufs(music)) / 20); fx *= 10 ** (-4.5 / 20)
music *= 1 - duck * (1 - 10 ** (-8.5 / 20)); fx *= 1 - duck * (1 - 10 ** (-3.5 / 20)); mix = voice + music + fx
mix = np.stack([band(c, 28, None) for c in mix]); fade = np.ones(N); k = int(1.4 * SR); fade[-k:] = np.cos(np.linspace(0, np.pi / 2, k)) ** 1.5; mix *= fade
def limit(x, ceil):  # looks ahead, so loud hits get lower without a click
    need = np.minimum(1, ceil / np.maximum(np.abs(x).max(0), 1e-9)); g = uniform_filter1d(minimum_filter1d(need, int(0.006 * SR)), int(0.004 * SR)); g = np.minimum(g, uniform_filter1d(minimum_filter1d(need, int(0.09 * SR)), int(0.08 * SR)) ** 0.5 * 1.0); return x * g
for _ in range(4): mix = limit(mix * 10 ** ((-14.0 - lufs(mix)) / 20), 0.70)
mix = np.clip(mix, -0.75, 0.75); up = librosa.resample(mix, orig_sr=SR, target_sr=SR * 4); tp = 20 * np.log10(np.abs(up).max())
if tp > -2: mix *= 10 ** ((-2.0 - tp) / 20)  # the AAC file gets higher peaks
sf.write(sys.argv[1], mix.T, SR, subtype='PCM_24'); r = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
print(f'loudness {lufs(mix):.1f} LUFS, true peak {min(tp, -2.0):.1f} dBTP')
on = said > 0.5; print(f'under the voice: voice {r(voice[:, on]):.1f}, music {r(music[:, on]):.1f}, noises {r(fx[:, on]):.1f} dB')
for a in range(0, 96, 4): s = slice(a * SR, (a + 4) * SR); print(f'{a:3d} s  voice {r(voice[:, s]):6.1f}  music {r(music[:, s]):6.1f}  noises {r(fx[:, s]):6.1f}  all {r(mix[:, s]):6.1f}')
