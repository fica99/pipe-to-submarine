# Credits

- **Voice**: [Kokoro 82M](https://huggingface.co/hexgrad/Kokoro-82M), voice `af_heart` (Apache 2.0). It is a synthetic voice.
- **Music**: made with [ACE-Step 1.5](https://github.com/ace-step/ACE-Step-1.5) (MIT).
- **Sounds**: synthesized in `audio/synth.py`. There are no samples.
- **3D**: [three.js](https://threejs.org) (MIT). All models are made in code.
- **Fonts**: Dela Gothic One and Sofia Sans Semi Condensed (SIL Open Font License).

# Make It Again

The voice and the music of the film are in `audio/work`, so you can skip the first two Python commands. A new run may give other music.

You need Node.js, Google Chrome, FFmpeg and Python with `numpy`, `scipy`, `librosa`, `soundfile` and `pyloudnorm`. The voice and the music also need Kokoro and ACE-Step.

    npm ci && npm run build
    python audio/voice.py audio/work/voice                                   # the voice
    python audio/music_gen.py <ACE-Step folder> audio/work/music             # tracks to choose from
    python audio/sound.py film/out/sound.wav                                 # mixes the sound
    node film/make.mjs where film/out/reactor.json reactor 87 94             # where the finger must go
    node film/capture.mjs                                                    # films the real interface
    node film/make.mjs render film/out/picture.mp4 20 0 96                   # draws the picture
    sh film/join.sh film/out/picture.mp4 film/out/sound.wav film/out/pipe-to-submarine.mp4

To look at single moments: `sh tools/look.sh <name> 14,45.5,84`. The pictures go to `shots/<name>/`.
