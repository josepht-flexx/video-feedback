// Measures the sound of the video: how loud it is overall (LUFS, the unit streaming sites use) and how loud
// each tenth of a second is. src/checks.js turns these numbers into flags.

// The "K-weighting" filter from the loudness standard (ITU-R BS.1770), worked out for this sound's sample rate.
// It is two small filters in a row: one lifts the highs a little, one removes the deep rumble.
function kFilters(rate) {
  const shelf = (() => {
    const K = Math.tan((Math.PI * 1681.974450955533) / rate), Q = 0.7071752369554196;
    const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416, a0 = 1 + K / Q + K * K;
    return { b0: (Vh + (Vb * K) / Q + K * K) / a0, b1: (2 * (K * K - Vh)) / a0, b2: (Vh - (Vb * K) / Q + K * K) / a0, a1: (2 * (K * K - 1)) / a0, a2: (1 - K / Q + K * K) / a0 };
  })();
  const highpass = (() => {
    const K = Math.tan((Math.PI * 38.13547087602444) / rate), Q = 0.5003270373238773, a0 = 1 + K / Q + K * K;
    return { b0: 1, b1: -2, b2: 1, a1: (2 * (K * K - 1)) / a0, a2: (1 - K / Q + K * K) / a0 };
  })();
  return [shelf, highpass];
}

const STEP = 0.1; // seconds per slice

// buf = the decoded sound (an AudioBuffer). Gives back:
//   lufs   overall loudness, or null if there is no sound at all
//   levels how loud each 0.1 second is, in dB (0 = as loud as it can go, -100 = nothing)
export function measureAudio(buf) {
  const rate = buf.sampleRate, hop = Math.round(STEP * rate), slices = Math.floor(buf.length / hop);
  const chans = Math.min(2, buf.numberOfChannels);
  const weighted = new Float64Array(slices), plain = new Float64Array(slices);
  for (let c = 0; c < chans; c++) {
    const x = buf.getChannelData(c), [f1, f2] = kFilters(rate);
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0, c1 = 0, c2 = 0, d1 = 0, d2 = 0; // what each filter remembers
    for (let s = 0; s < slices; s++) {
      let sumW = 0, sumP = 0;
      for (let i = s * hop, end = i + hop; i < end; i++) {
        const v = x[i];
        const y = f1.b0 * v + f1.b1 * a1 + f1.b2 * a2 - f1.a1 * b1 - f1.a2 * b2; a2 = a1; a1 = v; b2 = b1; b1 = y;
        const z = f2.b0 * y + f2.b1 * c1 + f2.b2 * c2 - f2.a1 * d1 - f2.a2 * d2; c2 = c1; c1 = y; d2 = d1; d1 = z;
        sumW += z * z; sumP += v * v;
      }
      weighted[s] += sumW / hop; plain[s] += sumP / hop / chans;
    }
  }
  // Loudness of every 0.4 second block (blocks overlap by three quarters), then the standard's two gates:
  // drop blocks that are near silent, then drop blocks much quieter than the rest.
  const blocks = [];
  for (let s = 0; s + 4 <= slices; s++) blocks.push((weighted[s] + weighted[s + 1] + weighted[s + 2] + weighted[s + 3]) / 4);
  const lufsOf = power => -0.691 + 10 * Math.log10(power);
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
  let kept = blocks.filter(p => p > 0 && lufsOf(p) > -70), lufs = null;
  if (kept.length) {
    const gate = lufsOf(mean(kept)) - 10;
    kept = kept.filter(p => lufsOf(p) > gate);
    if (kept.length) lufs = lufsOf(mean(kept));
  }
  const levels = new Float32Array(slices);
  for (let s = 0; s < slices; s++) levels[s] = plain[s] > 0 ? Math.max(-100, 10 * Math.log10(plain[s])) : -100;
  return { lufs, levels, step: STEP };
}
