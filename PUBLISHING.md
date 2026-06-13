# Publishing protocol — scene → YouTube video

This is the repeatable process for turning a scene (`scenes/*.html`) into a
finished, uploadable video. It exists so every upload comes out at the same
quality, loudness, and format without re-deciding anything.

There are two tracks:

- **Track A — scripted (default).** A headless/headful Chrome capture driven by
  `tools/record.js`, then ffmpeg. Reproducible, hands-off, identical settings
  every time. **Use this.**
- **Track B — manual OBS (fallback).** Screen-record a scene in real time. Only
  when you want to capture something the script can't, or the script misbehaves.

The capture needs **no changes to the scenes** — `record.js` taps the audio and
canvas generically, so new scenes work automatically.

---

## TL;DR

```bash
# one-time
cd tools && npm install && cd ..

# capture a smooth ~15 min master on your GPU (a Chrome window opens for 15 min)
node tools/record.js 02 --minutes 15 --headful

# stretch it to a 3-hour upload (fast, offline)
tools/loop-to-length.sh out/02-pixel-city-15m.mp4 3
# → out/02-pixel-city-3h.mp4   ← upload this
```

Then upload with the [checklist](#4-upload) below.

---

## The pipeline

```
 scene HTML ──► record.js ──► master .mp4 ──► loop-to-length.sh ──► long .mp4 ──► YouTube
                (capture)     (10–20 min,      (loop to 2–3 h,
                              smooth, clean)    offline, fast)
```

For a **truly non-repeating** long video, skip the loop step and capture the
full length directly (`--minutes 180`) — it just takes that long in real time.
For most focus/ambient uploads, a 10–20 min master looped to length is
indistinguishable and far cheaper to produce.

---

## 0. One-time setup

```bash
cd tools
npm install          # installs puppeteer; uses your system Google Chrome
cd ..
```

Requirements (already present on this machine): **ffmpeg**, **Node ≥ 18**,
**Google Chrome**. Output lands in `out/` (git-ignored).

---

## 1. Capture a master — `record.js`

```bash
node tools/record.js <scene> [options]
```

`<scene>` is a path or a prefix: `01`, `pixel-city`, `scenes/02-pixel-city.html`.

| Option | Default | Meaning |
|---|---|---|
| `--minutes <n>` | 1 | length in minutes |
| `--seconds <n>` | — | length in seconds (overrides `--minutes`) |
| `--headful` | off | **render on the real GPU** — required for smooth motion |
| `--style <n>` | — | start variant (scene 01: `0` = lo-fi orbit, `1` = deep signal) |
| `--fps <n>` | 60 | capture/output frame rate |
| `--warmup <s>` | 2 | settle time before recording starts |
| `--load-timeout <s>` | 240 | max wait for the scene to finish loading |
| `--crf <n>` | 18 | x264 quality, lower = better/larger |
| `--preset <p>` | medium | x264 speed/size tradeoff |
| `--1440` | off | nearest-neighbour upscale to 1440p (crisper on YouTube, see below) |
| `--out <path>` | `out/<scene>-<len>.mp4` | output file |
| `--no-encode` | off | keep the raw `.webm`, skip the mp4 step |
| `--keep-webm` | off | keep the intermediate `.webm` |
| `--debug` | off | forward browser console + sink diagnostics |

### Headful vs headless — read this

These scenes paint a full 1920×1080 `ImageData` in JavaScript every frame, so
they're **CPU-bound**:

- **`--headful`** uses your GPU/display → ~real-time, smooth motion, and the
  audio-reactive visual pulse is preserved. **Always use this for uploads.**
  A Chrome window opens for the capture duration, so capture a short master
  (10–20 min) and loop it rather than tying up the screen for hours.
- **headless** (no flag) falls back to software rendering (~12–15 fps on these
  scenes) → choppy. Fine for a quick **preview**, not for a final video.

> Capture is **real time**: a 15-minute master takes 15 minutes. There's no
> shortcut — the audio is generated live.

> **Scene 01 loads slowly** (~70 s): it bakes a 720×360 land map from coastline
> data synchronously before it starts. `record.js` waits for it automatically
> (`--load-timeout`, default 240 s) — just expect a pause before "recording…".
> (This is a scene-side perf issue worth optimizing later, separate from the
> pipeline.)

### Examples

```bash
# quick silent-motion preview to eyeball a scene (headless, fast to start)
node tools/record.js 03 --seconds 20

# the real thing: smooth 15-min master of the earth scene, "deep signal" music
node tools/record.js 01 --minutes 15 --headful --style 1

# crisp-pixel 1440p master (see note below)
node tools/record.js 02 --minutes 15 --headful --1440
```

---

## 2. Extend to length — `loop-to-length.sh`

For 1–3 h uploads, loop a master to the target length. Video is stream-copied
(instant, lossless); only the trim re-encodes audio.

```bash
tools/loop-to-length.sh <master.mp4> <hours> [out.mp4]

tools/loop-to-length.sh out/02-pixel-city-15m.mp4 3
# → out/02-pixel-city-3h.mp4
```

The loop point is a **hard cut** (no crossfade). Because the city/earth scenes
drift continuously with no hard reset, a straight cut just reads as another
moment passing — but capture a master long enough (10 min+) that the loop isn't
obvious.

**Prefer a unique full-length render?** Skip this step and capture directly:
`node tools/record.js 02 --minutes 180 --headful` (3 h, real time, never repeats).

---

## 3. Encode settings (baked into the tools)

You don't set these by hand — they're the defaults — but here's the rationale:

| Setting | Value | Why |
|---|---|---|
| Container | MP4, `+faststart` | universal; streams while downloading |
| Video | H.264 High, yuv420p | YouTube-native; yuv420p avoids color/edge artifacts |
| Quality | CRF 18 | visually lossless; B&W dither compresses tiny anyway |
| Frame rate | 60 (CFR) | smooth; constant rate keeps players happy |
| Audio | AAC, 320 kbps, 48 kHz | YouTube re-encodes — give it headroom |
| Loudness | `-14 LUFS`, TP `-1.5 dB` | YouTube's normalization target; avoids being turned down |

### The 1440p trick (`--1440`)

YouTube assigns the better **VP9** codec to ≥1440p uploads. Nearest-neighbour
upscaling 1080p → 1440p keeps the pixels razor-sharp *and* unlocks VP9, so the
dither survives YouTube's compression better. Costs more upload size/time. Worth
it for the flagship uploads; optional otherwise.

---

## 4. Upload

Checklist for each video:

- [ ] **File**: the looped/long `out/*.mp4`.
- [ ] **Title**: vibe + duration + use-case, e.g.
      `Pixel City at Night · 3 Hours of Lo-Fi for Deep Focus & Coding`.
- [ ] **Thumbnail**: grab a clean frame —
      `ffmpeg -ss 30 -i out/02-pixel-city-3h.mp4 -frames:v 1 thumb.png`
      (1280×720, high contrast; add channel wordmark).
- [ ] **Description**: one-line hook, what the scene is, the
      `while.clauding` tagline, and a timestamp/chapter line if relevant.
      Note the music is 100% original (generated live) — no copyright claims.
- [ ] **Tags / category**: Music or People & Blogs; tags like
      `lofi, focus music, coding music, deep work, pixel art, study, ambient`.
- [ ] **Settings**: not made for kids; allow embedding; add to a
      "Focus / while.clauding" playlist; schedule or publish.
- [ ] **After publish**: confirm YouTube didn't flag audio (it won't — it's
      original) and that 1080p/1440p is available before sharing.

---

## Track B — manual OBS fallback

When you want a real-time capture outside the script (e.g. trying a brand-new
scene live, or the script can't run):

1. Open the scene in **Chrome**, press **F11** (fullscreen), let it settle.
2. Click **▶ while ( clauding )** to start the music.
3. **OBS Studio** → *Display Capture* (the Chrome screen) + *Audio Output
   Capture* (monitor of your default sink) → Start Recording.
4. Stop when done; OBS writes an MKV/MP4.
5. Normalize/encode to the house spec:
   ```bash
   ffmpeg -i obs-recording.mkv -pix_fmt yuv420p -c:v libx264 -preset medium \
     -crf 18 -r 60 -af loudnorm=I=-14:TP=-1.5:LRA=11 -ar 48000 \
     -c:a aac -b:a 320k -movflags +faststart out/scene-name.mp4
   ```

---

## Troubleshooting

- **"could not find a start control / silent output"** — the scene's start
  button changed; `record.js` looks for an element whose `onclick` calls
  `startMusic`. Keep that convention in new scenes.
- **Choppy motion** — you captured headless. Re-run with `--headful`.
- **0-byte / "Invalid data" webm** — headless GL didn't initialize; the script
  already passes swiftshader flags, but if it recurs, run `--headful`.
- **Encode looks washed out / wrong colors elsewhere** — ensure yuv420p
  (the tools force it); some players choke on other pixel formats.
- **Want to inspect the raw capture** — add `--keep-webm` or `--no-encode`.
