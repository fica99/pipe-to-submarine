"""Compares music candidates: how well they match words (CLAP), tempo stability, loudness per bar."""
import sys, glob, numpy as np, librosa, torch, warnings; warnings.filterwarnings('ignore')
from transformers import ClapModel, ClapProcessor
n = 'laion/larger_clap_music_and_speech'; m = ClapModel.from_pretrained(n); p = ClapProcessor.from_pretrained(n)
T = ['professional high quality studio music production', 'low quality noisy distorted amateur recording', 'energetic electronic music with punchy drums', 'deep underwater atmosphere', 'playful confident product commercial music', 'boring repetitive background music', 'exciting cinematic drop', 'singing vocals', 'cheesy midi music']
emb = lambda x: x if torch.is_tensor(x) else x.pooler_output
with torch.no_grad(): te = emb(m.get_text_features(**p(text=T, return_tensors='pt', padding=True))); te = te / te.norm(dim=-1, keepdim=True)
print(' ' * 12, ' '.join(t[:9].ljust(9) for t in T))
for f in sorted(glob.glob(sys.argv[1] + '/*.flac')):
    y, sr = librosa.load(f, sr=48000); seg = [y[i * sr:(i + 10) * sr] for i in range(0, 90, 10)]
    with torch.no_grad():
        try: i = p(audio=seg, sampling_rate=sr, return_tensors='pt')
        except Exception: i = p(audios=seg, sampling_rate=sr, return_tensors='pt')
        a = emb(m.get_audio_features(**i)); a = a / a.norm(dim=-1, keepdim=True); s = (a @ te.T).mean(0).numpy()
    y2 = librosa.resample(y, orig_sr=48000, target_sr=22050); o = librosa.onset.onset_strength(y=y2, sr=22050, hop_length=256)
    t, b = librosa.beat.beat_track(onset_envelope=o, sr=22050, hop_length=256, start_bpm=120, units='time'); dd = np.diff(b)
    bars = [20 * np.log10(np.sqrt((y[k * 2 * sr:(k + 1) * 2 * sr] ** 2).mean()) + 1e-6) for k in range(48)]
    print(f.replace('\\', '/').split('/')[-1][:12].ljust(12), ' '.join(f'{v:+.2f}    ' for v in s), '| bpm', round(60 / np.median(dd), 2), 'jit', round(float(np.std(dd) * 1000), 1), 'first', round(float(b[0]), 3)); print('   bars', ' '.join(str(int(v)) for v in bars))
