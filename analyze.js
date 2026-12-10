// Everything that looks at the video by itself: scenes, on-screen text, flags, speech.
// All of it runs in the browser. Nothing is uploaded.
import { loadScript } from './shared.js';

const TESSERACT = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
const MP4BOX = 'https://cdn.jsdelivr.net/npm/mp4box@0.5.2/dist/mp4box.all.min.js';
const MP_VISION = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

export function makeVideo(url) {
  const v = document.createElement('video');
  v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = url;
  return new Promise((res, rej) => {
    v.onloadeddata = () => res(v);
    v.onerror = () => rej(new Error('Could not open the video'));
  });
}

export function seek(v, t) {
  t = Math.min(Math.max(0, t), Math.max(0, v.duration - 0.05));
  return new Promise(res => {
    if (Math.abs(v.currentTime - t) < 0.001 && v.readyState >= 2) return res();
    let done = false;
    const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); res(); };
    v.addEventListener('seeked', fin);
    setTimeout(fin, 4000);
    v.currentTime = t;
  });
}

function fit(vw, vh, longest) {
  const s = Math.min(1, longest / Math.max(vw, vh));
  return [Math.max(2, Math.round(vw * s)), Math.max(2, Math.round(vh * s))];
}
function canvas(w, h, read) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d', read ? { willReadFrequently: true } : undefined)];
}

// ---------- 1. Scenes, glitches and sharpness ----------
// One "analyzer" is fed frames in order. It decides which frames start a new scene (the picture changed),
// spots shots that only last a few frames (glitches), and measures how sharp each scene is.
function makeAnalyzer({ vw, vh, duration, sensitivity, exact, onScene }) {
  const N = 64, G = 8, B = N / G;
  const [, sctx] = canvas(N, N, true);
  const [tc, tctx] = canvas(...fit(vw, vh, 1600)); // scene pictures: big enough to read small text on screen
  const [gc, gctx] = canvas(...fit(vw, vh, 320));
  const Q = 256, [, qctx] = canvas(Q, Q, true);
  const wholeLimit = 24 - 2 * sensitivity;                    // average change across the whole picture
  const partLimit = Math.max(0.02, 0.20 - 0.02 * sensitivity);
  const jumpLimit = Math.max(0.03, 0.095 - 0.01 * sensitivity);   // share of the picture that jumps from one frame to the next // share of the picture that changed a lot
  let last = null, prev = null, lastKeyT = -1e9, pend = null, lastMoveT = -1e9;
  const cuts = [];

  // How much light and dark there is in a picture. Thin lines on a dark background score low,
  // so a change there is small in numbers even when it is a whole new scene. k scales the limits to match.
  function spread(g) {
    let s = 0, dev = 0;
    for (let i = 0; i < N * N; i++) s += g[i];
    const mean = s / (N * N);
    for (let i = 0; i < N * N; i++) dev += Math.abs(g[i] - mean);
    return dev / (N * N);
  }
  let lastSd = 0;

  function diff(a, b, k = 1) {
    let total = 0, hot = 0;
    for (let by = 0; by < G; by++) for (let bx = 0; bx < G; bx++) {
      let d = 0;
      for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) { const i = (by * B + y) * N + bx * B + x; d += Math.abs(a[i] - b[i]); }
      d /= B * B; total += d;
      if (d > 22 * k) hot++;
    }
    return [total / (G * G), hot / (G * G)];
  }

  // Sharpness: at strong edges, how abrupt is the change from one pixel to the next?
  // Footage that was stretched up from a smaller size has soft edges, so this number drops.
  // Measured on patches at the video's real pixel size, never on a shrunk copy.
  function sharpness(src) {
    const ratios = [];
    for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.3], [0.75, 0.3], [0.25, 0.72], [0.75, 0.72]]) {
      const sx = Math.max(0, Math.min(vw - Q, Math.round(vw * fx - Q / 2))), sy = Math.max(0, Math.min(vh - Q, Math.round(vh * fy - Q / 2)));
      qctx.drawImage(src, sx, sy, Q, Q, 0, 0, Q, Q);
      const px = qctx.getImageData(0, 0, Q, Q).data;
      const g = new Float32Array(Q * Q);
      for (let i = 0; i < Q * Q; i++) g[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11;
      for (let y = 2; y < Q - 2; y += 2) for (let x = 2; x < Q - 2; x += 2) {
        const i = y * Q + x;
        const grad = Math.abs(g[i + 2] - g[i - 2]) + Math.abs(g[i + 2 * Q] - g[i - 2 * Q]);
        if (grad < 60) continue;
        const lap = Math.abs(g[i - 1] + g[i + 1] - 2 * g[i]) + Math.abs(g[i - Q] + g[i + Q] - 2 * g[i]);
        ratios.push(lap / grad);
      }
    }
    if (ratios.length < 150) return null; // not enough detail on screen to judge
    ratios.sort((a, b) => a - b);
    return ratios[Math.floor(ratios.length * 0.75)];
  }

  function shot(src, f, t, lum, gray) {
    f.sig = gray; // a tiny copy of the picture, used to spot the same footage used twice
    tctx.drawImage(src, 0, 0, tc.width, tc.height);
    f.image = tc.toDataURL('image/jpeg', 0.85);
    f.imageAt = t; f.q = sharpness(src);
    f.black = lum < 10 && f.t >= 2 && f.t <= duration - Math.max(8, duration * 0.1); // a black screen in the middle of the video
    f.flags = []; // filled in by src/flags.js: the flags that start in this scene
  }
  function emit() { const f = pend; pend = null; onScene(f); }

  return {
    size: N,
    frame(src, t, gray) {
      let lum = 0;
      if (gray) { for (let i = 0; i < N * N; i++) lum += gray[i]; }
      else {
        sctx.drawImage(src, 0, 0, N, N);
        const px = sctx.getImageData(0, 0, N, N).data;
        gray = new Uint8Array(N * N);
        for (let i = 0; i < N * N; i++) { gray[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8; lum += gray[i]; }
      }
      lum /= N * N;
      const sd = spread(gray), k0 = Math.max(sd, lastSd) / 40, k = Math.max(0.015, Math.min(1, k0 < 0.5 ? k0 * 0.6 : k0));

      let jump = false;
      if (exact && prev) { // a jump = the picture (or part of it, like a caption) changes from one frame to the very next
        const [m, h] = diff(gray, prev);
        if (m > 3 * Math.max(k, 0.1) || h > 0 || (k < 1 && diff(gray, prev, k)[1] > 0)) lastMoveT = t;
        if (m > 8 || h >= jumpLimit) {
          jump = true;
          const c = { t, before: prev, gray, strong: m > 20 || h >= 0.3 };
          if (!cuts.length || t - cuts[cuts.length - 1].t > 0.17) { gctx.drawImage(src, 0, 0, gc.width, gc.height); c.image = gc.toDataURL('image/jpeg', 0.75); }
          cuts.push(c);
        }
      }
      prev = gray;

            // A scene's screenshot is taken once the picture has settled (a fade or an animated build has finished),
      // so one animation becomes one scene instead of several half-finished ones.
      if (pend && ((t >= pend.t + 0.2 && t - lastMoveT >= 0.25) || t >= pend.t + 1.5)) { shot(src, pend, t, lum, gray); last = gray; lastSd = sd; lastKeyT = t; emit(); }
      if (!pend && (!last || (t - lastKeyT >= 0.4 && (jump || (([m, h]) => m > wholeLimit * k || h >= partLimit)(diff(gray, last, k)))))) {
        pend = { t, text: '' }; lastKeyT = t; last = gray; lastSd = sd;
        shot(src, pend, t, lum, gray);
        if (!exact) emit();
      }
    },
    finish() {
      if (pend) emit();
      const glitches = [];
      for (let i = 0; i < cuts.length;) {
        let j = i;
        while (j + 1 < cuts.length && cuts[j + 1].t - cuts[j].t <= 0.17) j++;
        const n = j - i; // n >= 1 means a picture only lasted a few frames; a long run is just fast movement
        if (n >= 1 && n <= 4) {
          // A glitch either jumps hard twice, or flashes something and comes straight back to the same picture.
          const [m, h] = diff(cuts[i].before, cuts[j].gray);
          if ((cuts[i].strong && cuts[j].strong) || (m < 4 && h < 0.04)) glitches.push({ t: cuts[i].t, dur: cuts[j].t - cuts[i].t, image: cuts[i].image });
        }
        i = j + 1;
      }
      // Every hard cut, for the "cuts too fast" check (scenes are never closer than 0.4 seconds, cuts can be).
      const hardCuts = cuts.filter((c, i) => c.strong && (i === 0 || c.t - cuts[i - 1].t > 0.17)).map(c => c.t);
      return { glitches, exact, hardCuts };
    },
  };
}

// Fast path: decode every single frame straight from the file (MP4 / MOV). Quick, and nothing is skipped.
async function scanEveryFrame({ file, vw, vh, duration, analyzer, onProgress, alive }) {
  if (!window.VideoDecoder) throw new Error('no frame decoder in this browser');
  await loadScript(MP4BOX);
  const mp4 = window.MP4Box.createFile();
  let info = null, fail = null, t0 = null, lastT = 0;
  const samples = [], sizes = [];
  mp4.onError = e => { fail = new Error('mp4: ' + e); };
  mp4.onReady = i => { info = i; };
  mp4.onSamples = (id, user, s) => { samples.push(...s); };
  // The brightness of a frame is read straight out of the decoder (its "Y" plane): no drawing, so it is fast.
  const N = analyzer.size;
  let raw = null, chain = Promise.resolve(), waiting = 0;
  async function grayOf(fr) {
    if (!/^(I420|I420A|I422|I444|NV12)$/.test(fr.format || '')) return null;
    const need = fr.allocationSize();
    if (!raw || raw.byteLength < need) raw = new Uint8Array(need);
    const [y] = await fr.copyTo(raw);
    const w = fr.visibleRect.width, h = fr.visibleRect.height, gray = new Uint8Array(N * N);
    for (let cy = 0; cy < N; cy++) for (let cx = 0; cx < N; cx++) {
      let sum = 0;
      for (let j = 0; j < 4; j++) {
        const row = y.offset + Math.floor(((cy + (j + 0.5) / 4) * h) / N) * y.stride;
        for (let i = 0; i < 4; i++) sum += raw[row + Math.floor(((cx + (i + 0.5) / 4) * w) / N)];
      }
      gray[cy * N + cx] = Math.max(0, Math.min(255, (sum / 16 - 16) * 1.164));
    }
    return gray;
  }
  async function handle(fr) {
    try {
      if (fail) return;
      if (t0 === null) {
        t0 = fr.timestamp;
        if (Math.abs(fr.displayWidth / fr.displayHeight - vw / vh) > 0.03) throw new Error('rotated video');
      }
      const t = (fr.timestamp - t0) / 1e6;
      const size = fr.displayWidth + '×' + fr.displayHeight;
      if (!sizes.length || sizes[sizes.length - 1].size !== size) sizes.push({ t, size });
      analyzer.frame(fr, t, await grayOf(fr)); lastT = t;
    } catch (e) { fail = fail || e; } finally { fr.close(); waiting--; }
  }
  const decoder = new VideoDecoder({
    output: fr => { waiting++; chain = chain.then(() => handle(fr)); },
    error: e => { fail = fail || e; },
  });

  const CHUNK = 4 << 20;
  let offset = 0, jumped = false, started = false, track = null, fed = 0, fedTo = -1;
  const feed = async () => {
    let lastNum = -1;
    while (samples.length && !fail) {
      const s = samples.shift();
      lastNum = s.number;
      // A file with its index at the end hands over its first frames twice. Each frame is looked at once.
      if (s.number <= fedTo) continue;
      fedTo = s.number;
      decoder.decode(new EncodedVideoChunk({ type: s.is_sync ? 'key' : 'delta', timestamp: Math.round((s.cts * 1e6) / s.timescale), duration: Math.round((s.duration * 1e6) / s.timescale), data: s.data }));
      fed++;
      while ((decoder.decodeQueueSize > 30 || waiting > 30) && !fail) await new Promise(r => { decoder.addEventListener('dequeue', r, { once: true }); setTimeout(r, 15); });
    }
    if (lastNum >= 0) mp4.releaseUsedSamples(track.id, lastNum + 1);
  };

  try {
    while (offset < file.size) {
      if (!alive()) return null;
      if (fail) throw fail;
      const buf = await file.slice(offset, offset + CHUNK).arrayBuffer();
      buf.fileStart = offset;
      const natural = offset + buf.byteLength;
      const next = mp4.appendBuffer(buf);
      if (!started && info) {
        track = info.videoTracks[0];
        if (!track) throw new Error('no video track');
        let description;
        for (const e of mp4.getTrackById(track.id).mdia.minf.stbl.stsd.entries) {
          const box = e.avcC || e.hvcC || e.vpcC || e.av1C;
          if (box) { const ds = new window.DataStream(undefined, 0, window.DataStream.BIG_ENDIAN); box.write(ds); description = new Uint8Array(ds.buffer, 8); break; }
        }
        const config = { codec: track.codec, codedWidth: track.video.width, codedHeight: track.video.height, description };
        // Software decoding is the quick one here: its frames are already in memory, so reading them costs nothing.
        const soft = { ...config, hardwareAcceleration: 'prefer-software' };
        if ((await VideoDecoder.isConfigSupported(soft)).supported) decoder.configure(soft);
        else if ((await VideoDecoder.isConfigSupported(config)).supported) decoder.configure(config);
        else throw new Error('codec not supported: ' + track.codec);
        mp4.setExtractionOptions(track.id, null, { nbSamples: 60 });
        mp4.start();
        started = true;
        if (jumped) { offset = mp4.seek(0, true).offset; continue; } // the index was at the end of the file: go back for the pictures
      }
      if (!started && next !== undefined && next !== natural) jumped = true;
      offset = next !== undefined && next > offset ? next : natural;
      if (started) {
        await feed();
        onProgress(Math.min(1, lastT / duration));
        if (fed >= track.nb_samples) break;
      }
    }
    if (!started) throw new Error('not an MP4 / MOV file');
    mp4.flush(); await feed();
    await decoder.flush();
    await chain;
    if (fail) throw fail;
    return { ...analyzer.finish(), sizes };
  } finally {
    try { decoder.close(); } catch { /* already closed */ }
  }
}

// Slow path for files the fast path cannot read: jump through the video in small steps.
async function scanBySteps({ url, duration, analyzer, onProgress, alive }) {
  const v = await makeVideo(url);
  const step = duration <= 300 ? 0.5 : duration <= 1200 ? 1 : 2;
  for (let t = 0; t < duration; t += step) {
    if (!alive()) return null;
    await seek(v, t);
    analyzer.frame(v, t);
    onProgress(Math.min(1, (t + step) / duration));
  }
  return { ...analyzer.finish(), sizes: [] };
}

export async function scanScenes({ file, url, vw, vh, duration, sensitivity = 5, onProgress, onScene, onRestart, alive }) {
  const opts = { vw, vh, duration, sensitivity, onScene };
  try {
    return await scanEveryFrame({ file, vw, vh, duration, analyzer: makeAnalyzer({ ...opts, exact: true }), onProgress, alive });
  } catch (e) {
    console.warn('Fast scan not possible, using the slower scan:', e);
    onRestart();
    return scanBySteps({ url, duration, analyzer: makeAnalyzer({ ...opts, exact: false }), onProgress, alive });
  }
}

// ---------- 2. Read text on each scene, then check for flags ----------
let facePromise = null;
function loadFaces() {
  facePromise ??= (async () => {
    const { FaceDetector, FilesetResolver } = await import(/* @vite-ignore */ MP_VISION + '/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(MP_VISION + '/wasm');
    try { return await FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'GPU' }, runningMode: 'IMAGE' }); }
    catch { return FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: FACE_MODEL }, runningMode: 'IMAGE' }); }
  })();
  return facePromise;
}

// Start the text readers early (several at once), so they are warm by the time the scenes are found.
export async function prepareReaders(wantFlags) {
  await loadScript(TESSERACT);
  const n = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 2));
  const [workers, faces] = await Promise.all([
    Promise.all(Array.from({ length: n }, () => window.Tesseract.createWorker('eng'))),
    wantFlags ? loadFaces().catch(e => { console.warn('Face check not available', e); return null; }) : null,
  ]);
  return { workers, faces };
}

// Hand the text reader the exact pixels as a plain bitmap. (Letting it make a PNG first cost about a second per picture.)
function toBmp(ctx, w, h) {
  const px = ctx.getImageData(0, 0, w, h).data;
  const row = (w * 3 + 3) & ~3, size = 54 + row * h;
  const buf = new ArrayBuffer(size), dv = new DataView(buf), out = new Uint8Array(buf);
  dv.setUint16(0, 0x4d42, true); dv.setUint32(2, size, true); dv.setUint32(10, 54, true);
  dv.setUint32(14, 40, true); dv.setInt32(18, w, true); dv.setInt32(22, -h, true); // negative height = rows run top to bottom
  dv.setUint16(26, 1, true); dv.setUint16(28, 24, true); dv.setUint32(34, row * h, true);
  for (let y = 0; y < h; y++) {
    let o = 54 + y * row, i = y * w * 4;
    for (let x = 0; x < w; x++, i += 4) { out[o++] = px[i + 2]; out[o++] = px[i + 1]; out[o++] = px[i]; }
  }
  return new Blob([buf], { type: 'image/bmp' });
}

const relLum = (r, g, b) => {
  const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

// These two measure a word on the picture. px = every pixel of the picture, W and H = its size.
// How well does the text in this box stand out from what is behind it? (1 = invisible, 21 = black on white)
function boxContrast(px, W, b) {
  const w = Math.max(1, b.x1 - b.x0), h = Math.max(1, b.y1 - b.y0);
  const stride = Math.max(1, Math.floor((w * h) / 3000));
  const ys = [];
  for (let i = 0; i < w * h; i += stride) { const o = ((b.y0 + Math.floor(i / w)) * W + b.x0 + (i % w)) * 4; ys.push(relLum(px[o], px[o + 1], px[o + 2])); }
  ys.sort((a, c) => a - c);
  const lo = ys[Math.floor(ys.length * 0.05)], hi = ys[Math.floor(ys.length * 0.95)];
  return (hi + 0.05) / (lo + 0.05);
}
// How busy is the picture right around this word? The share of nearby pixels that sit on an edge (0 = flat colour).
// Looks at a band around the word's box and leaves out every other word, so text next to text does not count as busy.
function busyAround(px, W, H, b, all) {
  const m = Math.max(4, Math.round((b.y1 - b.y0) * 0.5));
  const x0 = Math.max(1, b.x0 - m), y0 = Math.max(1, b.y0 - m), x1 = Math.min(W - 2, b.x1 + m), y1 = Math.min(H - 2, b.y1 + m);
  const near = all.filter(o => o.x1 + 3 > x0 && o.x0 - 3 < x1 && o.y1 + 3 > y0 && o.y0 - 3 < y1);
  const lum = (x, y) => { const o = (y * W + x) * 4; return (px[o] * 77 + px[o + 1] * 150 + px[o + 2] * 29) >> 8; };
  let seen = 0, edges = 0;
  for (let y = y0; y <= y1; y += 2) for (let x = x0; x <= x1; x += 2) {
    if (near.some(o => x >= o.x0 - 3 && x <= o.x1 + 3 && y >= o.y0 - 3 && y <= o.y1 + 3)) continue;
    seen++;
    if (Math.abs(lum(x + 1, y) - lum(x - 1, y)) + Math.abs(lum(x, y + 1) - lum(x, y - 1)) > 40) edges++;
  }
  return seen < 40 ? null : edges / seen;
}

// The face finder only sees big faces, so look at the whole picture and then at zoomed-in tiles of it.
const [tileC, tileCtx] = canvas(256, 256, true);
function findFaces(faces, c) {
  const out = [];
  const look = (sx, sy, s) => {
    tileCtx.drawImage(c, sx, sy, s, s, 0, 0, 256, 256);
    for (const d of faces.detect(tileC).detections || []) {
      if ((d.categories?.[0]?.score ?? 1) < 0.8) continue;
      const bb = d.boundingBox, k = s / 256;
      const f = { x0: sx + (bb.originX + bb.width * 0.1) * k, y0: sy + (bb.originY + bb.height * 0.1) * k, x1: sx + (bb.originX + bb.width * 0.9) * k, y1: sy + (bb.originY + bb.height * 0.9) * k };
      if (!out.some(o => overlap(o, f) > 0.4 * Math.min(area(o), area(f)))) out.push(f);
    }
  };
  const short = Math.min(c.width, c.height);
  for (const s of [short, Math.round(short * 0.5)]) {
    const step = s / 2;
    for (let y = 0; y < c.height - step / 2; y += step) for (let x = 0; x < c.width - step / 2; x += step) look(Math.min(x, c.width - s), Math.min(y, c.height - s), s);
  }
  return out;
}

// How tall a capital letter is in this word, in pixels. The box around a word is taller when it has
// letters that hang down (g, p, y) and shorter when it has no tall letters at all (a, c, e).
function capHeight(word) {
  const h = word.bbox.y1 - word.bbox.y0, t = word.text.replace(/[^A-Za-z0-9]/g, '');
  const hangs = /[gjpqy]/.test(t), tall = /[A-Z0-9bdfhklt]/.test(t);
  return tall ? (hangs ? h / 1.28 : h) : hangs ? h : h / 0.72;
}
const middle = list => [...list].sort((a, b) => a - b)[list.length >> 1];

// One read line can run across separate boxes on a slide. Words far apart sideways become separate blocks.
// Each block gets its text size (capital-letter height as a share of the picture's height), where it sits
// (0..1 of the picture) and how sure the reader was of it (0..100).
function toBlocks(lines, w, h) {
  const out = [];
  for (const l of lines) {
    const gap = 2 * middle(l.words.map(x => x.bbox.y1 - x.bbox.y0));
    let cur = null, right = 0;
    for (const x of l.words) {
      if (!cur || x.bbox.x0 - right > gap) out.push(cur = []);
      cur.push(x); right = x.bbox.x1;
    }
  }
  // The smallest word decides: a word's box is sometimes stretched by a picture next to it, never shrunk.
  return out.map(ws => ({
    text: ws.map(x => x.text).join(' '), size: Math.min(...ws.map(capHeight)) / h,
    x1: Math.min(...ws.map(x => x.bbox.x0)) / w, y1: Math.min(...ws.map(x => x.bbox.y0)) / h,
    x2: Math.max(...ws.map(x => x.bbox.x1)) / w, y2: Math.max(...ws.map(x => x.bbox.y1)) / h,
    sure: Math.max(...ws.map(x => (x.text.replace(/[^A-Za-z0-9]/g, '').length >= 3 ? x.confidence : 0))),
  }));
}

const area = b => Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);
const overlap = (a, b) => area({ x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) });

const SECOND_LOOK_MS = 3000;
export async function readScenes({ url, scenes, wantFlags, prep, onProgress, onUpdate, alive }) {
  const { workers, faces } = await prep;
  let next = 0, done = 0;
  try {
    await Promise.all(workers.map(async (worker, slot) => {
      const v = await makeVideo(url);
      const [w, h] = fit(v.videoWidth, v.videoHeight, 1280);
      const [c, ctx] = canvas(w, h, true);
      const norm = b => ({ x1: b.x0 / w, y1: b.y0 / h, x2: b.x1 / w, y2: b.y1 / h });
      const [c2, ctx2] = canvas(w, h, true);
      const [, sctx] = canvas(48, 48, true);
      const tiny = src => { sctx.drawImage(src, 0, 0, 48, 48); const px = sctx.getImageData(0, 0, 48, 48).data; const g = new Uint8Array(48 * 48); for (let i = 0; i < g.length; i++) g[i] = (px[i * 4] * 77 + px[i * 4 + 1] * 150 + px[i * 4 + 2] * 29) >> 8; return g; };
      while (alive() && next < scenes.length) {
        const f = scenes[next++];
        await seek(v, f.imageAt ?? f.t);
        ctx.drawImage(v, 0, 0, w, h);
        const bmp = toBmp(ctx, w, h);
        const linesOf = (data, sure) => (data.lines || []).map(l => {
          const words = (l.words || []).filter(x => x.confidence >= sure && /[A-Za-z0-9]{2,}/.test(x.text));
          return words.length ? { text: words.map(x => x.text).join(' '), words } : null;
        }).filter(Boolean);
        const lines = linesOf((await worker.recognize(bmp)).data, 65);
        // The reader expects a tidy page, so it can miss a title over detailed footage, or small print in a corner.
        // Look once more in its "scattered text" mode, and add the lines it is very sure of that were not found the first time.
        // On a few very detailed pictures that second look never finishes, so it gets SECOND_LOOK_MS and no more.
        await worker.setParameters({ tessedit_pageseg_mode: '11' });
        const had = lines.flatMap(l => l.words.map(x => x.bbox));
        let timer;
        const again = await Promise.race([worker.recognize(bmp).then(r => r.data), new Promise(res => { timer = setTimeout(res, SECOND_LOOK_MS, null); })]);
        clearTimeout(timer);
        if (again) {
          for (const l of linesOf(again, 85)) {
            l.words = l.words.filter(x => !had.some(b => overlap(x.bbox, b) > 0));
            if (l.words.length) lines.push({ text: l.words.map(x => x.text).join(' '), words: l.words });
          }
          await worker.setParameters({ tessedit_pageseg_mode: '3' });
        } else { // took too long: swap the stuck reader for a fresh one
          worker.terminate();
          worker = workers[slot] = await window.Tesseract.createWorker('eng');
        }
        lines.sort((a, b) => a.words[0].bbox.y0 - b.words[0].bbox.y0);
        lines.forEach((l, li) => l.words.forEach(x => (x.li = li)));
        f.text = lines.map(l => l.text).join('\n'); // everything that was read, as it was read (the checks use this)
        f.blocks = toBlocks(lines, w, h);             // the same text in tidy pieces, with where each piece sits

        // Measure every word; src/checks.js decides what is worth a flag.
        const words = lines.flatMap(l => l.words);
        f.words = words.map(x => ({ text: x.text, sure: x.confidence, li: x.li, ...norm(x.bbox), cap: capHeight(x) / h }));
        if (wantFlags) {
          const px = ctx.getImageData(0, 0, w, h).data;
          const boxes = words.map(x => x.bbox);
          words.forEach((x, i) => {
            const b = { x0: Math.max(0, x.bbox.x0), y0: Math.max(0, x.bbox.y0), x1: Math.min(w, x.bbox.x1), y1: Math.min(h, x.bbox.y1) };
            f.words[i].contrast = boxContrast(px, w, b);
            f.words[i].busy = busyAround(px, w, h, b, boxes);
          });
          f.faces = [];
          if (faces && words.length) {
            try {
              const touch = list => words.some(x => list.some(fb => overlap(x.bbox, fb) > 0));
              let found = findFaces(faces, c);
              if (!touch(found) && f.t > 0.15) {
                // Text can hide the face completely. Look at the moment just before this scene: if it is the same shot
                // (the picture barely changed), a face that was visible there is now under the text.
                const now = tiny(c);
                await seek(v, f.t - 0.1);
                ctx2.drawImage(v, 0, 0, w, h);
                const before = tiny(c2);
                let d = 0;
                for (let i = 0; i < now.length; i++) d += Math.abs(now[i] - before[i]);
                if (d / now.length < 14) found = found.concat(findFaces(faces, c2));
              }
              f.faces = found.map(norm);
            } catch (e) { console.warn(e); }
          }
        }
        f.read = true;
        onUpdate(f);
        onProgress(++done / scenes.length);
      }
    }));
  } finally {
    workers.forEach(w => w.terminate());
  }
  return { faces: !!faces }; // whether the face check could run
}

// ---------- 3. Speech ----------
export async function transcribe({ file, onProgress, onLines, onAudio, alive }) {
  if (file.size > 900e6) throw new Error('This video is too big to transcribe in the browser (limit is about 900 MB). You can load a subtitle file instead.');
  onProgress(0, 'Getting the audio…');
  const buf = await file.arrayBuffer();
  const ac = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
  const audio = await ac.decodeAudioData(buf);
  ac.close();
  onAudio?.(audio); // the sound itself, for the loudness and silence checks
  let mono = audio.getChannelData(0);
  if (audio.numberOfChannels > 1) {
    const r = audio.getChannelData(1); const m = new Float32Array(mono.length);
    for (let i = 0; i < m.length; i++) m[i] = (mono[i] + r[i]) / 2;
    mono = m;
  }
  // The speech tool is kept between videos: starting it a second time in the same tab can hang.
  const worker = (speechWorker ||= new Worker(new URL('./transcribe-worker.js', import.meta.url), { type: 'module' }));
  let finished = false;
  try {
    await new Promise((res, rej) => {
      worker.onerror = e => rej(new Error(e.message || 'Transcription failed'));
      worker.onmessage = e => {
        const m = e.data;
        if (!alive()) return res();
        if (m.type === 'loading') onProgress(0, 'Getting the speech tool ready (first time takes a minute)…');
        else if (m.type === 'lines') { onLines(m.lines); onProgress(m.done, 'Transcribing speech…'); }
        else if (m.type === 'done') { finished = true; res(); }
        else if (m.type === 'error') rej(new Error(m.message));
      };
      worker.postMessage({ audio: mono }, [mono.buffer]);
    });
  } finally {
    if (!finished) { worker.terminate(); if (speechWorker === worker) speechWorker = null; } // stopped half way: start fresh next time
  }
}
let speechWorker = null;

// Subtitle files (.srt / .vtt) as an alternative to transcribing.
export function parseSubs(text) {
  const toSec = s => { const p = s.replace(',', '.').split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]; };
  const out = [];
  for (const block of text.replace(/\r/g, '').split(/\n\n+/)) {
    const lines = block.split('\n');
    const i = lines.findIndex(l => l.includes('-->'));
    if (i < 0) continue;
    const m = lines[i].match(/([\d:.,]+)\s*-->\s*([\d:.,]+)/);
    if (!m) continue;
    const txt = lines.slice(i + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (txt) out.push({ start: toSec(m[1]), end: toSec(m[2]), text: txt });
  }
  return out;
}
