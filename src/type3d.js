// Heavy 3D letters. Each letter is a solid body, so it can bend, fill, glow, sink and be drawn by sonar.
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js'
import { hash, noise } from './lib.js'
import GL from './glyphs.json'

const cache = {}
export function glyph(c, { depth = 0.3, bevel = 0.05, fine = 0 } = {}) { // 1 unit = cap height, centred
  const key = c + depth + bevel + fine; if (cache[key]) return cache[key]
  const sp = new THREE.ShapePath()
  for (const [k, ...a] of GL[c].d) { if (k === 'M') sp.moveTo(...a); else if (k === 'L') sp.lineTo(...a); else if (k === 'C') sp.bezierCurveTo(...a); else if (k === 'Q') sp.quadraticCurveTo(...a) }
  const pts = sp.subPaths.map(s => s.getPoints(7)), area = p => THREE.ShapeUtils.area(p), big = pts.reduce((m, p) => Math.abs(area(p)) > Math.abs(m) ? area(p) : m, 0)
  const solid = pts.filter(p => area(p) * big > 0).map(p => new THREE.Shape(p)), holes = pts.filter(p => area(p) * big < 0)
  for (const h of holes) { const s = solid.find(s => THREE.ShapeUtils.area(s.getPoints()) !== 0 && inside(h[0], s.getPoints())) || solid[0]; s.holes.push(new THREE.Path(h)) }
  let g = new THREE.ExtrudeGeometry(solid, { depth: depth - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel * 0.75, bevelThickness: bevel, bevelSegments: 5, curveSegments: 8 })
  g.computeBoundingBox(); const b = g.boundingBox, H = CAP, w = (b.max.x - b.min.x) / H
  g.translate(-(b.min.x + b.max.x) / 2, -CAP / 2, -(depth - bevel * 2) / 2); g.scale(1 / H, 1 / H, 1)
  if (fine) g = new TessellateModifier(fine, 7).modify(g)
  g.userData.w = w; return cache[key] = g
}
const CAP = (() => { const ys = GL.H.d.flatMap(c => c.slice(1).filter((_, i) => i % 2)); return Math.max(...ys) - Math.min(...ys) })()
const inside = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if (poly[i].y > p.y !== poly[j].y > p.y && p.x < (poly[j].x - poly[i].x) * (p.y - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x) c = !c; return c }

// adds the crumpled shape as a second set of positions
export function crumple(src, amp = 0.2, seed = 1, mode) {
  let g = src.clone(); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); const p = g.attributes.position, q = new Float32Array(p.count * 3), v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); const { x, y, z } = v
    if (mode) mode(v, seed); else { // a can in a fist: pinched at the waist, folded, twisted
      const f = k => noise(x * k + seed * 3.1, 1) * 0.5 + noise(y * k * 1.2 + seed * 7.7 + x, 2) * 0.5, pin = Math.exp(-((y - 0.08 * noise(seed, 9)) ** 2) * 9)
      v.x = x * (1 - 0.32 * pin) + f(5) * amp * 0.8 + y * 0.16 * noise(seed, 4); v.y = y * 0.82 + f(6.3) * amp * 0.55 - 0.08; v.z = z * (1 - 0.35 * pin) + f(7.7) * amp * 1.25 + x * 0.3 * noise(seed, 5)
    }
    q.set([v.x, v.y, v.z], i * 3)
  }
  const base = g.clone(), b2 = g.clone(); b2.setAttribute('position', new THREE.BufferAttribute(q, 3))
  const A = base.toNonIndexed(), B = b2.toNonIndexed(); soften(A, 0.75); soften(B, 0.8)
  A.setAttribute('aPos2', B.attributes.position); A.setAttribute('aNor2', B.attributes.normal); A.userData = src.userData; return A
}
// normals that stay sharp on folds and smooth on curves
export function soften(g, cos = 0.7) {
  const p = g.attributes.position, n = p.count, fn = new Float32Array(n), N = [], map = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), out = new Float32Array(n * 3)
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); N.push(new THREE.Vector3().crossVectors(b, c)) }
  const key = i => `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`
  for (let i = 0; i < n; i++) { const k = key(i); (map.get(k) || map.set(k, []).get(k)).push(i / 3 | 0) }
  for (let i = 0; i < n; i++) { const f = N[i / 3 | 0], lf = f.length() || 1; a.set(0, 0, 0); for (const j of map.get(key(i))) { const h = N[j], l = h.length() || 1; if (f.dot(h) / lf / l > cos) a.add(h) } a.normalize(); out.set([a.x, a.y, a.z], i * 3) }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g
}

// a word: a group of separate letters laid out in a row and centred
export function word(text, make, { size = 1, gap = 0.06, ...o } = {}) {
  const g = new THREE.Group(), L = [...text].map((c, i) => c === ' ' ? null : make(c, i, o)); let x = 0
  L.forEach((m, i) => { if (!m) { x += 0.45; return } const w = m.userData.w; m.userData.home = new THREE.Vector3(x + w / 2, 0, 0); m.userData.i = i; x += w + gap })
  x -= gap; const letters = L.filter(Boolean); for (const m of letters) { m.userData.home.x -= x / 2; m.position.copy(m.userData.home); g.add(m) }
  g.scale.setScalar(size); g.userData = { letters, w: x }; return g
}
export const solid = (mat, o = {}) => (c, i) => { const s = glyph(c, o), m = new THREE.Mesh(s, typeof mat === 'function' ? mat(i) : mat); m.userData.w = s.userData.w; m.castShadow = m.receiveShadow = true; return m }
// points spread inside a letter, for letters made of bubbles
export function fill(c, n, r) {
  const g = glyph(c, { depth: 0.1, bevel: 0.01 }), p = g.attributes.position, T = [], w = g.userData.w; for (let i = 0; i < p.count; i += 3) { if (Math.abs(p.getZ(i) - p.getZ(i + 1)) + Math.abs(p.getZ(i) - p.getZ(i + 2)) < 1e-5 && p.getZ(i) > 0.04) T.push([0, 1, 2].map(k => [p.getX(i + k), p.getY(i + k)])) }
  const hit = (x, y) => T.some(([a, b, c]) => { const s = (p, q) => (x - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (y - q[1]), d = s(a, b), e = s(b, c), f = s(c, a); return !((d < 0 || e < 0 || f < 0) && (d > 0 || e > 0 || f > 0)) })
  const out = []; for (let k = 0; out.length < n && k < n * 60; k++) { const x = (hash(k, 1) - 0.5) * w, y = hash(k, 2) - 0.5, s = r * (0.45 + 0.75 * hash(k, 3) ** 2); if (hit(x, y) && hit(x + s * 0.7, y) && hit(x - s * 0.7, y) && hit(x, y + s * 0.7) && hit(x, y - s * 0.7) && out.every(o => Math.hypot(o[0] - x, o[1] - y) > (o[3] + s) * 0.72)) out.push([x, y, (hash(k, 4) - 0.5) * 0.16, s]) }
  return { p: out, w }
}
