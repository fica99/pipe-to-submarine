"""Makes the narration with Kokoro (Apache 2.0), one file per line, then finds when each word is said.
Usage: python audio/voice.py <out folder> [voice] [speed]"""
import sys, json, pathlib, warnings; warnings.filterwarnings('ignore')
import numpy as np, soundfile as sf
from kokoro import KPipeline
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
voice = sys.argv[2] if len(sys.argv) > 2 else 'af_heart'; speed = float(sys.argv[3]) if len(sys.argv) > 3 else 1.08
LINES = [
 ('pipe1', "Weld both ends of a steel pipe. Drop it in the ocean. Congratulations, it's a submarine."),
 ('pipe2', "Until about fifty meters."),
 ('crush', "Down there, water pushes with fifty tons on every square meter. Your pipe folds like a soda can."),
 ('titan1', "So build it again, in thick titanium, with a rib every half meter. Now it holds at four hundred."),
 ('titan2', "It still shrinks, though. Pull a string tight across the room, and it goes slack."),
 ('ballast1', "Now wrap it in a second hull. Let water fill the gap, and you sink."),
 ('ballast2', "Blow the water out with compressed air, and you fly."),
 ('reactor1', "Next, power. A diesel needs air, and there's none down here."),
 ('reactor2', "So drop in a nuclear reactor. It boils water, the steam spins a turbine, and you won't refuel for twenty years."),
 ('silence1', "But down here, noise travels for hundreds of kilometers."),
 ('silence2', "So cover the hull in rubber tiles, and swap the propeller for seven curved blades. No bubbles. No sound."),
 ('sonar', "It's pitch black, so you see with sound. One ping, and the sea floor draws itself."),
 ('air', "Boil the sea for fresh water. Split that water for oxygen. Now you only run out of food."),
 ('home', "So add bunks, a sauna, and a cook making tomato soup, four hundred meters down."),
 ('end1', "Congratulations. Now it's a submarine."),
 ('end2', "Go on. Take it apart."),
]
p = KPipeline(lang_code=voice[0], repo_id='hexgrad/Kokoro-82M', device='cpu')
res = []
for k, text in LINES:
    a, words, off = [], [], 0.0
    for r in p(text, voice=voice, speed=speed):
        y = r.audio.numpy()
        for t in r.tokens or []:
            if t.start_ts is not None and t.end_ts is not None and any(c.isalnum() for c in t.text): words.append([t.text, round(off + t.start_ts, 3), round(off + t.end_ts, 3)])
        a.append(y); off += len(y) / 24000
    y = np.concatenate(a); sf.write(out / f'{k}.wav', y, 24000)
    res.append(dict(id=k, text=text, dur=round(len(y) / 24000, 3), words=words)); print(k, res[-1]['dur'], len(words))
(out / 'lines.json').write_text(json.dumps(res, indent=1)); print('total', round(sum(r['dur'] for r in res), 2))
