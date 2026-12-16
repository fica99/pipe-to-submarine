// The picture: light, shadows, light shafts, bloom and tone. The film adds up many slightly different pictures per frame,
// which gives true motion blur, depth of field and soft shadows. The interactive model draws one picture and adds contact shade.
import * as THREE from 'three'
import { U, SEA_GLSL, makeEnvs } from './sea.js'
import { clamp, lerp, hash } from './lib.js'

const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b) } return r }

export class Stage {
  constructor(canvas, { film = false, msaa = 4, shadow = 2048 } = {}) {
    this.film = film
    const R = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: film })
    R.autoClear = false; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.NoToneMapping; R.info.autoReset = false
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 9 / 16, 0.3, 1200); this.env = makeEnvs(R); this.scene.environment = this.env.deep
    const light = (i, s, far) => { const l = new THREE.DirectionalLight('#fff', i); l.castShadow = true; l.shadow.mapSize.set(shadow, shadow); Object.assign(l.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 1, far }); l.shadow.bias = -0.0006; l.shadow.normalBias = 0.035; this.scene.add(l, l.target); return l }
    this.sun = light(3, 15, 80); this.dome = light(film ? 1.4 : 0.9, 15, 80); this.rim = new THREE.DirectionalLight('#8fdcff', 1.2); this.hemi = new THREE.HemisphereLight('#9fe8ff', '#0a2a50', 0.6); this.scene.add(this.rim, this.rim.target, this.hemi)
    this.o = new THREE.Vector3(); this.look = { exposure: 1, bloom: 0.09, shafts: 1, vig: 0.28, sat: 1.06, flash: 0, grain: 0.02 }; this.lights = { sun: 3, dome: 1.4, rim: 1.2, hemi: 0.6, env: 1, sunCol: new THREE.Color('#fff4e0') }
    const q = this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); q.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(q); this.qc = new THREE.Camera(); this.msaa = film ? 0 : msaa
    const mat = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, ...o }), t = () => ({ value: null })
    this.mAtm = mat(`${SEA_GLSL} varying vec2 v; uniform sampler2D tC, tD, tA; uniform mat4 uPI, uCW; uniform vec3 uCam; uniform float uShaft, uJit, uAO;
      void main(){ vec4 c = texture2D(tC, v); float d = texture2D(tD, v).r; vec4 p = uPI * vec4(v * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); p /= p.w; vec3 w = (uCW * p).xyz, rd = w - uCam; float L = length(rd); rd /= L; L = min(L, 70.0);
        if (uAO > 0.5) c.rgb *= mix(1.0, texture2D(tA, v).r, exp(-L * uDen * 1.5));
        if (uShaft > 0.001) { float s = 0.0; const int N = ${film ? 10 : 22}; float j = fract(uJit + fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))); for (int i = 0; i < N; i++) { float tt = (float(i) + j) / float(N); tt *= tt; vec3 q = uCam + rd * tt * L; if (q.y > 0.0) continue; vec2 h = q.xz - uSunD.xz / uSunD.y * q.y; float n = sin(h.x * 0.31 + uT * 0.21) * sin(h.y * 0.27 - uT * 0.16) + sin(h.x * 0.83 - uT * 0.33 + h.y * 0.5) * 0.55 + sin(h.y * 1.13 + uT * 0.27 - h.x * 0.6) * 0.4; s += smoothstep(0.25, 1.6, n) * exp(q.y * 0.018) * exp(-tt * L * uDen * 0.8) * (2.0 * sqrt(tt)) ; } s *= L / float(N) * 0.03 * uShaft; float ph = 0.35 + 0.9 * pow(max(dot(rd, uSunD), 0.0), 3.0); c.rgb += uUp * s * ph * (1.0 - uDark); }
        c.rgb = min(max(c.rgb, 0.0), vec3(60.0)); if (!(c.r + c.g + c.b < 1e4)) c.rgb = vec3(0.0); gl_FragColor = vec4(c.rgb, 1.0); }`, { ...U, tC: t(), tD: t(), tA: t(), uPI: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uShaft: { value: 1 }, uJit: { value: 0 }, uAO: { value: 0 } })
    this.mAdd = mat('varying vec2 v; uniform sampler2D t; uniform float k; void main(){ gl_FragColor = texture2D(t, v) * k; }', { t: t(), k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true })
    this.mDown = mat('varying vec2 v; uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(float x, float y){ vec3 c = texture2D(t, v + vec2(x, y) * px).rgb; return first > 0.5 ? c / (1.0 + max(c.r, max(c.g, c.b)) * 0.12) : c; } void main(){ vec3 c = s(0., 0.) * 0.125 + (s(-2., 2.) + s(2., 2.) + s(-2., -2.) + s(2., -2.)) * 0.03125 + (s(0., 2.) + s(-2., 0.) + s(2., 0.) + s(0., -2.)) * 0.0625 + (s(-1., 1.) + s(1., 1.) + s(-1., -1.) + s(1., -1.)) * 0.125; if (first > 0.5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(0.7, 2.6, l); } gl_FragColor = vec4(c, 1.0); }', { t: t(), px: { value: new THREE.Vector2() }, first: { value: 0 } })
    this.mUp = mat('varying vec2 v; uniform sampler2D t, b; uniform vec2 px; uniform float k; vec3 s(float x, float y){ return texture2D(t, v + vec2(x, y) * px).rgb; } void main(){ vec3 c = s(0., 0.) * 4. + (s(-1., 0.) + s(1., 0.) + s(0., -1.) + s(0., 1.)) * 2. + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.); gl_FragColor = vec4(texture2D(b, v).rgb + c / 16. * k, 1.0); }', { t: t(), b: t(), px: { value: new THREE.Vector2() }, k: { value: 0.9 } })
    this.mOut = mat(`varying vec2 v; uniform sampler2D t, b, ui; uniform float uEx, uBl, uVig, uSat, uFl, uGr, uUi, uS, uAsp; uniform vec3 uFc;
      vec3 neutral(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= o; float p = max(c.r, max(c.g, c.b)); const float s = 0.72; if (p < s) return c; float d = 1.0 - s, np = 1.0 - d * d / (p + d - s); c *= np / p; float g = 1.0 - 1.0 / (0.13 * (p - np) + 1.0); return mix(c, vec3(np), g); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uS) * 43758.5453); }
      void main(){ vec2 q = v - 0.5; vec3 c = texture2D(t, v).rgb; float ca = dot(q, q) * 0.0022; c.r = mix(c.r, texture2D(t, v + q * ca).r, 1.0); c.b = texture2D(t, v - q * ca).b; c += texture2D(b, v).rgb * uBl; c = mix(c, uFc, uFl); c *= uEx; float r = length(q * vec2(min(uAsp, 1.0), min(1.0 / uAsp, 1.0)) * 1.15); c *= 1.0 - uVig * smoothstep(0.25, 0.85, r * 1.2);
        c = pow(c * 1.02, vec3(1.06)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(mix(vec3(l), c, uSat), 0.0); c = neutral(c); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c += (h(gl_FragCoord.xy) - 0.5) * uGr * (1.0 - 0.6 * l);
        if (uUi > 0.0) { vec4 u = texture2D(ui, v); c = c * (1.0 - u.a * uUi) + u.rgb * uUi; } gl_FragColor = vec4(c, 1.0); }`, { t: t(), b: t(), ui: t(), uEx: { value: 1 }, uBl: { value: 0.1 }, uVig: { value: 0.3 }, uSat: { value: 1 }, uFl: { value: 0 }, uFc: { value: new THREE.Color(2.6, 2.75, 2.9) }, uGr: { value: 0.02 }, uUi: { value: 0 }, uS: { value: 0 }, uAsp: { value: 1 } })
    if (!film) this.mAO = mat(`varying vec2 v; uniform sampler2D tD; uniform mat4 uPI, uP; uniform vec2 px;
      vec3 pos(vec2 u){ vec4 p = uPI * vec4(u * 2.0 - 1.0, texture2D(tD, u).r * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main(){ vec3 p = pos(v); if (p.z < -90.0) { gl_FragColor = vec4(1.0); return; } vec3 a = pos(v + vec2(px.x, 0.)) - p, a2 = p - pos(v - vec2(px.x, 0.)), b = pos(v + vec2(0., px.y)) - p, b2 = p - pos(v - vec2(0., px.y)); if (abs(a2.z) < abs(a.z)) a = a2; if (abs(b2.z) < abs(b.z)) b = b2; vec3 n = normalize(cross(a, b));
        float o = 0.0, an = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); const int N = 14; for (int i = 0; i < N; i++) { float r = (float(i) + 0.5) / float(N), t = an + float(i) * 2.39996; float R = mix(0.06, 0.95, r * r) ; vec2 u = v + vec2(cos(t), sin(t)) * R * vec2(uP[0][0], uP[1][1]) * 0.5 / -p.z; vec3 s = pos(u) - p; float l = length(s) + 1e-4; o += max(0.0, dot(n, s / l) - 0.12) * smoothstep(1.5, 0.2, l); } gl_FragColor = vec4(vec3(pow(clamp(1.0 - o / float(N) * 2.1, 0.0, 1.0), 1.3)), 1.0); }`, { tD: t(), uPI: { value: new THREE.Matrix4() }, uP: { value: new THREE.Matrix4() }, px: { value: new THREE.Vector2() } })
    if (!film) this.mBlur = mat('varying vec2 v; uniform sampler2D t, tD; uniform vec2 px; void main(){ float d0 = texture2D(tD, v).r, s = 0.0, w = 0.0; float z0 = 1.0 / (1.0005 - d0); for (int i = -2; i < 2; i++) for (int j = -2; j < 2; j++) { vec2 u = v + (vec2(i, j) + 0.5) * px; float z = 1.0 / (1.0005 - texture2D(tD, u).r), k = exp(-abs(z - z0) / z0 * 60.0) + 1e-3; s += texture2D(t, u).r * k; w += k; } gl_FragColor = vec4(vec3(s / w), 1.0); }', { t: t(), tD: t(), px: { value: new THREE.Vector2() } })
  }
  size(w, h) {
    if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.r.setPixelRatio(1); this.r.setSize(w, h, false); for (const k of ['rt', 'acc', 'sum', 'ao', 'ao2']) this[k]?.dispose(); this.bl?.forEach(b => b.dispose())
    const H = THREE.HalfFloatType, rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: H, depthBuffer: false, ...o })
    this.rt = rt(w, h, { depthBuffer: true, samples: this.msaa }); this.rt.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); this.acc = rt(w, h); if (this.film) this.sum = rt(w, h, { type: THREE.FloatType }); else { this.ao = rt(w / 2, h / 2, { type: THREE.UnsignedByteType }); this.ao2 = rt(w / 2, h / 2, { type: THREE.UnsignedByteType }) }
    this.bl = []; for (let i = 1; i <= 7; i++) this.bl.push(rt(w >> i, h >> i)); this.blu = this.bl.map(b => rt(b.width, b.height)); this.cam.aspect = w / h
  }
  pass(m, to, clear) { this.q.material = m; this.r.setRenderTarget(to); if (clear) { this.r.setClearColor(0, 0); this.r.clear() } this.r.render(this.qs, this.qc) }
  // focus: what the lights and shadows follow
  aim(o, size = 15) {
    this.o.copy(o); const L = this.lights, set = (l, d) => { l.target.position.copy(o); l.position.copy(o).addScaledVector(d, 40); l.target.updateMatrixWorld(); const c = l.shadow.camera; if (c.right !== size) { c.left = c.bottom = -size; c.right = c.top = size; c.updateProjectionMatrix() } }
    this.sun.intensity = L.sun; this.sun.color.copy(L.sunCol); this.dome.intensity = L.dome; this.rim.intensity = L.rim; this.hemi.intensity = L.hemi; this.scene.environmentIntensity = L.env
    const d = this._d ||= new THREE.Vector3(), j = this.j || [0.5, 0.5, 0.5, 0.5]; set(this.sun, d.copy(U.uSunD.value).add(new THREE.Vector3((j[0] - 0.5) * 0.12, 0, (j[1] - 0.5) * 0.12)).normalize())
    if (this.film) { const a = j[2] * Math.PI * 2, r = Math.sqrt(j[3]) * 0.97; d.set(Math.cos(a) * r, Math.sqrt(1 - r * r) + 0.12, Math.sin(a) * r * 0.85 + 0.42).normalize() } else d.set(-0.35, 0.62, 0.75).normalize(); set(this.dome, d)
    this.rim.target.position.copy(o); this.rim.target.updateMatrixWorld(); this.rim.position.copy(o).add(d.set(-18, 6, -22))
  }
  lens(jx, jy, dx, dy, focus) { // sub-pixel shift and lens shift, the plane in focus stays still
    const c = this.cam; c.updateProjectionMatrix(); c.updateMatrixWorld(); const e = c.projectionMatrix.elements; if (dx || dy) { c.position.addScaledVector(this._x ||= new THREE.Vector3(), 0); const m = c.matrixWorld.elements; c.position.x += m[0] * dx + m[4] * dy; c.position.y += m[1] * dx + m[5] * dy; c.position.z += m[2] * dx + m[6] * dy; c.updateMatrixWorld(); e[8] -= dx / focus * e[0]; e[9] -= dy / focus * e[5] } e[8] += jx * 2 / this.w; e[9] += jy * 2 / this.h; c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
  }
  draw(jit) { // one picture into acc
    const r = this.r, c = this.cam; r.setRenderTarget(this.rt); r.setClearColor(0, 1); r.clear(); r.render(this.scene, c)
    const a = this.mAtm.uniforms; a.tC.value = this.rt.texture; a.tD.value = this.rt.depthTexture; a.uPI.value.copy(c.projectionMatrixInverse); a.uCW.value.copy(c.matrixWorld); a.uCam.value.copy(c.position); a.uShaft.value = this.look.shafts; a.uJit.value = jit
    if (this.mAO) { const o = this.mAO.uniforms; o.tD.value = this.rt.depthTexture; o.uPI.value.copy(c.projectionMatrixInverse); o.uP.value.copy(c.projectionMatrix); o.px.value.set(1 / this.w, 1 / this.h); this.pass(this.mAO, this.ao); const b = this.mBlur.uniforms; b.t.value = this.ao.texture; b.tD.value = this.rt.depthTexture; b.px.value.set(2 / this.w, 2 / this.h); this.pass(this.mBlur, this.ao2); a.tA.value = this.ao2.texture; a.uAO.value = 1 }
    this.pass(this.mAtm, this.acc)
  }
  finish(src, ui, frame = 0, to = null) {
    const D = this.mDown.uniforms, P = this.mUp.uniforms, b = this.bl, u = this.blu; let s = src.texture, w = this.w, h = this.h
    b.forEach((x, i) => { D.t.value = s; D.px.value.set(1 / w, 1 / h); D.first.value = i ? 0 : 1; this.pass(this.mDown, x); s = x.texture; w = x.width; h = x.height })
    for (let i = b.length - 2; i >= 0; i--) { const from = i === b.length - 2 ? b[i + 1] : u[i + 1]; P.t.value = from.texture; P.b.value = b[i].texture; P.px.value.set(1 / from.width, 1 / from.height); P.k.value = 0.92; this.pass(this.mUp, u[i]) }
    const o = this.mOut.uniforms, L = this.look; o.t.value = src.texture; o.b.value = u[0].texture; o.uEx.value = L.exposure; o.uBl.value = L.bloom; o.uVig.value = L.vig; o.uSat.value = L.sat; o.uFl.value = L.flash; o.uGr.value = L.grain; o.uS.value = frame % 97; o.uAsp.value = this.w / this.h; o.ui.value = ui || null; o.uUi.value = ui ? 1 : 0; this.pass(this.mOut, to)
  }
  // film frame: pose(t) puts the world in place, n pictures are added up
  shoot(pose, t, fps, n, ui, cuts = [], shutter = 0.55) { // the open shutter never reaches over a cut
    this.r.info.reset(); this.r.setRenderTarget(this.sum); this.r.setClearColor(0, 0); this.r.clear(); this.r.setClearColor(0, 1); const f = Math.round(t * fps)
    for (let i = 0; i < n; i++) {
      const k = i + 1, q = hash(f, 5); this.j = [halton(k, 2), halton(k, 3), (halton(k, 5) + q) % 1, (halton(k, 7) + q) % 1]
      let at = t + (n > 1 ? (halton(k, 2) - 0.5) * shutter / fps : 0); for (const x of cuts) at = t >= x - 1e-6 ? Math.max(at, x) : Math.min(at, x - 1e-5); const c = pose(at); this.aim(c.center, c.shadow)
      const a = halton(k, 5) * Math.PI * 2, r = Math.sqrt(halton(k, 7)) * (n > 1 ? c.aperture || 0 : 0); this.lens(n > 1 ? halton(k, 3) - 0.5 : 0, n > 1 ? halton(k, 11) - 0.5 : 0, Math.cos(a) * r, Math.sin(a) * r, c.focus || 30)
      this.draw(i * 0.618034 % 1); this.mAdd.uniforms.t.value = this.acc.texture; this.mAdd.uniforms.k.value = 1 / n; this.pass(this.mAdd, this.sum)
    }
    this.finish(this.sum, ui, f)
  }
}

// the colour of the sea by depth in meters
const SEA = [
  [0, [0.03, 0.50, 0.52], [0.55, 1.35, 1.2], [0.0, 0.14, 0.22], 0.012],
  [50, [0.012, 0.33, 0.5], [0.26, 1.02, 1.12], [0.0, 0.06, 0.17], 0.014],
  [120, [0.008, 0.18, 0.48], [0.09, 0.62, 1.1], [0.002, 0.03, 0.15], 0.014],
  [220, [0.01, 0.10, 0.42], [0.05, 0.50, 1.10], [0.012, 0.010, 0.13], 0.012],
  [400, [0.018, 0.045, 0.28], [0.06, 0.30, 0.98], [0.030, 0.006, 0.085], 0.011],
]
export function setSea(stage, depth, under, t) {
  let i = 1; while (i < SEA.length - 1 && depth > SEA[i][0]) i++; const a = SEA[i - 1], b = SEA[i], u = clamp((depth - a[0]) / (b[0] - a[0])), mix = k => a[k].map((v, j) => lerp(v, b[k][j], u))
  U.uFog.value.setRGB(...mix(1)); U.uUp.value.setRGB(...mix(2)); U.uDown.value.setRGB(...mix(3)); U.uDen.value = under ? lerp(a[4], b[4], u) : 0.0012; U.uT.value = t; U.uCau.value = Math.exp(-depth / 75) * 1.15
  if (!under) { U.uFog.value.setRGB(1.5, 0.82, 0.55); U.uUp.value.setRGB(0.5, 0.6, 0.95); U.uDown.value.setRGB(0.5, 0.5, 0.45) }
  const k = Math.exp(-depth / 110), L = stage.lights; L.sun = under ? 2.4 + 2.4 * k : 4.2; L.dome = under ? 2.0 : 1.3; L.hemi = under ? 0.35 + 0.35 * k : 0.7; L.env = under ? 1.1 - 0.15 * k : 0.85; L.rim = under ? 4.2 : 1; L.sunCol.set(under ? '#e8fbff' : '#ffd9a8'); stage.look.shafts = under ? Math.exp(-depth / 150) * 1.1 : 0
  stage.hemi.color.setRGB(...(under ? mix(2).map(v => 0.35 + v * 0.6) : [1, 0.85, 0.8])); stage.hemi.groundColor.setRGB(...(under ? mix(3).map(v => v * 2 + 0.03) : [0.05, 0.3, 0.35])); stage.scene.environment = under ? stage.env.deep : stage.env.sky; stage.rim.color.setRGB(...(under ? mix(2).map(v => 0.25 + v) : [1, 0.8, 0.6]))
}
