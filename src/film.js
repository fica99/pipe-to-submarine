// The film. world(t) puts everything in its place for the moment t, in any order, so frames can be rendered in parallel.
import * as THREE from 'three'
import { U, makeSurface, makeDust, makeFish, makeFloor, Bubbles, phys, std, PING } from './sea.js'
import { makeSub, Rp } from './sub.js'
import { glyph, crumple, word, solid, fill } from './type3d.js'
import { makePuffs, makeWhale, makeDrops, makePress, pingMat } from './fx.js'
import { Stage, setSea } from './stage.js'
import { clamp, lerp, span, smooth, outExpo, outCubic, inCubic, inOut, spring, hash, noise, track, path } from './lib.js'
import { DEPTH, explodeAt } from './plan.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { sin, cos, PI, abs, max, min, exp, floor } = Math, D2R = PI / 180, lin = x => x
const on = (t, a, b) => t >= a && t < b

export function makeFilm(canvas, { film = true } = {}) {
  const st = new Stage(canvas, { film }), scene = st.scene, sub = makeSub(); scene.add(sub.root); sub.propMat.envMap = st.env.type; sub.propMat.envMapIntensity = 0.9
  const surf = makeSurface(), dust = makeDust(), fish = makeFish(), seabed = makeFloor(); scene.add(surf, dust, fish, seabed)
  const all = []; const reg = o => { scene.add(o); all.push(o); return o }

  // ---------------------------------------------------------------- letters: every word is made of what its scene is about
  const letterMats = [], lit = m => { m.envMap = st.env.type; letterMats.push(m); return m }
  const steelM = u => lit(phys({ color: '#e6edf4', metalness: 1, roughness: 0.2, side: 2 }, { morph: u, key: 'lsteel', pre: PING('0.8') }))
  const tiM = () => lit(phys({ color: '#dcd2ff', metalness: 1, roughness: 0.2, iridescence: 1, iridescenceIOR: 1.8, iridescenceThicknessMinimum: 300, iridescenceThicknessMaximum: 300, envMapIntensity: 1.5 }, { key: 'lti' }))
  const goldM = () => lit(phys({ color: '#ffb300', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.1 }, { key: 'lpaint' }))
  const heatM = u => std({ color: '#3a3230', metalness: 0.5, roughness: 0.6 }, { key: 'lheat', uniforms: { uH: u }, fragPars: 'uniform float uH; float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float hn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hh(i), hh(i+vec2(1,0)), f.x), mix(hh(i+vec2(0,1)), hh(i+vec2(1,1)), f.x), f.y); }', frag: '{ float n = hn(vO.xy * 5.0 + uT * 0.6) * 0.6 + hn(vO.xy * 13.0 - uT * 0.9) * 0.4; float k = clamp(uH * 1.35 - 0.25 - vO.y * 0.45 + (n - 0.5) * 0.9, 0.0, 1.25); vec3 c = mix(vec3(0.0), vec3(1.4, 0.05, 0.0), smoothstep(0.0, 0.4, k)); c = mix(c, vec3(2.5, 0.42, 0.02), smoothstep(0.35, 0.85, k)); c = mix(c, vec3(3.4, 1.35, 0.16), smoothstep(0.8, 1.25, k)); totalEmissiveRadiance += c; }', caustic: 0 })
  const rubberM = () => lit(phys({ color: '#5a6b80', roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.3 }, { key: 'lrub', frag: '{ vec2 q = fract(vO.xy * 7.0) - 0.5; float l = smoothstep(0.44, 0.49, max(abs(q.x), abs(q.y))); diffuseColor.rgb *= 1.0 - 0.85 * l; }' }))
  const loudM = () => lit(phys({ color: '#ff3a12', roughness: 0.3, clearcoat: 1, emissive: '#ff2a06', emissiveIntensity: 0.4 }, { key: 'lloud' }))
  const pingM = pingMat
  const woodM = () => std({ color: '#d58a4a', roughness: 0.6 }, { key: 'lwood', frag: '{ float g = sin(vO.y * 46.0 + sin(vO.x * 5.0) * 2.0) * 0.5 + 0.5; diffuseColor.rgb *= 0.78 + 0.32 * g; }' })
  const bulbM = std({ color: '#fff', emissive: '#ffb04a', emissiveIntensity: 6, roughness: 0.3 }, { caustic: 0, noFog: true, key: 'bulb' })
  const glassM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, uniforms: U, vertexShader: 'varying vec3 n, e; void main(){ vec4 w = modelMatrix * vec4(position, 1.); n = normalize(mat3(modelMatrix) * normal); e = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying vec3 n, e; uniform vec3 uUp; void main(){ vec3 v = normalize(e), m = normalize(n); float c = abs(dot(v, m)), f = pow(1. - c, 2.4); vec3 r = reflect(-v, m); float h = pow(max(dot(r, normalize(vec3(.5, .75, .45))), 0.), 40.) * 5. + smoothstep(.6, .95, r.y) * .5; gl_FragColor = vec4(vec3(.75, 1., 1.) * (f * 1.7 + .12) + uUp * .25 + h, clamp(.16 + f * .9 + h * .6, 0., 1.)); }' })
  const waterM = u => phys({ color: '#0fb4e6', roughness: 0.1, transparent: true, opacity: 0.93, emissive: '#0468a8', emissiveIntensity: 0.9, side: 2 }, { key: 'lwater', uniforms: { uLv: u }, fragPars: 'uniform float uLv;', frag: 'float lv = uLv + 0.02 * sin(vO.x * 9.0 + uT * 5.0); if (vO.y > lv) discard; totalEmissiveRadiance += vec3(0.4, 1.3, 1.5) * smoothstep(0.05, 0.0, lv - vO.y);', caustic: 0 })

  const crushed = {}; const crushGeo = c => crushed[c] ||= crumple(glyph(c, { depth: 0.34, bevel: 0.05, fine: 0.07 }), 0.2, c.charCodeAt(0))
  const steelWord = (text, o) => word(text, c => { const u = { value: 0 }, g = crushGeo(c), m = new THREE.Mesh(g, steelM(u)); m.userData = { w: g.userData.w, u }; m.castShadow = m.receiveShadow = true; return m }, o)
  const own = (mk, o = { depth: 0.34, bevel: 0.05 }) => (c, i) => { const m = solid(mk(i), o)(c, i); return m }
  const bubbleWord = (text, o) => word(text, c => { const g = new THREE.Group(), f = fill(c, 150, 0.085), b = new Bubbles(f.p.length, 1, 1); g.userData = { w: f.w, b, p: f.p }; g.add(b.mesh); const core = new THREE.Mesh(glyph(c, { depth: 0.1, bevel: 0.02 }), phys({ color: '#8ff3ff', transparent: true, opacity: 0.22, emissive: '#2fd8ff', emissiveIntensity: 0.5 }, { caustic: 0, key: 'bcore' })); core.position.z = -0.14; core.castShadow = false; g.add(core); return g }, o)
  const bulbWord = (text, o) => word(text, c => { const g = new THREE.Group(), m = solid(woodM(), { depth: 0.26, bevel: 0.04 })(c), f = fill(c, 26, 0.06), im = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), bulbM, f.p.length), q = new THREE.Matrix4(); f.p.forEach((p, i) => im.setMatrixAt(i, q.makeScale(0.042, 0.042, 0.042).setPosition(p[0], p[1], 0.15))); g.add(m, im); g.userData = { w: m.userData.w }; return g }, o)
  const glassWord = (text, u, o) => word(text, c => { const g = new THREE.Group(), s = glyph(c, { depth: 0.34, bevel: 0.05 }), a = new THREE.Mesh(s, glassM), b = new THREE.Mesh(s, waterM(u)); a.renderOrder = 8; b.scale.set(0.93, 0.95, 0.8); b.renderOrder = 7; g.add(b, a); g.userData = { w: s.userData.w }; return g }, o)
  const uSink = { value: -0.6 }, uHeat = [...'HEAT'].map(() => ({ value: 0 }))
  const T = {
    steel: reg(steelWord('STEEL', { size: 1.75 })), pipe: reg(steelWord('PIPE', { size: 2.35 })), hold: reg(word('HOLD', own(tiM), { size: 1.95 })), sink: reg(glassWord('SINK', uSink, { size: 2.6 })), fly: reg(word('FLY', own(goldM), { size: 5.0 })),
    heat: reg(word('HEAT', own(i => heatM(uHeat[i])), { size: 1.0 })), loud: reg(word('LOUD', own(loudM), { size: 1.65 })), shh: reg(word('SHHH', own(rubberM), { size: 1.65 })), ping: reg(word('PING', own(() => pingM('3.2')), { size: 3.4 })), air: reg(bubbleWord('AIR', { size: 1.0 })), home: reg(bulbWord('HOME', { size: 1.5 })),
  }
  // the last title: nine letters, nine chapters
  const uM = { value: 0.15 }, uA = { value: 1 }, NINE = reg(new THREE.Group()); NINE.userData.letters = [
    steelWord('S'), steelWord('U'), word('B', own(tiM)), glassWord('M', uM), word('A', own(() => heatM(uA))), word('R', own(rubberM)), word('I', own(() => std({ color: '#06303a', emissive: '#12ffc0', emissiveIntensity: 0.9, roughness: 0.4 }, { key: 'lnet', frag: '{ vec2 q = abs(fract(vO.xy * 8.0) - 0.5); totalEmissiveRadiance *= 0.12 + 3.0 * smoothstep(0.43, 0.49, max(q.x, q.y)); }', caustic: 0 }))), bubbleWord('N'), bulbWord('E')]
  NINE.userData.letters.forEach(l => NINE.add(l)); NINE.userData.letters[1].userData.letters[0].userData.u.value = 0.92

  // ---------------------------------------------------------------- small things
  const bub = new Bubbles(1500), big = new Bubbles(90), drops = makeDrops(2600), sparks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 5, 1) }), 420); scene.add(bub.mesh, big.mesh, drops, sparks); for (const m of [drops, sparks]) m.frustumCulled = false
  const ringG = new THREE.TorusGeometry(1, 0.016, 10, 160), rings = [...Array(14)].map(() => { const m = new THREE.Mesh(ringG, new THREE.MeshBasicMaterial({ color: '#ff5a3a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); m.renderOrder = 6; scene.add(m); return m })
  // water pressing on the hull from every side
  const { mesh: press, at: PN } = makePress(); scene.add(press)
  // crane, slings, chains
  const rig = new THREE.Group(), chainM = std({ color: '#3a4048', metalness: 0.8, roughness: 0.4 }), bar = (r, h, m, x, y, z = 0) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), m); c.position.set(x, y, z); c.castShadow = true; rig.add(c); return c }; scene.add(rig)
  { const y = goldM(); const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 7.4, 8, 20).rotateZ(PI / 2), y); b.position.y = 4.1; b.castShadow = true; rig.add(b); for (const x of [-3, 3]) { bar(0.05, 1.8, chainM, x, 3.2); const s = new THREE.Mesh(new THREE.TorusGeometry(2.27, 0.1, 10, 60).rotateY(PI / 2), phys({ color: '#ff5a1f', roughness: 0.7 })); s.position.x = x; s.castShadow = true; rig.add(s) } bar(0.07, 40, chainM, 0, 24.2) }
  // washing line: the string that goes slack
  const line = new THREE.Group(), lineM = new THREE.Mesh(new THREE.BufferGeometry(), phys({ color: '#fff3d0', roughness: 0.6 }, { caustic: 0 })); scene.add(line); line.add(lineM); const LX = 0.45, cloth = []
  { const shirt = new THREE.Shape(); [[-0.16, 0], [-0.36, -0.1], [-0.3, -0.26], [-0.2, -0.2], [-0.2, -0.62], [0.2, -0.62], [0.2, -0.2], [0.3, -0.26], [0.36, -0.1], [0.16, 0]].forEach((p, i) => shirt[i ? 'lineTo' : 'moveTo'](...p)); const sg = new THREE.ExtrudeGeometry(shirt, { depth: 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 }), sock = new THREE.Shape(); [[-0.07, 0], [0.07, 0], [0.07, -0.26], [0.22, -0.3], [0.22, -0.4], [-0.07, -0.4]].forEach((p, i) => sock[i ? 'lineTo' : 'moveTo'](...p)); const kg = new THREE.ExtrudeGeometry(sock, { depth: 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 })
    const stripes = (a, b) => phys({ color: '#fff', roughness: 0.85 }, { key: 'str' + a + b, caustic: 0, frag: `diffuseColor.rgb = mix(vec3(${a}), vec3(${b}), step(0.5, fract(vO.y * 9.0)));` })
    const items = [[-1.45, kg, stripes('1.0, 0.95, 0.9', '0.85, 0.05, 0.02')], [-0.72, sg, stripes('1.0, 0.97, 0.92', '0.02, 0.09, 0.4')], [0.12, kg, stripes('1.0, 0.8, 0.1', '1.0, 0.95, 0.9')], [0.85, sg, stripes('1.0, 0.97, 0.92', '0.02, 0.09, 0.4')], [1.55, kg, stripes('0.1, 0.6, 0.5', '1.0, 0.95, 0.9')]]; for (const [z, g, m] of items) { const c = new THREE.Mesh(g, m); c.castShadow = c.receiveShadow = true; c.scale.setScalar(1.15); c.userData.z = z; line.add(c); cloth.push(c) } for (const z of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 16), phys({ color: '#ff4a1f', roughness: 0.4 }, { caustic: 0 })); b.userData.e = z; line.add(b); cloth.push(b) } }
  const puffN = 1100, puffs = makePuffs(puffN), pg = puffs.geometry; scene.add(puffs)
  const whale = makeWhale(pingM('0.8', true)); scene.add(whale)

  // ---------------------------------------------------------------- where the boat is
  const depthAt = track(DEPTH.map((k, i) => [k[0], k[1], i && k[0] - DEPTH[i - 1][0] < 0.05 ? lin : smooth])), G = 17, DROP = 2.2, HIT = DROP + Math.sqrt(2 * 6.6 / G)
  const jumpY = t => -2.2 + 14.5 * (t - 35.78) - 0.5 * 13.2 * (t - 35.78) ** 2 // the leap out of the water
  const bob = t => 0.22 * sin(t * 1.3) + 0.1 * sin(t * 2.1 + 1)
  function boat(t) { // y, pitch (nose up), roll
    if (t < DROP) return [8.6, 0.006 * sin(t * 1.7), 0.01 * sin(t * 1.3)]
    if (t < HIT) return [8.6 - 0.5 * G * (t - DROP) ** 2, -0.05 * (t - DROP), 0]
    if (t < 16.8) { const a = t - HIT, y = 2.0 - 11.2 * (1 - exp(-a * 1.9)) + 2.6 * exp(-a * 0.8) * sin(a * 2.4); const d = -0.3 * (depthAt(t) - 12) * smooth((t - 5) / 3); const s = max(0, t - 14.35); return [y + min(0, d) - 1.5 * s * s - s * 0.8, -0.16 * exp(-a) * sin(a * 3) - 0.1 * s, 0.05 * sin(t) + 0.22 * s] }
    const d = -0.3 * depthAt(t)
    if (t < 28) return [d - 14, 0.015 * sin(t * 0.9), 0]
    if (t < 35.2) { const k = smooth((t - 33.9) / 1.5), s = smooth((t - 30.9) / 1) * (1 - smooth((t - 33) / 1)); return [d - 8 + bob(t) * 0.6, 0.42 * k - 0.1 * s, 0.03 * sin(t * 1.1)] }
    if (t < 38.4) { const y = jumpY(t), a = t - 35.2, sp = smooth((t - 37.7) / 0.5); const y0 = -0.3 * depthAt(35.2) - 8, k = smooth(a / 0.75); return [lerp(y0, y, k) * 1 + sp * 0, lerp(0.42, 0.5, smooth(a / 0.6)) - 0.72 * smooth((t - 36.4) / 1.35) + 0.2 * sp, 0.06 * sin(t * 2)] }
    if (t < 39) return [-1.2 - 2 * (t - 38.4), 0, 0]
    return [d - 14 + bob(t) * 0.5, 0.012 * sin(t * 0.8), 0.012 * sin(t * 0.6 + 1)]
  }
  const SUB = V(); const subY = t => boat(t)[0]

  // ---------------------------------------------------------------- what the boat is made of at t
  const spinAt = t => -(t < 46.9 ? 0.35 * (t - 28) : 0.35 * 18.9 + (t < 48.5 ? 2.2 * (t - 46.9) ** 2 : 5.63 + 7.2 * (min(t, 59.6) - 48.5)) + (t > 59.6 ? 2.6 * (t - 59.6) : 0))
  // the finger on the slider of the model, then on the reactor
  const PULL = path([[89.45, [0, 0, 0]], [89.9, [1.4, -1.6, 2]], [90.5, [4.6, -6.6, 4]], [91.0, [3.2, -5.4, 4]], [91.35, [-1.2, -3.4, 4]], [91.75, [0, 0, 0]]])
  function parts(t) {
    const p = { pipe: 0 }
    if (t < 16.8) return { pipe: 1, weldGap: 1.5 * (1 - outCubic(t / 0.42)), weld: smooth((t - 0.38) / 0.08) * exp(-max(0, t - 0.9) * 2.2), crush: t < 14 ? 0.05 * smooth((t - 11.6) / 0.15) + 0.05 * smooth((t - 12.75) / 0.12) : 0.1 + 0.9 * spring(t - 14, 3.6, 0.42), light: 0 }
    if (t < 28) { const sq = smooth((t - 23.3) / 1.2) * 0.3 + 0.9 * smooth((t - 26.1) / 0.7); return { ribs: span(t, 16.9, 18.9), skin: t < 20.4 ? smooth((t - 18.7) / 1.6) * 0.999 : 1, squeeze: t < 23 ? 0.15 * smooth((t - 21) / 1) : sq, light: t < 23 ? 0 : 1 } }
    const open = smooth((t - 29.95) / 0.7), L = -3.35 + 6.9 * smooth((t - 30.35) / 1.5), out = smooth((t - 33.75) / 1.35)
    if (t < 39) return { ribs: 1, skin: 1, hull: span(t, 28.35, 29.5), sail: span(t, 29.15, 29.85), openO: open, openP: 0, level: t < 33.7 ? L : lerp(3.5, -3.45, out), slosh: 0.8 * sin(t * 2) * exp(-abs(t - 32) * 0.4), light: 0, spin: spinAt(t), mast: 1, sonar: open > 0 ? 1 : 0 }
    Object.assign(p, { ribs: 1, skin: 1, hull: 1, sail: 1, openO: 1, openP: 1, sonar: 1, spin: spinAt(t), level: -2.1 })
    const warm = smooth((t - 44.35) / 0.12) * (0.75 + 0.25 * (t > 44.5 || hash(floor(t * 40)) > 0.4)), run = t < 46.9 ? 0 : t < 48.5 ? 2 * (t - 46.9) ** 2 : 5.12 + 6.4 * (t - 48.5)
    p.roomK = { engine: span(t, 39.1, 39.6), reactor: span(t, 43.35, 43.95), air: span(t, 44.6, 45.1), galley: span(t, 44.8, 45.3), sauna: span(t, 45.0, 45.5), control: span(t, 44.9, 45.4), bunks: span(t, 45.1, 45.6) }; p.rooms = t > 46 ? 1 : 0; if (t > 46) p.roomK = {}
    p.diesel = on(t, 39.9, 43.8) ? 1 : 0; p.light = t < 44.3 ? 0.16 : warm; p.reactor = smooth((t - 44.35) / 0.5); p.turbine = run; p.cr = smooth((t - 44.2) / 0.5)
    p.tiles = t < 80 ? span(t, 55.1, 57.9) : 1 - span(t, 80.6, 82.9); p.swap = span(t, 56.75, 57.95)
    if (t >= 61.5) { const dark = smooth((t - 61.4) / 0.7) * (1 - smooth((t - 69.7) / 0.5)); p.light *= 1 - dark; p.reactor *= 1 - dark * 0.97 }
    p.explode = t < 96 ? explodeAt(t) : 0
    sub.parts.reactor.userData.off.set(...(on(t, 89.45, 91.75) ? PULL(t) : [0, 0, 0]))
    return p
  }

  // ---------------------------------------------------------------- camera: az, el in degrees, distance, target offset from the boat
  const shot = (t, o) => ({ az: 0, el: 0, d: 30, x: 0, y: 0, z: 0, ap: 0.12, f: 0, follow: 1, ...o })
  const C1 = path([[0, [-42, -3.4, 50, 0, 1.6, 0]], [1.4, [-37, -3, 48, 0, 1.7, 0]], [2.25, [-34, -2.6, 48, 0, 1.6, 0]]])
  const C2 = path([[2.9, [-33, 3, 47, 0, 2.0, 0]], [3.7, [-30, -7, 47, 0, 2.6, 0]], [6.5, [-14, -9, 47, 0, 2.6, 0]], [9.5, [26, 2, 46, 0, 2.6, 0]], [12.6, [38, 8, 43, 0, 2.4, 0]], [13.9, [41, 9, 40, 0, 2.2, 0]], [14.1, [41.4, 9, 41, 0, 2.2, 0]], [16.8, [47, 20, 42, 0, 1, 0]]])
  const C3 = path([[16.8, [80, 5, 17, -1.5, 0.6, 0]], [18.8, [60, 10, 27, 0, 1.2, 0]], [20.6, [42, 12, 39, 0, 2.0, 0]], [21.6, [36, 10, 41, 0, 2.2, 0]], [23, [30, 8, 39, 0, 2.2, 0]]])
  const C4 = path([[28, [60, 9, 54, 0.5, 2.2, 0]], [29.4, [50, 8, 54, 0.5, 2.6, 0]], [30.4, [41, 5, 56, 0.5, 2.6, 0]], [32.6, [33, 3, 59, 0.3, 2.8, 0]], [33.6, [36, -8, 58, 0, 2.2, 0]], [34.7, [42, -24, 54, 0, 1.8, 0]], [35.7, [45, -34, 54, 0, 2.6, 0]]])
  const C5 = path([[39, [10, 5, 17.5, -2.2, 1.3, 0]], [41.5, [4, 5, 16.5, -2.0, 1.4, 0]], [43.4, [-8, 7, 17, -2.1, 1.5, 0]], [45.6, [-10, 6, 15.6, -2.2, 1.5, 0]], [46.8, [-14, 5, 15.6, -2.8, 1.4, 0]], [48.2, [-24, 5, 16, -4.4, 1.2, 0]], [50.2, [-42, 6, 20, -8.4, 1.0, 0]], [51.4, [-52, 5, 21, -10.2, 1.0, 0]], [54.6, [-46, 7, 22, -9.8, 1.1, 0]], [55.6, [-30, 9, 34, -4.2, 1.8, 0]], [56.6, [-36, 9, 32, -6.6, 1.6, 0]], [57.5, [-58, 6, 22, -10.6, 1.2, 0]], [59.2, [-64, 5, 19, -11.0, 1.0, 0]], [62, [-54, 5, 20, -10.6, 1.0, 0]]])
  const C7 = path([[62, [52, 9, 46, 5, 2.4, 0]], [64.6, [44, 10, 48, 4, 2.2, 0]], [67, [30, 13, 58, 3, 1.6, 0]], [70, [8, 15, 66, 1, 1.4, 0]]])
  const C8 = path([[70, [-12, 5, 12.5, 0.7, 0.95, 0]], [71.6, [-6, 4, 11.6, 0.7, 1.0, 0]], [73.8, [8, 4, 11.2, 0.9, 1.0, 0]], [74.5, [14, 5, 11, 2.6, 0.2, 0]], [76, [10, 6, 9.6, 2.9, -0.4, 0]], [76.5, [6, 4, 8.6, 4.6, 1.1, 0]], [77.0, [2, 3, 8.2, 5.1, 1.15, 0]], [77.35, [-4, 3, 8.2, 5.3, -0.6, 0]], [77.75, [-6, 4, 8.2, 5.25, -0.65, 0]], [78.15, [6, 8, 7.8, 2.95, -0.5, 0]], [79.0, [12, 9, 7.6, 2.8, -0.5, 0]], [80.4, [2, 5, 17, 3.0, 2.2, 0]], [81.4, [-6, 5, 22, 2.6, 2.6, 0]], [82.6, [-24, 6, 48, 0, 4.2, 0]], [84, [-34, 5, 76, -0.4, 4.6, 0]], [87.4, [-27, 5, 76, -0.4, 4.6, 0]], [88.8, [-20, 4, 90, 0, 1.9, 0]], [90.4, [-8, 5, 88, 0, 1.9, 0]], [92.2, [4, 5, 88, 0, 1.9, 0]], [93.2, [-28, 5, 76, -0.4, 4.6, 0]], [96, [-22, 5, 75, -0.4, 4.6, 0]]])
  const base = new THREE.Vector3(), tgt = V(), pos = V(), sw = new THREE.Vector3()
  const pose5 = (a, o = {}) => ({ az: a[0], el: a[1], d: a[2], x: a[3], y: a[4], z: a[5], ...o })
  function camera(t) {
    let c, fol = subY(t), ap = 0.1, sh = 0
    if (t < 2.25) c = pose5(C1(t)), fol = 8.6
    else if (t < 16.8) { const tt = max(t, 2.25), k = smooth((t - 2.25) / 0.65); c = pose5(t < 2.9 ? C1(2.25).map((v, i) => lerp(v, C2(2.9)[i], k)) : C2(tt)); const lag = t < 14.2 ? (subY(t) + subY(t - 0.12) + subY(t - 0.25)) / 3 : lerp(subY(14.2), subY(t), 0.55); fol = t < 2.25 ? 8.6 : t < 14.2 ? lerp(8.6, lag, smooth((t - 2.2) / 0.5)) : lag; sh = 0.9 * exp(-max(0, t - 14) * 4.5) * (t >= 14) + 0.25 * exp(-max(0, t - HIT) * 5) * (t >= HIT) + 0.08 * (exp(-max(0, t - 11.6) * 7) * (t >= 11.6) + exp(-max(0, t - 12.75) * 7) * (t >= 12.75)) }
    else if (t < 23) { c = pose5(C3(t)); sh = 0.18 * exp(-max(0, t - 20.75) * 6) * (t >= 20.75) + 0.05 * smooth((t - 20.8) / 1) * (1 - smooth((t - 22.6) / 0.4)) }
    else if (t < 28) { const u = span(t, 23, 28); return { eye: [lerp(5.4, 3.9, smooth(u * 1.1)), lerp(0.55, -0.1, u), 0.25 * sin(u * 3 - 1)], at: [-3, lerp(0.35, -0.25, smooth((t - 26) / 1)), 0], fov: 52, fol, ap: 0.035, focus: lerp(5, 3.5, u), sh: 0.02 * smooth((t - 25.9) / 0.4) * (1 - smooth((t - 27) / 0.4)) } }
    else if (t < 35.75) { c = pose5(C4(t)); fol = lerp(subY(t), (subY(t) + 2 * subY(t - 0.35)) / 3, smooth((t - 30.6) / 0.6)); sh = 0.12 * exp(-max(0, t - 29.85) * 6) * (t >= 29.85) + 0.16 * smooth((t - 33.9) / 0.5) }
    else if (t < 39) { const a = t - 35.75, u = span(t, 35.75, 39); return { eye: [lerp(-25, -20, u), lerp(1.3, 2.0, u), lerp(49, 52, u)], at: [lerp(1.0, -0.6, u), lerp(7.4, 8.0, smooth(a / 1.2)) - 1.8 * smooth((t - 37.2) / 0.9), 0], fov: 33, fol: 0, ap: 0.13, focus: 55, abs: 1, sh: 0.35 * exp(-max(0, t - 37.9) * 4) * (t >= 37.9) + 0.14 * exp(-max(0, t - 35.8) * 2) } }
    else if (t < 62) { c = pose5(C5(t)); sh = 0.04 * smooth((t - 40.1) / 0.2) * (1 - smooth((t - 41.6) / 0.3)) + 0.08 * exp(-max(0, t - 44.35) * 6) * (t >= 44.35) + 0.03 * smooth((t - 51.5) / 0.5) * (1 - smooth((t - 56) / 0.8)) }
    else if (t < 70) c = pose5(C7(t))
    else { c = pose5(C8(t)); sh = 0.3 * exp(-max(0, t - 84) * 6) * (t >= 84) }
    return { ...c, fol, ap: c.d < 14 ? 0.07 : c.d < 24 ? 0.1 : 0.14, sh, fov: 30 }
  }

  // ---------------------------------------------------------------- little emitters: born at a rate, then a pure function of age
  const bubbleJobs = [
    { a: HIT, n: 260, r: 900, life: 2.6, at: (i, b) => [(hash(i, 1) - 0.5) * 14, min(-0.6, 0.5 - hash(i, 3) * 5), (hash(i, 2) - 0.5) * 5], v: [0, 2.2], s: [0.05, 0.26], sp: 2.2 },
    { a: HIT + 0.2, n: 160, r: 60, life: 2.4, at: (i, b) => [(hash(i, 1) - 0.5) * 12, subY(b) + 1.6, (hash(i, 2) - 0.5) * 2], v: [0, 2.6], s: [0.03, 0.13], sp: 0.8 },
    { a: 12.75, n: 60, r: 80, life: 2, at: (i, b) => [-0.5 + (hash(i, 1) - 0.5) * 2, subY(b) + 1.6, 1], v: [0, 3.2], s: [0.03, 0.12], sp: 0.7 },
    { a: 14.02, n: 420, r: 2600, life: 2.6, at: (i, b) => [(hash(i, 1) - 0.5) * 7, subY(14) + (hash(i, 3) - 0.5) * 2, (hash(i, 2) - 0.5) * 2], v: [0, 3.4], s: [0.05, 0.32], sp: 5.5 },
    { a: 30.3, n: 160, r: 100, life: 2, at: (i, b) => [(hash(i, 1) - 0.5) * 15, subY(b) + 3.4, (hash(i, 2) - 0.5) * 3], v: [0, 3], s: [0.04, 0.16], sp: 0.8 },
    { a: 33.7, n: 560, r: 290, life: 1.5, at: (i, b) => [(hash(i, 1) - 0.5) * 14, subY(b) - 3.5, (hash(i, 2) - 0.5) * 3], v: [0, -2.5], s: [0.06, 0.36], sp: 3.6 },
    { a: 38.2, n: 200, r: 600, life: 1.6, at: (i, b) => [(hash(i, 1) - 0.5) * 14, -1 - hash(i, 3) * 4, (hash(i, 2) - 0.5) * 5], v: [0, 2.2], s: [0.05, 0.26], sp: 2 },
    { a: 48.6, n: 900, r: 85, life: 2.4, at: (i, b) => { const a = hash(i, 4) * 6.28 - b * 7, r = 0.9 + hash(i, 5) * 0.9; return [-12.4, subY(b) + cos(a) * r, sin(a) * r] }, v: [-3.4, 0.9], s: [0.03, 0.15], sp: 0.7, end: 57.9 },
    { a: 43.5, n: 60, r: 90, life: 1.6, at: (i, b) => [-2 + (hash(i, 1) - 0.5) * 2, subY(b) - 2.6, 2.6], v: [0, 2], s: [0.04, 0.14], sp: 1 },
  ]
  for (const j of bubbleJobs) j.N = min(j.n, 1400)
  const total = bubbleJobs.reduce((s, j) => { j.off = s; return s + j.N }, 0); bub.n = min(total, 3200); bub.mesh.dispose(); scene.remove(bub.mesh); const bubs = new Bubbles(3000); scene.add(bubs.mesh)
  const cache = new Map() // birth places, so that a bubble does not look for the boat again in every picture
  function drawBubbles(t) {
    const list = []; for (const j of bubbleJobs) { if (t < j.a || t > j.a + j.N / j.r + j.life) continue; const i0 = max(0, floor((t - j.life - j.a) * j.r)), i1 = min(j.N - 1, floor((t - j.a) * j.r)); for (let i = i0; i <= i1; i++) list.push([j, i]) }
    bubs.draw((k, o) => {
      if (k >= list.length) return; const [j, i] = list[k], b = j.a + i / j.r, g = t - b, id = j.off + i; if (g < 0 || g > j.life || (j.end && b > j.end)) return; let p = cache.get(id); if (!p) cache.set(id, p = j.at(i, b))
      const e = 1 - exp(-g * 2.4), a = hash(id, 11) * 6.28, u = hash(id, 12) * 2 - 1, q = Math.sqrt(1 - u * u), w = sin(g * 7 + id) * 0.06 * min(1, g * 2), up = 1.6 * g + 1.1 * g * g * 0.5
      o.s = lerp(j.s[0], j.s[1], hash(id, 13) ** 2.5) * min(1, g * 8) * smooth((j.life - g) / 0.4); o.w = 0.14 * sin(g * 11 + id * 2)
      o.x = p[0] + j.v[0] * g + q * cos(a) * j.sp * e * hash(id, 14) + w; o.y = p[1] + (j.v[1] < 0 ? j.v[1] * e : 0) + up * (j.v[1] > 0 ? j.v[1] / 2.4 : 1.1) + u * j.sp * e * 0.6; o.z = p[2] + q * sin(a) * j.sp * e * hash(id, 15) + w
    })
  }
  const M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), P4 = V(), S4 = V(), UP = V(0, 1, 0)
  const splash = [[HIT, 900, 7.0, 0, 13, 4.5], [35.86, 900, 5, 2, 17, 4], [37.95, 1500, 7.5, -1, 15, 6]]
  function drawDrops(t) {
    let c = 0; for (const [a, n, w, x0, v, sp] of splash) { if (t < a || t > a + 2.6) continue; for (let i = 0; i < n && c < 2600; i++) { const g = t - a - hash(i, 21) * 0.28; if (g <= 0) continue; const f = hash(i, 22) * 6.28, h1 = hash(i, 23), vy = v * (0.25 + 0.75 * hash(i, 24) ** 1.6), vr = sp * (0.3 + h1); P4.set(x0 + (hash(i, 25) - 0.5) * w * 2 + cos(f) * vr * g, vy * g - 8.5 * g * g, (hash(i, 26) - 0.5) * 4 + sin(f) * vr * g); if (P4.y < -0.6) continue; const vv = vy - 17 * g, s = lerp(0.035, 0.17, hash(i, 27) ** 3) * smooth((2.6 - g) / 0.6); Q4.setFromUnitVectors(UP, S4.set(cos(f) * vr, vv, sin(f) * vr).normalize()); S4.set(s, s * (1 + min(2.4, abs(vv) * 0.16)), s); drops.setMatrixAt(c++, M4.compose(P4, Q4, S4)) } } drops.count = c; drops.visible = c > 0; drops.instanceMatrix.needsUpdate = true
  }
  function drawSparks(t, sy) {
    let c = 0; const put = (g, p, v, s) => { if (g <= 0 || g > 0.7) return; P4.set(p[0] + v[0] * g, p[1] + v[1] * g - 8 * g * g, p[2] + v[2] * g); S4.set(v[0], v[1] - 16 * g, v[2]); const l = S4.length(); Q4.setFromUnitVectors(UP, S4.normalize()); const k = s * (1 - g / 0.7); S4.set(k, k + l * 0.022, k); if (c < 420) sparks.setMatrixAt(c++, M4.compose(P4, Q4, S4)) }
    if (t < 1.9) for (let i = 0; i < 420; i++) { const b = 0.36 + i / 420 * 0.62, e = i % 2 ? 1 : -1, f = hash(i, 31) * 6.28, a = hash(i, 32) * 6.28; put(t - b, [e * 4.75, sy + 2.2 * sin(f), 2.2 * cos(f)], [e * 2 * hash(i, 33) + cos(a) * 3, sin(f) * 5 + 3 * hash(i, 34), cos(f) * 5 + sin(a) * 3], 0.03 + 0.03 * hash(i, 35)) }
    if (on(t, 18.7, 21)) for (let i = 0; i < 420; i++) { const b = 18.72 + i / 420 * 1.5, x = lerp(-7.2, 7.2, smooth((b - 18.7) / 1.6)), f = hash(i, 31) * 6.28, r = Rp(x); put(t - b, [x, sy + r * sin(f), r * cos(f)], [3 * hash(i, 33), sin(f) * 4, cos(f) * 4], 0.03 + 0.025 * hash(i, 35)) }
    sparks.count = c; sparks.visible = c > 0; sparks.instanceMatrix.needsUpdate = true
  }
  function drawPuffs(t, sy, P_EX) {
    const A = pg.attributes; let c = 0; const put = (x, y, z, s, r, g, b, a, k) => { if (c >= puffN || a < 0.004) return; A.position.setXYZ(c, x, y, z); A.aC.setXYZW(c, r, g, b, a); A.aS.setXY(c, s, k); c++ }
    const jet = (a, b, rate, life, at, v, s, col, al) => { const i0 = floor((t - life) * rate), i1 = floor(t * rate); for (let i = i0; i <= i1; i++) { const q = i / rate, g = t - q; if (q < a || q > b || g < 0 || g > life) continue; const u = g / life; put(at[0] + (hash(i, 41) - 0.5) * 0.16 + v[0] * g + 0.14 * sin(g * 3 + i), sy + at[1] + v[1] * g * (1 - 0.3 * u), at[2] + (hash(i, 42) - 0.5) * 0.16 + v[2] * g, lerp(s[0], s[1], u), ...col, al * min(1, u * 6) * (1 - u) ** 1.4, hash(i, 43)) } }
    jet(40.15, 41.9, 26, 1.5, [-1.05, 0.5, 0.35], [0.15, 1.1, 0.5], [0.3, 1.3], [0.05, 0.05, 0.06], 0.75)
    if (t > 44.5 && !on(t, 61.6, 70) && !P_EX) { jet(0, 99, 7, 1.5, [2.75, -0.35, 0.75], [0.03, 0.55, 0.05], [0.16, 0.5], [1.1, 1.0, 1.0], 0.22); jet(0, 99, 7, 2, [4.6, -0.75, 0.15], [0.1, 0.5, 0.15], [0.25, 0.8], [1.2, 1.05, 0.9], 0.2); jet(0, 99, 5, 1.2, [0.15, 0.1, 0.5], [0, 0.6, 0.1], [0.12, 0.4], [1, 1.1, 1.15], 0.2) }
    // foam thrown up where the hull breaks the surface
    for (const [a, n, w, x0, v, sp] of splash) { if (t < a || t > a + 2.2) continue; for (let i = 0; i < 480; i++) { const g = t - a - hash(i, 81) * 0.45, L = 0.9 + hash(i, 82) * 0.8; if (g <= 0 || g > L) continue; const f = hash(i, 83) * 6.28, u = g / L, vy = v * (0.12 + 0.6 * hash(i, 84) ** 2), vr = sp * (0.15 + 0.8 * hash(i, 85)), y = 0.1 + vy * g - 8.5 * g * g; if (y < -0.7) continue; put(x0 + (hash(i, 86) - 0.5) * w * 2 + cos(f) * vr * g, y, (hash(i, 87) - 0.5) * 4 + sin(f) * vr * g, lerp(0.35, 1.5 + hash(i, 88) * 1.3, Math.sqrt(u)), ...(U.uDen.value > 0.005 ? [0.62, 1.12, 1.1] : [1.15, 1.0, 1.02]), 0.62 * min(1, u * 8) * (1 - u) ** 1.2, hash(i, 89)) } }
    for (const k of Object.keys(A)) A[k].needsUpdate = true; pg.setDrawRange(0, c); puffs.visible = c > 0
  }

  // ---------------------------------------------------------------- titles
  const face = (g, az, k = 1) => { g.rotation.set(0, az * D2R * k, 0) }
  const E3 = new THREE.Euler()
  function titles(t, cam, by) {
    for (const o of all) o.visible = false; const az = cam.az ?? 0; const show = (g, f = 0.2, wide = 0.72, z = 0, k = 0.8) => { // a title always takes the same part of the picture: f from the top, wide across
      const T1 = Math.tan((cam.fov ?? 30) / 2 * D2R), dd = cam.d - z, a = az * D2R, e = cam.el * D2R, A = 9 / 16 * 2 * T1 * dd, up = (1 - 2 * f) * T1 * dd
      g.visible = true; g.scale.setScalar(wide * A / g.userData.w / cos(az * (1 - k) * D2R)); g.position.set(cam.x + sin(a) * (z * cos(e) - up * sin(e)), cam.fol + cam.y + up * cos(e) + z * sin(e), cam.z + cos(a) * (z * cos(e) - up * sin(e))); face(g, az, k); return g.userData.letters }
    const reset = l => { l.position.copy(l.userData.home); l.rotation.set(0, 0, 0); l.scale.setScalar(1) }
    if (t < 16.8) { // hung on chains, dropped, crushed
      const y1 = 10.4, y2 = 7.0; for (const [g, y, dt, n] of [[T.steel, y1, 0.1, 5], [T.pipe, y2, 0.04, 4]]) {
        g.visible = t < (g === T.steel ? 7.6 : 16.8); if (!g.visible) continue; face(g, az, 0.85); g.position.set(0, 0, 0)
        g.userData.letters.forEach((l, i) => {
          reset(l); const h = hash(i, n), rel = DROP + dt + h * 0.12; let yy = 8.6 + y, r = 0; if (t < rel) { r = 0.05 * sin(t * 2.3 + i * 1.3) } else {
            const vt = t - rel, ty = 8.6 + y - 0.5 * G * vt * vt, tw = rel + Math.sqrt(2 * (8.6 + y - 0.5) / G), a = t - tw
            if (a < 0) { yy = ty; r = vt * 0.5 * (h - 0.5) } else { const goal = boat(t)[0] + (g === T.steel ? 7.4 : 5.0), sk = smooth(a / 1.5); const dive = 0.5 - 12 * (1 - exp(-a * 2.4)); yy = lerp(dive, goal + 0.18 * sin(t * 1.1 + i), sk); { const lo = boat(t)[0] + (g === T.steel ? 7.0 : 4.4); yy = lo + Math.log(1 + exp(min(40, (yy - lo) * 1.6))) / 1.6 } r = 0.9 * (h - 0.5) * exp(-a * 1.2) * cos(a * 3) + 0.03 * sin(t * 0.9 + i * 2); l.rotation.x = 1.6 * (h - 0.4) * exp(-a * 1.1) * sin(a * 2.6) } }
          const k = g.scale.x; if (g === T.steel && t > 5) { const u = smooth((t - 5 - i * 0.06) / 1.3); yy -= 16 * u * u; l.position.z += -10 * u / k; l.rotation.x += u * 2 } l.position.y = yy / k; l.rotation.z = r
          const cr = t < 14 ? 0.08 * smooth((t - 12.75 - i * 0.02) / 0.15) : 0.08 + 0.92 * spring(t - 14 - i * 0.035, 3.4, 0.45); if (l.userData.u) l.userData.u.value = g === T.pipe ? cr : 0
          if (t > 14 && g === T.pipe) { const s = t - 14; l.position.x *= 1 - 0.06 * smooth(s); l.position.y += (-0.9 * s * s * (0.5 + h)) / k; l.rotation.z += (h - 0.5) * 1.4 * s; l.rotation.x += (hash(i, 9) - 0.5) * 1.6 * s; l.position.z += (hash(i, 8) - 0.5) * 2 * s / k }
        })
      }
    }
    if (on(t, 20.6, 23)) show(T.hold, 0.215, 0.74).forEach((l, i) => { reset(l); const u = t - 20.66 - i * 0.07, k = 1 - outExpo(u * 1.7), sq = 0.16 * exp(-max(0, u - 0.18) * 9) * cos(max(0, u - 0.18) * 30); l.position.y += k * 9; l.scale.set(1 + sq, 1 - sq, 1); l.position.x += 0.006 * sin(t * 70 + i * 9) * smooth((t - 21) / 0.5); l.visible = u > -0.02 })
    if (on(t, 29.2, 35.75)) { uSink.value = t < 33.7 ? -0.55 + 1.12 * smooth((t - 30.35) / 1.5) : 0.57 - 1.12 * smooth((t - 33.7) / 1.2); const d = smooth((t - 31.1) / 0.8) * (1 - smooth((t - 33.8) / 1.2)); show(T.sink, 0.215 + 0.03 * d, 0.74).forEach((l, i) => { reset(l); const u = t - 29.25 - i * 0.08; l.scale.setScalar(max(0.001, spring(u, 2.1, 0.55))); l.position.y += 0.03 * sin(t * 1.4 + i * 1.1) - d * 0.12 * (i % 2); l.rotation.z = 0.04 * sin(t * 0.9 + i * 2); l.visible = u > 0 }) }
    if (on(t, 35.8, 39)) { T.fly.visible = true; face(T.fly, -24, 1); T.fly.position.set(1.1, 0, -3); T.fly.scale.setScalar(0.74 * 18.9 / T.fly.userData.w); T.fly.userData.letters.forEach((l, i) => { reset(l); const a = t - 35.86 - i * 0.09, y = a < 0 ? -9 : 30 * a - 0.5 * 24 * a * a, top = 18.2 + (i === 1 ? 0.9 : 0), ap = a > 0.8 ? lerp(y, top, 1) : min(y, 99); const hold = top + 0.25 * sin(t * 2.2 + i); const yy = a < 0.62 ? min(y, top + 1.0) : lerp(top + 1.0, hold, smooth((a - 0.62) / 0.5)); const f = max(0, t - 38.15 - i * 0.05); l.position.y = (yy - 12 * f * f) / T.fly.scale.x; l.rotation.x = -2 * PI * (1 - outCubic(a / 0.95)) * (a > 0); l.rotation.z = 0.06 * sin(t * 1.7 + i * 2); l.visible = a > 0 }) }
    if (on(t, 43.2, 50.6)) { show(T.heat, 0.205, 0.74, 3).forEach((l, i) => { reset(l); const u = t - 43.46 - i * 0.07; uHeat[i].value = smooth((t - 44.6 - i * 0.12) / 2.2) * (1 - 0.0 * t); l.position.y += 4 * (1 - outExpo(u * 1.5)) + 0.012 * sin(t * 26 + i * 4) * smooth((t - 46) / 1); const o = smooth((t - 49.5 - i * 0.05) / 0.7); l.position.y += o * 5; l.visible = u > 0 }) }
    if (on(t, 51.6, 56.3)) show(T.loud, 0.215, 0.72).forEach((l, i) => { reset(l); const u = t - 51.9 - i * 0.06, amp = 1 - smooth((t - 55) / 0.6), s = spring(u, 3, 0.35); l.scale.setScalar(max(0.001, s * (1 + 0.1 * amp * abs(sin(t * 12.566 + i * 0.4))))); l.position.x += 0.035 * amp * sin(t * 61 + i * 5); l.position.y += 0.05 * amp * sin(t * 53 + i * 7); l.rotation.z = 0.07 * amp * sin(t * 41 + i * 3); const o = smooth((t - 55.75 - i * 0.05) / 0.35); l.rotation.x = o * PI / 2; l.visible = u > 0 && o < 0.99 })
    if (on(t, 55.75, 62)) show(T.shh, 0.215, 0.72).forEach((l, i) => { reset(l); const o = outCubic((t - 56.0 - i * 0.05) / 0.45); l.rotation.x = -(1 - o) * PI / 2; l.visible = o > 0.01; l.scale.setScalar(1 - 0.06 * smooth((t - 59) / 1)) })
    if (on(t, 62, 70)) show(T.ping, 0.265, 0.72).forEach(reset)
    if (on(t, 70, 76)) { show(T.air, 0.2, 0.6, 0.6).forEach((l, i) => { reset(l); const u = l.userData, a = t - 70.25 - i * 0.12, gone = t - 74.2 - i * 0.08; l.children[1].visible = a > 0.5 && gone < 0.2; l.children[1].material.opacity = 0.22 * smooth((a - 0.5) / 0.5) * (1 - smooth(gone / 0.2)); u.b.draw((k, o) => { const p = u.p[k]; if (!p) return; const h = hash(k, i + 50), b = a - h * 0.9, e = outCubic(b / 1.1); if (b <= 0) return; const f = max(0, gone - h * 0.5); o.x = p[0] + (hash(k, 51) - 0.5) * 1.2 * (1 - e) + 0.008 * sin(t * 3 + k); o.y = p[1] - 5.5 * (1 - e) + 0.008 * sin(t * 4 + k * 2) + 5 * f * f + f; o.z = p[2] + 0.6 * (1 - e) * (hash(k, 52) - 0.5); o.s = p[3] * min(1, b * 4) * (1 - smooth(f / 1.2)); o.w = 0.08 * sin(t * 5 + k) }) }) }
    if (on(t, 79.0, 83.4)) show(T.home, 0.2, 0.72, 3.2).forEach((l, i) => { reset(l); const u = t - 79.3 - i * 0.09; l.scale.setScalar(max(0.001, spring(u, 2.2, 0.5))); l.rotation.z = 0.05 * sin(t * 1.5 + i); const o = smooth((t - 82.5 - i * 0.05) / 0.5); l.position.y += 14 * o * o; l.visible = u > 0 })
    if (t >= 83.2) {
      NINE.visible = true; const S = 4.75, hide = smooth((t - 87.5) / 0.7) * (1 - smooth((t - 92.6) / 0.7)); NINE.position.set(0, by + 14.6 + hide * 34, 0); face(NINE, az, 1); uA.value = 0.75 + 0.1 * sin(t * 3); uM.value = 0.12 + 0.05 * sin(t * 2)
      NINE.userData.letters.forEach((w, i) => { const c = i % 3, r = i / 3 | 0, l = w.userData.letters[0], at = i < 8 ? 83.0 + i * 0.125 : 84, u = t - at, k = 1 - outExpo(u * 1.9), q = 0.2 * exp(-max(0, u - 0.16) * 8) * cos(max(0, u - 0.16) * 26); w.position.set((c - 1) * 5.1, (1 - r) * 5.25 + k * 24, k * 8); const wd = l.userData.w, fit = min(1, 1.04 / wd); w.scale.set(S * fit * (1 + q * 0.6), S * (1 - q), S * fit); w.rotation.set(-k * 1.5, k * 2 * (hash(i, 61) - 0.5), k * (hash(i, 62) - 0.5) * 2); w.visible = u > 0; l.position.set(0, 0, 0); if (l.userData.b) l.userData.b.draw((n, o) => { const p = l.userData.p[n]; if (!p) return; o.x = p[0] + 0.008 * sin(t * 3 + n); o.y = p[1] + 0.008 * sin(t * 4 + n * 2); o.z = p[2]; o.s = p[3]; o.w = 0.08 * sin(t * 5 + n) }) })
    }
  }

  // ---------------------------------------------------------------- everything together
  const center = V()
  function world(t) {
    const [by, pitch, roll] = boat(t), c = camera(t), P = parts(t); SUB.set(0, by, 0); sub.root.position.copy(SUB); sub.root.rotation.set(roll, 0, pitch); sub.update(P, t)
    // camera
    const K = st.cam; let focus = c.focus; if (c.eye) { const yo = c.abs ? 0 : by; K.position.set(c.eye[0], c.eye[1] + yo, c.eye[2]); tgt.set(c.at[0], c.at[1] + yo, c.at[2]) } else { tgt.set(c.x, c.y + c.fol, c.z); const a = c.az * D2R, e = c.el * D2R; K.position.set(tgt.x + sin(a) * cos(e) * c.d, tgt.y + sin(e) * c.d, tgt.z + cos(a) * cos(e) * c.d); focus = c.d - (c.d < 24 ? 1.2 : 1) }
    if (c.sh) { const n = k => noise(t * 17, k) + 0.5 * noise(t * 41, k + 3); sw.set(n(1), n(2), n(3)).multiplyScalar(c.sh); K.position.add(sw); tgt.addScaledVector(sw, 0.7) } K.fov = c.fov; K.near = c.eye && !c.abs ? 0.05 : 0.5; K.up.set(0, 1, 0); K.lookAt(tgt); K.updateMatrixWorld()
    const under = K.position.y < 0.0, dep = t < 3.2 ? 4 : on(t, 35.3, 39) ? 6 : t > 81 ? lerp(400, 190, smooth((t - 81) / 3)) : depthAt(t); setSea(st, dep, under, t); if (under) U.uDen.value *= t > 81 ? lerp(0.66, 0.3, smooth((t - 81) / 2.5)) : 0.66; const inside = on(t, 23, 28)
    surf.userData.mat.uniforms.uAmp.value = t < 16 ? 0.75 : 0.9; surf.userData.mat.uniforms.uSplash.value.set(t < 20 ? 0 : t < 37.95 ? 1 : -1, 0, t < 20 ? HIT : t < 37.95 ? 35.86 : 37.95, t < 20 ? 1 : t < 37.95 ? 0.8 : 1.25); surf.userData.sky.uniforms.uUnder.value = under ? 1 : 0; surf.userData.mesh.visible = !inside && K.position.y > -75; surf.userData.mesh.position.set(0, 0, 0)
    dust.visible = under && !inside
    const dark = smooth((t - 61.5) / 0.7) * (1 - smooth((t - 69.75) / 0.25)) * (t < 70 ? 1 : 0); U.uDark.value = dark
    if (t >= 64.66 && t < 70) { U.uPing.value.set(10.5, by, 0, 36 * (t - 64.66)); U.uPing2.value = t > 67.3 ? 36 * (t - 67.3) : -1 } else { U.uPing.value.w = -1; U.uPing2.value = -1 }
    seabed.visible = on(t, 61.9, 70); seabed.position.set(0, by - 17, 0)
    whale.visible = on(t, 66, 70); whale.position.set(-18 + 3.2 * (t - 66), by + 16.5, -36); whale.rotation.set(0.1 * sin(t), 0.25, 0.06 * sin(t * 0.9)); whale.scale.setScalar(1.25)
    // life
    const fk = on(t, 3.4, 12) || on(t, 81.5, 88.2) || t > 92.8; fish.visible = fk; if (fk) fish.userData.draw(t, tgt.clone().setY(by + (t > 80 ? -4 : -1)), t < 20 ? { r0: 12, r1: 21, h: 7, speed: 0.3, phase: 1.2 + 0.5 * max(0, t - 9.5) ** 2 } : { r0: 17, r1: 27, h: 8, speed: 0.22, phase: 4.2 })
    // the crane
    rig.visible = t < 3; rig.position.set(0, 8.6 + 14 * inCubic((t - DROP - 0.05) / 0.7), -7 * smooth((t - DROP - 0.02) / 0.25)); rig.children.forEach(o => { if (o.geometry.type === 'TorusGeometry') { const u = clamp((t - DROP) / 0.2); o.scale.setScalar(1 + u * 0.5); o.visible = u < 1 } })
    // pressure
    const pa = on(t, 8.6, 14.02), pb = on(t, 20.6, 23), pk = pa ? smooth((t - 9.6) / 3) : pb ? smooth((t - 20.75) / 0.5) * (1 - smooth((t - 22.6) / 0.3)) : 0; press.visible = pk > 0
    if (pk > 0) { const A = pa ? 0.88 : 1; PN.forEach((n, i) => { const ph = (t * (pa ? 1.1 : 1.7) + n.h) % 1, hit = pa ? 0.12 : 0.1 + 0.5 * exp(-ph * 5) * abs(sin(ph * 14)), off = hit + 3.2 * (1 - outCubic(ph * 1.5)), s = min(1, ph * 6) * smooth((1 - ph) / 0.25) * pk * (0.65 + 0.6 * n.h); P4.copy(n.p); P4.y *= A; P4.z *= A; P4.addScaledVector(n.n, off); P4.applyQuaternion(sub.root.quaternion).add(SUB); Q4.copy(sub.root.quaternion).multiply(n.q); S4.set(s * 1.15, s * (pa ? 1.1 : 1.35), s * 1.15); press.setMatrixAt(i, M4.compose(P4, Q4, S4)) }); press.instanceMatrix.needsUpdate = true }
    // rings: the shock of the crush, then the noise of the old propeller
    rings.forEach((r, i) => { r.visible = false; if (i < 2) { const a = t - 14 - i * 0.07; if (a > 0 && a < 0.9) { r.visible = true; r.position.copy(SUB); r.rotation.set(0, PI / 2, 0); r.scale.setScalar(2 + 26 * outCubic(a / 0.9)); r.material.color.set('#bff6ff'); r.material.opacity = 0.9 * (1 - a / 0.9) ** 2 } } else if (on(t, 51.2, 57.6)) { const P = 3.5, a = ((t - 51.2) + (i - 2) * 0.2917) % P, born = t - a; if (born < 51.2 || born > 55.9) return; r.visible = true; const e = a / P; r.position.set(-12.6 - 9.5 * e, by, 0); r.rotation.set(0, PI / 2, 0); r.scale.setScalar(1.5 + 5.5 * e); r.material.color.set('#ff5a2a').multiplyScalar(1.7); r.material.opacity = 0.95 * (1 - e) ** 1.5 } })
    // washing line
    line.visible = inside; if (inside) { const sq = 1 - P.squeeze * 0.06, R = 2.2 * sq, sag = 0.04 + 1.15 * smooth((t - 26.1) / 0.55) + 0.16 * exp(-max(0, t - 26.65) * 3) * sin((t - 26.65) * 13) * (t > 26.65), y0 = 0.62; line.position.copy(SUB); const yy = z => y0 - sag * (1 - (z / R) ** 2), zm = u => lerp(-R, R, u); lineM.geometry.dispose(); lineM.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(25)].map((_, i) => V(LX, yy(zm(i / 24)), zm(i / 24)))), 60, 0.02, 8); for (const o of cloth) { if (o.userData.e) { o.position.set(LX, y0, o.userData.e * R); continue } const z = o.userData.z; o.position.set(LX, yy(z) + 0.02, z); o.rotation.set(0, PI / 2, 0); o.rotateZ(-(-2 * sag * z / R / R) * 0.5 * 1 + 0.05 * sin(t * 2 + z * 3)); o.rotateX(0.1 * sin(t * 2.2 + z * 2)) } }
    // the wrong engine
    const dz = sub.parts.diesel; if (P.diesel) { const inn = outCubic((t - 39.95) / 0.5), shake = on(t, 40.2, 41.6) ? 1 - smooth((t - 41.1) / 0.5) : 0, o = max(0, t - 43.15); dz.position.set(-2.1 + 0.05 * shake * sin(t * 90), sub.FL + (1 - inn) * 9 + 0.05 * shake * abs(sin(t * 77)) - 9 * o * o, 0.15 + (1 - inn) * 3 + 12 * smooth(o * 1.6)); dz.rotation.set(-2.5 * o, 0, 0.05 * shake * sin(t * 60) + o * 0.6) }
    drawBubbles(t); drawDrops(t); drawSparks(t, by); drawPuffs(t, by, P.explode > 0.02)
    big.draw((i, o) => { if (!on(t, 69.9, 96) && !on(t, 45.2, 62)) return; const [tx, ty, tz] = sub.tubes[i % 2].toArray(), ph = (t * 0.7 + hash(i, 71)) % 1; if (P.explode > 0 || i > 50) return; o.x = tx + (hash(i, 72) - 0.5) * 0.2; o.y = by + ty - 0.6 + ph * 1.2; o.z = tz + (hash(i, 73) - 0.5) * 0.2; o.s = (0.012 + 0.03 * hash(i, 74)) * min(1, ph * 6) * (t < 61 || t > 72.1 ? 1 : 0.4) })
    titles(t, c, by); for (const m of letterMats) m.envMapRotation.set(0, -(c.az ?? -24) * D2R * 0.8, 0); center.set(0, by + (t < 3 ? 2 : 0), 0); const wide = t > 83 || t < 3.2
    const L = st.look; L.flash = t < 16 ? 0.75 * exp(-max(0, t - 14) * 16) * (t >= 14) : on(t, 83.9, 86) ? 0.4 * exp(-max(0, t - 84) * 9) * (t >= 84) : 0; L.exposure = inside ? 1.0 : 1.05; L.bloom = dark > 0.5 ? 0.2 : 0.11; if (inside) { st.lights.sun = 0; st.lights.dome = 0.0; st.lights.env = 0.4; st.lights.hemi = 0.5 } if (dark > 0) { for (const k of ['sun', 'dome', 'rim', 'hemi', 'env']) st.lights[k] *= 1 - dark }
    return { center, shadow: wide ? (t > 83 ? 24 : 19) : 15, focus, aperture: c.ap }
  }
  return { stage: st, world, sub, T, depthAt }
}
