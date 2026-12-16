// Sounds of the model. They are decoded after the first touch and never play by themselves.
import grab from './sfx/grab.mp3'
import snap from './sfx/snap.mp3'
import splash from './sfx/splash.mp3'
import crush from './sfx/crush.mp3'
import ping from './sfx/ping.mp3'
import blow from './sfx/blow.mp3'
import tiles from './sfx/tiles.mp3'
import hull from './sfx/hull.mp3'
import build from './sfx/build.mp3'
import pop from './sfx/pop.mp3'
import tick from './sfx/tick.mp3'
import clang from './sfx/clang.mp3'

const files = { grab, snap, splash, crush, ping, blow, tiles, hull, build, pop, tick, clang }, buf = {}
let ctx
export function sfx(name, gain = 1, wait = 0) {
  if (sfx.off || !ctx || !buf[name]) return
  const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = buf[name]; g.gain.value = gain * 0.6; s.connect(g).connect(ctx.destination); s.start(ctx.currentTime + wait)
}
sfx.off = false
sfx.wake = () => {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return }
  try {
    ctx = new AudioContext()
    for (const [k, url] of Object.entries(files)) ctx.decodeAudioData(Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0)).buffer).then(b => { buf[k] = b }, () => {})
  } catch { sfx.off = true }
}
