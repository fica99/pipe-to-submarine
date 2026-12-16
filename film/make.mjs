// Draws the film.  node film/make.mjs still <dir> <samples> <t,t,...> [scale] [nohud]    node film/make.mjs render <out.mp4> <samples> <from> <to> [scale]
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), [mode, ...a] = process.argv.slice(2), FPS = 60, K = +((mode === 'still' ? a[3] : mode === 'render' ? a[4] : 1) || 1)
const face = (n, f, w) => `@font-face{font-family:${n};font-weight:${w};src:url(data:font/woff2;base64,${readFileSync(join(root, 'node_modules', f)).toString('base64')}) format("woff2")}`
const css = face('Dela', '@fontsource/dela-gothic-one/files/dela-gothic-one-latin-400-normal.woff2', 400) + face('Sofia', '@fontsource-variable/sofia-sans-semi-condensed/files/sofia-sans-semi-condensed-latin-wght-normal.woff2', '1 1000')
const js = (await build({ entryPoints: [join(root, 'film/page.js')], bundle: true, write: false, format: 'esm', target: 'es2022', loader: { '.json': 'json' } })).outputFiles[0].text
let sink = null, next = 0, busy = false; const late = new Map()
async function pump() { if (busy) return; busy = true; while (late.has(next)) { const [b, r] = late.get(next); late.delete(next++); if (!sink(b)) await new Promise(sink.drain); r.end('ok') } busy = false }
const server = createServer((q, r) => {
  if (q.method === 'POST') { const b = []; q.on('data', d => b.push(d)); q.on('end', () => { late.set(+q.url.slice(1), [Buffer.concat(b), r]); pump() }); return }
  if (q.url === '/film.js') { r.setHeader('content-type', 'text/javascript'); return r.end(js) }
  if (q.url.startsWith('/ui/')) { const f = join(root, 'film/out', q.url); r.statusCode = existsSync(f) ? 200 : 404; return r.end(existsSync(f) ? readFileSync(f) : '') }
  r.setHeader('content-type', 'text/html'); r.end(`<!doctype html><meta charset="utf-8"><style>${css}body{margin:0;background:#000}</style><canvas id="gl"></canvas><script type="module" src="/film.js"></script>`)
}).listen(0, '127.0.0.1'); await new Promise(r => server.on('listening', r))
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--force-color-profile=srgb'] }), page = await browser.newPage({ viewport: { width: 600, height: 600 } })
page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|favicon|X4008|Program Info Log/.test(m.text())) console.log(`[${m.type()}]`, m.text().slice(0, 1800)) }); page.on('pageerror', e => console.log('[pageerror]', e.stack.slice(0, 1500)))
await page.goto(`http://127.0.0.1:${server.address().port}/?k=${K}`); await page.waitForFunction(() => window.film?.ready, null, { timeout: 120000 }); const [W, H] = await page.evaluate(() => [film.w, film.h])
const ff = args => { const p = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', ...args], { stdio: ['pipe', 'inherit', 'inherit'] }); sink = b => p.stdin.write(b); sink.drain = f => p.stdin.once('drain', f); return () => new Promise(r => { p.on('close', r); p.stdin.end() }) }
let sent = 0; const draw = async (f0, f1, n, step = 1, hud = true) => { await page.evaluate(async ([a, b, n, i, s, hud]) => { for (let f = a; f < b; f += s) { if (hud) await film.load(f); film.frame(f, n, hud); await film.send(i++) } await film.flush() }, [f0, f1, n, sent, step, hud]); sent += Math.ceil((f1 - f0) / step) }
if (mode === 'where') { // node film/make.mjs where <out.json> <part> <from> <to>: where a part is on the screen, frame by frame
  const [out, part, from, to] = a; writeFileSync(out, JSON.stringify(await page.evaluate(([p, a, b]) => { const o = {}; for (let f = a; f <= b; f++) o[f] = film.where(f / 60, p); return o }, [part, from * FPS, to * FPS])))
} else if (mode === 'still') {
  const [dir, n, list, , nohud] = a; mkdirSync(dir, { recursive: true })
  for (const t of list.split(',')) { const s = Date.now(), end = ff(['-vf', 'vflip', '-frames:v', '1', '-q:v', '2', join(dir, `t${(+t).toFixed(2).padStart(5, '0')}.jpg`)]), f = Math.round(t * FPS); await draw(f, f + 1, +n, 1, !nohud); await end(); if (process.env.TIME) console.log(t, Date.now() - s + ' ms') }
} else {
  const [out, n, from, to] = a, F0 = Math.round(from * FPS), F1 = Math.round(to * FPS), s = Date.now(), end = ff(['-vf', 'vflip,scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', out])
  for (let f = F0; f < F1; f += 30) { await draw(f, Math.min(F1, f + 30), +n); if ((f - F0) % 120 === 0) console.log(`${(f / FPS).toFixed(1)} s of film, ${Math.round((Date.now() - s) / 1000)} s spent`) } await end(); console.log('done', Math.round((Date.now() - s) / 1000) + ' s')
}
await browser.close(); server.close()
