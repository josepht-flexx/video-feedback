// Speech to text, in the browser, in the background. Free: no key, no upload.
import { pipeline } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3';

const MODEL = 'Xenova/whisper-base.en';
const RATE = 16000, SLICE = 28; // seconds per piece

let asr = null; // the speech tool: loaded once, then kept for the next video

self.onmessage = async e => {
  try {
    const audio = e.data.audio;
    postMessage({ type: 'loading' });
    if (!asr) {
      try {
        if (!self.navigator.gpu) throw new Error('no gpu');
        asr = await pipeline('automatic-speech-recognition', MODEL, { device: 'webgpu' });
      } catch {
        asr = await pipeline('automatic-speech-recognition', MODEL);
      }
    }
    const total = audio.length / RATE;
    for (let off = 0; off < total; off += SLICE) {
      const piece = audio.subarray(Math.floor(off * RATE), Math.floor(Math.min(total, off + SLICE) * RATE));
      const out = await asr(piece, { return_timestamps: true });
      const lines = (out.chunks || [])
        .map(c => ({ start: off + (c.timestamp[0] ?? 0), end: off + (c.timestamp[1] ?? c.timestamp[0] ?? 0), text: c.text.trim() }))
        .filter(l => l.text && !/^\[.*\]$/.test(l.text));
      postMessage({ type: 'lines', lines, done: Math.min(1, (off + SLICE) / total) });
    }
    postMessage({ type: 'done' });
  } catch (err) {
    postMessage({ type: 'error', message: String(err?.message || err) });
  }
};
