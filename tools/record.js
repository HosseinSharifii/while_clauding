#!/usr/bin/env node
/**
 * record.js — deterministic-quality capture for while.clauding scenes.
 *
 * Drives a scene in headless Chrome, taps its live Web Audio output and its
 * <canvas>, records both together in real time with MediaRecorder, then
 * transcodes to a YouTube-ready MP4 with ffmpeg (yuv420p, -14 LUFS).
 *
 * No changes to the scenes are required: the audio tap is installed generically
 * by mirroring any node that connects to the AudioContext destination into a
 * recordable MediaStreamDestination. New scenes work automatically.
 *
 * Usage:
 *   node record.js <scene> --minutes 10 [options]
 *   node record.js 01 --seconds 30 --style 1
 *
 *   <scene>            scene file, or a prefix like "01" / "pixel-city"
 *   --minutes <n>      capture length in minutes (default 1)
 *   --seconds <n>      capture length in seconds (overrides --minutes)
 *   --style <n>        for scenes with multiple start variants (scene 01: 0|1)
 *   --fps <n>          capture frame rate (default 60)
 *   --warmup <s>       settle time before recording starts (default 2)
 *   --out <path>       output mp4 path (default out/<scene>-<len>.mp4)
 *   --crf <n>          x264 quality, lower = better (default 18)
 *   --1440             nearest-neighbour upscale to 2560x1440 (crisp dither + VP9 on YT)
 *   --no-encode        keep the raw .webm, skip the ffmpeg mp4 step
 *   --keep-webm        keep the intermediate .webm after encoding
 *   --headful          run a visible browser (debugging)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// ── args ──────────────────────────────────────────────────────────────────
function parseArgs(argv) {
  const a = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t.startsWith('--')) {
      const key = t.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) a[key] = true;
      else { a[key] = next; i++; }
    } else a._.push(t);
  }
  return a;
}
const args = parseArgs(process.argv.slice(2));
const SCENES_DIR = path.resolve(__dirname, '..', 'scenes');
const OUT_DIR = path.resolve(__dirname, '..', 'out');

function die(msg) { console.error('✗ ' + msg); process.exit(1); }

// ── resolve scene file ──────────────────────────────────────────────────────
function resolveScene(arg) {
  if (!arg) die('No scene given. e.g. `node record.js 01 --minutes 10`');
  if (fs.existsSync(arg) && arg.endsWith('.html')) return path.resolve(arg);
  const files = fs.readdirSync(SCENES_DIR).filter(f => f.endsWith('.html'));
  const hit = files.find(f => f.startsWith(arg)) || files.find(f => f.includes(arg));
  if (!hit) die(`No scene matching "${arg}" in ${SCENES_DIR}\n  available: ${files.join(', ')}`);
  return path.join(SCENES_DIR, hit);
}

const scenePath = resolveScene(args._[0]);
const sceneName = path.basename(scenePath, '.html');
const seconds = args.seconds != null ? Number(args.seconds)
              : args.minutes != null ? Number(args.minutes) * 60 : 60;
if (!(seconds > 0)) die('Capture length must be > 0');
const fps = Number(args.fps || 60);
const warmup = Number(args.warmup != null ? args.warmup : 2);
// Some scenes do heavy synchronous work at load (scene 01 bakes a land map,
// ~70s here) which blocks DOMContentLoaded — wait generously.
const loadTimeout = Number(args['load-timeout'] || 240) * 1000;
const style = args.style != null && args.style !== true ? Number(args.style) : null;
const crf = Number(args.crf || 18);
const lenLabel = seconds >= 60 && Number.isInteger(seconds / 60) ? `${seconds / 60}m` : `${seconds}s`;
const outMp4 = path.resolve(args.out || path.join(OUT_DIR, `${sceneName}-${lenLabel}.mp4`));
const webmPath = outMp4.replace(/\.mp4$/, '') + '.webm';

fs.mkdirSync(path.dirname(outMp4), { recursive: true });

// ── in-page harness (stringified, injected before scene scripts) ────────────
function installAudioTap() {
  // Mirror anything that connects to ctx.destination into a recordable sink.
  const origConnect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (target) {
    const r = origConnect.apply(this, arguments);
    try {
      const ctx = this.context;
      if (ctx && target === ctx.destination && ctx.__recDest) origConnect.call(this, ctx.__recDest);
    } catch (e) {}
    return r;
  };
  function wrap(Orig) {
    if (!Orig) return Orig;
    function Wrapped() {
      const ctx = new (Function.prototype.bind.apply(Orig, [null].concat([].slice.call(arguments))))();
      try {
        ctx.__recDest = ctx.createMediaStreamDestination();
        window.__recDest = ctx.__recDest;
        window.__audioCtx = ctx;
      } catch (e) {}
      return ctx;
    }
    Wrapped.prototype = Orig.prototype;
    return Wrapped;
  }
  window.AudioContext = wrap(window.AudioContext);
  window.webkitAudioContext = wrap(window.webkitAudioContext);
}

// ── main ────────────────────────────────────────────────────────────────────
(async () => {
  let puppeteer;
  try { puppeteer = require('puppeteer'); }
  catch (e) { die('puppeteer not installed. Run: (cd tools && npm install)'); }

  console.log(`▶ scene   : ${sceneName}`);
  console.log(`  length  : ${seconds}s @ ${fps}fps${style != null ? `  style ${style}` : ''}`);
  console.log(`  output  : ${path.relative(process.cwd(), outMp4)}`);

  // Prefer the system Chrome (avoids a duplicate ~150 MB download); fall back
  // to puppeteer's bundled browser if a system one isn't found.
  const sysChrome = process.env.PUPPETEER_EXECUTABLE_PATH
    || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser']
        .find(p => fs.existsSync(p));

  const launchArgs = [
    '--autoplay-policy=no-user-gesture-required',
    '--use-fake-ui-for-media-stream',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--force-device-scale-factor=1',
    '--window-size=1920,1080',
    '--hide-scrollbars',
    '--mute-audio=false',
  ];
  if (!args.headful) {
    // Headless has no GPU: a software GL compositor is required for
    // canvas.captureStream() to emit frames at all (else 0 frames). It also
    // caps the render rate (~12 fps on heavy 1080p scenes), so headless is for
    // previews; use --headful on a real display for smooth 60 fps captures.
    launchArgs.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader');
  }

  const browser = await puppeteer.launch({
    headless: args.headful ? false : 'new',
    ...(sysChrome ? { executablePath: sysChrome } : {}),
    args: launchArgs,
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
    page.on('pageerror', e => console.error('  [page error]', e.message));
    if (args.debug) page.on('console', m => console.log('  [page]', m.text()));
    await page.evaluateOnNewDocument(installAudioTap);

    // Stream webm chunks straight to disk so length is unbounded by memory.
    const fileStream = fs.createWriteStream(webmPath);
    let bytes = 0;
    let sinkCalls = 0;
    await page.exposeFunction('__recSink', (b64) => {
      sinkCalls++;
      if (args.debug && sinkCalls <= 3) console.log('  [node] __recSink call', sinkCalls, 'len', b64 && b64.length);
      const buf = Buffer.from(b64, 'base64');
      bytes += buf.length;
      fileStream.write(buf);
    });

    console.log('  loading scene… (heavy scenes can take ~1 min to bake)');
    await page.goto('file://' + scenePath, { waitUntil: 'domcontentloaded', timeout: loadTimeout });

    // Start the scene's music (handles scene 01's style variants too).
    const started = await page.evaluate((styleIdx) => {
      const els = [].slice.call(document.querySelectorAll('[onclick]'))
        .filter(e => /startMusic/.test(e.getAttribute('onclick') || ''));
      let el;
      if (els.length > 1 && styleIdx != null) el = els[Math.min(styleIdx, els.length - 1)];
      else el = els[0] || document.querySelector('#start-btn');
      if (!el) return false;
      el.click();
      return true;
    }, style);
    if (!started) console.warn('  ! could not find a start control — recording may be silent');

    console.log(`  warmup  : ${warmup}s …`);
    await new Promise(r => setTimeout(r, warmup * 1000));

    // Begin combined A/V capture inside the page.
    const hasAudio = await page.evaluate((fps) => {
      const canvas = document.querySelector('canvas');
      if (!canvas) throw new Error('no <canvas> in scene');
      const vstream = canvas.captureStream(fps);
      const tracks = vstream.getVideoTracks();
      const adest = window.__recDest;
      if (adest) adest.stream.getAudioTracks().forEach(t => tracks.push(t));
      const stream = new MediaStream(tracks);
      // VP8, not VP9: VP9 software encoding stalls under headless swiftshader and
      // emits no chunks. We transcode to H.264 afterwards, so VP8 is lossless enough.
      const pick = ['video/webm;codecs=vp8,opus', 'video/webm']
        .find(m => MediaRecorder.isTypeSupported(m));
      const rec = new MediaRecorder(stream, {
        mimeType: pick,
        videoBitsPerSecond: 60_000_000,
        audioBitsPerSecond: 256_000,
      });
      // Each chunk is base64'd and streamed to Node. Chunks arrive ~1s apart
      // (timeslice below), far longer than a FileReader takes, so they reach the
      // sink in order without extra serialisation.
      let pending = 0;
      window.__recDone = false;
      rec.ondataavailable = (e) => {
        if (!e.data || !e.data.size) return;
        pending++;
        const fr = new FileReader();
        fr.onloadend = () => {
          // The data URL is `data:video/webm;codecs=vp8,opus;base64,<DATA>` — the
          // MIME contains a comma, so split on the literal `base64,` marker.
          try {
            const r = fr.result || '';
            const i = r.indexOf('base64,');
            if (i >= 0) window.__recSink(r.slice(i + 7));
          } finally { pending--; }
        };
        fr.readAsDataURL(e.data);
      };
      rec.onstop = () => {
        const wait = setInterval(() => { if (pending === 0) { clearInterval(wait); window.__recDone = true; } }, 50);
      };
      window.__recStop = () => rec.stop();
      rec.start(1000);
      return !!adest;
    }, fps);
    if (!hasAudio) console.warn('  ! no audio tap captured — output will be silent');

    // Record for the requested wall-clock duration, with a progress line.
    const t0 = Date.now();
    console.log(`  recording ${seconds}s (real time)…`);
    await new Promise(resolve => {
      const iv = setInterval(() => {
        const el = (Date.now() - t0) / 1000;
        process.stdout.write(`\r  ${el.toFixed(0)}/${seconds}s  ${(bytes / 1e6).toFixed(1)} MB   `);
        if (el >= seconds) { clearInterval(iv); resolve(); }
      }, 1000);
    });
    process.stdout.write('\n');

    await page.evaluate(() => window.__recStop());
    await page.waitForFunction(() => window.__recDone === true, { timeout: 30000 });
    await new Promise(r => fileStream.end(r));
    console.log(`  captured: ${(bytes / 1e6).toFixed(1)} MB → ${path.basename(webmPath)}`);
  } finally {
    await browser.close();
  }

  if (args['no-encode']) {
    console.log(`✓ done (raw webm): ${path.relative(process.cwd(), webmPath)}`);
    return;
  }

  // ── encode to YouTube-ready MP4 ───────────────────────────────────────────
  const preset = args.preset && args.preset !== true ? String(args.preset) : 'medium';
  // The MediaRecorder VP8 carries an alpha plane; using -pix_fmt (not a -vf
  // filter) drops it without the spurious "ignoring -vf" warning. The 1440
  // upscale path needs a scale filter, so it folds format in there.
  const vidPix = args['1440']
    ? ['-vf', 'scale=2560:1440:flags=neighbor,format=yuv420p']
    : ['-pix_fmt', 'yuv420p'];
  const ff = [
    '-hide_banner', '-loglevel', 'error', '-stats',
    '-y', '-i', webmPath,
    ...vidPix,
    '-c:v', 'libx264', '-preset', preset, '-crf', String(crf),
    '-r', String(fps), '-vsync', 'cfr',
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
    '-ar', '48000', '-c:a', 'aac', '-b:a', '320k',
    '-movflags', '+faststart',
    outMp4,
  ];
  console.log(`  encoding → ${path.basename(outMp4)} (crf ${crf}, ${preset}${args['1440'] ? ', 1440p' : ''})…`);
  await new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ff, { stdio: ['ignore', 'ignore', 'inherit'] });
    p.on('error', reject);
    p.on('close', code => code === 0 ? resolve() : reject(new Error('ffmpeg exited ' + code)));
  });

  if (!args['keep-webm']) fs.unlinkSync(webmPath);
  const mb = (fs.statSync(outMp4).size / 1e6).toFixed(1);
  console.log(`✓ done: ${path.relative(process.cwd(), outMp4)}  (${mb} MB)`);
})().catch(e => die(e.stack || e.message));
