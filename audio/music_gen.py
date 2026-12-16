"""Makes candidate music tracks with ACE-Step 1.5 (MIT), local GPU.
Usage: <ace-step venv python> audio/music_gen.py <ace-step folder> <out folder>"""
import os, sys, shutil
root, out = os.path.abspath(sys.argv[1]), os.path.abspath(sys.argv[2])
sys.path.insert(0, root); os.chdir(root); os.makedirs(out, exist_ok=True)
from acestep.handler import AceStepHandler
from acestep.llm_inference import LLMHandler
from acestep.inference import GenerationParams, GenerationConfig, generate_music
ck = os.path.join(root, 'checkpoints')
d = AceStepHandler(); print(d.initialize_service(project_root=root, config_path='acestep-v15-turbo', device='cuda', offload_to_cpu=True))
l = LLMHandler(); print(l.initialize(checkpoint_dir=ck, lm_model_path='acestep-5Hz-lm-0.6B', backend='pt', device='cuda', offload_to_cpu=True))
P = {
 'deep': "Instrumental, no vocals, cinematic deep electronica for a premium product film, plucky analog synth arpeggio hook, metallic clanking percussion, punchy four-on-the-floor kick, warm rolling sub bass, sonar ping accents, short tense intro then a big satisfying drop, confident, playful, clean modern mix",
 'brass': "Instrumental, no vocals, witty cinematic big beat, staccato low brass and pizzicato strings hook, metal hits and anvil percussion, fat drums, growling sub bass, submarine adventure, swagger, suspense intro then explosive drop, crisp modern mix, Apple style commercial",
 'disco': "Instrumental, no vocals, modern nu-disco with underwater synths, bubbly arpeggios, funky slap bass, tight claps, lush filtered chords, playful and bright, huge groove, filtered breakdown in the middle, euphoric final drop, premium commercial, clean mix",
}
for s in (3, 8, 21, 34):
  for k, c in P.items():
    p = GenerationParams(caption=c, lyrics='[Instrumental]', instrumental=True, bpm=120, keyscale='D minor', timesignature='4', duration=96, inference_steps=8, shift=3.0, seed=s, thinking=True)
    r = generate_music(d, l, p, GenerationConfig(batch_size=1, use_random_seed=False, seeds=[s], audio_format='flac'), save_dir=out)
    if r.success:
      for a in r.audios: shutil.move(a['path'], os.path.join(out, f'{k}-{s}.flac')); print('OK', k, s, flush=True)
    else: print('ERR', r.error, flush=True)
