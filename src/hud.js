// Flat graphics over the picture: what the narrator says, and how deep we are.
import { CAPS, W, H } from './plan.js'
import { clamp, smooth, outCubic, span } from './lib.js'

const cue = t => { let k = 0; for (const c of CAPS) k = Math.max(k, smooth((t - c.a + 0.3) / 0.3) * (1 - smooth((t - c.b) / 0.4))); return Math.max(k, smooth((t - 93) / 0.5)) }
export function drawUI(c, t, depth, ui) {
  c.clearRect(0, 0, W, H); c.textBaseline = 'alphabetic'
  // ---- the depth tape: a ruler that runs past the edge of the frame like the marks on a ship's side
  const inn = smooth((t - 2.7) / 0.5) * (1 - smooth((t - 83.2) / 0.6)), hid = t < 30 ? 1 - smooth((t - 23.2) / 0.4) * (1 - smooth((t - 27.9) / 0.3)) : t < 60 ? (t > 35.9 && t < 38.9 ? 0 : 1) : 1 - smooth((t - 69.8) / 0.4), A = inn * hid
  { const sh = c.createRadialGradient(0, 0, 0, 0, 0, 1), k = cue(t); sh.addColorStop(0, `rgba(2,10,40,${0.5 * k})`); sh.addColorStop(0.55, `rgba(2,10,40,${0.26 * k})`); sh.addColorStop(1, 'rgba(2,10,40,0)'); c.save(); c.translate(W / 2, 1400); c.scale(700, 190); c.fillStyle = sh; c.fillRect(-1, -1, 2, 2); c.restore() }
  if (A > 0) {
    c.save(); c.globalAlpha = A; c.translate(-40 * (1 - inn), 0); const y0 = 1290, px = 11, big = depth > 99 ? 50 : 10, step = big / 5, sc = big === 10 ? px * 4.6 : px * 0.92, d0 = Math.floor((depth - 420 / sc) / step) * step
    c.fillStyle = '#fff'; for (let d = d0; d < depth + 420 / sc; d += step) { if (d < -0.1) continue; const y = y0 + (d - depth) * sc, e = Math.abs(y - y0) / 420; if (e > 1) continue; const b = Math.round(d) % big === 0; c.globalAlpha = A * (1 - e) ** 1.2 * (b ? 0.95 : 0.5); c.fillRect(0, y - 2, b ? 46 : 24, 4); if (b && Math.abs(y - y0) > 74) { c.font = '800 30px Sofia'; c.textAlign = 'left'; c.fillText(Math.round(d), 58, y + 10) } }
    c.globalAlpha = A; c.shadowColor = 'rgba(0,10,40,.45)'; c.shadowBlur = 24; c.fillStyle = '#ff4a1f'; c.beginPath(); c.moveTo(0, y0 - 14); c.lineTo(62, y0 - 14); c.lineTo(82, y0); c.lineTo(62, y0 + 14); c.lineTo(0, y0 + 14); c.fill()
    c.fillStyle = '#fff'; c.textAlign = 'left'; c.font = '64px Dela'; const n = String(Math.round(depth)); c.fillText(n, 98, y0 + 24); const w = c.measureText(n).width; c.font = '800 34px Sofia'; c.fillText('m', 98 + w + 8, y0 + 24); c.font = '700 32px Sofia'; c.globalAlpha = A * 0.9; const atm = Math.round(1 + depth / 10); c.fillText(atm + (atm === 1 ? ' atmosphere' : ' atmospheres'), 100, y0 + 66); c.restore()
  }
  // ---- captions
  const cap = CAPS.find(k => t >= k.a && t < k.b)
  if (cap) {
    c.save(); c.font = '900 68px Sofia'; c.textAlign = 'left'; const sp = 17, ws = cap.w.map(([w]) => c.measureText(w).width); let tot = ws.reduce((a, b) => a + b, 0) + sp * (ws.length - 1); let x = W / 2 - tot / 2; const y = 1430, o = 1 - smooth(span(t, cap.b - 0.08, cap.b))
    c.lineJoin = 'round'; cap.w.forEach(([w, at], i) => { const u = outCubic(span(t, at - 0.05, at + 0.09)); if (u > 0) { c.globalAlpha = u * o; c.shadowColor = 'rgba(0,12,40,.55)'; c.shadowBlur = 30; c.shadowOffsetY = 4; c.fillStyle = '#fff'; c.save(); c.translate(x + ws[i] / 2, y + 14 * (1 - u)); c.scale(0.92 + 0.08 * u, 0.92 + 0.08 * u); c.fillText(w, -ws[i] / 2, 0); c.shadowBlur = 10; c.fillText(w, -ws[i] / 2, 0); c.restore() } x += ws[i] + sp }); c.restore()
  }
  // ---- the last words
  const e = smooth((t - 93.1) / 0.5); if (e > 0) { c.save(); c.globalAlpha = e; c.textAlign = 'center'; c.shadowColor = 'rgba(0,12,40,.5)'; c.shadowBlur = 24; c.fillStyle = '#fff'; c.font = '900 66px Sofia'; c.fillText('Take it apart in your browser', W / 2, 1516 + 16 * (1 - e)); c.font = '700 40px Sofia'; c.fillText('ficarolls.github.io/pipe-to-submarine', W / 2, 1578 + 16 * (1 - e)); c.restore() }
  // ---- the real interface of the interactive model, filmed by film/capture.mjs, and a finger on it
  if (ui) { c.drawImage(ui.img, 0, 0, W, H); const [x, y, a, press] = ui.finger; if (a > 0) { c.save(); c.globalAlpha = a; c.shadowColor = 'rgba(2,14,48,.5)'; c.shadowBlur = 30; c.shadowOffsetY = 10; c.fillStyle = 'rgba(255,255,255,.92)'; c.beginPath(); c.arc(x, y, 50 - 9 * press, 0, 7); c.fill(); c.shadowColor = 'transparent'; c.strokeStyle = '#07204d'; c.lineWidth = 6; c.stroke(); c.restore() } }
}
