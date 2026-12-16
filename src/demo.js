// The interactive model: the same boat and the same sea as in the film, in your hands.
import * as THREE from 'three'
import { U, makeSurface, makeDust, makeFish, makeFloor, Bubbles } from './sea.js'
import { makeSub } from './sub.js'
import { makePuffs, makeWhale, makeDrops, makePress, pingMat } from './fx.js'
import { Stage, setSea } from './stage.js'
import { clamp, lerp, span, smooth, outCubic, spring, hash, noise } from './lib.js'
import { sfx } from './sfx.js'
import { count } from './count.js'

const { sin, cos, PI, abs, max, min, exp, hypot, random } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), D2R = PI / 180
const $ = s => document.querySelector(s), embed = document.documentElement.classList.contains('embed'), // embed: inside a post on X
   still = matchMedia('(prefers-reduced-motion: reduce)')
const MAXD = 400, yOf = d => -0.3 * d - 1.2, dOf = y => max(0, (-1.2 - y) / 0.3), any = (a = 1) => (random() - 0.5) * a
const TOUR = ['engine', 'reactor', 'air', 'galley', 'sauna', 'control', 'bunks', 'sonar', 'pressure', 'ballast', 'hull', 'sail', 'tail', 'prop'], SKIN = ['hull', 'nose', 'tail']
const SPAN = { engine: 5.4, reactor: 5.4, air: 4.6, galley: 3.4, sauna: 3.4, control: 3.2, bunks: 3.4, sonar: 5.6, pressure: 15, ballast: 17, hull: 18, sail: 8, tail: 9, prop: 7, nose: 8, tiles: 20 }

start().catch(e => { console.error(e); count('no-3d'); document.body.classList.add('dead') })

async function start() {
  const canvas = $('#sea'), coarse = matchMedia('(pointer: coarse)').matches, st = new Stage(canvas, { shadow: coarse ? 1024 : 2048 }), scene = st.scene
  const sub = makeSub(), P = sub.parts; scene.add(sub.root); sub.propMat.envMap = st.env.type; sub.propMat.envMapIntensity = 0.9
  const surf = makeSurface(), dust = makeDust(900), fish = makeFish(220), floor = makeFloor(), whale = makeWhale(pingMat('0.8', true, { color: '#24506e' })), press = makePress(), bubbles = new Bubbles(700), drops = makeDrops(700), puffs = makePuffs(420)
  scene.add(surf, dust, fish, floor, whale, press.mesh, bubbles.mesh, drops, puffs)

  // ---------------------------------------------------------------- what the person has set, and where the boat is now
  const S = { mode: 'sub', build: still.matches ? 1 : 0.42, apart: 0, apartTo: 0, open: 0, openTo: 1, quiet: 0, quietTo: 0, depthTo: 60, y: yOf(60), vy: 0, blow: false, flew: false, level: 0.3, slosh: 0, ping: -1, dark: 0, crushed: -1, spin: 0, boost: 0, tilt: 0, picked: null, hops: [] }
  const AZ = innerWidth < innerHeight ? -44 : -24, cam = { az: AZ, el: 7, zoom: 1, azV: 0, elV: 0, tgt: V(0, yOf(60), 0), d: 46, shake: 0 }
  const free = {}; for (const k in P) free[k] = { v: V(), loose: false, held: false }
  let time = 0, last = performance.now(), scale = min(devicePixelRatio || 1, 2), hand = false
  const shake = k => { if (!still.matches) cam.shake = max(cam.shake, k) }

  // ---------------------------------------------------------------- water that moves: bubbles, drops, foam
  const air = [], wet = [], foam = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), s4 = V(), up = V(0, 1, 0), dir = V()
  const bubble = (p, v, s, life = 2.2) => { if (air.length < 700) air.push({ p, v, s, life, g: 0, h: random() * 9 }) }
  function splash(x, k) {
    for (let i = 0; i < 260 * k && wet.length < 700; i++) { const a = random() * 6.3, q = (0.3 + random()) * 4.5 * k; wet.push({ p: V(x + any(13), 0.1, any(4)), v: V(cos(a) * q, 13 * k * (0.25 + 0.75 * random() ** 1.6), sin(a) * q), s: lerp(0.035, 0.17, random() ** 3), g: 0 }) }
    for (let i = 0; i < 170 * k && foam.length < 400; i++) { const a = random() * 6.3, q = (0.15 + 0.8 * random()) * 4.5; foam.push({ p: V(x + any(13), 0.1, any(4)), v: V(cos(a) * q, 13 * k * (0.12 + 0.6 * random() ** 2), sin(a) * q), s: 1.5 + random() * 1.3, L: 0.9 + random() * 0.8, g: 0, h: random() }) }
    for (let i = 0; i < 120 * k; i++) bubble(V(x + any(13), -0.6 - random() * 5, any(5)), V(any(3), 1 + random() * 2, any(3)), lerp(0.05, 0.26, random() ** 2))
    surf.userData.mat.uniforms.uSplash.value.set(x, 0, time, k); sfx('splash', 0.5 + 0.5 * k); shake(0.25 * k)
  }
  const STEAM = [['galley', 2.98, -0.35, 0.72, 0.5, 0.16, 0.5, 0.2], ['sauna', 4.6, -0.75, 0.15, 0.45, 0.25, 0.8, 0.16]]
  function flow(dt) {
    for (let i = air.length; i--;) { const b = air[i]; b.g += dt; b.v.multiplyScalar(exp(-dt * 2)); b.v.y += dt * 4.2; b.p.addScaledVector(b.v, dt); if (b.g > b.life || b.p.y > -0.1) air.splice(i, 1) }
    bubbles.draw((i, o) => { const b = air[i]; if (!b) return; o.x = b.p.x + 0.06 * sin(b.g * 7 + b.h); o.y = b.p.y; o.z = b.p.z; o.s = b.s * min(1, b.g * 8) * smooth((b.life - b.g) / 0.4); o.w = 0.14 * sin(b.g * 11 + b.h) })
    for (let i = wet.length; i--;) { const b = wet[i]; b.g += dt; b.v.y -= 17 * dt; b.p.addScaledVector(b.v, dt); if (b.p.y < -0.4 || b.g > 3) wet.splice(i, 1) }
    wet.forEach((b, i) => { q4.setFromUnitVectors(up, dir.copy(b.v).normalize()); drops.setMatrixAt(i, m4.compose(b.p, q4, s4.set(b.s, b.s * (1 + min(2.4, abs(b.v.y) * 0.16)), b.s))) })
    drops.count = wet.length; drops.visible = wet.length > 0; drops.instanceMatrix.needsUpdate = true
    for (let i = foam.length; i--;) { const b = foam[i]; b.g += dt; b.v.y -= 17 * dt; b.p.addScaledVector(b.v, dt); if (b.g > b.L || b.p.y < -0.7) foam.splice(i, 1) }
    const A = puffs.geometry.attributes, tint = st.cam.position.y > 0 ? [1.15, 1.0, 1.02] : [0.62, 1.12, 1.1]; let c = 0; const put = (x, y, z, s, col, a, h) => { A.position.setXYZ(c, x, y, z); A.aC.setXYZW(c, ...col, a); A.aS.setXY(c++, s, h) }
    for (const b of foam) { const u = b.g / b.L; put(b.p.x, b.p.y, b.p.z, lerp(0.35, b.s, Math.sqrt(u)), tint, 0.62 * min(1, u * 8) * (1 - u) ** 1.2, b.h) }
    if (S.mode === 'sub' && S.build >= 1 && S.open > 0.5 && S.dark < 0.1) for (const [id, x, y, z, rise, s0, s1, al] of STEAM) for (let i = 0; i < 8; i++) { // steam over the soup and the sauna stones
      const T = time / 1.7 + i / 8, u = T % 1, n = i + Math.floor(T) * 13, g = P[id], k = g.scale.x; put(sub.root.position.x + g.position.x + x * k + (hash(n, 1) - 0.5) * 0.16, sub.root.position.y + g.position.y + y * k + rise * 1.7 * u * k, g.position.z + z * k + 0.1 * u, lerp(s0, s1, u) * k, [1.2, 1.1, 1], al * min(1, u * 6) * (1 - u) ** 1.4, hash(n, 3)) }
    for (const k in A) A[k].needsUpdate = true; puffs.geometry.setDrawRange(0, c); puffs.visible = c > 0
  }

  // ---------------------------------------------------------------- the boat as a body in water
  function swim(dt) {
    const y0 = S.y, sinking = !S.blow
    if (S.blow) {
      const w = clamp((2.2 - S.y) / 4); S.vy = min(25, S.vy + (w * 30 - 13.5 * (1 - w) - S.vy * w) * dt); if (S.y > 1) S.flew = true
      if (S.flew && S.vy < 0 && S.y < -0.4) { S.blow = S.flew = false; S.depthTo = 0; splash(0, 1.15); sync() }
      if (S.y < -4) for (let i = 0; i < 5; i++) bubble(V(any(14), S.y - 3.5, any(3)), V(any(4), -3, any(4)), lerp(0.06, 0.34, random() ** 2.5), 1.5)
    } else S.vy += (clamp(3 * (yOf(S.depthTo) - S.y), -26, 26) - 3.2 * S.vy) * dt
    S.y += S.vy * dt; if (y0 < -2.5 && S.y >= -2.5 && S.vy > 7) splash(2, clamp(S.vy / 18, 0.3, 0.9)); if (sinking && y0 > -2.5 && S.y <= -2.5 && S.vy < -5) splash(0, clamp(-S.vy / 16, 0.25, 0.8))
    const ease = r => 1 - exp(-dt * r), nose = S.blow ? (S.vy > 2 ? 0.42 : S.y > -1 ? -0.28 * smooth(-S.vy / 8) : 0.1) : clamp(S.vy * 0.016, -0.2, 0.2), fill = S.blow ? -3.5 : S.apartTo > 0.3 ? -2.3 : S.depthTo < 1 && S.y > -3 ? -2.5 : clamp(0.3 - S.vy * 0.5, -3.3, 3.4)
    S.tilt += (nose - S.tilt) * ease(3.2); S.level += (fill - S.level) * ease(2.2); S.slosh += (S.tilt * 4 - S.slosh) * ease(2)
  }

  // ---------------------------------------------------------------- everything, once per picture
  function step(dt) {
    time += dt; const go = (k, to, r) => { S[k] += (to - S[k]) * (1 - exp(-dt * r)); if (abs(S[k] - to) < 5e-4) S[k] = to }
    if (still.matches) { S.apart = S.apartTo; S.open = S.openTo; S.quiet = S.quietTo } else { go('apart', S.apartTo, 7); go('open', S.build >= 1 ? S.openTo : 0, 5); S.quiet = clamp(S.quiet + Math.sign(S.quietTo - S.quiet) * min(dt / 2.4, abs(S.quietTo - S.quiet))) }
    S.build = min(1, S.build + dt / 4.2); swim(dt); const isSub = S.mode === 'sub', d = dOf(S.y), b = S.build
    S.boost *= exp(-dt * 0.8); if (isSub) S.spin -= dt * (0.9 + S.boost)
    if (isSub && S.quiet < 0.5 && S.y < -5 && S.boost > 2 && S.apart < 0.1 && random() < S.boost * 0.1) { const a = random() * 6.3; bubble(V(-12.4, S.y + cos(a) * 1.5, sin(a) * 1.5), V(-5, 0.5, 0), lerp(0.03, 0.15, random() ** 2)) }
    // sonar
    if (S.ping >= 0) { S.ping += dt; S.dark = smooth(S.ping / 0.5) * (1 - smooth((S.ping - 5.6) / 0.8)); if (S.ping > 6.5) { S.ping = -1; S.dark = 0; sync() } }
    U.uDark.value = S.dark; U.uPing.value.set(isSub ? 10.5 : 0, S.y, 0, S.ping > 0.55 ? (S.ping - 0.55) * 36 : -1); U.uPing2.value = S.ping > 3.1 ? (S.ping - 3.1) * 36 : -1
    // the pipe gives up
    if (!isSub && S.crushed < 0 && d > 50) { S.crushed = 0; shake(0.8); count('pipe-crushed'); sfx('crush', 1); for (let i = 0; i < 260; i++) bubble(V(any(8), S.y + random(), any(2)), V(any(9), (random() - 0.3) * 8, any(9)), lerp(0.05, 0.3, random() ** 2.5), 2.6); say('Crushed at 50 meters. Go up for a new pipe.') }
    else if (!isSub && S.crushed >= 0) { S.crushed += dt; if (d < 14) { S.crushed = -1; sfx('snap', 0.6); say('A new pipe. Try again, or switch to the submarine.') } }
    // parts that were pulled off
    for (const k in free) { const f = free[k], o = P[k].userData.off; if (f.held) continue; if (f.loose) { o.addScaledVector(f.v, dt); f.v.multiplyScalar(exp(-dt * 2.4)) } else if (o.lengthSq() > 1e-6) { f.v.addScaledVector(o, -140 * dt).multiplyScalar(exp(-dt * 13)); o.addScaledVector(f.v, dt); if (o.length() < 0.02 && f.v.length() < 0.3) { o.set(0, 0, 0); f.v.set(0, 0, 0) } } }
    S.hops = S.hops.filter(h => { h.u += dt * 2.6; if (h.u < 1) return true; h.g.position.y = h.y0; h.g.userData.hop = false; return false })
    const bob = still.matches ? 0 : 1, inside = b >= 0.8 && (S.open > 0.02 || S.apart > 0.02) ? 1 : 0, power = (b < 1 ? 0 : 1) * (1 - S.dark)
    sub.root.position.set(0, S.y + bob * (0.14 * sin(time * 1.3) + 0.06 * sin(time * 2.1)), 0); sub.root.rotation.set(bob * 0.014 * sin(time * 0.6), 0, S.tilt + bob * 0.01 * sin(time * 0.8))
    sub.update(isSub ? { ribs: span(b, 0, 0.3), skin: b < 0.45 ? smooth(span(b, 0.18, 0.45)) * 0.999 : 1, hull: span(b, 0.45, 0.78), sail: span(b, 0.74, 0.95), openO: S.open, openP: S.open, level: b < 1 ? -9 : S.level, slosh: S.slosh, light: power, reactor: power, turbine: -S.spin * 2.4, rooms: inside, sonar: inside, spin: S.spin * 2.4, tiles: S.quiet, swap: span(S.quiet, 0.2, 0.95), explode: S.apart, wide: innerWidth > innerHeight * 1.2, cr: 1, hop: S.hops }
      : { pipe: 1, crush: S.crushed < 0 ? 0.05 * smooth((d - 34) / 12) : 0.05 + 0.95 * spring(S.crushed, 3.6, 0.42) }, time)
    // water pressing on the pipe
    const pk = isSub || S.crushed >= 0 ? 0 : smooth((d - 6) / 34); press.mesh.visible = pk > 0 && S.dark < 0.5
    if (press.mesh.visible) { press.at.forEach((n, i) => { const ph = (time * 1.1 + n.h) % 1, off = 0.12 + 3.2 * (1 - outCubic(ph * 1.5)), s = min(1, ph * 6) * smooth((1 - ph) / 0.25) * pk * (0.65 + 0.6 * n.h); dir.copy(n.p); dir.y *= 0.88; dir.z *= 0.88; dir.addScaledVector(n.n, off).add(sub.root.position); press.mesh.setMatrixAt(i, m4.compose(dir, n.q, s4.set(s * 1.15, s * 1.1, s * 1.15))) }); press.mesh.instanceMatrix.needsUpdate = true }
    flow(dt); look(dt)
    // life around
    const dark = S.dark > 0.01; fish.visible = S.y < -9 && S.y > -70 && S.dark < 0.4 && S.apart < 0.4; if (fish.visible) fish.userData.draw(time, dir.set(0, S.y - 2, 0), { r0: 19, r1: 30, h: 8, speed: 0.12, phase: 2 })
    const wa = time * 0.035 + 2.2; whale.visible = dark || S.y < -40; whale.position.set(cos(wa) * 46, (dark ? S.y : min(S.y, -60)) + 13, -38 + sin(wa) * 14); whale.rotation.set(0.1 * sin(time), Math.atan2(-cos(wa) * 14, -sin(wa) * 46), 0.06 * sin(time * 0.9))
    floor.visible = dark || S.y < -70; floor.position.y = dark ? S.y - 17 : yOf(MAXD) - 18
  }

  // ---------------------------------------------------------------- camera
  const K = st.cam, aim = V(), want = V(), center = (k, out) => P[k].localToWorld(out.copy(P[k].userData.mid)), HALF = Math.tan(15 * D2R)
  function look(dt) {
    const portrait = innerWidth < innerHeight, shelf = innerWidth > innerHeight * 1.2, th = HALF * innerWidth / innerHeight, pipe = S.mode === 'pipe', side = abs(cos(cam.az * D2R)) * 0.6 + 0.4
    const wide = pipe ? 17 : lerp(24 * side, shelf ? 43 : 27, S.apart), tall = lerp(15, shelf ? 30 : 42, S.apart); want.set(0, S.y + lerp(pipe ? 0 : 0.9, shelf ? 3.6 : 2.6, S.apart), 0); let dist = max(wide / 2 / th, tall / 2 / HALF) * (portrait ? 1 : 1.12)
    if (S.picked) { center(S.picked, want); const g = SPAN[S.picked] * (1 + 0.4 * S.apart); dist = max(g * 0.65 / th, g * 0.84 / HALF) } if (S.blow) { want.y = lerp(S.y, max(S.y, 3), 0.8); dist *= 1.35 }
    const j = still.matches ? 1 : 1 - exp(-dt * (S.blow ? 7 : 4.5)); cam.tgt.lerp(want, j); cam.d += (dist / cam.zoom - cam.d) * j; if (!hand) { cam.azV *= exp(-dt * 3.5); cam.elV *= exp(-dt * 3.5); cam.az += cam.azV * dt; cam.el += cam.elV * dt } cam.el = clamp(cam.el, -55, 75)
    const a = (cam.az + (still.matches || S.picked ? 0 : 3 * sin(time * 0.12))) * D2R, e = cam.el * D2R; cam.shake *= exp(-dt * 4.5); aim.copy(cam.tgt); aim.y -= cam.d * HALF * (portrait ? 0.1 : 0.12)
    if (cam.shake > 0.004) aim.add(dir.set(noise(time * 17, 1), noise(time * 17, 2), noise(time * 17, 3)).multiplyScalar(cam.shake))
    K.position.set(aim.x + sin(a) * cos(e) * cam.d, aim.y + sin(e) * cam.d, aim.z + cos(a) * cos(e) * cam.d)
    if (floor.visible && S.dark < 0.01) K.position.y = max(K.position.y, floor.position.y + floor.userData.H(K.position.x, K.position.z) + 2); if (abs(K.position.y) < 0.9) K.position.y = K.position.y < 0 ? -0.9 : 0.9
    K.fov = 30; K.near = 0.3; K.lookAt(aim); K.updateMatrixWorld(); const under = K.position.y < 0; setSea(st, under ? clamp(dOf(S.y), 4, MAXD) : 0, under, time); if (under) U.uDen.value *= 0.5 * min(1, 40 / cam.d)
    surf.userData.mat.uniforms.uAmp.value = 0.9; surf.userData.sky.uniforms.uUnder.value = under ? 1 : 0; surf.userData.mesh.visible = K.position.y > -80; dust.visible = under; st.look.exposure = 1.05; st.look.bloom = S.dark > 0.5 ? 0.2 : 0.11
    if (S.dark > 0) for (const k of ['sun', 'dome', 'rim', 'hemi', 'env']) st.lights[k] *= 1 - S.dark
  }

  // ---------------------------------------------------------------- hands
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), touch = new Map(), plane = new THREE.Plane(), hitP = V(), from = V(), tagEl = $('#tag'); let grab = null, pinch = null, moved = 0, hovered = 0
  const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true }, aimRay = (x, y) => ray.setFromCamera(ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), K)
  function pick(x, y) { // which part is under the finger
    aimRay(x, y)
    for (const h of ray.intersectObject(sub.root, true)) {
      let o = h.object, man = null; if (!shown(o)) continue; while (o && !o.userData.id) { if (o.userData.man) man = o; o = o.parent }
      const id = o?.userData.id; if (!id || id === 'tiles' || id === 'ballast' && h.point.y - sub.root.position.y - o.position.y > S.level) continue
      return { id: S.quiet > 0.95 && SKIN.includes(id) ? 'tiles' : id, man, p: h.point }
    }
    return null
  }
  const used = () => { count('touched'); document.body.classList.add('used'); sfx.wake() }
  const mid2 = () => { const [a, b] = [...touch.values()]; return { d: hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 } }
  canvas.addEventListener('pointerdown', e => {
    used(); canvas.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; tag(null); hand = true; cam.azV = cam.elV = 0; document.body.classList.add('grab')
    if (touch.size === 2) { drop(); pinch = { ...mid2(), z: cam.zoom }; return }
    const h = e.button ? null : pick(e.clientX, e.clientY); if (h) { grab = { ...h, p0: h.p.clone(), off0: P[h.id].userData.off.clone(), t: performance.now() }; K.getWorldDirection(dir); plane.setFromNormalAndCoplanarPoint(dir.negate(), h.p) }
  })
  canvas.addEventListener('pointermove', e => {
    const p = touch.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') hover(e.clientX, e.clientY); return }
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += abs(dx) + abs(dy)
    if (pinch && touch.size === 2) { const n = mid2(); cam.zoom = clamp(pinch.z * n.d / pinch.d, 0.4, 4); cam.az -= (n.x - pinch.x) * 0.3; cam.el += (n.y - pinch.y) * 0.25; pinch.x = n.x; pinch.y = n.y; return }
    if (!grab) { const k = 260 / min(innerWidth, 900); cam.az -= dx * k; cam.el += dy * k * 0.7; cam.azV = -dx * k * 30; cam.elV = dy * k * 20; return }
    if (moved < 7 || S.build < 1) return; const g = P[grab.id], f = free[grab.id]; if (!f.held) { f.held = true; f.loose = false; sfx('grab', 0.5); count('pulled-' + grab.id) }
    aimRay(e.clientX, e.clientY); if (!ray.ray.intersectPlane(plane, hitP)) return
    from.copy(g.userData.off); g.userData.off.copy(grab.off0).add(hitP.sub(grab.p0)).clampLength(0, 30); const now = performance.now(), s = max(8, now - grab.t) / 1000; grab.t = now; f.v.lerp(from.subVectors(g.userData.off, from).divideScalar(s), 0.35).clampLength(0, 30); tag(grab.id, e.clientX, e.clientY)
  })
  function drop() { if (!grab) return; const f = free[grab.id]; if (f.held) { f.held = false; f.loose = P[grab.id].userData.off.length() > 2.4; if (f.loose) f.v.multiplyScalar(0.6); else { f.v.set(0, 0, 0); sfx('snap', 0.6) } sync() } grab = null }
  const lift = e => { if (!touch.delete(e.pointerId)) return; if (touch.size < 2) pinch = null; if (touch.size) return; hand = false; document.body.classList.remove('grab'); const g = grab; drop(); tag(null); if (g && moved < 7 && e.type === 'pointerup') tap(g) }
  canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift); canvas.addEventListener('contextmenu', e => e.preventDefault()); canvas.addEventListener('pointerleave', () => tag(null)); canvas.addEventListener('webglcontextrestored', () => location.reload())
  canvas.addEventListener('wheel', e => { if (embed && !e.ctrlKey) return; e.preventDefault(); used(); cam.zoom = clamp(cam.zoom * exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0012)), 0.4, 4) }, { passive: false })
  function tap(g) {
    if (g.man && !g.man.userData.hop) { g.man.userData.hop = true; S.hops.push({ g: g.man, u: 0, y0: g.man.position.y }); sfx('pop', 0.6) }
    if (g.id === 'prop' || g.id === 'engine') S.boost = min(26, S.boost + 12); if (S.mode === 'pipe') sfx('clang', 0.6); else if (!(g.man && S.picked === g.id)) choose(S.picked === g.id ? null : g.id)
  }
  function hover(x, y) { const n = performance.now(); if (n - hovered < 70 || S.build < 1) return; hovered = n; const h = pick(x, y); canvas.style.cursor = h ? 'grab' : 'move'; tag(h?.id ?? null, x, y) }
  function tag(id, x, y) { tagEl.hidden = !id || id === S.picked; if (tagEl.hidden) return; tagEl.textContent = P[id].userData.name; tagEl.style.transform = `translate(${clamp(x + 18, 8, innerWidth - tagEl.offsetWidth - 8)}px, ${max(8, y - 44)}px)` }

  // ---------------------------------------------------------------- the card of a part
  const card = $('#card'), line = $('#line'), dot = V()
  function choose(id) {
    if (S.picked && !id) sfx('tick', 0.4); S.picked = id; card.hidden = line.toggleAttribute('hidden', !id); document.body.classList.toggle('picked', !!id); tag(null); if (!id) return sync(); count('opened-' + id)
    $('#name').textContent = P[id].userData.name; $('#info').textContent = P[id].userData.info; cam.zoom = 1; if (![...SKIN, 'sail', 'prop', 'tiles'].includes(id)) S.openTo = 1; sfx('tick', 0.6); sync()
  }
  const tour = n => { if (S.mode !== 'sub') setMode('sub'); const i = TOUR.indexOf(S.picked); choose(TOUR[i < 0 ? (n > 0 ? 0 : TOUR.length - 1) : (i + n + TOUR.length) % TOUR.length]) }
  function wire() { // the line from the card to the part
    if (!S.picked) return; center(S.picked, dot).project(K); const x = (dot.x + 1) / 2 * innerWidth, y = (1 - dot.y) / 2 * innerHeight, r = card.getBoundingClientRect(), over = innerWidth < 760 || embed, low = embed ? r.top : r.bottom
    const cx = over ? clamp(x, r.left + 24, r.right - 24) : x < r.left ? r.left : r.right, cy = over ? low : clamp(y, r.top + 24, r.bottom - 24); line.innerHTML = `<path d="M${cx} ${cy}L${x} ${y}"/><circle cx="${x}" cy="${y}" r="6"/>`
  }

  // ---------------------------------------------------------------- controls
  const tape = $('#tape'), marks = $('#marks'), depthEl = $('#depth'), atm = $('#atm'), needle = $('#needle'), goal = $('#goal'), apart = $('#apart'), live = $('#say')
  function say(t) { live.textContent = t; live.classList.remove('on'); void live.offsetWidth; live.classList.add('on') }
  function sync() {
    const set = (id, on) => $(id).setAttribute('aria-pressed', on); set('#hull', S.openTo > 0.5); set('#quiet', S.quietTo > 0.5); set('#tour', !!S.picked); set('#ping', S.ping >= 0); set('#mute', sfx.off); $('#mute').setAttribute('aria-label', 'Mute sound')
    apart.value = S.apartTo * 100; apart.style.setProperty('--v', S.apartTo * 100 + '%'); $('#back').hidden = !Object.values(free).some(f => f.loose); for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', b.dataset.mode === S.mode)
    document.body.classList.toggle('pipe', S.mode === 'pipe'); tape.setAttribute('aria-valuenow', Math.round(S.depthTo)); tape.setAttribute('aria-valuetext', `${Math.round(S.depthTo)} meters`)
  }
  const dive = d => { if (S.blow) return; used(); S.depthTo = clamp(d, 0, MAXD); if (S.depthTo === MAXD) count('depth-400'); sync() }
  const putBack = now => { for (const k in free) { free[k].loose = free[k].held = false; if (now) { free[k].v.set(0, 0, 0); P[k].userData.off.set(0, 0, 0) } } if (!now) sfx('snap', 0.7); sync() }
  function setMode(m) {
    if (S.mode === m) return; S.mode = m; choose(null); putBack(true); S.apartTo = S.apart = 0; S.crushed = -1; S.blow = S.flew = false
    if (m === 'sub') { S.build = still.matches ? 1 : 0; S.open = 0; S.openTo = 1; S.depthTo = max(60, S.depthTo); sfx('build', 0.8) } else { S.depthTo = 12; sfx('clang', 0.7); say('A plain steel pipe. Take it down and see.') } sync()
  }
  marks.insertAdjacentHTML('afterbegin', [...Array(41)].map((_, i) => `<i style="top:${i / 40 * 100}%"${i % 5 ? '' : ` data-d="${i * 10}"`}></i>`).join(''))
  const labels = marks.querySelectorAll('[data-d]')
  const onTape = e => { const r = marks.getBoundingClientRect(); dive((e.clientY - r.top) / r.height * MAXD) }
  tape.addEventListener('pointerdown', e => { e.preventDefault(); tape.focus({ preventScroll: true }); tape.setPointerCapture(e.pointerId); onTape(e) }); tape.addEventListener('pointermove', e => { if (tape.hasPointerCapture(e.pointerId)) onTape(e) })
  tape.addEventListener('keydown', e => { const s = { ArrowDown: 10, ArrowUp: -10, ArrowRight: 10, ArrowLeft: -10, PageDown: 50, PageUp: -50, Home: -MAXD, End: MAXD }[e.key]; if (s) { e.preventDefault(); dive(S.depthTo + s) } })
  apart.addEventListener('input', () => { used(); const v = apart.value / 100; if (S.apartTo < 0.5 !== v < 0.5) sfx('grab', 0.6); S.apartTo = v; if (v > 0.5) count('taken-apart'); sync() })
  const on = (id, f) => $(id).addEventListener('click', () => { used(); count('button-' + id.slice(1)); f(); sync() })
  on('#hull', () => { S.openTo = S.openTo > 0.5 ? 0 : 1; if (!S.openTo && S.picked) choose(null); sfx('hull', 0.7) })
  on('#quiet', () => { S.quietTo = S.quietTo > 0.5 ? 0 : 1; sfx('tiles', 0.8); say(S.quietTo ? 'Rubber tiles and seven curved blades. Now it is quiet.' : 'Bare hull and four old blades. Everybody hears you.') })
  on('#ping', () => { if (S.ping >= 0) return; choose(null); S.ping = 0; sfx('ping', 1, 0.55) })
  on('#blow', () => { if (S.blow) return; choose(null); S.apartTo = 0; S.blow = true; S.flew = false; S.vy = max(S.vy, 0); sfx('blow', 0.9) })
  on('#tour', () => S.picked ? choose(null) : tour(1)); on('#next', () => tour(1)); on('#prev', () => tour(-1)); on('#close', () => { choose(null); canvas.focus({ preventScroll: true }) }); on('#back', () => { putBack(); canvas.focus({ preventScroll: true }) }); on('#mute', () => { sfx.off = !sfx.off })
  on('#reset', () => { Object.assign(cam, { az: AZ, el: 7, zoom: 1, azV: 0, elV: 0 }); choose(null); S.apartTo = 0; S.openTo = 1; putBack() })
  for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => { used(); count('mode-' + b.dataset.mode); setMode(b.dataset.mode) })
  const KEYS = { ArrowLeft: () => { cam.az -= 8 }, ArrowRight: () => { cam.az += 8 }, ArrowUp: () => { cam.el += 6 }, ArrowDown: () => { cam.el -= 6 }, '+': () => { cam.zoom = min(4, cam.zoom * 1.15) }, '=': () => { cam.zoom = min(4, cam.zoom * 1.15) }, '-': () => { cam.zoom = max(0.4, cam.zoom / 1.15) }, Enter: () => tour(1) }
  canvas.addEventListener('keydown', e => { if (!KEYS[e.key]) return; e.preventDefault(); used(); KEYS[e.key]() }); addEventListener('keydown', e => { if (e.key === 'Escape' && S.picked) { choose(null); canvas.focus({ preventScroll: true }) } })

  // ---------------------------------------------------------------- the loop: it lowers the resolution when the machine is slow
  let frames = 0, spent = 0, fit = 0, tall = 600
  const resize = () => { tall = marks.clientHeight; st.size(Math.round(innerWidth * scale), Math.round(innerHeight * scale)); dust.material.uniforms.uPx.value = puffs.material.uniforms.uPx.value = innerHeight * scale }; addEventListener('resize', resize); resize()
  function hud() { const d = dOf(S.y), a = Math.round(1 + d / 10); depthEl.textContent = Math.round(d); atm.textContent = `${a} ${a === 1 ? 'atmosphere' : 'atmospheres'}`; needle.style.top = d / MAXD * 100 + '%'; for (const m of labels) m.classList.toggle('off', abs(m.dataset.d - d) / MAXD * tall < 31); goal.style.top = S.depthTo / MAXD * 100 + '%'; wire() }
  function shot(dt) { step(dt); st.aim(dir.set(0, S.y + 3 * S.apart, 0), lerp(15, 27, S.apart)); st.lens(0, 0, 0, 0, 30); st.draw(0.5); st.finish(st.acc, null, ++frames); hud() }
  function loop(now) {
    requestAnimationFrame(loop); const real = (now - last) / 1000; last = now; if (document.hidden || window.demo.hold) return; shot(clamp(real, 0.001, 0.05)); if (real > 0.2) return
    spent += real; if (++fit === 45) { const f = spent / 45; if (f > 0.024 && scale > 0.6) { scale = max(0.6, scale * (f > 0.04 ? 0.7 : 0.85)); resize() } fit = spent = 0 }
  }
  window.demo = { S, cam, sub, free, shot, pick, choose, tour, setMode, sync, st, center, hold: false, get scale() { return scale } }
  sync(); shot(0.016); document.body.classList.add('ready'); requestAnimationFrame(t => { last = t; requestAnimationFrame(loop) })
}
