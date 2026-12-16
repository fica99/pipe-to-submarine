// Small things that both the film and the interactive model use: foam, drops, water pressing on the hull, a whale.
import * as THREE from 'three'
import { std, phys, PING } from './sea.js'
import { Rp } from './sub.js'
import { clamp, lerp, hash } from './lib.js'
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { sin, cos, PI, max, min } = Math

// soft puffs: smoke, steam and foam
export function makePuffs(n, px = 1920) {
  const pg = new THREE.BufferGeometry(); for (const [k, m] of [['position', 3], ['aC', 4], ['aS', 2]]) pg.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * m), m))
  const p = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uPx: { value: px } }, vertexShader: 'attribute vec4 aC; attribute vec2 aS; varying vec4 c; varying float r; uniform float uPx; void main(){ c = aC; r = aS.y; vec4 v = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(900., aS.x * uPx * projectionMatrix[1][1] * .5 / -v.z); }', fragmentShader: 'varying vec4 c; varying float r; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); } void main(){ vec2 q = gl_PointCoord * 2. - 1.; float k = n(q * 1.7 + r * 50.) * .6 + n(q * 4. + r * 90.) * .4; float a = smoothstep(1., .1, length(q) + (k - .5) * .9); float l = .75 + .5 * (k - q.y * .35); gl_FragColor = vec4(c.rgb * l, a * c.a); }' })); p.frustumCulled = false; p.renderOrder = 9; return p
}
// a whale nobody saw
export const pingMat = (k, warm, o = {}) => std({ color: '#0a1420', roughness: 1, ...o }, { key: 'lping' + k, pre: PING(k, warm), caustic: 0 })
export function makeWhale(m) { const whale = new THREE.Group(); const g = new THREE.SphereGeometry(1, 80, 50), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), r = (1 - max(0, -x) ** 1.2 * 0.86) * (1 - 0.12 * max(0, x)); p.setXYZ(i, x * 11, p.getY(i) * 2.9 * r - (p.getY(i) < 0 ? 0.5 * max(0, x) : 0) + 0.9 * max(0, -x) ** 2, p.getZ(i) * 2.5 * r) } g.computeVertexNormals();  whale.add(new THREE.Mesh(g, m)); const fl = (l, w, x, y, z, rx, ry, rz) => { const s = new THREE.SphereGeometry(1, 30, 16), q = s.attributes.position; for (let i = 0; i < q.count; i++) { const k = (q.getZ(i) + 1) / 2; q.setXYZ(i, q.getX(i) * w * (1 - 0.5 * k) - k * k * w * 1.3, q.getY(i) * 0.22 * (1 - k * 0.6), k * l) } s.computeVertexNormals(); const a = new THREE.Mesh(s, m); a.position.set(x, y, z); a.rotation.set(rx, ry, rz); whale.add(a) }; fl(4.2, 1.3, 4, -1.4, 1.6, 0.5, 0, 0); fl(4.2, 1.3, 4, -1.4, -1.6, -0.5 + PI, 0, 0); fl(3.6, 1.2, -10.6, 0.95, 0, 0, 0, 0); fl(3.6, 1.2, -10.6, 0.95, 0, PI, 0, 0); return whale }
export const makeDrops = n => { const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std({ color: '#f4feff', roughness: 0.2, emissive: '#9fe6ee', emissiveIntensity: 0.35 }, { noFog: true, caustic: 0, key: 'drop' }), n); m.frustumCulled = false; return m }
// red cones: water pressing on the hull from every side
export function makePress() {
  const NP = 520, press = new THREE.InstancedMesh(new THREE.ConeGeometry(0.085, 1.0, 10).translate(0, -0.5, 0).rotateX(PI), phys({ color: '#ff5436', roughness: 0.35, clearcoat: 1, emissive: '#ff2a10', emissiveIntensity: 0.35 }, { key: 'press' }), NP); press.frustumCulled = false; press.castShadow = false;
  const PN = [...Array(NP)].map((_, i) => { const x = lerp(-6.7, 6.7, (i + 0.5) / NP), f = i * 2.39996, r = Rp(x), d = (Rp(x + 0.02) - Rp(x - 0.02)) / 0.04, n = V(-clamp(d, -6, 6), sin(f), cos(f)).normalize(); return { p: V(x, r * sin(f), r * cos(f)), n, h: hash(i), q: new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), n) } })
  return { mesh: press, at: PN }
}
