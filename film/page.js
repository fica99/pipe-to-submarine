// The page that draws film frames: window.film.frame(f, samples) draws, window.film.send posts the pixels
import { makeFilm } from '../src/film.js'
import { drawUI } from '../src/hud.js'
import { W, H, FPS, UI, CUTS } from '../src/plan.js'
import * as THREE from 'three'
const q = new URLSearchParams(location.search), k = +(q.get('k') || 1), w = Math.round(W * k / 2) * 2, h = Math.round(H * k / 2) * 2, canvas = document.getElementById('gl')
await Promise.all([document.fonts.load('80px Dela'), document.fonts.load('700 60px Sofia'), document.fonts.load('900 60px Sofia')])
const F = makeFilm(canvas), gl = F.stage.r.getContext(); F.stage.size(w, h)
const ui = document.createElement('canvas'); ui.width = W; ui.height = H; const cx = ui.getContext('2d'), tex = new THREE.CanvasTexture(ui); tex.premultiplyAlpha = true; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter
const shots = new Map(); let track = null
const buf = new Uint8Array(w * h * 4), jobs = []
window.film = {
  w, h, F,
  frame(f, n, hud = true) { const t = f / FPS; if (hud) { drawUI(cx, t, F.depthAt(t), shots.get(f)); tex.needsUpdate = true } F.stage.shoot(F.world, t, FPS, n, hud ? tex : null, CUTS); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf) },
  async load(f) { if (f < UI[0] * FPS || f >= UI[1] * FPS) return; track ||= await (await fetch('/ui/track.json')).json().catch(() => ({})); const r = await fetch(`/ui/${f}.png`); if (!r.ok) return; for (const [k, v] of shots) if (k < f - 2) { v.img.close(); shots.delete(k) } shots.set(f, { img: await createImageBitmap(await r.blob()), finger: track[f] }) },
  where(t, k) { F.world(t); F.stage.cam.updateMatrixWorld(); F.stage.cam.updateProjectionMatrix(); F.sub.root.updateMatrixWorld(true); const g = F.sub.parts[k], p = g.localToWorld(g.userData.mid.clone()).project(F.stage.cam); return [(p.x + 1) / 2 * W, (1 - p.y) / 2 * H] },
  async send(i) { if (jobs.length > 2) await jobs.shift(); jobs.push(fetch('/' + i, { method: 'POST', body: buf.slice() })) },
  async flush() { await Promise.all(jobs.splice(0)) }, ready: true,
}
