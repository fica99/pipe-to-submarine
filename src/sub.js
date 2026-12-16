// The submarine: a steel pipe, a titanium hull, a light hull and the rooms. x points to the nose, the cutaway faces +z.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { phys, std, PING } from './sea.js'
import { clamp, lerp, hash, smooth, spring, noise, outCubic, inCubic } from './lib.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), V2 = a => new THREE.Vector2(...a), { sin, cos, PI, sqrt, abs, max, min } = Math
export const PHI0 = 0.26 // where the window looks: a little above the horizon
export const Rp = x => { const a = abs(x); return a < 4.8 ? 2.5 : 2.5 * max(0, 1 - ((a - 4.8) / 2.2) ** 2.5) ** (1 / 2.5) }
export const Ro = x => x > 4 ? 3.3 * max(0, 1 - ((x - 4) / 7) ** 2.3) ** (1 / 2.05) : x < -3 ? 0.42 + 2.88 * (1 - clamp((-3 - x) / 8.5) ** 1.75) : 3.3
export const winO = x => 1.1 * max(0, 1 - abs((x - 0.6) / 9.1) ** 5) ** 0.5
export const winP = x => 1.16 * max(0, 1 - abs(x / 6.75) ** 6) ** 0.5

function fixWinding(g) { // turns every triangle so that it faces the way its normals say
  const p = g.attributes.position, n = g.attributes.normal, ix = g.index.array, a = V(), b = V(), c = V(), m = V(), k = V()
  for (let i = 0; i < ix.length; i += 3) {
    a.fromBufferAttribute(p, ix[i]); b.fromBufferAttribute(p, ix[i + 1]).sub(a); c.fromBufferAttribute(p, ix[i + 2]).sub(a); m.set(0, 0, 0)
    for (let j = 0; j < 3; j++) m.add(k.fromBufferAttribute(n, ix[i + j]))
    if (b.cross(c).dot(m) < 0) { const s = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = s }
  }
}
const flat = g => { const n = g.toNonIndexed(); n.computeVertexNormals(); return n }

// a thick hull with a window that can open and close
class Shell {
  constructor({ x0, x1, r, th, win, nx = 150, nu = 110, mat, cut, ends = [1, 1] }) {
    Object.assign(this, { x0, x1, r, th, win, nx, nu, last: -1 })
    const grid = (cols, rows) => { const ix = []; for (let i = 0; i < cols - 1; i++) for (let j = 0; j < rows - 1; j++) { const a = i * rows + j; ix.push(a, a + 1, a + rows, a + 1, a + rows + 1, a + rows) } return ix }
    const mk = (n, ix) => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); return g }
    const one = grid(nx, nu), strip = grid(nx, 2), ring = grid(nu, 2), move = (a, k) => a.map(i => i + k)
    this.g = mk(nx * nu * 2, [...one, ...move(one, nx * nu)])
    this.c = mk(nx * 4 + nu * 4, [...strip, ...move(strip, nx * 2), ...(ends[0] ? move(ring, nx * 4) : []), ...(ends[1] ? move(ring, nx * 4 + nu * 2) : [])])
    this.group = new THREE.Group(); this.mesh = new THREE.Mesh(this.g, mat); this.cap = new THREE.Mesh(this.c, cut)
    for (const m of [this.mesh, this.cap]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m) }
    this.open(0.5); fixWinding(this.g); fixWinding(this.c); this.open(0)
  }
  open(k) {
    if (abs(k - this.last) < 1e-5) return; this.last = k
    const { x0, x1, r, th, nx, nu } = this, P = this.g.attributes.position.array, N = this.g.attributes.normal.array, Q = this.c.attributes.position.array, M = this.c.attributes.normal.array, off = nx * nu * 3
    for (let i = 0; i < nx; i++) {
      const s = i / (nx - 1), x = lerp(x0, x1, (1 - cos(s * PI)) / 2 * 0.6 + s * 0.4), R = max(0.002, r(x)), e = 0.01, d = clamp((r(x + e) - r(x - e)) / (2 * e), -12, 12), nl = 1 / sqrt(1 + d * d), w = this.win ? this.win(x) * k : 0, Ri = max(0.001, R - th)
      for (let j = 0; j < nu; j++) {
        const f = PHI0 + w + (2 * PI - 2 * w) * j / (nu - 1), sf = sin(f), cf = cos(f), o = (i * nu + j) * 3, q = o + off
        P[o] = x; P[o + 1] = R * sf; P[o + 2] = R * cf; N[o] = -d * nl; N[o + 1] = sf * nl; N[o + 2] = cf * nl
        P[q] = x; P[q + 1] = Ri * sf; P[q + 2] = Ri * cf; N[q] = d * nl; N[q + 1] = -sf * nl; N[q + 2] = -cf * nl
        if (i === 0 || i === nx - 1) { const b = (nx * 4 + (i ? nu * 2 : 0) + j * 2) * 3, s = i ? 1 : -1; Q.set([x, R * sf, R * cf, x, Ri * sf, Ri * cf], b); M.set([s, 0, 0, s, 0, 0], b) }
      }
      for (let s = 0; s < 2; s++) { const f = PHI0 + (s ? 2 * PI - w : w), sf = sin(f), cf = cos(f), o = (s * nx * 2 + i * 2) * 3, t = s ? 1 : -1; Q.set([x, R * sf, R * cf, x, Ri * sf, Ri * cf], o); M.set([0, cf * t, -sf * t, 0, cf * t, -sf * t], o) }
    }
    for (const g of [this.g, this.c]) { g.boundingSphere = null; g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true }
  }
}

const WIN_GLSL = `
float angTo(float y, float z){ float a = atan(y, z) - ${PHI0.toFixed(3)}; return abs(mod(a + 3.14159265, 6.2831853) - 3.14159265); }
float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`
const PF = { key: 'p', pre: PING('0.8') }

export function makeSub() {
  const root = new THREE.Group(), parts = {}, anim = []
  const uGrow = { value: 99 }, uOpenP = { value: 0 }, uPaint = { value: 0 }, uLevel = { value: -9 }, uHeat = { value: 0 }, uSlosh = { value: 0 }

  // ---------------------------------------------------------------- materials
  const brushed = (o, key, extra, un) => phys(o, {
    ...PF, key, uniforms: un, fragPars: WIN_GLSL + Object.keys(un).map(k => ` uniform float ${k};`).join(''),
    frag: `{ float a = atan(vO.y, vO.z); float st = vn2(vec2(vO.x * 60.0, a * 3.0)) * 0.5 + vn2(vec2(vO.x * 14.0, a * 9.0)) * 0.5; roughnessFactor = clamp(roughnessFactor * (0.75 + 0.55 * st), 0.05, 1.0); diffuseColor.rgb *= 0.9 + 0.16 * st; ${extra} }`,
  })
  const p3 = (color, roughness, o = {}) => phys({ color, roughness, ...o })
  const M = {
    steel: std({ color: '#c3ccd4', metalness: 1, roughness: 0.32 }, PF), dark: std({ color: '#2c333c', metalness: 0.7, roughness: 0.42 }, PF), brass: std({ color: '#e0a63c', metalness: 1, roughness: 0.24 }, PF), copper: std({ color: '#e07a48', metalness: 1, roughness: 0.24 }, PF),
    cut: phys({ color: '#ff4a1f', roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.2, side: 2 }, PF),
    teal: p3('#17a48f', 0.4, { clearcoat: 0.6, side: 2 }), white: p3('#f4f1ea', 0.42, { clearcoat: 0.5 }), cream: p3('#ffe3b0', 0.6), red: p3('#e8321c', 0.35, { clearcoat: 0.7 }), yellow: p3('#ffb800', 0.35, { clearcoat: 0.8 }), navy: p3('#1d3a8a', 0.7), mint: p3('#8fe0c4', 0.35, { clearcoat: 0.5 }), orange: p3('#ff7a1a', 0.4, { clearcoat: 0.5 }),
    wood: std({ color: '#d58a4a', roughness: 0.65 }, { key: 'wood', fragPars: WIN_GLSL, frag: `{ vec3 q = vO * vec3(1.6, 14.0, 1.6); float g = vn2(vec2(q.x + q.z * 0.7, q.y + vn2(q.xz * 2.0) * 1.2)); diffuseColor.rgb *= 0.72 + 0.5 * g; }` }),
    skin: p3('#f2a981', 0.6), black: p3('#15181d', 0.6), stone: std({ color: '#6c6560', roughness: 0.9 }), floor: p3('#d9d2c4', 0.5, { clearcoat: 0.3 }), pot: p3('#2b7de0', 0.25, { clearcoat: 1, side: 2 }), soup: p3('#e2401c', 0.15, { clearcoat: 1, emissive: '#5a1200', emissiveIntensity: 0.6 }), vessel: p3('#eef1f2', 0.3, { metalness: 0.15, clearcoat: 1, side: 2 }),
    glass: new THREE.MeshPhysicalMaterial({ color: '#bff4ff', transparent: true, opacity: 0.16, roughness: 0.05, clearcoat: 1, depthWrite: false, side: 2 }),
    tubeWater: phys({ color: '#4fe3ff', transparent: true, opacity: 0.45, roughness: 0.1, emissive: '#1090c0', emissiveIntensity: 0.7 }, { caustic: 0, key: 'tw' }),
    hot: std({ color: '#ff7a1a', roughness: 0.35, emissive: '#ff3a08', emissiveIntensity: 1 }, { key: 'hot', uniforms: { uHeat }, fragPars: 'uniform float uHeat;', frag: 'totalEmissiveRadiance *= uHeat * (0.75 + 0.6 * sin(vW.x * 7.0 + vW.y * 7.0 + uT * 9.0));' }),
  }
  const glow = c => std({ color: '#000', emissive: c, emissiveIntensity: 0, roughness: 0.5 }, { caustic: 0, noFog: true, key: 'glow' })
  const L = { warm: glow('#ffd9a0'), cyan: glow('#38e0ff'), hot: glow('#ff5a14'), screen: glow('#38ffb0'), red: glow('#ff2a1a'), lamp: glow('#ffb45a') }

  // ---------------------------------------------------------------- builders
  const add = (g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m }
  const box = (g, w, h, d, mat, x, y, z, r = 0.04) => add(g, new RoundedBoxGeometry(w, h, d, 3, min(r, w / 2.01, h / 2.01, d / 2.01)), mat, x, y, z)
  const cyl = (g, r, h, mat, x = 0, y = 0, z = 0, ax = 'y', r2 = r, seg = 32) => {
    const b = min(0.03, r * 0.3, h * 0.3), pr = [[0, -h / 2], [r - b, -h / 2], [r - b, -h / 2], [r, -h / 2 + b], [r, -h / 2 + b], [r2, h / 2 - b], [r2, h / 2 - b], [max(0, r2 - b), h / 2], [max(0, r2 - b), h / 2], [0, h / 2]]
    const ge = new THREE.LatheGeometry(pr.map(V2), seg); const n = ge.attributes.normal, nr = [[0, -1], [0, -1], [0.7, -0.7], [0.7, -0.7], [1, 0], [1, 0], [0.7, 0.7], [0.7, 0.7], [0, 1], [0, 1]]
    for (let i = 0; i < n.count; i++) { const k = nr[i % 10], a = (i / 10 | 0) / seg * 2 * PI; n.setXYZ(i, k[0] * sin(a), k[1], k[0] * cos(a)) }
    return add(g, ge, mat, x, y, z, ax === 'z' ? PI / 2 : 0, 0, ax === 'x' ? PI / 2 : 0)
  }
  const ball = (g, r, mat, x, y, z, sy = 1) => { const m = add(g, new THREE.SphereGeometry(r, 28, 20), mat, x, y, z); m.scale.y = sy; return m }
  const pill = (g, r, h, mat, x, y, z, ax = 'y') => add(g, new THREE.CapsuleGeometry(r, h, 8, 20), mat, x, y, z, ax === 'z' ? PI / 2 : 0, 0, ax === 'x' ? PI / 2 : 0)
  const ringX = (g, R, r, mat, x, y = 0, z = 0) => add(g, new THREE.TorusGeometry(R, r, 10, 64), mat, x, y, z, 0, PI / 2, 0)
  const pipe = (g, pts, r, mat) => { // a bent tube with round corners
    const c = new THREE.CurvePath(), P = pts.map(p => V(...p)); let a = P[0]
    for (let i = 1; i < P.length; i++) {
      if (i === P.length - 1) { c.add(new THREE.LineCurve3(a, P[i])); break }
      const k = min(0.28, a.distanceTo(P[i]) / 2, P[i].distanceTo(P[i + 1]) / 2), p = P[i].clone().add(a.clone().sub(P[i]).setLength(k)), q = P[i].clone().add(P[i + 1].clone().sub(P[i]).setLength(k))
      c.add(new THREE.LineCurve3(a, p)); c.add(new THREE.QuadraticBezierCurve3(p, P[i], q)); a = q
    }
    const m = add(g, new THREE.TubeGeometry(c, P.length * 22, r, 12), mat); for (const e of [P[0], P.at(-1)]) cylAt(g, r * 1.35, e, mat); return m
  }
  const cylAt = (g, r, e, mat) => ball(g, r, mat, e.x, e.y, e.z)
  const inst = (g, geo, mat, list) => { // list of [x, y, z, rx, ry, rz, sx, sy, sz]
    const m = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D()
    list.forEach((a, i) => { o.position.set(a[0], a[1], a[2]); o.rotation.set(a[3] || 0, a[4] || 0, a[5] || 0); o.scale.set(a[6] ?? 1, a[7] ?? 1, a[8] ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix) })
    m.castShadow = m.receiveShadow = true; m.userData.live = 1; g.add(m); return m
  }
  const part = (id, name, info, ex) => { const g = new THREE.Group(); root.add(g); g.userData = { id, name, info, ex: V(...ex), off: V(0, 0, 0) }; return parts[id] = g }
  const live = g => { g.userData.live = 1; return g }
  const bake = g => { // everything that never moves inside a group becomes one mesh per material
    g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), by = new Map(), kill = []
    const walk = o => { if (o.userData.live && o !== g) return; if (o.isMesh && !o.isInstancedMesh) { (by.get(o.material) || by.set(o.material, []).get(o.material)).push(o); kill.push(o) } o.children.forEach(walk) }; walk(g)
    for (const [mat, ms] of by) {
      const gs = ms.map(m => { const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); q.morphAttributes = {}; return q.applyMatrix4(inv.clone().multiply(m.matrixWorld)) })
      const m = new THREE.Mesh(mergeGeometries(gs), mat); m.castShadow = m.receiveShadow = mat !== M.glass; g.add(m)
    }
    kill.forEach(o => o.parent.remove(o))
  }

  // ---------------------------------------------------------------- the pipe, whole and crushed
  const uCrush = { value: 0 }, uGap = { value: 0 }, uWeld = { value: 0 }, XC = 4.75
  {
    const g = part('pipe', 'Steel pipe', 'Ordinary steel. It gives up at about fifty meters.', [0, -8, 0]), nx = 260, nu = 150, P = [], Q = [], ix = [], xs = []
    for (let i = 0; i < nx; i++) { const s = i / (nx - 1) * 2 - 1; xs.push(7 * Math.sign(s) * abs(s) ** 0.92) }
    const ia = xs.findIndex(x => x > -XC), ib = xs.findIndex(x => x > XC), R = x => Rp(x) * 0.88
    const squash = (x, f) => {
      const b = Math.exp(-(((x + 0.3) / 2.6) ** 2)), b2 = 0.55 * Math.exp(-(((x - 4) / 1.5) ** 2)) + 0.5 * Math.exp(-(((x + 4.4) / 1.3) ** 2)), lob = cos(2 * (f - 0.35 - x * 0.07)), k = 1 - b * (0.46 + 0.42 * lob) - b2 * (0.2 + 0.24 * cos(3 * f + x))
      const fold = b * 0.16 * sin(x * 5.2 + 2.2 * sin(f * 2)) * (0.4 + 0.6 * lob) + (b + b2) * (0.13 * noise(x * 2.6 + sin(f) * 2.2, 3) + 0.06 * noise(x * 5 + cos(f) * 4, 8)), rr = max(0.12, R(x) * k + fold)
      return [x * (1 - 0.1 * b) - 0.35 * b * sin(x), rr * sin(f) - 0.9 * b, rr * cos(f) + 0.35 * b * lob]
    }
    for (const x of xs) for (let j = 0; j < nu; j++) { const f = j / (nu - 1) * 2 * PI; P.push(x, R(x) * sin(f), R(x) * cos(f)); Q.push(...squash(x, f)) }
    for (let i = 0; i < nx - 1; i++) { if (i === ia - 1 || i === ib - 1) continue; for (let j = 0; j < nu - 1; j++) { const a = i * nu + j; ix.push(a, a + 1, a + nu, a + 1, a + nu + 1, a + nu) } }
    const geo = arr => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); G.setIndex(ix); G.computeVertexNormals(); const at = G.attributes.normal; for (let i = 0; i < nx; i++) { const a = i * nu, b = a + nu - 1, n = V().fromBufferAttribute(at, a).add(V().fromBufferAttribute(at, b)).normalize(); at.setXYZ(a, n.x, n.y, n.z); at.setXYZ(b, n.x, n.y, n.z) } return G }
    const A = geo(P), B = geo(Q); A.setAttribute('aPos2', B.attributes.position); A.setAttribute('aNor2', B.attributes.normal)
    const m = phys({ color: '#cfd6dc', metalness: 1, roughness: 0.34, side: 2 }, {
      ...PF, morph: uCrush, key: 'pipe', uniforms: { uGap, uWeld }, vertPars: 'uniform float uGap;', vert: `transformed.x += sign(position.x) * step(${XC}, abs(position.x)) * uGap;`, fragPars: WIN_GLSL + 'uniform float uWeld;',
      frag: `{ float a = atan(vO.y, vO.z); float st = vn2(vec2(vO.x * 60.0, a * 3.0)) * 0.5 + vn2(vec2(vO.x * 9.0, a * 12.0)) * 0.5; roughnessFactor = clamp(roughnessFactor * (0.7 + 0.6 * st), 0.08, 1.0); diffuseColor.rgb *= 0.86 + 0.2 * st;
        float e = abs(abs(vO.x) - ${XC}), bead = exp(-e * e * 260.0), rip = 0.5 + 0.5 * sin(a * 90.0); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.75, 0.5, 0.25), vec3(0.3, 0.4, 0.85), smoothstep(0.12, 0.3, e)), smoothstep(0.42, 0.1, e) * 0.55); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.34, 0.42) * (0.7 + 0.6 * rip), bead * 0.8);
        totalEmissiveRadiance += vec3(9.0, 2.6, 0.5) * exp(-e * e * 60.0) * uWeld; float sm = abs(a - 2.4); diffuseColor.rgb *= 1.0 - 0.25 * exp(-sm * sm * 900.0); }`,
    })
    add(g, A, m).frustumCulled = false
  }

  // ---------------------------------------------------------------- titanium hull, ribs
  const ti = brushed({ color: '#b9b2c9', metalness: 1, roughness: 0.3, iridescence: 0.55, iridescenceIOR: 1.7, iridescenceThicknessMinimum: 260, iridescenceThicknessMaximum: 260, side: 2 }, 'ti', `
    float seam = abs(fract(vO.x / 1.6 + 0.5) - 0.5) * 1.6; diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.62, 0.42, 0.3), vec3(0.34, 0.4, 0.85), smoothstep(0.03, 0.14, seam)), smoothstep(0.22, 0.04, seam) * 0.6);
    if (vO.x > uGrow) discard; totalEmissiveRadiance += vec3(8.0, 2.4, 0.5) * exp(-(uGrow - vO.x) * 5.0);`, { uGrow })
  const pg = part('pressure', 'Pressure hull', 'Thick titanium. This tube holds back the sea, so people can live inside.', [0, -9.4, 0])
  const pShell = new Shell({ x0: -6.998, x1: 6.998, r: Rp, th: 0.17, win: winP, mat: ti, cut: phys({ color: '#ff4a1f', roughness: 0.38, clearcoat: 0.8, side: 2 }, { ...PF, key: 'cutg', uniforms: { uGrow }, fragPars: 'uniform float uGrow;', frag: 'if (vO.x > uGrow) discard;' }), ends: [0, 0] }); pg.add(pShell.group)
  const ribs = []
  {
    const ribMat = phys({ color: '#ffb640', metalness: 0.45, roughness: 0.3, clearcoat: 0.6, side: 2 }, { ...PF, key: 'rib', uniforms: { uOpenP }, fragPars: WIN_GLSL + 'uniform float uOpenP;', frag: 'if (angTo(vO.y, vO.z) < 1.16 * uOpenP) discard;' })
    const pr = [[2.33, -0.035], [2.16, -0.035], [2.16, -0.1], [2.1, -0.1], [2.1, 0.1], [2.16, 0.1], [2.16, 0.035], [2.33, 0.035], [2.33, -0.035]], geo = flat(new THREE.LatheGeometry(pr.map(V2), 160)); geo.rotateZ(PI / 2)
    for (let i = 0; i < 13; i++) { const x = -5.1 + i * 0.85, m = new THREE.Mesh(geo, ribMat); m.castShadow = m.receiveShadow = true; m.userData = { x, k: Rp(x) / 2.5 }; ribs.push(m); pg.add(m) }
  }

  // ---------------------------------------------------------------- light hull in three pieces, ballast water, tiles
  const hullMat = brushed({ color: '#ffb300', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, side: 2 }, 'hull', `
    vec3 yel = vec3(1.0, 0.45, 0.012), red = vec3(0.72, 0.035, 0.012); vec3 c = mix(red, yel, smoothstep(-1.02, -1.0, vO.y)); c = mix(c, vec3(0.95), smoothstep(0.075, 0.065, abs(vO.y + 1.0)));
    float px = abs(fract(vO.x / 2.2 + 0.18) - 0.5) * 2.2, pa = abs(fract(a * 1.2732 + 0.5) - 0.5) / 1.2732 * 3.3, ln = smoothstep(0.022, 0.008, min(px, pa)); c *= 1.0 - 0.6 * ln;
    float rv = smoothstep(0.03, 0.018, length(vec2(px - 0.12, (fract(a * 3.3 / 0.24) - 0.5) * 0.24))); c *= 1.0 - 0.25 * rv; c *= 0.94 + 0.12 * vn2(vec2(vO.x * 2.0, a * 5.0));
    roughnessFactor = mix(roughnessFactor, 0.65, uPaint); diffuseColor.rgb = mix(c, vec3(0.02, 0.024, 0.03), uPaint * smoothstep(-1.6, -1.4, vO.y + 0.0 * a));`, { uPaint })
  const og = part('hull', 'Light hull', 'A thin outer skin. The gap under it is the ballast tank.', [0, 10.2, 0]), ng = part('nose', 'Bow', 'A rounded nose that hides the sonar.', [0, 10.2, 0]), tg = part('tail', 'Stern', 'Rudders and planes steer the boat up, down, left and right.', [0, 10.2, 0])
  const XN = 6.9, XT = -7.4, hullPart = (x0, x1, nx, ends) => new Shell({ x0, x1, r: Ro, th: 0.1, win: winO, mat: hullMat, cut: M.cut, nx, ends })
  const oShell = hullPart(XT, XN, 120, [1, 1]), nShell = hullPart(XN, 10.999, 90, [1, 0]), tShell = hullPart(-11.5, XT, 60, [0, 1]); og.add(oShell.group); ng.add(nShell.group); tg.add(tShell.group)
  const wmat = phys({ color: '#18c8e8', roughness: 0.08, transparent: true, opacity: 0.82, side: 2, emissive: '#0a7fb0', emissiveIntensity: 0.5 }, { key: 'bw', uniforms: { uLevel, uSlosh }, fragPars: 'uniform float uLevel, uSlosh;', frag: 'float lv = uLevel + 0.09 * sin(vO.x * 1.4 + uT * 3.0) + 0.05 * sin(vO.x * 3.1 - uT * 4.3) + uSlosh * vO.x * 0.12; if (vO.y > lv) discard; totalEmissiveRadiance += vec3(0.5, 1.4, 1.5) * smoothstep(0.12, 0.0, lv - vO.y);', caustic: 0 })
  const bg = part('ballast', 'Ballast tanks', 'Let water in and you sink. Push it out with air and you rise.', [0, 10.2, 0]), wShell = new Shell({ x0: -7.3, x1: 6.8, r: x => Ro(x) - 0.13, th: 0.56, win: x => winO(x) + 0.004, mat: wmat, cut: wmat, nx: 90, nu: 80 })
  for (const m of [wShell.mesh, wShell.cap]) { m.castShadow = false; m.renderOrder = 3 } bg.add(wShell.group)
  const tileList = [], SZ = 0.56
  for (let x = -10.4; x < 10.4; x += SZ) { const r = Ro(x), n = Math.round(2 * PI * r / SZ), row = Math.round((x + 10.4) / SZ); for (let j = 0; j < n; j++) { const f = (j + (row % 2) * 0.5) / n * 2 * PI; tileList.push({ x, r, f, d: abs(((f - PHI0 + PI * 3) % (2 * PI)) - PI), nx: -(Ro(x + 0.05) - Ro(x - 0.05)) / 0.1, w: 2 * PI * r / n, h: hash(tileList.length), skip: (abs(x - 2) < 2.2 && abs(f - PI / 2) < 0.22) || r * sin(f) < -1.5 }) } }
  const tiles = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 0.07, 1, 2, 0.03), std({ color: '#232a33', roughness: 0.6 }, { ...PF, key: 'tile' }), tileList.length), tlg = part('tiles', 'Rubber tiles', 'Soft rubber swallows sound, both yours and the sonar of others.', [0, 10.2, 0])
  tiles.frustumCulled = false; tiles.castShadow = tiles.receiveShadow = true; tlg.add(tiles)
  let tileKey = ''
  const drawTiles = (k, open) => { // k: 0 none, 1 all in place. They fly in like a school of fish and snap on
    tiles.visible = k > 0; const key = k.toFixed(4) + open.toFixed(4); if (!tiles.visible || key === tileKey) return; tileKey = key
    const o = new THREE.Object3D(), nv = V(), m = new THREE.Matrix4(), ax = V(), az = V()
    tileList.forEach((T, i) => {
      const u = clamp((k - (10.4 - T.x) / 20.8 * 0.62 - T.h * 0.1) / 0.28), e = outCubic(u), hid = T.skip || u <= 0 || (open > 0.02 && T.d < winO(T.x) * open + 0.1)
      nv.set(T.nx, sin(T.f), cos(T.f)).normalize(); ax.set(0, cos(T.f), -sin(T.f)); az.crossVectors(ax, nv).normalize(); ax.crossVectors(nv, az)
      o.position.set(T.x + (1 - e) * 4 * (T.h - 0.2), T.r * sin(T.f), T.r * cos(T.f)).addScaledVector(nv, 0.035 + (1 - e) * (5 + T.h * 5)); o.quaternion.setFromRotationMatrix(m.makeBasis(az.negate(), nv, ax))
      if (u < 1) { o.rotateX((1 - e) * 7 * (T.h - 0.5)); o.rotateZ((1 - e) * 6 * (hash(i, 2) - 0.5)) }
      const s = hid ? 0 : min(1, u * 5); o.scale.set(0.53 * s, s, T.w * 0.95 * s); o.updateMatrix(); tiles.setMatrixAt(i, o.matrix)
    }); tiles.instanceMatrix.needsUpdate = true
  }

  // ---------------------------------------------------------------- sail
  {
    const g = part('sail', 'Sail', 'The tower. Masts and the periscope rise out of it.', [0, 13.8, 0]), s = new THREE.Shape()
    s.moveTo(2.1, 0); s.bezierCurveTo(2.1, 0.62, 1.2, 0.74, 0.4, 0.7); s.bezierCurveTo(-0.6, 0.64, -1.6, 0.34, -2.3, 0); s.bezierCurveTo(-1.6, -0.34, -0.6, -0.64, 0.4, -0.7); s.bezierCurveTo(1.2, -0.74, 2.1, -0.62, 2.1, 0)
    const ge = new THREE.ExtrudeGeometry(s, { depth: 2.2, bevelEnabled: true, bevelSize: 0.2, bevelOffset: -0.2, bevelThickness: 0.2, bevelSegments: 6, curveSegments: 28 }); ge.rotateX(-PI / 2); ge.translate(2, 3.05, 0); add(g, ge, hullMat)
    for (const z of [-1, 1]) { const w = new THREE.Shape(); w.moveTo(0.5, 0); w.lineTo(0.35, 1.5); w.quadraticCurveTo(0.3, 1.62, 0.1, 1.62); w.lineTo(-0.3, 1.62); w.lineTo(-0.5, 0); const wg = new THREE.ExtrudeGeometry(w, { depth: 0.06, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }); wg.rotateX(z * PI / 2); wg.translate(2.2, 4.5, z * 0.6); add(g, wg, hullMat) }
    const mast = live(new THREE.Group()); g.add(mast); g.userData.mast = mast
    cyl(mast, 0.09, 2.2, M.steel, 2.5, 5.6, 0); box(mast, 0.26, 0.3, 0.22, M.dark, 2.55, 6.75, 0, 0.08); cyl(mast, 0.06, 0.06, L.cyan, 2.7, 6.78, 0, 'x'); cyl(mast, 0.06, 1.9, M.dark, 1.8, 5.5, 0.12); ball(mast, 0.12, M.white, 1.8, 6.5, 0.12); cyl(mast, 0.045, 2.4, M.dark, 1.1, 5.6, -0.08); cyl(mast, 0.11, 0.5, M.orange, 1.1, 6.6, -0.08); bake(mast)
    for (let i = 0; i < 4; i++) box(g, 0.05, 0.16, 0.26, L.warm, 3.96 - abs(i - 1.5) * 0.06, 4.75, (i - 1.5) * 0.29)
    bake(g)
  }

  // ---------------------------------------------------------------- rudders, propellers
  const fin = (w, h, t) => { // a wing: thick and round in front, sharp at the back
    const P = [], N = 24, K = 10, ix = [], ge = new THREE.BufferGeometry()
    for (let k = 0; k <= K; k++) { const s = k / K, c = w * (1 - 0.42 * s), th = t * (1 - 0.5 * s) * (s > 0.97 ? 0.35 : 1); for (let i = 0; i <= N; i++) { const a = i / N * 2 * PI, u = (1 + cos(a)) / 2, q = 1 - u, y = 5 * th * (0.2969 * sqrt(q) - 0.126 * q - 0.3516 * q * q + 0.2843 * q ** 3 - 0.1036 * q ** 4); P.push((u - 0.5) * c - s * w * 0.275, s * h, sin(a) >= 0 ? y : -y) } }
    for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) { const a = k * (N + 1) + i; ix.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1) }
    const c0 = P.length / 3; P.push(-0.25 * w, h * 1.01, 0); for (let i = 0; i < N; i++) ix.push(K * (N + 1) + i, K * (N + 1) + i + 1, c0)
    ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setIndex(ix); ge.computeVertexNormals(); return ge
  }
  { const ge = fin(2.1, 2.5, 0.2); ge.translate(-9.2, Ro(-9.2) * 0.7, 0); for (let i = 0; i < 4; i++) add(tg, ge.clone().rotateX(i * PI / 2), hullMat) }
  const blade = (c, skew, pitch, R, full) => {
    const P = [], ix = [], A = 18, B = 26
    for (let s = 0; s < 2; s++) for (let i = 0; i <= A; i++) for (let j = 0; j <= B; j++) {
      const u = i / A, v = j / B * 2 - 1, r = lerp(0.3, R, u), ch = c * (full ? 0.55 + 1.15 * u - 1.05 * u ** 3.2 : 0.72 + 1.1 * u - 1.55 * u ** 4) * sqrt(max(0.0005, 1 - u ** (full ? 9 : 7))), sk = skew * (u ** 1.7 - 0.18 * sin(u * PI)), pa = Math.atan(pitch / (r * 2.2 + 0.25)), l = v * ch
      const th = 0.075 * (1 - u * 0.75) * (1 - v * v) * (s ? 1 : -1) + 0.03 * (1 - v * v), an = sk + l * cos(pa) / r; P.push(l * sin(pa) + th - (full ? 0.18 * u : 0), r * cos(an), r * sin(an))
    }
    for (let s = 0; s < 2; s++) for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) { const a = s * (A + 1) * (B + 1) + i * (B + 1) + j, b = a + B + 1; s ? ix.push(a, b, a + 1, a + 1, b, b + 1) : ix.push(a, a + 1, b, a + 1, b + 1, b) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals(); return g
  }
  const prop = (n, mat, ...a) => { const g = new THREE.Group(), b = blade(...a); for (let i = 0; i < n; i++) add(g, b, mat, 0, 0, 0, i / n * 2 * PI); const hub = new THREE.LatheGeometry([[0.001, -0.95], [0.12, -0.87], [0.26, -0.5], [0.36, -0.1], [0.4, 0.35], [0.4, 0.42]].map(V2), 40); hub.rotateZ(-PI / 2); add(g, hub, mat); return g }
  const propMat = phys({ color: '#ffb23e', metalness: 0.85, roughness: 0.24, side: 2, clearcoat: 0.5 }, PF); const oldP = prop(4, phys({ color: '#b4c0cc', metalness: 0.8, roughness: 0.34, side: 2 }, PF), 0.62, 0, 1.5, 1.75, false), newP = prop(7, propMat, 0.56, 1, 1.25, 1.95, true)
  part('prop', 'Propeller', 'Seven curved blades turn slowly and make almost no bubbles.', [0, 10.2, 0]).add(oldP, newP)

  // ---------------------------------------------------------------- sonar
  {
    const g = part('sonar', 'Sonar', 'A ball of hundreds of microphones. It hears ships far away.', [-1.75, 3.1, 5]), n = 420, list = [], d = V(), q = new THREE.Quaternion(), e = new THREE.Euler(); ball(g, 1.42, M.dark, 8.62, 0, 0)
    for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, r = sqrt(1 - y * y), a = i * 2.39996; d.set(r * cos(a), y, r * sin(a)); e.setFromQuaternion(q.setFromUnitVectors(V(0, 1, 0), d)); list.push([d.x * 1.45 + 8.62, d.y * 1.45, d.z * 1.45, e.x, e.y, e.z]) }
    inst(g, new THREE.CylinderGeometry(0.085, 0.085, 0.07, 14), M.brass, list); for (const y of [-1, 1]) cyl(g, 0.12, 1.0, M.steel, 8.62, y * 1.8, 0); ringX(g, 1.2, 0.05, M.cut, 7.15); bake(g)
  }

  // ---------------------------------------------------------------- people
  const man = ({ suit, pants = M.navy, hat, mous, apron, bare, sit }) => {
    const g = live(new THREE.Group()), b = live(new THREE.Group()), skin = M.skin; g.add(b)
    for (const x of [-0.1, 0.1]) { if (sit) { pill(b, 0.1, 0.22, pants, x, 0.45, 0.16, 'z'); pill(b, 0.075, 0.26, skin, x, 0.22, 0.34); ball(b, 0.08, skin, x, 0.05, 0.39, 0.6).scale.z = 1.5 } else { pill(b, 0.1, 0.3, pants, x, 0.25, 0); ball(b, 0.11, M.black, x, 0.06, 0.05, 0.6).scale.z = 1.5 } }
    pill(b, 0.21, 0.24, suit, 0, 0.66, 0).scale.z = 0.85
    const head = live(new THREE.Group()); head.position.y = 1.08; b.add(head); ball(head, 0.19, skin, 0, 0, 0, 1.05); ball(head, 0.045, skin, 0, -0.01, 0.19); for (const x of [-0.07, 0.07]) ball(head, 0.022, M.black, x, 0.04, 0.17)
    if (mous) for (const x of [-1, 1]) pill(head, 0.028, 0.09, M.black, x * 0.055, -0.06, 0.19, 'x').rotation.z += x * -0.3
    if (hat === 'toque') { cyl(head, 0.17, 0.12, M.white, 0, 0.2, 0); ball(head, 0.21, M.white, 0, 0.36, 0, 0.75); for (let i = 0; i < 5; i++) ball(head, 0.1, M.white, cos(i * 1.257) * 0.13, 0.4, sin(i * 1.257) * 0.13) }
    if (hat === 'cap') { cyl(head, 0.19, 0.08, M.black, 0, 0.16, 0); cyl(head, 0.2, 0.09, M.white, 0, 0.23, 0, 'y', 0.25); box(head, 0.24, 0.025, 0.16, M.black, 0, 0.12, 0.19); ball(head, 0.03, M.brass, 0, 0.18, 0.2) }
    if (hat === 'helmet') { add(head, new THREE.SphereGeometry(0.215, 24, 12, 0, 2 * PI, 0, PI / 2), M.yellow, 0, 0.05, 0); cyl(head, 0.25, 0.03, M.yellow, 0, 0.06, 0.03) }
    if (hat === 'felt') { add(head, new THREE.ConeGeometry(0.22, 0.3, 24), M.cream, 0, 0.24, 0); cyl(head, 0.24, 0.05, M.cream, 0, 0.11, 0) }
    const arm = s => { const a = live(new THREE.Group()); a.position.set(s * 0.25, 0.82, 0); pill(a, 0.065, 0.24, bare ? skin : suit, 0, -0.16, 0); ball(a, 0.075, skin, 0, -0.36, 0); b.add(a); bake(a); return a }
    const aL = arm(-1), aR = arm(1); if (apron) box(b, 0.3, 0.42, 0.05, M.red, 0, 0.55, 0.17); bake(head); bake(b); Object.assign(g.userData, { head, aL, aR, body: b, man: 1 }); return g
  }

  // ---------------------------------------------------------------- decks, walls
  const FL = -1.5, UP = 0.35
  const deck = (g, x0, x1, y, mat, zf = 1.62) => {
    const s = new THREE.Shape(), n = 30, zw = x => sqrt(max(0, (Rp(x) - 0.2) ** 2 - y * y)); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n); s[i ? 'lineTo' : 'moveTo'](x, -zw(x)) } for (let i = n; i >= 0; i--) { const x = lerp(x0, x1, i / n); s.lineTo(x, min(zf, zw(x))) }
    const ge = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }); ge.rotateX(PI / 2); add(g, ge, mat, 0, y - 0.015, 0)
  }
  const wall = (g, x, mat, { y0 = -9, y1 = 9, zc = 0.55 } = {}) => { // a round bulkhead with a door, its front cut away and painted
    const R = Rp(x) - 0.19, s = new THREE.Shape(), n = 80; for (let i = 0; i <= n; i++) { const a = i / n * 2 * PI; s[i ? 'lineTo' : 'moveTo'](min(R * cos(a), zc), clamp(R * sin(a), y0, y1)) }
    const h = new THREE.Path(), dx = -0.55, b = max(y0, FL) + 0.05, w = 0.36, t = b + 1.3; h.moveTo(dx - w, b + w); h.lineTo(dx - w, t - w); h.absarc(dx, t - w, w, PI, 0, true); h.lineTo(dx + w, b + w); h.absarc(dx, b + w, w, 0, -PI, true); s.holes.push(h)
    const ge = new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 16 }); ge.rotateY(-PI / 2); add(g, ge, mat, x + 0.035, 0, 0)
    const hh = sqrt(R * R - zc * zc), a = max(-hh, y0), c = min(hh, y1); box(g, 0.1, c - a, 0.035, M.cut, x, (a + c) / 2, zc + 0.02, 0.01)
  }
  const strip = (g, x0, x1, y, z) => { box(g, x1 - x0, 0.05, 0.12, M.white, (x0 + x1) / 2, y + 0.045, z, 0.02); box(g, x1 - x0 - 0.08, 0.04, 0.07, L.warm, (x0 + x1) / 2, y, z, 0.02) }

  // ---- turbine room
  const rotor = live(new THREE.Group()), gear = live(new THREE.Group()), gear2 = live(new THREE.Group())
  {
    const g = part('engine', 'Turbine', 'Steam pushes the blades. The shaft turns the propeller.', [-2.1, 3.1, 5]); deck(g, -6.4, -3.42, FL, M.dark); wall(g, -3.4, M.teal)
    rotor.position.set(-4.55, -0.35, 0); g.add(rotor); cyl(rotor, 0.13, 2.4, M.steel, 0, 0, 0, 'x'); const bl = new THREE.BoxGeometry(0.09, 1, 0.14)
    for (let s = 0; s < 6; s++) { const R = 0.42 + s * 0.105, x = 0.75 - s * 0.27, n = 26; cyl(rotor, R * 0.55, 0.11, M.steel, x, 0, 0, 'x'); ringX(rotor, R * 1.01, 0.018, M.steel, x); inst(rotor, bl, M.brass, [...Array(n)].map((_, i) => { const a = i / n * 2 * PI; return [x, cos(a) * R * 0.76, sin(a) * R * 0.76, a, 0.0, 0, 0.5, R * 0.5, 0.6] })) } bake(rotor)
    { const ge = flat(new THREE.LatheGeometry([[0.5, 0.95], [0.62, 0.95], [1.16, -0.85], [1.04, -0.85], [0.5, 0.95]].map(V2), 60, 0, PI * 1.02)); ge.rotateZ(-PI / 2); ge.rotateX(PI - 0.75); add(g, ge, M.teal, -4.55, -0.35, 0) }
    for (const x of [-5.45, -3.75]) box(g, 0.18, 0.75, 1.2, M.dark, x, FL + 0.38, 0); cyl(tg, 0.12, 5.4, M.steel, -9.2, -0.05, 0, 'x')
    for (const [G, R, n, mt, y] of [[gear, 0.62, 28, M.brass, 0.0], [gear2, 0.3, 14, M.steel, -0.94]]) { G.position.set(-5.95, y, 0.15); cyl(G, R * 0.92, 0.22, mt, 0, 0, 0, 'x', R * 0.92, 48); for (let i = 0; i < n; i++) { const a = i / n * 2 * PI; box(G, 0.22, 0.1, 0.07, mt, 0, cos(a) * R * 0.95, sin(a) * R * 0.95, 0.015).rotation.x = a } cyl(G, 0.12, 0.34, M.dark, 0, 0, 0, 'x'); for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI; cyl(G, R * 0.16, 0.24, M.dark, 0, cos(a) * R * 0.55, sin(a) * R * 0.55, 'x') } g.add(G); bake(G) }
    box(g, 0.5, 1.25, 0.3, M.white, -3.85, FL + 0.7, -1.35); for (let i = 0; i < 9; i++) box(g, 0.07, 0.07, 0.03, [L.screen, L.red, L.warm][i % 3], -4.0 + (i % 3) * 0.13, FL + 0.95 + (i / 3 | 0) * 0.13, -1.19, 0.01)
    pipe(g, [[-3.4, 1.55, -0.5], [-5.4, 1.55, -0.5], [-5.4, 0.6, -0.7]], 0.1, M.hot); pipe(g, [[-3.45, 1.78, 0.2], [-5.2, 1.7, 0.2]], 0.05, M.copper); pipe(g, [[-3.45, 1.3, -1.3], [-5.0, 1.3, -1.3], [-5.0, -0.8, -1.35]], 0.06, M.yellow); strip(g, -5.0, -3.7, 2.02, -0.2)
    const e = man({ suit: M.orange, hat: 'helmet' }); e.position.set(-5.1, FL, 1.15); e.rotation.y = 0.5; g.add(e); anim.push(t => { e.userData.aR.rotation.x = -1.5 + 0.35 * sin(t * 5); e.userData.aL.rotation.z = -0.15; e.userData.head.rotation.y = 0.4 * sin(t * 0.9) }); bake(g)
  }
  // ---- diesel, the wrong engine
  const diesel = part('diesel', 'Diesel engine', 'It needs air to breathe. Under water it stops.', [0, -9, 4])
  { const g = diesel; box(g, 2.0, 0.85, 1.1, M.red, 0, 0.55, 0, 0.1); box(g, 2.2, 0.25, 1.25, M.dark, 0, 0.12, 0, 0.06); for (let i = 0; i < 4; i++) { cyl(g, 0.19, 0.5, M.steel, -0.72 + i * 0.48, 1.15, 0); for (let k = 0; k < 3; k++) cyl(g, 0.24, 0.035, M.dark, -0.72 + i * 0.48, 1.03 + k * 0.1, 0) } pipe(g, [[-0.72, 1.3, 0.3], [0.9, 1.3, 0.3], [0.9, 1.9, 0.3]], 0.1, M.copper); cyl(g, 0.45, 0.16, M.dark, 1.15, 0.6, 0, 'x'); bake(g) }
  // ---- reactor
  {
    const g = part('reactor', 'Reactor', 'Splitting atoms makes heat. One load of fuel lasts for decades.', [-0.7, 3.1, 5]), X = -2.35; deck(g, -3.36, -0.42, FL, M.dark); wall(g, -0.4, M.teal)
    const vessel = (x, R, y0, y1, dome, th, a0, a1, mat) => { // a tank with thick walls, its front cut away
      const p = [], N = 14; for (let i = 0; i <= N; i++) { const a = -PI / 2 + i / N * PI / 2; p.push([R * cos(a), y0 + R * dome * (1 + sin(a))]) } for (let i = 0; i <= N; i++) { const a = i / N * PI / 2; p.push([R * cos(a), y1 - R * dome * (1 - sin(a))]) }
      const all = [...p, ...p.map(([r, y]) => [max(0.001, r - th), clamp(y, y0 + th, y1 - th)]).reverse(), p[0]].map(V2), ge = new THREE.LatheGeometry(all, 56, a0, a1); add(g, ge, mat, x, 0, 0)
      if (a1 < 6.28) for (const a of [a0, a0 + a1]) add(g, new THREE.ShapeGeometry(new THREE.Shape(all)), M.cut, x, 0, 0, 0, a - PI / 2)
    }
    vessel(X, 0.8, FL + 0.12, 1.6, 0.6, 0.13, 0.72, 2 * PI - 1.44, M.vessel); vessel(-0.98, 0.42, FL + 0.12, 1.3, 0.8, 0.05, 0, 2 * PI, M.copper)
    add(g, new THREE.TorusGeometry(0.84, 0.075, 12, 60, 2 * PI - 1.5), M.steel, X, 0.92, 0, PI / 2, 0, PI / 2 + 0.75)
    const rods = []; for (let q = -3; q <= 3; q++) for (let r = -3; r <= 3; r++) if (abs(q + r) <= 3) rods.push([X + (q + r / 2) * 0.16, -0.35, r * 0.139]); inst(g, new THREE.CapsuleGeometry(0.045, 1.25, 4, 12), L.cyan, rods).castShadow = false; for (const y of [-1.05, 0.38]) cyl(g, 0.6, 0.05, M.steel, X, y, 0)
    const cr = live(new THREE.Group()); g.add(cr); g.userData.cr = cr; for (let i = 0; i < 7; i++) { const a = i * PI / 3; cyl(cr, 0.03, 1.1, M.dark, X + (i ? cos(a) * 0.3 : 0), 1.0, i ? sin(a) * 0.3 : 0) } bake(cr)
    for (const y of [-0.9, -0.2, 0.5]) add(g, new THREE.TorusGeometry(0.43, 0.03, 8, 40), M.steel, -0.98, y, 0, PI / 2)
    pipe(g, [[X + 0.7, 0.62, 0.35], [-1.55, 0.62, 0.45], [-1.15, 0.62, 0.3]], 0.12, M.hot); pipe(g, [[X + 0.7, -0.85, 0.35], [-1.5, -0.85, 0.45], [-1.15, -0.85, 0.3]], 0.12, M.teal); pipe(g, [[-0.98, 1.2, 0], [-0.98, 1.85, 0], [-3.4, 1.85, -0.1]], 0.13, M.hot); strip(g, -3.1, -1.6, 2.1, -0.5); bake(g)
  }
  // ---- water and air
  const tubes = []
  {
    const g = part('air', 'Water and air', 'Boils the sea for drinking water, then splits it to get oxygen.', [1.2, 3.1, 5]), X = 0.15; deck(g, -0.38, 1.82, FL, M.floor); wall(g, 1.85, M.mint)
    cyl(g, 0.42, 0.9, M.copper, X, FL + 0.75, 0.35); ball(g, 0.42, M.copper, X, FL + 1.2, 0.35, 0.8); cyl(g, 0.48, 0.2, M.dark, X, FL + 0.2, 0.35); for (let i = 0; i < 14; i++) box(g, 0.05, 0.07, 0.05, L.hot, X + cos(i / 7 * PI) * 0.46, FL + 0.28, 0.35 + sin(i / 7 * PI) * 0.46, 0.02)
    pipe(g, [[X, FL + 1.5, 0.35], [X, 0.75, 0.35], [0.6, 0.75, 0.35], [0.95, 0.75, 0.55], [0.95, 0.3, 0.55]], 0.07, M.brass); cyl(g, 0.13, 0.05, M.white, X, FL + 0.95, 0.78, 'z')
    for (const x of [0.95, 1.4]) {
      cyl(g, 0.2, 0.12, M.dark, x, FL + 0.1, 0.55); cyl(g, 0.2, 0.12, M.brass, x, 0.25, 0.55); cyl(g, 0.02, 1.2, M.steel, x, -0.8, 0.55)
      const gl = live(add(g, new THREE.CylinderGeometry(0.18, 0.18, 1.6, 32, 1, true), M.glass, x, -0.62, 0.55)), w = live(add(g, new THREE.CylinderGeometry(0.16, 0.16, 1.35, 28), M.tubeWater, x, -0.75, 0.55)); gl.castShadow = w.castShadow = false; gl.renderOrder = 4; w.renderOrder = 3; tubes.push(V(x, -0.75, 0.55))
    }
    for (let i = 0; i < 3; i++) pill(g, 0.16, 0.9, i % 2 ? M.white : M.teal, 0.3 + i * 0.4, 1.1, -1.1); pipe(g, [[1.4, 0.3, 0.55], [1.4, 0.95, 0.2], [1.4, 1.75, -0.2], [0.2, 1.75, -0.2]], 0.06, M.mint); strip(g, 0, 1.5, 2.1, -0.35); box(g, 0.5, 0.36, 0.1, M.dark, 0.7, 1.2, -0.4); box(g, 0.42, 0.28, 0.02, L.screen, 0.7, 1.2, -0.34); bake(g)
  }
  // ---- galley
  const soup = V(2.98, FL + 1.1, 0.72)
  {
    const g = part('galley', 'Galley', 'The cook feeds everyone. Food is what finally brings the boat home.', [-0.9, -2.9, 5]); deck(g, 1.9, 4.12, FL, M.floor); for (let i = 0; i < 5; i++) for (let k = 0; k < 6; k++) if ((i + k) % 2) box(g, 0.42, 0.012, 0.42, M.red, 2.12 + i * 0.44, FL + 0.008, -1.0 + k * 0.44, 0.004)
    wall(g, 4.15, M.mint, { y1: UP - 0.1 }); box(g, 1.15, 0.8, 0.62, M.white, 2.65, FL + 0.4, 0.72, 0.05); box(g, 0.7, 0.42, 0.03, M.black, 2.65, FL + 0.38, 1.04, 0.03); box(g, 0.5, 0.03, 0.05, M.steel, 2.65, FL + 0.64, 1.07, 0.01); for (let i = 0; i < 4; i++) cyl(g, 0.035, 0.04, M.red, 2.3 + i * 0.23, FL + 0.73, 1.05, 'z')
    add(g, flat(new THREE.LatheGeometry([[0.001, 0], [0.26, 0], [0.3, 0.04], [0.3, 0.36], [0.32, 0.38], [0.28, 0.38], [0.27, 0.3], [0.001, 0.3]].map(V2), 48)), M.pot, soup.x, FL + 0.81, soup.z); cyl(g, 0.275, 0.03, M.soup, soup.x, FL + 1.13, soup.z); for (const s of [-1, 1]) add(g, new THREE.TorusGeometry(0.07, 0.02, 8, 16), M.steel, soup.x + s * 0.34, FL + 1.08, soup.z)
    for (let i = 0; i < 3; i++) { box(g, 1.9, 0.04, 0.32, M.wood, 3.05, FL + 0.75 + i * 0.4, -1.4, 0.01); for (let k = 0; k < 8; k++) { const h = 0.15 + hash(i, k) * 0.12; cyl(g, 0.07 + hash(k, i) * 0.03, h, [M.red, M.yellow, M.mint, M.orange, M.white, M.teal][(i * 3 + k * 5) % 6], 2.25 + k * 0.23, FL + 0.77 + i * 0.4 + h / 2, -1.38) } }
    cyl(g, 0.3, 0.05, M.wood, 3.7, FL + 0.62, 0.95); cyl(g, 0.05, 0.6, M.steel, 3.7, FL + 0.3, 0.95); for (const [x, z] of [[3.6, 1.05], [3.82, 0.85]]) { cyl(g, 0.09, 0.06, M.white, x, FL + 0.68, z, 'y', 0.13); cyl(g, 0.1, 0.015, M.soup, x, FL + 0.712, z) }
    const c = man({ suit: M.white, hat: 'toque', mous: 1, apron: 1 }), spoon = live(new THREE.Group()); c.position.set(2.48, FL + 0.2, 0.12); g.add(c, spoon); box(g, 0.55, 0.18, 0.4, M.wood, 2.48, FL + 0.1, 0.12, 0.03); cyl(spoon, 0.02, 0.7, M.wood, 0, 0.3, 0)
    anim.push(t => { const a = t * 3.2; spoon.position.set(soup.x + 0.12 * cos(a), FL + 1.1, soup.z + 0.12 * sin(a)); spoon.rotation.set(-0.3 + 0.12 * sin(a), 0, -0.25 - 0.1 * cos(a)); c.userData.aR.rotation.set(-1.05 + 0.16 * sin(a), 0, 0.7 + 0.2 * cos(a)); c.userData.aL.rotation.set(-0.5, 0, -0.5); c.userData.head.rotation.set(0.14, 0.25 * sin(t * 0.8), 0.06 * sin(a)); c.userData.body.position.y = 0.015 * sin(a * 2) }); strip(g, 2.2, 3.9, UP - 0.2, 0.2); bake(g)
  }
  // ---- sauna
  {
    const g = part('sauna', 'Sauna', 'Really. The largest submarines ever built had one.', [1.1, -2.9, 5]); deck(g, 4.2, 6.2, FL, M.wood); for (let i = 0; i < 7; i++) { const y = FL + 0.16 + i * 0.25; box(g, 1.9, 0.22, 0.06, M.wood, 5.2, y, -min(1.35, sqrt(max(0.1, 1.9 ** 2 - y * y))), 0.02) }
    for (const [y, z] of [[0.5, -0.7], [0.98, -1.05]]) { box(g, 1.1, 0.07, 0.5, M.wood, 5.55, FL + y, z, 0.02); for (const x of [5.07, 6.0]) box(g, 0.07, y, 0.35, M.wood, x, FL + y / 2, z, 0.01) }
    box(g, 0.55, 0.6, 0.5, M.dark, 4.6, FL + 0.32, 0.1, 0.04); for (let i = 0; i < 16; i++) ball(g, 0.09 + hash(i) * 0.05, i % 3 ? M.stone : L.hot, 4.42 + hash(i, 1) * 0.36, FL + 0.66 + hash(i, 3) * 0.08, -0.07 + hash(i, 2) * 0.34, 0.8); cyl(g, 0.15, 0.22, M.wood, 5.2, FL + 0.12, 0.6, 'y', 0.17)
    const s = man({ suit: M.skin, pants: M.white, hat: 'felt', bare: 1, mous: 1, sit: 1 }); s.position.set(5.5, FL + 0.19, -0.6); g.add(s); anim.push(t => { s.userData.body.rotation.x = -0.08; s.userData.aL.rotation.set(-0.5, 0, -0.35); s.userData.aR.rotation.set(-0.75 - 0.9 * max(0, sin(t * 1.4)), 0, 0.3); s.userData.head.rotation.set(0.1 * sin(t * 0.7) - 0.05, 0.3, 0) }); box(g, 0.2, 0.2, 0.06, L.lamp, 5.9, UP - 0.4, -0.9, 0.05); strip(g, 4.4, 5.8, UP - 0.2, 0.1); bake(g)
  }
  // ---- control room
  {
    const g = part('control', 'Control room', 'The captain looks through the periscope.', [-9.3, -4.8, 5]); deck(g, 1.9, 4.12, UP, M.floor, 1.75); wall(g, 4.15, M.teal, { y0: UP, zc: 0.4 }); cyl(g, 0.09, 1.9, M.steel, 2.5, UP + 1.0, 0.35); cyl(g, 0.15, 0.4, M.dark, 2.5, UP + 0.98, 0.35); box(g, 0.12, 0.1, 0.22, M.brass, 2.5, UP + 1.02, 0.52, 0.03); for (const s of [-1, 1]) cyl(g, 0.03, 0.22, M.brass, 2.5 + s * 0.24, UP + 0.9, 0.35, 'x')
    box(g, 1.4, 0.62, 0.5, M.navy, 3.3, UP + 0.32, -0.95, 0.05); box(g, 1.5, 0.5, 0.08, M.dark, 3.25, UP + 0.85, -1.05, 0.04); for (let i = 0; i < 3; i++) box(g, 0.4, 0.32, 0.02, [L.screen, L.cyan, L.screen][i], 2.76 + i * 0.49, UP + 0.87, -1.0, 0.02); for (let i = 0; i < 12; i++) cyl(g, 0.025, 0.03, [L.red, L.warm, L.screen][i % 3], 2.75 + i * 0.1, UP + 0.65, -0.82 + (i % 2) * 0.1)
    const c = man({ suit: M.navy, pants: M.black, hat: 'cap', mous: 1 }); c.position.set(2.5, UP, 0.95); g.add(c); anim.push(t => { c.userData.aL.rotation.set(-1.35, 0, 0.1); c.userData.aR.rotation.set(-1.35, 0, -0.1); c.rotation.y = PI * 0.92 + 0.1 * sin(t * 0.6) }); cyl(g, 0.17, 0.06, M.red, 3.5, UP + 0.42, 0.25); cyl(g, 0.04, 0.4, M.steel, 3.5, UP + 0.2, 0.25); strip(g, 2.9, 3.9, 2.0, -0.4); bake(g)
  }
  // ---- bunks
  {
    const g = part('bunks', 'Bunks', 'Sailors sleep in shifts, so a bunk is never empty for long.', [-7.3, -4.8, 5]); deck(g, 4.2, 6.2, UP, M.wood, 1.6)
    for (let k = 0; k < 2; k++) {
      const y = UP + 0.28 + k * 0.72, l = k ? 1.35 : 1.75, x = 5.1 - k * 0.1; box(g, l, 0.1, 0.72, M.navy, x, y, -0.3, 0.03); box(g, l - 0.06, 0.12, 0.66, M.white, x, y + 0.1, -0.3, 0.05); box(g, 0.3, 0.12, 0.5, M.cream, x + l / 2 - 0.22, y + 0.2, -0.3, 0.06)
      const bl = live(box(g, l * 0.62, 0.24, 0.7, k ? M.red : M.teal, x - l * 0.16, y + 0.2, -0.3, 0.1)); ball(g, 0.15, M.skin, x + l / 2 - 0.26, y + 0.32, -0.28); ball(g, 0.13, M.black, x + l / 2 - 0.2, y + 0.38, -0.32); anim.push(t => { bl.scale.y = 1 + 0.09 * sin(t * 1.9 + k * 2); bl.position.y = y + 0.2 + 0.01 * sin(t * 1.9 + k * 2) })
    }
    for (const x of [4.28, 5.95]) cyl(g, 0.035, 1.3, M.brass, x, UP + 0.65, 0.1); box(g, 0.12, 0.12, 0.05, L.lamp, 4.5, UP + 1.45, -0.5, 0.03); strip(g, 4.4, 5.4, 1.86, -0.3); bake(g)
  }

  // lamps inside. Their number never changes, so shaders compile once
  const lamps = [['#ffe0b0', -4.6, 1.2, 1.0], ['#4fe0ff', -2.3, -0.2, 1.1], ['#d8fff0', 0.7, 1.0, 1.0], ['#ffd9a0', 3.0, -0.05, 1.0], ['#ff8a3a', 5.1, -0.3, 0.7], ['#ffe6c0', 3.6, 1.7, 0.9]].map(([c, x, y, z]) => { const l = new THREE.PointLight(c, 0, 6.5, 1.6); l.position.set(x, y, z); root.add(l); return l })
  const ROOMS = ['engine', 'reactor', 'air', 'galley', 'sauna', 'control', 'bunks']
  const MID = { engine: [-4.9, 0, 0], reactor: [-1.9, 0, 0], air: [0.7, 0, 0], galley: [3, -0.6, 0], sauna: [5.2, -0.6, 0], control: [3, 1.3, 0], bunks: [5.2, 1.3, 0], sonar: [8.62, 0, 0] }
  for (const k in parts) parts[k].userData.mid = V(...(MID[k] || { prop: [-11.9, 0, 0], sail: [2, 4.4, 0], nose: [9, 0, 1], tail: [-9.5, 0, 1], hull: [0, 3, 0], ballast: [0, -2.8, 2], tiles: [0, 3, 0], pressure: [0, -2, 0], diesel: [0, 0.6, 0], pipe: [0, 0, 0] }[k]))
  // taken apart on a wide screen: two shelves instead of a tower
  const SHELF = { engine: [-12.1, -5, 5], reactor: [-9.3, -5, 5], air: [-6.5, -5, 5], control: [-3, -4.5, 5], galley: [-3, -6.3, 5], bunks: [0.8, -4.5, 5], sauna: [0.8, -6.3, 5], sonar: [4.65, -5, 5], pressure: [13.5, 6.5, 0], sail: [-7.5, 9.6, 0] }
  for (const k in parts) parts[k].userData.ex2 = V(...(SHELF[k] || [-7.5, 6.5, 0]))
  const S = { pipe: 0, wide: 0, weldGap: 0, weld: 0, crush: 0, ribs: 0, skin: 0, openP: 0, squeeze: 0, hull: 0, openO: 0, level: -9, slosh: 0, sail: 0, tiles: 0, swap: 0, spin: 0, light: 0, reactor: 0, turbine: 0, rooms: 0, diesel: 0, sonar: 0, mast: 1, explode: 0, roomK: {}, cr: 1 }

  // ---------------------------------------------------------------- one function sets everything
  function update(p, t) {
    const s = { ...S, ...p }, P = parts, show = (g, k) => g.visible = k > 0.001
    if (show(P.pipe, s.pipe)) { uGap.value = s.weldGap; uWeld.value = s.weld; uCrush.value = s.crush }
    if (show(P.pressure, max(s.ribs, s.skin))) {
      pShell.open(s.openP); uOpenP.value = s.openP; uGrow.value = s.skin >= 1 ? 99 : lerp(-7.2, 7.2, s.skin); pShell.group.visible = s.skin > 0
      ribs.forEach((m, i) => { const u = clamp(s.ribs * 13 - i), k = 1 - outCubic(u), e = (u >= 1 ? 1 : spring(u * 0.5, 2.4, 0.55)) * m.userData.k; m.visible = u > 0; m.position.x = m.userData.x + k * 14; m.scale.set(1, e, e); m.rotation.x = k * 2.5 })
    }
    const q = 1 - s.squeeze * 0.06; P.pressure.scale.set(1, q, q)
    const hk = [0, 1, 2].map(k => clamp(s.hull * 1.5 - k * 0.25)), far = hk.map(k => 1 - outCubic(k))
    show(P.hull, hk[0]); show(P.nose, hk[1]); show(P.tail, hk[2]); show(P.prop, hk[2]); for (const h of [oShell, nShell, tShell]) h.open(s.openO); uPaint.value = smooth((s.tiles - 0.25) / 0.6) * 0.9
    if (show(P.ballast, s.level > -3.4 && s.hull >= 0.99 ? 1 : 0)) { wShell.open(s.openO); uLevel.value = s.level; uSlosh.value = s.slosh }
    show(P.tiles, s.tiles); drawTiles(s.tiles, s.openO); show(P.sail, s.sail); show(P.sonar, s.sonar); P.sail.userData.mast.position.y = (s.mast - 1) * 1.9
    oldP.visible = s.swap < 0.5; newP.visible = s.swap > 0; oldP.rotation.x = s.spin; newP.rotation.x = s.spin * 0.6; const of = clamp(s.swap * 2); oldP.position.set(-11.9 - 9 * inCubic(of), -3 * of * of, 2 * of * of); newP.position.set(-11.9 - 7 * (1 - outCubic(clamp(s.swap * 2 - 0.9))), 0, 0)
    rotor.rotation.x = s.turbine * 3; gear.rotation.x = s.turbine; gear2.rotation.x = -s.turbine * 2 - 0.1; show(diesel, s.diesel); P.reactor.userData.cr.position.y = s.cr * 0.5
    if (s.hop) for (const h of s.hop) h.g.position.y = h.y0 + max(0, sin(h.u * PI)) * 0.34
    const li = s.light, re = s.reactor; L.warm.emissiveIntensity = L.lamp.emissiveIntensity = 3.2 * li; L.screen.emissiveIntensity = 1.6 * li; L.red.emissiveIntensity = 3 * li; L.hot.emissiveIntensity = 3.2 * max(li * 0.6, re); L.cyan.emissiveIntensity = 0.1 + 2.6 * re; uHeat.value = re * 1.1
    lamps.forEach((l, i) => { l.intensity = [6, 2, 5, 5, 6, 5][i] * li + (i === 1 ? 10 * re * (0.95 + 0.05 * sin(t * 30)) : 0) }); if (s.rooms > 0 || Object.keys(s.roomK).length) anim.forEach(f => f(t))
    for (const g of Object.values(P)) { const u = g.userData, e = s.explode, x = s.wide ? u.ex2 : u.ex; g.position.copy(x).multiplyScalar(e).add(u.off) }
    const big = (g, k) => { const z = 1 + 0.5 * s.explode; g.scale.setScalar(z); g.position.addScaledVector(g.userData.mid, 1 - z) } // small rooms grow when the boat comes apart
    for (const k of ROOMS) { const v = s.roomK[k] ?? s.rooms, g = P[k]; show(g, v); if (v < 1) { const f = 1 - outCubic(v); g.scale.setScalar(0.001 + spring(v * 0.9, 1.6, 0.6)); g.position.z += f * 6; g.position.y += f * 3 } else big(g, k) } big(P.sonar, 'sonar')
    if (s.hull < 1) { P.hull.position.y += far[0] * 16; P.hull.position.z -= far[0] * 6; P.nose.position.x += far[1] * 22; P.tail.position.x -= far[2] * 22; P.prop.position.x -= far[2] * 22 }
    const k = 1 - outCubic(s.sail); P.sail.position.y += k * 18; P.sail.rotation.y = k * 2
  }
  return { root, parts, update, propMat, M, L, lamps, tubes, soup, FL, UP, defaults: S, ROOMS }
}
