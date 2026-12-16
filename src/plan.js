// The clock of the film. The voice, the sound script and the picture all read these numbers. 120 beats a minute: a bar is 2 s.
import LINES from './lines.json'
import { smooth } from './lib.js'
export const DUR = 96, FPS = 60, W = 1080, H = 1920
// when each spoken line starts
export const VOICE = { pipe1: 0, pipe2: 7, crush: 9.51, titan1: 16.6, titan2: 23, ballast1: 28, ballast2: 33.5, reactor1: 39, reactor2: 43, silence1: 50.8, silence2: 54.6, sonar: 62, air: 70, home: 76, end1: 82.1, end2: 87 }
// when the real interface of the model is on the screen
export const UI = [87.5, 93.2]
// the boat taken apart by the slider of the interactive model
export const explodeAt = t => smooth((t - 88.05) / 0.85) * (1 - smooth((t - 92.15) / 0.75))
// captions: short groups of words, each shown from its first word to the next group
export const CAPS = []
for (const l of LINES) {
  const t0 = VOICE[l.id], tokens = l.text.split(' '); let g = [], k = 0
  const flush = () => { if (g.length) CAPS.push({ a: t0 + g[0][1] - 0.04, b: t0 + g.at(-1)[2] + 0.25, w: g.map(x => [x[0], t0 + x[1]]) }); g = [] }
  for (const w of tokens) { const m = l.words[k++]; g.push([w, m[1], m[2]]); const n = g.reduce((s, x) => s + x[0].length + 1, 0); if (/[.!?,]$/.test(w) && n > 9 || n > 17) flush() } flush()
}
CAPS.forEach((c, i) => { const n = CAPS[i + 1]; if (n) c.b = n.a - c.b < 0.5 ? n.a : c.b })
// the number on the depth gauge, in meters
export const DEPTH = [[0, 0], [3.1, 0], [4.6, 12], [7, 14], [13.4, 50], [16.6, 58], [20.6, 60], [22.4, 400], [27.99, 400], [28, 35], [31, 38], [33.4, 92], [34.4, 96], [36.0, 0], [38.2, 0], [38.99, 4], [39, 190], [44, 220], [50.7, 260], [61, 400], [96, 400]]
export const CUTS = [16.8, 23, 28, 35.75, 39, 62, 70]
