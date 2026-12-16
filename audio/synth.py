"""Sounds of water, steel and machines, made from noise and sine waves. Used by audio/sound.py (film) and audio/demo.py (interactive model)."""
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve

SR = 48000
rng = np.random.default_rng(7)
T = lambda d: np.arange(int(d * SR)) / SR


def band(y, lo=None, hi=None, order=2):
    if lo: y = sosfilt(butter(order, lo, 'high', fs=SR, output='sos'), y)
    if hi: y = sosfilt(butter(order, min(hi, SR / 2.1), 'low', fs=SR, output='sos'), y)
    return y


def norm(y, peak=1.0): return y / (np.abs(y).max() + 1e-9) * peak
def stereo(y, width=0.0):
    """Two slightly different copies give width without moving the sound."""
    if y.ndim == 2: return y
    d = int(width * 0.012 * SR); return np.stack([y, np.concatenate([np.zeros(d), y[:len(y) - d]]) if d else y])
def add(a, b, at=0.0, g=1.0):
    if a.ndim < b.ndim: a = np.stack([a, a])
    i = int(at * SR); n = max(a.shape[-1], i + b.shape[-1]); out = np.zeros(a.shape[:-1] + (n,)); out[..., :a.shape[-1]] += a; out[..., i:i + b.shape[-1]] += b * g; return out


def room(y, dur=2.5, wet=0.4, lo=200, hi=5000, seed=1):
    """A big wet space."""
    r = np.random.default_rng(seed); n = int(dur * SR); y = stereo(y); out = []
    for c in range(2):
        ir = band(r.standard_normal(n) * np.exp(-np.arange(n) / SR * 5.5 / dur), lo, hi); ir /= np.sqrt((ir ** 2).sum()); w = fftconvolve(y[c], ir); w[:y.shape[1]] += 0; dry = np.concatenate([y[c], np.zeros(n - 1)]); out.append(dry * (1 - wet) + w * wet)
    return np.stack(out)


def bubbles(dur=1.5, n=60, lo=260, hi=1700, rise=0.9, seed=3, shape=None):
    """Each bubble is a short sine that slides up."""
    r = np.random.default_rng(seed); y = np.zeros((2, int((dur + 0.3) * SR)))
    for _ in range(n):
        u = r.random(); u = shape(u) if shape else u; f = np.exp(r.uniform(np.log(lo), np.log(hi))); d = 0.02 + 26 / f * r.uniform(0.6, 1.6); t = T(min(0.25, d * 4)); s = np.sin(2 * np.pi * f * (t + rise * t ** 2 * 2.2)) * np.exp(-t / d) * np.minimum(1, t / 0.0025); a = r.uniform(0.25, 1) * (500 / f) ** 0.25; p = r.uniform(0.2, 0.8); i = int(u * dur * SR); y[0, i:i + len(s)] += s * a * (1 - p); y[1, i:i + len(s)] += s * a * p
    return norm(y)


def water(dur=1.8, lo=90, hi0=7000, hi1=500, seed=5, attack=0.004, fall=2.6):
    """A body of water thrown up and falling back: noise that gets darker."""
    r = np.random.default_rng(seed); n = int(dur * SR); t = T(dur); out = []
    for c in range(2):
        x = r.standard_normal(n); bands = []; edges = np.geomspace(hi0, hi1, 7)
        for k, f in enumerate(edges): bands.append(band(x, lo, f) * np.exp(-((t / dur * 6 - k) ** 2) / 1.1))
        y = sum(bands) * np.minimum(1, t / attack) * np.exp(-t * fall) * (0.75 + 0.25 * np.interp(t, np.linspace(0, dur, int(dur * 18)), r.random(int(dur * 18)))); out.append(y)
    return norm(np.stack(out))


def metal(f=180, dur=2.0, ratios=(1, 1.52, 2.76, 3.9, 5.4, 7.1, 8.93), decay=1.2, bright=0.6, seed=2):
    """A struck plate or ring."""
    r = np.random.default_rng(seed); t = T(dur); y = np.zeros(len(t))
    for i, k in enumerate(ratios): y += np.sin(2 * np.pi * f * k * (1 + r.uniform(-0.01, 0.01)) * t + r.uniform(0, 6)) * np.exp(-t * (1 + i * 0.9) / decay * 2.2) * bright ** i
    y += band(r.standard_normal(len(t)), 1500, 9000) * np.exp(-t * 90) * 0.5
    return norm(y * np.minimum(1, t / 0.001))


def boom(f0=95, f1=30, dur=1.6, drop=9, dirt=0.3, seed=4):
    t = T(dur); f = f1 + (f0 - f1) * np.exp(-t * drop); y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.7 / dur * 1.6); r = np.random.default_rng(seed); y += band(r.standard_normal(len(t)), None, 260) * np.exp(-t * 11) * dirt * 3
    return norm(np.tanh(y * 1.6) * np.minimum(1, t / 0.002))


def creak(dur=1.2, f0=22, f1=75, body=(170, 290, 430, 720, 1180), seed=6):
    """Steel under load: it sticks, slips and the whole body rings."""
    r = np.random.default_rng(seed); n = int(dur * SR); t = T(dur); f = f0 + (f1 - f0) * (t / dur) ** 1.6 + 9 * np.interp(t, np.linspace(0, dur, 24), r.standard_normal(24)); ph = np.cumsum(np.maximum(4, f)) / SR; y = np.zeros(n); y[np.flatnonzero(np.diff(np.floor(ph)) > 0)] = 1
    y *= 0.6 + 0.8 * r.random(n); out = np.zeros(n)
    for i, b in enumerate(body): tt = T(0.16); out += fftconvolve(y, np.sin(2 * np.pi * b * tt) * np.exp(-tt * (24 + i * 10)))[:n] * 0.82 ** i
    return norm(out * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.5)


def ping(f=1180, dur=3.6, wet=0.5):
    t = T(0.9); y = np.sin(2 * np.pi * f * t) * np.exp(-t * 5.2) * np.minimum(1, t / 0.004) + 0.25 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 11) * np.minimum(1, t / 0.004)
    z = room(y, dur, wet, 500, 4200, 9); z = add(z, room(y, dur, 0.9, 500, 3000, 12), 1.15, 0.35); return norm(z)


def whoosh(dur=0.9, f0=250, f1=1800, peak=0.6, q=0.9, seed=8):
    r = np.random.default_rng(seed); n = int(dur * SR); t = T(dur); out = []
    for c in range(2):
        x = r.standard_normal(n); y = np.zeros(n)
        for k in range(8): f = f0 * (f1 / f0) ** (k / 7); y += band(x, f * 0.75, f * 1.35) * np.exp(-((t / dur - peak * k / 7 - (1 - peak) * 0.35) ** 2) * 60 * q)
        e = np.where(t < dur * peak, (t / dur / peak) ** 2, ((1 - t / dur) / (1 - peak)) ** 1.5); out.append(y * e)
    return norm(np.stack(out))


def crackle(dur=0.6, rate=260, seed=10):
    """A welding arc."""
    r = np.random.default_rng(seed); n = int(dur * SR); t = T(dur); y = (r.random(n) < rate / SR) * r.uniform(-1, 1, n); y = fftconvolve(y, np.exp(-T(0.004) * 1400))[:n]; buzz = np.sign(np.sin(2 * np.pi * 100 * t)) * r.standard_normal(n) * 0.10
    return norm(band(y + buzz, 900, 11000) * np.minimum(1, t / 0.02) * np.minimum(1, (dur - t) / 0.12))


def hum(dur, f=55, parts=(1, 2, 3, 4, 6), wob=0.3, seed=11):
    r = np.random.default_rng(seed); t = T(dur); y = sum(np.sin(2 * np.pi * f * k * t + r.uniform(0, 6)) * (0.8 / k) * (1 + wob * np.sin(2 * np.pi * r.uniform(0.2, 0.9) * t + k)) for k in parts); return norm(y + band(r.standard_normal(len(t)), 80, 420) * 0.35)


def spin(dur, f0=60, f1=700, seed=12):
    """A turbine that starts."""
    t = T(dur); f = f0 * (f1 / f0) ** np.clip(t / dur * 1.25, 0, 1); ph = 2 * np.pi * np.cumsum(f) / SR; r = np.random.default_rng(seed); n = band(r.standard_normal(len(t)), 500, 5000); return norm((np.sin(ph) + 0.4 * np.sin(2.01 * ph) + 0.25 * np.sin(3.02 * ph) + 0.5 * n * (t / dur)) * np.minimum(1, t / 0.3) * np.minimum(1, (dur - t) / 0.4))


def churn(dur, rate=8.0, seed=13):
    """An old propeller: every blade tears the water."""
    r = np.random.default_rng(seed); n = int(dur * SR); t = T(dur); saw = (t * rate) % 1; env = np.exp(-saw * 4.5) * (0.8 + 0.2 * np.sin(2 * np.pi * rate / 4 * t)); out = [band(r.standard_normal(n), 70, 2400) * env + band(r.standard_normal(n), None, 110) * env * 2.2 for _ in range(2)]; return norm(np.stack(out))
