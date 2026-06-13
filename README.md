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

## Recording a video for YouTube

1. Open a scene in **Chrome** (works best).
2. Press **F11** for fullscreen and wait a moment for the scene to settle.
3. Click the **▶ while ( clauding )** button to start the music.
4. Record your screen for as long as you want:
   - **macOS** — QuickTime → File → New Screen Recording
   - **Windows** — `Win + G` (Xbox Game Bar) → Record
   - **Any OS** — [OBS Studio](https://obsproject.com/) → Display Capture
5. Export as MP4 (H.264, 1080p) and upload.

Tip: 1-hour minimum videos perform best for focus/ambient channels — the algorithm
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
├── README.md
├── LICENSE
└── .gitignore
```

---

## License

Code is released under the MIT License (see `LICENSE`).
Coastline data is from Natural Earth, which is in the public domain.
