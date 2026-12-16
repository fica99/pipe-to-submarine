// The sea: one set of uniforms shared by every material, so fog, light and caustics always agree.
import * as THREE from 'three'
import { rng, hash, lerp, clamp } from './lib.js'

export const U = {
  uT: { value: 0 }, uFog: { value: new THREE.Color(0.02, 0.4, 0.5) }, uUp: { value: new THREE.Color(0.5, 1, 1) }, uDown: { value: new THREE.Color(0, 0.05, 0.1) },
  uDen: { value: 0.012 }, uCau: { value: 1 }, uSunD: { value: new THREE.Vector3(0.25, 1, 0.35).normalize() }, uPing: { value: new THREE.Vector4(0, 0, 0, -1) }, uPing2: { value: -1 }, uDark: { value: 0 },
}
export const SEA_GLSL = /* glsl */`
uniform float uT, uDen, uCau, uDark, uPing2; uniform vec3 uFog, uUp, uDown, uSunD; uniform vec4 uPing;
vec3 seaCol(vec3 d){ float y = d.y; vec3 c = mix(uFog, uUp, pow(smoothstep(-0.12, 0.75, y), 1.15)); return mix(c, uDown, smoothstep(0.12, -0.5, y)); }
float cau(vec2 p){ // two layers of warped cells: the net of light that waves draw
  p = mod(p, 6.2831853) - 250.0; vec2 i = p; float c = 1.0, t = uT * 0.55; const float S = 0.0055;
  for (int n = 1; n < 5; n++) { float k = t * (1.0 - 3.5 / float(n)); i = p + vec2(cos(k - i.x) + sin(k + i.y), sin(k - i.y) + cos(k + i.x)); c += 1.0 / length(vec2(p.x / (sin(i.x + k) / S), p.y / (cos(i.y + k) / S))); }
  c = 1.17 - pow(c / 4.0, 1.4); return min(pow(abs(c), 8.0), 1.6);
}`
// patches a built-in material: directional fog, caustics, sonar paint and, if asked, a second shape to morph into
export function sea(m, { morph, key = '', vert = '', vertPars = '', frag = '', fragPars = '', pre = '', uniforms = {}, noFog, caustic = 1 } = {}) {
  const std = m.isMeshStandardMaterial
  if (morph) uniforms.uMorph = morph
  m.userData.u = uniforms; m.fog = false
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vO; ${morph ? 'attribute vec3 aPos2, aNor2; uniform float uMorph;' : ''}\n${vertPars}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${morph && std ? 'objectNormal = normalize(mix(normal, aNor2, clamp(uMorph, 0.0, 1.0)));' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${morph ? 'transformed = mix(position, aPos2, uMorph);' : ''}\n vO = transformed; ${vert}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n vec4 wq = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wq = instanceMatrix * wq;\n#endif\n vW = (modelMatrix * wq).xyz;`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vO;\n${SEA_GLSL}\n${fragPars}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${frag}`)
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
        { vec3 C = gl_FragColor.rgb; float below = step(vW.y, 0.3);
          ${std && caustic ? `vec3 wn = inverseTransformDirection(normal, viewMatrix); vec2 cp = (vW.xz - uSunD.xz / uSunD.y * vW.y); C *= 1.0 + ${caustic.toFixed(2)} * uCau * below * max(0.0, wn.y * 0.8 + 0.25) * (cau(cp * 0.42) * 2.4 - 0.25);` : ''}
          C *= 1.0 - uDark;
          ${noFog ? '' : `vec3 vv = vW - cameraPosition; float dd = length(vv); float f = 1.0 - exp(-dd * uDen); C = mix(C, seaCol(vv / dd) * (1.0 - uDark * 0.985), f);`} ${pre}
          gl_FragColor.rgb = C; }`)
  }
  m.customProgramCacheKey = () => [m.type, morph ? 'm' : '', key, noFog ? 'n' : '', caustic].join('|')
  return m
}
export const phys = (o, x) => sea(new THREE.MeshPhysicalMaterial(o), x)
export const std = (o, x) => sea(new THREE.MeshStandardMaterial(o), x)

// soft boxes around the stage: this is what metal and paint reflect
export function makeEnvs(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), box = (s, c, i, p, r) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(...s), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); if (r) m.rotateZ(r); return m }
  const dome = (a, b, c) => new THREE.Mesh(new THREE.SphereGeometry(40, 32, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: new THREE.Color(...a) }, b: { value: new THREE.Color(...b) }, c: { value: new THREE.Color(...c) } }, vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 p; uniform vec3 a, b, c; void main(){ float y = normalize(p).y; gl_FragColor = vec4(y > 0. ? mix(b, a, pow(y, .6)) : mix(b, c, pow(-y, .5)), 1.); }' }))
  const sky = new THREE.Scene(); sky.add(dome([0.06, 0.1, 0.5], [1.5, 0.55, 0.25], [0.0, 0.09, 0.13]), box([14, 9], '#fff0dc', 12, [12, 18, 14]), box([3, 26], '#ffffff', 8, [-22, 6, 8]), box([30, 5], '#ffb070', 3, [0, 9, 26]), box([30, 4], '#0a3a50', 1, [0, -5, 26]))
  const deep = new THREE.Scene(); deep.add(dome([0.25, 0.75, 1.0], [0.03, 0.14, 0.3], [0.004, 0.012, 0.05]), box([22, 8], '#d8fbff', 8, [2, 24, 6]), box([2.2, 24], '#fff4e2', 9, [22, 5, 12]), box([2.2, 22], '#7ad8ff', 6, [-24, 3, 4]), box([30, 1.6], '#ffb37a', 4, [0, -9, 24]), box([12, 3], '#ffffff', 5, [6, 12, 24]), box([20, 7], '#9fdcff', 1.15, [3, 3.5, 30]), box([20, 5], '#1a4a9a', 0.8, [-3, -4, 30]))
  const type = new THREE.Scene(); type.add(dome([0.75, 0.95, 1.25], [0.34, 0.42, 0.62], [0.02, 0.04, 0.16]), box([60, 9], '#ffffff', 2.6, [0, 12, 26]), box([60, 2.2], '#ffffff', 1.5, [0, 3.2, 30]), box([60, 6], '#0b1740', 1, [0, -5.5, 30]), box([3, 30], '#ffffff', 9, [-24, 6, 10]), box([3, 30], '#ffb27a', 6, [24, 4, 10]), box([26, 14], '#ffffff', 5, [0, 30, 4]))
  const out = { type: pm.fromScene(type, 0.015).texture, sky: pm.fromScene(sky, 0.02).texture, deep: pm.fromScene(deep, 0.02).texture }; pm.dispose(); return out
}

// the water seen from above and from below, plus the sky
export function makeSurface() {
  const g = new THREE.Group(), WAVES = `
    uniform float uAmp; 
    vec3 wave(vec2 p, float t, out vec3 n){ vec3 o = vec3(p.x, 0.0, p.y); vec2 s = vec2(0.0);
      vec4 W[6]; W[0] = vec4(0.95, 0.3, 0.16, 0.42); W[1] = vec4(-0.5, 0.86, 0.25, 0.25); W[2] = vec4(0.7, -0.7, 0.43, 0.14); W[3] = vec4(0.2, 0.98, 0.78, 0.075); W[4] = vec4(-0.9, -0.4, 1.35, 0.04); W[5] = vec4(0.5, 0.85, 2.2, 0.022);
      for (int i = 0; i < 6; i++) { vec2 d = normalize(W[i].xy); float k = W[i].z, a = W[i].w * uAmp, f = k * dot(d, p) - sqrt(9.8 * k) * t * 0.8; o.y += a * sin(f); o.xz += d * a * 0.7 * cos(f); s += d * k * a * cos(f); }
      n = normalize(vec3(-s.x, 1.0, -s.y)); return o; }`
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, uniforms: { ...U, uAmp: { value: 1 }, uSplash: { value: new THREE.Vector4(0, 0, -9, 1) } },
    vertexShader: `${SEA_GLSL}${WAVES} uniform vec4 uSplash; varying vec3 vW, vN; void main(){ vec3 n; vec2 p = position.xy; vec3 w = wave(p, uT, n); float r = length(p - uSplash.xy), a = uT - uSplash.z; if (a > 0.0) { float R = a * 9.0, k = exp(-pow((r - R) / (1.4 + a), 2.0)) * exp(-a * 1.1) * uSplash.w; w.y += k * 1.6 * cos((r - R) * 1.6); float dip = exp(-r * r / 16.0) * uSplash.w; w.y += dip * (1.1 * sin(a * 5.0) * exp(-a * 2.0) - 1.4 * exp(-a * 5.0)); n.xz += normalize(p - uSplash.xy + 1e-4) * k * 0.9 * sin((r - R) * 1.6); } vW = w; vN = normalize(n); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `${SEA_GLSL} varying vec3 vW, vN; uniform vec4 uSplash;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }
      vec3 skyC(vec3 d){ float y = max(d.y, 0.0); vec3 c = mix(vec3(1.75, 0.62, 0.2), vec3(0.95, 0.3, 0.42), smoothstep(0.0, 0.13, y)); c = mix(c, vec3(0.16, 0.17, 0.62), smoothstep(0.08, 0.34, y)); c = mix(c, vec3(0.03, 0.07, 0.36), smoothstep(0.3, 0.8, y)); float s = max(dot(d, normalize(uSunD * vec3(1.0, 0.45, -1.0))), 0.0); return c + vec3(3.0, 1.6, 0.7) * pow(s, 60.0) + vec3(40.0, 26.0, 14.0) * smoothstep(0.9991, 0.9996, s); }
      void main(){ vec3 v = vW - cameraPosition; float dist = length(v); v /= dist; vec2 q = vW.xz * 1.7; float e = 0.12; vec2 dr = vec2(uT * 0.5, uT * 0.3);
        float n0 = vn(q + dr) + 0.5 * vn(q * 2.3 - dr), nx = vn(q + dr + vec2(e, 0)) + 0.5 * vn((q + vec2(e, 0)) * 2.3 - dr), ny = vn(q + dr + vec2(0, e)) + 0.5 * vn((q + vec2(0, e)) * 2.3 - dr);
        vec3 n = normalize(vN + vec3(n0 - nx, 0.0, n0 - ny) / e * 0.16 * exp(-dist * 0.012));
        vec3 c; float al = 1.0;
        if (cameraPosition.y > vW.y && gl_FrontFacing == false || cameraPosition.y > 0.4) { float F = 0.02 + 0.98 * pow(1.0 - max(dot(-v, n), 0.0), 5.0); vec3 r = reflect(v, n); r.y = abs(r.y); vec3 deep = mix(vec3(0.0, 0.16, 0.22), vec3(0.0, 0.5, 0.5), pow(max(dot(-v, n), 0.0), 1.5)); deep += vec3(0.05, 0.5, 0.42) * smoothstep(0.2, 1.1, vW.y) * 0.8; c = mix(deep * 1.25, skyC(r), F * 0.62); 
          float a = uT - uSplash.z, rr = length(vW.xz - uSplash.xy); if (a > 0.0) { float fo = smoothstep(0.55, 0.75, vn(vW.xz * 2.2 + a) * 0.7 + vn(vW.xz * 6.0) * 0.4) ; c = mix(c, vec3(1.6, 1.7, 1.75), fo * exp(-a * 0.7) * smoothstep(a * 9.0 + 2.0, a * 5.0, rr) * uSplash.w * step(rr, 22.0)); }
          c = mix(c, skyC(vec3(v.x, 0.02, v.z)), 1.0 - exp(-max(0.0, dist - 40.0) * 0.004)); al = mix(0.93, 1.0, F); }
        else { vec3 nn = -n; float ct = max(dot(v, n), 0.0); vec3 rf = refract(v, nn, 1.33); float win = length(rf) > 0.0 ? 1.0 : 0.0; float F = win > 0.0 ? pow(1.0 - ct, 3.0) : 1.0; vec3 up = vec3(0.45, 1.25, 1.2) + skyC(win > 0.0 ? rf : v) * 0.5; vec3 tir = seaCol(reflect(v, nn)) * 1.1; c = mix(up * 1.15, tir, clamp(F, 0.0, 1.0)); c += cau(vW.xz * 0.5) * vec3(0.25, 0.6, 0.6) * 0.6; float f = 1.0 - exp(-dist * uDen * 1.1); c = mix(c, seaCol(v), f); c *= 1.0 - uDark * 0.985; al = 1.0; }
        gl_FragColor = vec4(c, al); }`,
  })
  const pg = new THREE.PlaneGeometry(1, 1, 260, 260), p = pg.attributes.position
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) * 2, y = p.getY(i) * 2, f = v => Math.sign(v) * (Math.abs(v) * 34 + Math.abs(v) ** 5 * 560); p.setXY(i, f(x), f(y)) }
  const mesh = new THREE.Mesh(pg, mat); mesh.frustumCulled = false; mesh.renderOrder = 2
  const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, uUnder: { value: 0 } }, vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = viewMatrix * vec4(position + cameraPosition, 1.); gl_Position = projectionMatrix * p; }',
    fragmentShader: `${SEA_GLSL} varying vec3 d; uniform float uUnder; float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); } float fb(vec2 p){ return vn(p) * .5 + vn(p * 2.1) * .25 + vn(p * 4.3) * .13 + vn(p * 9.1) * .07; }
      void main(){ vec3 v = normalize(d); vec3 c; if (uUnder > 0.5) c = seaCol(v) * (1.0 - uDark * 0.985); else { float y = max(v.y, 0.0); c = mix(vec3(1.75, 0.62, 0.2), vec3(0.95, 0.3, 0.42), smoothstep(0.0, 0.13, y)); c = mix(c, vec3(0.16, 0.17, 0.62), smoothstep(0.08, 0.34, y)); c = mix(c, vec3(0.03, 0.07, 0.36), smoothstep(0.3, 0.8, y)); vec3 sd = normalize(uSunD * vec3(1.0, 0.45, -1.0)); float s = max(dot(v, sd), 0.0); c += vec3(3.0, 1.6, 0.7) * pow(s, 60.0) * 0.5; 
        vec2 q = v.xz / (v.y + 0.12) * 1.3 + vec2(uT * 0.012, 3.0); float k = fb(q * vec2(1.0, 2.2)), l = fb(q * vec2(1.0, 2.2) + sd.xz * 0.25); float m = smoothstep(0.47, 0.66, k) * smoothstep(0.0, 0.1, v.y); c = mix(c, mix(vec3(0.62, 0.2, 0.42), vec3(2.2, 1.0, 0.5), clamp((k - l) * 5.0 + 0.55, 0.0, 1.0)), m * 0.85); c += vec3(40.0, 26.0, 14.0) * smoothstep(0.9991, 0.9996, s) * (1.0 - m); } gl_FragColor = vec4(c, 1.0); }` }))
  sky.frustumCulled = false; sky.renderOrder = -10; g.add(sky, mesh); g.userData = { mat, sky: sky.material, mesh, skyMesh: sky }
  return g
}

// clean round bubbles: a bright rim, a window reflected at the top, nothing in the middle
export function bubbleMat(k = 1) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, uK: { value: k } },
    vertexShader: `varying vec3 vN, vV, vW; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix * instanceMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `${SEA_GLSL} varying vec3 vN, vV, vW; uniform float uK; void main(){ vec3 n = normalize(vN); float c = max(dot(n, vV), 0.0), rim = pow(1.0 - c, 2.2); vec3 up = uUp * 1.3 + 0.25; vec3 r = reflect(-vV, n); float hi = smoothstep(0.55, 0.95, r.y) * 0.9 + pow(max(dot(r, normalize(vec3(0.6, 0.7, 0.5))), 0.0), 60.0) * 4.0; float bot = smoothstep(-0.3, -1.0, n.y) * 0.5; vec3 col = up * (rim * 1.5 + hi * 0.8 + bot * rim) + hi * 0.5; float a = clamp(rim * 0.95 + hi * 0.5 + 0.05, 0.0, 1.0); float d = length(vW - cameraPosition), f = exp(-d * uDen); col *= 1.0 - uDark; gl_FragColor = vec4(col * f + seaCol(-vV) * (1.0 - f), a * mix(0.25, 1.0, f) * uK * step(vW.y, 0.6) * (1.0 - uDark)); }` })
}
export class Bubbles { // a pool drawn from a pure function: fn(i, out) fills {x, y, z, s}
  constructor(n, seg = 20, k = 1) { this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), bubbleMat(k), n); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.n = n; this.o = { x: 0, y: 0, z: 0, s: 0, w: 0 }; this.m = new THREE.Matrix4() }
  draw(fn) { let c = 0; const o = this.o, e = this.m.elements; for (let i = 0; i < this.n; i++) { o.s = 0; o.w = 0; fn(i, o); if (o.s < 0.004) continue; const a = 1 + o.w, b = 1 - o.w * 0.7; e[0] = o.s * a; e[5] = o.s * b; e[10] = o.s * a; e[12] = o.x; e[13] = o.y; e[14] = o.z; this.mesh.setMatrixAt(c++, this.m) } this.mesh.count = c; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.visible = c > 0 }
}

// dust in the water, wrapped around the camera so that it never ends
export function makeDust(n = 1600) {
  const g = new THREE.BufferGeometry(), r = rng(4), p = new Float32Array(n * 3), s = new Float32Array(n); for (let i = 0; i < n; i++) { p.set([r(), r(), r()], i * 3); s[i] = r() }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1))
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...U, uPx: { value: 1920 }, uA: { value: 1 } }, vertexShader: `${SEA_GLSL} attribute float aS; varying float a; uniform float uPx; void main(){ vec3 B = vec3(46.0); vec3 q = position * B + vec3(sin(uT * 0.2 + aS * 40.0) * 0.8, -uT * 0.12, cos(uT * 0.17 + aS * 30.0) * 0.6); vec3 w = mod(q - cameraPosition + B * 0.5, B) - B * 0.5 + cameraPosition; vec4 v = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * v; float d = -v.z; gl_PointSize = clamp((0.018 + aS * aS * 0.05) * uPx * projectionMatrix[1][1] * 0.5 / d, 1.2, 26.0); a = smoothstep(1.0, 5.0, d) * exp(-d * 0.05) * (0.25 + aS * 0.75) * step(w.y, -0.4); }`, fragmentShader: `${SEA_GLSL} varying float a; uniform float uA; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4((uUp * 0.7 + 0.15) * smoothstep(0.5, 0.1, r) * a * 0.55 * uA * (1.0 - uDark), 1.0); }` }))
  m.frustumCulled = false; m.renderOrder = 6; return m
}

// a school of fish that parts around whatever stands at its centre
export function makeFish(n = 420) {
  const s = new THREE.Shape(); s.moveTo(1, 0); s.bezierCurveTo(0.55, 0.34, -0.1, 0.3, -0.62, 0.06); s.lineTo(-1.05, 0.34); s.quadraticCurveTo(-0.88, 0, -1.05, -0.34); s.lineTo(-0.62, -0.06); s.bezierCurveTo(-0.1, -0.34, 0.55, -0.32, 1, 0)
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.14, bevelSegments: 3, curveSegments: 10 }); g.translate(0, 0, -0.01); g.scale(0.42, 0.42, 0.42)
  const seed = new Float32Array(n); for (let i = 0; i < n; i++) seed[i] = hash(i, 3); g.setAttribute('aF', new THREE.InstancedBufferAttribute(seed, 1))
  const mat = phys({ color: '#b9e6ea', metalness: 0.75, roughness: 0.28 }, { key: 'fish', vertPars: 'attribute float aF;', vert: 'transformed.z += sin(uT2 * (9.0 + aF * 4.0) + aF * 30.0 + transformed.x * 5.0) * 0.07 * (0.6 - transformed.x * 1.4);'.replace('uT2', 'uFt'), uniforms: { uFt: U.uT } })
  const bc = mat.onBeforeCompile; mat.onBeforeCompile = s => { bc(s); s.vertexShader = 'uniform float uFt;\n' + s.vertexShader }
  const m = new THREE.InstancedMesh(g, mat, n); m.frustumCulled = false
  const o = new THREE.Object3D(), q = new THREE.Vector3(), L = [...Array(n)].map((_, i) => ({ a: hash(i, 1) * 1.5, r: hash(i, 2), y: hash(i, 5) * 2 - 1, v: 0.9 + hash(i, 6) * 0.2, s: 0.7 + hash(i, 7) * 0.7 }))
  m.userData.draw = (t, c, { r0 = 9, r1 = 15, h = 7, speed = 0.28, phase = 0, squash = 1 } = {}) => {
    const at = (f, tt) => { const a = phase + f.a * 1.3 + tt * speed * f.v, R = lerp(r0, r1, f.r) + Math.sin(a * 3 + f.y * 2) * 1.2; return q.set(c.x + Math.cos(a) * R * 1.25, c.y + f.y * h * (0.35 + 0.65 * Math.sin(clamp(f.a / 1.5) * Math.PI)) + Math.sin(a * 2 + f.r * 5) * 1.4, c.z + Math.sin(a) * R * squash) }
    for (let i = 0; i < n; i++) { const f = L[i]; at(f, t); o.position.copy(q); at(f, t + 0.06); o.up.set(0, 1, 0); o.lookAt(q); o.rotateY(-Math.PI / 2); o.scale.setScalar(f.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix) }
    m.instanceMatrix.needsUpdate = true
  }
  return m
}

// the sea floor: hills in normal light, lines of light when the sonar sweeps over them
export function makeFloor() {
  const W = 260, N = 220, g = new THREE.PlaneGeometry(W, W, N, N); g.rotateX(-Math.PI / 2); const p = g.attributes.position
  const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v) }
  const H = (x, z) => { let h = 0, a = 1, f = 0.028; for (let k = 0; k < 5; k++) { const r = 1 - Math.abs(n2(x * f + 31 + k * 7, z * f + 17) * 2 - 1); h += a * r * r; a *= 0.48; f *= 2.05 } const d = Math.hypot(x * 0.55, z) ; const back = clamp((14 - z) / 40); return h * (3 + 20 * back * clamp((d - 8) / 45)) - 2 }
  for (let i = 0; i < p.count; i++) p.setY(i, H(p.getX(i), p.getZ(i)))
  g.computeVertexNormals()
  const m = new THREE.Mesh(g, std({ color: '#2b4a63', roughness: 1 }, { key: 'floor', pre: PING('1.0') })); m.receiveShadow = true; m.userData.H = H; return m
}
// what a sonar wave leaves on a surface: a bright front, then height lines that fade
export const PING = (k, warm) => `{ vec3 nc = cross(dFdx(vW), dFdy(vW)); vec3 wn2 = nc / max(length(nc), 1e-9); float y = vW.y * 1.15, gx = vW.x * 0.42, gz = vW.z * 0.42; vec3 fw = max(fwidth(vec3(y, gx, gz)), vec3(1e-4)), fq = abs(fract(vec3(y, gx, gz)) - 0.5) / fw;
   vec3 ln = 1.0 - smoothstep(vec3(0.3), vec3(1.5), fq); ln *= smoothstep(0.9, 0.35, fw); float rim = pow(clamp(1.0 - abs(dot(wn2, normalize(cameraPosition - vW))), 0.0, 1.0), 2.0), lines = 0.0, dr = distance(vW, uPing.xyz);
   for (int i = 0; i < 2; i++) { float tr = (i == 0 ? uPing.w : uPing2) - dr, on = step(0.0, tr) * step(0.0, i == 0 ? uPing.w : uPing2); tr = max(tr, 0.0); lines += on * ((max(ln.x, max(ln.y, ln.z) * 0.35) * 0.95 + rim * 0.55 + 0.05) * exp(-tr * 0.02) + exp(-tr * 1.1) * 2.6); }
   vec3 pc = ${warm ? 'vec3(1.9, 0.42, 0.1)' : 'mix(vec3(0.03, 1.0, 0.62), vec3(0.16, 0.5, 1.5), smoothstep(-4.0, 11.0, vW.y - uPing.y))'}; C += pc * lines * uDark * ${k}; }`
