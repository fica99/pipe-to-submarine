// node tools/sheet.mjs <dir> <columns> <width>: puts the stills of a folder on one sheet
import { readdirSync } from 'node:fs'; import { execFileSync } from 'node:child_process'
const [d, c = 5, w = 380] = process.argv.slice(2), f = readdirSync(d).filter(x => /^t.*jpg$/.test(x)).sort((a, b) => parseFloat(a.slice(1)) - parseFloat(b.slice(1)))
const a = f.flatMap(x => ['-i', `${d}/${x}`]), n = f.length, r = Math.ceil(n / c), h = Math.round(w * 16 / 9 / 2) * 2
execFileSync('ffmpeg', ['-v', 'error', '-y', ...a, '-filter_complex', f.map((_, i) => `[${i}]scale=${w}:${h}[s${i}]`).join(';') + ';' + f.map((_, i) => `[s${i}]`).join('') + `xstack=inputs=${n}:fill=black:layout=${f.map((_, i) => `${i % c * w}_${(i / c | 0) * h}`).join('|')}`, '-frames:v', '1', '-q:v', '3', `${d}/sheet.jpg`], { stdio: 'inherit' })
