# while.clauding

Generative pixel-art visuals with built-in lo-fi music for coding, deep work, and thinking.
Each scene is a single self-contained HTML file — open it, click play, and it runs forever.
Nothing repeats exactly: the visuals are procedural and the music is generated live in the browser.

YouTube: **while.clauding** ([@whileclauding](https://youtube.com/@whileclauding))

---

## Scenes

| File | Scene | Music |
|------|-------|-------|
| `scenes/01-pixel-earth.html` | Dithered Earth rotating in space, two satellites on different orbits | `lo-fi orbit` · `deep signal` |
| `scenes/02-pixel-city.html` | Wide night skyline — traffic, blinking windows, rooftop smoker, billboard, construction crane | lo-fi |
| `scenes/03-pixel-city-closeup.html` | Close-up of two buildings — lit window scenes (worker, TV, cat, reader), elevator, window washers, street life | lo-fi |

All scenes share the same look: pure black-and-white **Bayer ordered dithering**, no color, no external assets.

---

## How it works

Everything is rendered to a `<canvas>` at a fixed 1920×1080 (16:9) and scaled to fit the window.
There are no images, no audio files, and no libraries — just plain JavaScript.

- **Visuals** — drawn pixel-cell by pixel-cell each frame. The Earth uses real
  [Natural Earth](https://www.naturalearthdata.com/) 110m coastline data, baked into a
  land map at load time and projected onto a rotating sphere.
- **Music** — synthesized live with the Web Audio API. A small sequencer drives a soft
  beat, a looping chord progression, a bass line, and a rotating library of melodies, with
  vinyl crackle and (in `deep signal`) drifting radio static and telemetry pings.

Because the audio is generated rather than played back, there are no copyright concerns —
the music is 100% original and yours.

---

## Making a video for YouTube

There's a scripted pipeline that captures a scene to a clean MP4 and stretches it
to any length — no screen-recording, no manual settings. See **[PUBLISHING.md](PUBLISHING.md)**
for the full protocol. The short version:

```bash
cd tools && npm install && cd ..                          # one-time
node tools/record.js 02 --minutes 15 --headful            # smooth 15-min master
tools/loop-to-length.sh out/02-pixel-city-15m.mp4 3       # → 3-hour upload
```

`record.js` taps each scene's canvas and live audio generically (no per-scene
changes) and encodes to YouTube's spec: H.264 1080p60, yuv420p, audio normalized
to −14 LUFS. A manual **OBS** fallback is documented in PUBLISHING.md too.

Tip: 1-hour+ videos perform best for focus/ambient channels — the algorithm
rewards long watch time.

---

## Running locally

No build step. Just open any file in `scenes/` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
# then visit http://localhost:8000/scenes/01-pixel-earth.html
```

A browser is required because the music uses the Web Audio API, which only starts after
a user click (hence the start button).

---

## Repo layout

```
while-clauding/
├── scenes/                     the self-contained HTML scenes
│   ├── 01-pixel-earth.html
│   ├── 02-pixel-city.html
│   └── 03-pixel-city-closeup.html
├── tools/                      capture/encode pipeline
│   ├── record.js               scene → MP4 (canvas + live audio → ffmpeg)
│   ├── loop-to-length.sh       extend a master to N hours
│   └── package.json
├── out/                        rendered videos (git-ignored)
├── PUBLISHING.md               the scene → YouTube protocol
├── README.md
├── LICENSE
└── .gitignore
```

---

## License

Code is released under the MIT License (see `LICENSE`).
Coastline data is from Natural Earth, which is in the public domain.
