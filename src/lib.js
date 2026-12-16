// Small maths shared by the film and the interactive model. Everything is a function of time, nothing keeps state.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a, b, u) => a + (b - a) * u
export const span = (t, a, b) => clamp((t - a) / (b - a))
export const smooth = x => { x = clamp(x); return x * x * x * (x * (6 * x - 15) + 10) }
export const outExpo = x => x >= 1 ? 1 : x <= 0 ? 0 : 1 - 2 ** (-10 * x)
export const outCubic = x => 1 - (1 - clamp(x)) ** 3
export const inCubic = x => clamp(x) ** 3
export const inOut = x => { x = clamp(x); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2 }
// closed-form spring from 0 to 1: f is the frequency in Hz, z the damping ratio
export const spring = (t, f = 2.2, z = 0.5) => {
  if (t <= 0) return 0
  const w = f * Math.PI * 2, d = w * Math.sqrt(1 - z * z)
  return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + z * w / d * Math.sin(d * t))
}
export const fract = x => x - Math.floor(x)
export const hash = (a, b = 0) => fract(Math.sin(a * 127.1 + b * 311.7 + 17.3) * 43758.5453)
export const rng = seed => () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
export const noise = (x, s = 0) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i, s), hash(i + 1, s), u) * 2 - 1 }
// keyframes [[t, value, ease?], ...]; a value is a number or an array; the ease belongs to the arrival
export const track = keys => t => {
  if (t <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) {
    const [a, va] = keys[i - 1], [b, vb, e = smooth] = keys[i], u = e((t - a) / (b - a))
    return Array.isArray(va) ? va.map((v, k) => lerp(v, vb[k], u)) : lerp(va, vb, u)
  }
  return keys.at(-1)[1]
}
// smooth camera path: Catmull-Rom through the keys with uneven times, so that the camera never stops at a key unless two keys match
export const path = keys => t => {
  const n = keys.length; if (t <= keys[0][0]) return keys[0][1]; if (t >= keys[n - 1][0]) return keys[n - 1][1]
  let i = 1; while (t >= keys[i][0]) i++
  const K = j => keys[clamp(j, 0, n - 1)], [a, p1] = K(i - 1), [b, p2] = K(i), [t0, p0] = K(i - 2), [t3, p3] = K(i + 1), h = b - a, u = (t - a) / h
  return p1.map((v, k) => {
    const sl = (p2[k] - v) / h, s0 = t0 < a ? (v - p0[k]) / (a - t0) : 0, s3 = t3 > b ? (p3[k] - p2[k]) / (t3 - b) : 0
    const lim = (x, y) => x * y <= 0 ? 0 : 2 * x * y / (x + y) // monotone, so no overshoot through walls
    const m1 = lim(s0, sl) * h, m2 = lim(sl, s3) * h, u2 = u * u, u3 = u2 * u
    return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2[k] + (u3 - u2) * m2
  })
}
