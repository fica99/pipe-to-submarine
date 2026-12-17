# Pipe to Submarine

**[Play it in your browser](https://ficarolls.github.io/pipe-to-submarine/)**

A 3D submarine that you can take apart, and the film made from it. To play offline, open [dist/index.html](dist/index.html) in a browser. The file includes all scripts, fonts and sounds. It needs WebGL 2.

![The submarine with its parts pulled out](src/card.jpg)

## What You Can Do

- **Pull any part** to take it off. A small pull springs back. **Put it back together** returns all parts.
- **Tap a part** to see what it does. **Tour** goes through all 14 parts.
- **Drag the water** to turn the boat. Scroll or pinch to zoom.
- **Take apart** moves the slider from a whole boat to a shelf of parts.
- **Drag the red arrow** on the left to dive to 400 meters.
- **Open hull**, **Go quiet**, **Ping** and **Surface!** do what they say.
- Switch to **Pipe** and dive below 50 meters to see why a plain steel pipe is not a submarine.

With a keyboard: Tab moves between the controls. When the 3D view has focus, the arrow keys turn it, `+` and `-` zoom, and Enter goes to the next part. Escape closes the card.

The boat is an illustration, not a drawing of a real one. Sizes and the layout are simplified.

## Statistics

The published site counts visits and actions with [GoatCounter](https://www.goatcounter.com): which parts people open and pull, which buttons they use, and if they stay for 30 seconds or 2 minutes. It uses no cookies and stores no IP addresses. Each action counts once per visit. The offline file counts nothing. To leave out your own visits, open the site once with `#toggle-goatcounter` at the end of the address.

## Build and Test

Install Node.js 24 and Google Chrome, then run these commands from the repository root:

```powershell
npm ci
npm run build
npm test
```

- `src/index.html`, `src/style.css`, `src/demo.js`: the interactive model.
- `src/count.js`: names of the actions that are counted on the published site.
- `src/sub.js`: the submarine. `src/sea.js`: water, sky and light rays. `src/fx.js`: steam, drops, the whale. `src/stage.js`: lights, camera lens and colours.
- `src/film.js`, `src/plan.js`, `src/hud.js`, `src/type3d.js`: the film. It uses the same boat and the same sea.
- `film/`: renders the film. See [film/CREDITS.md](film/CREDITS.md).
- `audio/`: voice, music and sounds.
- `src/card.jpg`: the cover that X shows for the link. The `twitter:player` tags in `src/index.html` let X open the model in a square frame inside a post; `.embed` in `src/style.css` is the layout for that frame.
- `tools/build.mjs`: builds `dist/index.html`, one file. `npm run dev` serves it at `http://127.0.0.1:5180`.
- `tools/check.mjs`: uses the built page like a person does: mouse, fingers, keyboard, ten window sizes, accessibility.
- `.github/workflows/pages.yml`: publishes the site after each push to `main`.
