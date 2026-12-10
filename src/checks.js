// The automatic checks behind the Flags tab. analyze.js and audio.js measure the video; this file decides what is
// worth a flag. Every limit is in CONFIG, so tuning a check means changing one number here.
import { fmt } from '../shared.js';

// ======================= SETTINGS: every limit, in one place =======================
export const CONFIG = {
  // Which read words are trusted enough to judge: how sure the text reader was (0 to 100) and how many letters.
  trust: { sure: 80, letters: 4 },
  // 1. Words that mean someone forgot to fill in the real text.
  placeholder: { words: ['lorem ipsum', 'lorem', 'tbd', 'xxx', '[name]', 'title here', 'your text here', 'placeholder'] },
  // 2. Words printed across unlicensed stock footage.
  // A watermark is faint, so it is often only half read: these match anywhere inside the text, spaces ignored.
  watermark: { words: ['shutterst', 'getty', 'adobestock', 'istock', 'preview'] },
  // 3. Capital letters must be at least this share of the picture's height (1.3% is about 14 pixels at 1080p).
  small: { minHeight: 0.013, minHeightVertical: 0.03 },
  // 4. Text must stay up at least minSeconds, and no faster than maxWordsPerSecond.
  readTime: { maxWordsPerSecond: 3, minSeconds: 1.5 },
  // 5. On a vertical video, the bottom and right strips are covered by the phone app's own buttons.
  // The right strip only counts from rightFromTop down (the buttons sit in the lower part); set it to 0 for the whole height.
  phoneButtons: { bottom: 0.20, right: 0.15, rightFromTop: 0.4, verticalFrom: 1.5 }, // verticalFrom = height divided by width
  // 6. A picture that only lasts this many frames is a glitch.
  glitch: { maxFrames: 2, framesPerSecond: 30 },
  // 7. Text may cover at most this share of a face.
  face: { maxCover: 0.10 },
  // 8. Text must stand out from what is behind it by at least this ratio (4.5 is the usual reading standard).
  contrast: { minRatio: 4.5 },
  // 9. Text must stay this far in from every edge.
  safeArea: { margin: 0.05 },
  // 10. The last few seconds need one of these words, or a web address.
  callToAction: { lastSeconds: 8, words: ['visit', 'book', 'call', 'try', 'learn', 'demo', 'contact', 'sign up', 'subscribe', 'download', 'get started', 'schedule', 'request'] },
  // 11. Overall loudness, in LUFS.
  loudness: { target: -14, tolerance: 2 },
  // 12. Speech faster than this, kept up for this long.
  fastTalk: { maxWordsPerMinute: 170, forSeconds: 10, pauseSeconds: 1.5 },
  // 13. A shot where nothing changes for longer than this.
  heldShot: { maxSeconds: 8 },
  // 14. The share of pixels right around a word that sit on an edge.
  busy: { maxEdges: 0.25 },
  // 15. A scene less sharp than this share of the video's usual sharpness.
  soft: { minShare: 0.40, minScenes: 4 },
  // 16. Letters and spaces in one line of text.
  longLines: { maxCharacters: 42 },
  // 17. Text that is gone again this quickly.
  flash: { minSeconds: 0.7 },
  // 18. Two scenes count as the same footage when their pictures differ by less than maxDifference (0 to 255).
  // sameShotShare: when this much of the picture is unchanged, it is still the same shot (say, with a caption added).
  repeat: { maxDifference: 7, minSecondsApart: 5, maxWordsOnScreen: 3, minBrightness: 25, sameShotShare: 0.7 },
  // 19. Quieter than this, for at least this long, away from the very start and end.
  silence: { quietBelowDb: -50, forSeconds: 2 },
  // 20. Shots shorter than this on average, over this many seconds.
  fastCuts: { minSecondsPerShot: 0.8, overSeconds: 5 },
  // 21. A caption may show this long before or after its words are spoken.
  // On-screen text counts as a caption when minMatch of its words are in a spoken line. The check only runs when
  // at least minShareOfSpeech of the spoken lines are shown as captions.
  // at least minCaptions pieces of text match the speech, covering at least minShareOfSpeech of the spoken lines.
  captions: { maxSecondsOff: 0.5, minWords: 3, minMatch: 0.7, minCaptions: 2, minShareOfSpeech: 0.5 },
  // 22. Text sizes closer than sameWithin (1.25 = 25%) count as one size. A size counts once it is used minUses times.
  textSizes: { maxSizes: 4, sameWithin: 1.25, minUses: 1 },
  // Also checked: one piece of text sitting on top of another.
  overlap: { minShare: 0.5 },
};

// ======================= THE LIST OF CHECKS: name and fix tip =======================
export const CHECKS = [
  { id: 'placeholder', name: 'Placeholder text left in', tip: 'Replace the placeholder text.' },
  { id: 'watermark', name: 'Stock watermark', tip: 'Use the licensed clip; this one has a watermark.' },
  { id: 'small', name: 'Text too small to read', tip: 'Make this text bigger: at least 1/25 of the screen height.' },
  { id: 'readTime', name: 'Not on screen long enough to read', tip: 'Hold this text longer, or cut words.' },
  { id: 'phone', name: 'Text under phone app buttons', tip: "Move this text up and left so likes and captions don't cover it." },
  { id: 'glitch', name: 'Split-second glitch', tip: 'Remove this stray frame.' },
  { id: 'face', name: 'Text over a face', tip: 'Move the text off the face.' },
  { id: 'contrast', name: 'Low contrast text', tip: 'Add a shadow, a dark band behind the text, or change its colour.' },
  { id: 'edge', name: 'Text outside the title-safe area', tip: 'Move this text in from the edge.' },
  { id: 'cta', name: 'No call to action at the end', tip: 'End with one clear next step.' },
  { id: 'loud', name: 'Volume off target', tip: 'Normalise the mix to about \u221214 LUFS.' },
  { id: 'fastTalk', name: 'Talking too fast', tip: 'Slow the voiceover or cut words.' },
  { id: 'static', name: 'Shot held too long', tip: 'Trim or add movement here.' },
  { id: 'busy', name: 'Text over a busy background', tip: 'Put a soft band or blur behind the text.' },
  { id: 'soft', name: 'Soft or low-resolution clip', tip: 'Swap for a sharper clip.' },
  { id: 'longLines', name: 'Lines too long', tip: 'Break this into two shorter lines.' },
  { id: 'flash', name: 'Text flashes on and off', tip: 'Let this text stay up, or remove it.' },
  { id: 'repeat', name: 'Same footage used twice', tip: 'Swap one of these for different footage.' },
  { id: 'silence', name: 'Dead silence', tip: 'Add music or tighten this gap.' },
  { id: 'fastCuts', name: 'Cuts too fast to follow', tip: 'Slow this part down so viewers can follow.' },
  { id: 'captions', name: 'Captions out of sync', tip: 'Re-sync captions.' },
  { id: 'sizes', name: 'Too many text styles', tip: 'Use 2\u20133 text sizes across the whole video.' },
  { id: 'overlap', name: 'Text on top of other text', tip: 'Move one of them so both can be read.' },
  { id: 'black', name: 'Black frame', tip: 'Check the black screen is on purpose.' },
  { id: 'res', name: 'Picture size changes', tip: 'Export every clip at the same size.' },
];
const BY_ID = Object.fromEntries(CHECKS.map(c => [c.id, c]));

// ======================= SMALL HELPERS =======================
const letters = t => t.replace(/[^A-Za-z0-9]/g, '');
const tokens = t => t.toLowerCase().replace(/['\u2019]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
const quote = list => '\u201c' + [...new Set(list)].slice(0, 4).join(', ') + '\u201d';
const short = (t, n = 48) => (t.length > n ? t.slice(0, n - 1).trimEnd() + '\u2026' : t);
const around = list => ({ x1: Math.min(...list.map(b => b.x1)), y1: Math.min(...list.map(b => b.y1)), x2: Math.max(...list.map(b => b.x2)), y2: Math.max(...list.map(b => b.y2)) });
const area = b => Math.max(0, b.x2 - b.x1) * Math.max(0, b.y2 - b.y1);
const shared = (a, b) => area({ x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), x2: Math.min(a.x2, b.x2), y2: Math.min(a.y2, b.y2) });
const secs = n => `${n >= 10 ? Math.round(n) : n.toFixed(1)} seconds`;
// Whole words or phrases from a list, in any letter case, with any spacing.
const wordFinder = list => new RegExp('(?<![a-z0-9])(' + list.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ +/g, '\\s*')).join('|') + ')(?![a-z0-9])', 'i');
const WEB_ADDRESS = /(https?:|www\.|[a-z0-9-]+\.(com|io|co|net|org|ai|app|us|uk)(?![a-z]))/i;
// Joins stretches of time that touch or overlap. Each stretch is { t, end, ... }; the first one's details are kept.
function joined(list) {
  const out = [];
  for (const x of [...list].sort((a, b) => a.t - b.t)) {
    const last = out[out.length - 1];
    if (last && x.t <= last.end + 0.01) last.end = Math.max(last.end, x.end); else out.push({ ...x });
  }
  return out;
}

// ======================= HOW LONG EACH PIECE OF TEXT STAYS ON SCREEN =======================
// Text is read once per scene. A piece of text that is in the same place, with the same words, on scenes in a row
// is one "run": it starts with the first of those scenes and ends when the last one does.
function textRuns(scenes, duration, C) {
  const runs = [];
  let open = [];
  const sameText = (a, b) => {
    const both = a.filter(w => b.includes(w)).length;
    return both > 0 && (both === Math.min(a.length, b.length) || both / new Set([...a, ...b]).size >= 0.6); // one holds the other (text that builds up), or nearly the same
  };
  const samePlace = (a, b) => Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1) > 0.5 * Math.min(a.y2 - a.y1, b.y2 - b.y1) && Math.min(a.x2, b.x2) > Math.max(a.x1, b.x1);
  scenes.forEach((sc, i) => {
    const end = scenes[i + 1]?.t ?? duration, seen = new Set();
    for (const b of sc.blocks || []) {
      const words = tokens(b.text);
      if (b.sure < C.trust.sure || !words.length) continue;
      let run = open.find(r => !seen.has(r) && samePlace(r.box, b) && sameText(r.words, words));
      if (run) { run.end = end; run.box = b; if (words.length > run.words.length) { run.words = words; run.text = b.text; } }
      else { run = { start: sc.t, end, text: b.text, words, box: b, size: b.size, image: sc.image }; runs.push(run); }
      run.missed = 0; seen.add(run);
    }
    // The text reader sometimes misses a line on one scene; a run survives one miss.
    open = open.filter(r => !seen.has(r) && ++r.missed <= 1).concat([...seen]);
  });
  return runs;
}

// ======================= RUN EVERY CHECK =======================
// s = everything known about the video (the store's state). Gives back the flags, and for each check whether it
// ran ('ok'), is still waiting for its numbers ('wait') or could not run on this video ('skip', with why).
export function runChecks(s, C = CONFIG) {
  const { scenes, duration } = s, flags = [], status = {};
  // The sensitivity slider (1 to 9; 9 = the limits exactly as written above). Lower settings give every limit some slack.
  const slack = 1 + (9 - (s.opts.sens ?? 9)) * 0.06;
  const over = (value, limit) => value > limit * slack;   // "flag when more than"
  const under = (value, limit) => value < limit / slack;  // "flag when less than"
  const sceneEnd = i => scenes[i + 1]?.t ?? duration;
  const imageAt = t => { let best = scenes[0]; for (const sc of scenes) if (sc.t <= t + 0.01) best = sc; return best?.image || ''; };
  const add = (id, t, end, found, more = {}) => {
    const c = BY_ID[id], f = { kind: id, label: c.name, tip: c.tip, found: found || '', detail: (found ? found + ' ' : '') + c.tip, t, end: Math.max(t, end), image: more.image ?? imageAt(t), box: more.box, whole: more.whole, key: id + '@' + t.toFixed(1) };
    flags.push(f);
    return f;
  };
  const ok = id => { status[id] = { state: 'ok' }; };
  const wait = id => { status[id] = { state: 'wait' }; };
  const skip = (id, why) => { status[id] = { state: 'skip', why }; };
  const vertical = s.vh / s.vw >= C.phoneButtons.verticalFrom;

  // ---------- checks that need the scenes ----------
  const sceneChecks = ['glitch', 'static', 'soft', 'repeat', 'fastCuts', 'black', 'res'];
  if (!s.scanDone) sceneChecks.forEach(wait);
  else {
    sceneChecks.forEach(ok);
    // One flag per stretch: the same problem on scenes in a row is listed once.
    const perScene = (id, pick) => {
      let last = null;
      scenes.forEach((sc, i) => {
        const found = pick(sc, i);
        if (found == null) last = null;
        else if (last) last.end = sceneEnd(i);
        else last = add(id, sc.t, sceneEnd(i), found, { image: sc.image });
      });
    };
    // 6. Glitch
    if (!s.scan?.exact) skip('glitch', 'this kind of file cannot be read frame by frame');
    else for (const g of s.scan.glitches) {
      const n = Math.max(1, Math.round(g.dur * C.glitch.framesPerSecond));
      if (n <= C.glitch.maxFrames) add('glitch', g.t, g.t + g.dur, `A different picture shows for ${n} frame${n > 1 ? 's' : ''}.`, { image: g.image });
    }
    // 13. Shot held too long
    perScene('static', (sc, i) => (over(sceneEnd(i) - sc.t, C.heldShot.maxSeconds) ? `Nothing changes on screen for ${secs(sceneEnd(i) - sc.t)}.` : null));
    // 15. Soft clip: much less sharp than is normal for this video
    const qs = scenes.map(sc => sc.q).filter(q => q != null).sort((a, b) => a - b);
    if (qs.length < C.soft.minScenes) skip('soft', 'not enough detailed scenes to compare');
    else perScene('soft', sc => (sc.q != null && under(sc.q, qs[qs.length >> 1] * C.soft.minShare) ? 'This part looks softer than the rest.' : null));
    // 18. Same footage twice. Slides full of text repeat on purpose, so only pictures with little text count.
    const wordsOn = sc => (sc.text || '').split(/\s+/).filter(w => w.length > 2).length;
    const samePicture = (a, b) => {
      if (!a || !b) return false;
      let d = 0, lum = 0;
      for (let i = 0; i < a.length; i++) { d += Math.abs(a[i] - b[i]); lum += a[i]; }
      return lum / a.length > C.repeat.minBrightness && under(d / a.length, C.repeat.maxDifference);
    };
    // The same shot with a caption or title added: most of the picture is unchanged.
    const sameBehind = (a, b) => {
      if (!a || !b) return false;
      let same = 0;
      for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) < 12) same++;
      return same / a.length > C.repeat.sameShotShare;
    };
    scenes.forEach((sc, i) => {
      if (wordsOn(sc) > C.repeat.maxWordsOnScreen) return;
      const j = scenes.findIndex((e, k) => k < i - 1 && sc.t - e.t >= C.repeat.minSecondsApart && wordsOn(e) <= C.repeat.maxWordsOnScreen && samePicture(e.sig, sc.sig));
      const first = scenes[j];
      // Something else must have been shown in between: one long shot where only a caption comes and goes is not a repeat.
      if (first && scenes.slice(j + 1, i).some(e => !samePicture(e.sig, sc.sig) && !sameBehind(e.sig, sc.sig))) add('repeat', sc.t, sceneEnd(i), `Looks the same as the clip at ${fmt(first.t, false)}.`, { image: sc.image });
    });
    // 20. Cuts too fast
    // Counts hard cuts when the file could be read frame by frame, otherwise scene changes.
    const W = C.fastCuts.overSeconds, fast = [], cutTimes = s.scan?.exact ? [0, ...s.scan.hardCuts] : scenes.map(sc => sc.t);
    cutTimes.forEach(t => {
      if (t + W > duration) return;
      const shots = cutTimes.filter(e => e >= t && e < t + W).length;
      if (under(W / shots, C.fastCuts.minSecondsPerShot)) fast.push({ t, end: t + W, shots });
    });
    for (const x of joined(fast)) add('fastCuts', x.t, x.end, `${x.shots} shots in ${W} seconds.`);
    // Black frame, and a change of picture size
    perScene('black', sc => (sc.black ? 'The screen is black here.' : null));
    for (const z of (s.scan?.sizes || []).slice(1)) add('res', z.t, z.t, `The picture switches to ${z.size}.`);
  }

  // ---------- checks that need the text on screen ----------
  const textChecks = ['placeholder', 'watermark', 'small', 'readTime', 'phone', 'face', 'contrast', 'edge', 'busy', 'longLines', 'flash', 'sizes', 'overlap'];
  const readFailed = s.flagsDone && !s.read.ok;
  if (readFailed) textChecks.forEach(id => skip(id, 'the text on screen could not be read'));
  else textChecks.forEach(s.read.ok ? ok : wait);
  if (!vertical) skip('phone', 'only for vertical videos');
  if (s.read.ok && !s.read.faces) skip('face', 'the face finder could not load');
  if (!readFailed) {
    const trusted = sc => sc.words.filter(w => w.sure >= C.trust.sure && letters(w.text).length >= C.trust.letters);
    // One flag per stretch of scenes in a row with the same problem. pick gives the words at fault (or nothing).
    const perScene = (id, pick) => {
      let last = null;
      scenes.forEach((sc, i) => {
        const hit = sc.read ? pick(sc) : null, list = hit?.words || hit;
        if (!list?.length) last = null;
        else if (last) last.end = sceneEnd(i);
        else last = add(id, sc.t, sceneEnd(i), hit.found || quote(list.map(w => w.text)), { image: sc.image, box: around(list) });
      });
    };
    // 1 and 2. Placeholder text, stock watermark: look for the words line by line.
    const inside = list => ({ test: text => { const t = text.toLowerCase().replace(/[^a-z0-9]/g, ''); return list.some(w => t.includes(w)); } });
    for (const [id, finder] of [['placeholder', wordFinder(C.placeholder.words)], ['watermark', inside(C.watermark.words)]]) {
      perScene(id, sc => {
        const lines = {};
        for (const w of sc.words) (lines[w.li] ||= []).push(w);
        const hits = Object.values(lines).filter(ws => finder.test(ws.map(w => w.text).join(' ')));
        return hits.length ? { words: hits.flat(), found: quote(hits.map(ws => short(ws.map(w => w.text).join(' ')))) } : null;
      });
    }
    // 3. Too small
    const minCap = vertical ? C.small.minHeightVertical : C.small.minHeight;
    perScene('small', sc => trusted(sc).filter(w => under(w.cap, minCap)));
    // 5. Under the phone app's buttons (vertical video only)
    if (vertical) perScene('phone', sc => trusted(sc).filter(w => w.y2 > 1 - C.phoneButtons.bottom / slack || (w.x2 > 1 - C.phoneButtons.right / slack && w.y2 > C.phoneButtons.rightFromTop)));
    // 7. Over a face: add up how much of each face is under text
    perScene('face', sc => (sc.faces || []).flatMap(face => {
      const on = sc.words.filter(w => shared(w, face) > 0);
      return over(on.reduce((sum, w) => sum + shared(w, face), 0) / area(face), C.face.maxCover) ? on : [];
    }));
    // 8. Low contrast
    perScene('contrast', sc => trusted(sc).filter(w => w.contrast != null && under(w.contrast, C.contrast.minRatio)));
    // 9. Outside the title-safe area
    const m = C.safeArea.margin / slack;
    perScene('edge', sc => trusted(sc).filter(w => w.x1 < m || w.y1 < m || w.x2 > 1 - m || w.y2 > 1 - m));
    // 14. Busy background
    perScene('busy', sc => trusted(sc).filter(w => w.busy != null && over(w.busy, C.busy.maxEdges)));
    // 16. Lines too long
    perScene('longLines', sc => {
      const long = (sc.blocks || []).filter(b => b.sure >= C.trust.sure && over(b.text.length, C.longLines.maxCharacters));
      return long.length ? { words: long, found: `${quote([short(long[0].text)])} is ${long[0].text.length} characters.` } : null;
    });
    // Text on top of other text
    perScene('overlap', sc => { const ws = trusted(sc); return ws.filter(a => ws.some(b => b.li !== a.li && shared(a, b) > C.overlap.minShare * Math.min(area(a), area(b)))); });

    // 4, 17, 22. These need to know how long each piece of text stays up, so they wait until every scene is read.
    if (s.read.ok) {
      const runs = textRuns(scenes, duration, C);
      s.textRuns = runs; // kept for the captions check below
      for (const r of runs) {
        const dur = r.end - r.start, said = quote([short(r.text)]), more = { image: r.image, box: around([r.box]) };
        if (under(dur, C.flash.minSeconds)) add('flash', r.start, r.end, `${said} is only up for ${secs(dur)}.`, more);
        else if (under(dur, C.readTime.minSeconds)) add('readTime', r.start, r.end, `${said} is only up for ${secs(dur)}.`, more);
      }
      // Reading speed: every line that comes and goes together is read together, so their words are added up.
      const together = {};
      for (const r of runs) if (!under(r.end - r.start, C.readTime.minSeconds)) (together[r.start.toFixed(1) + '|' + r.end.toFixed(1)] ||= []).push(r);
      for (const list of Object.values(together)) {
        const r = list[0], dur = r.end - r.start, n = list.reduce((sum, x) => sum + x.words.length, 0);
        if (over(n / dur, C.readTime.maxWordsPerSecond)) add('readTime', r.start, r.end, `${quote([short(r.text)])}: ${n} words in ${secs(dur)}.`, { image: r.image, box: around(list.map(x => x.box)) });
      }
      // 22. Text sizes: sort them, then every jump of more than 25% starts a new size.
      const sizes = runs.map(r => r.size).filter(x => x > 0).sort((a, b) => a - b), groups = [];
      for (const x of sizes) { const g = groups[groups.length - 1]; if (g && x <= g.from * C.textSizes.sameWithin) g.n++; else groups.push({ from: x, n: 1 }); }
      const used = groups.filter(g => g.n >= C.textSizes.minUses).length;
      if (over(used, C.textSizes.maxSizes)) add('sizes', 0, duration, `About ${used} different text sizes are used.`, { whole: true });
    }
  }

  // ---------- checks that need the sound or the speech ----------
  const soundChecks = ['loud', 'silence'], speechChecks = ['fastTalk', 'captions'];
  if (!s.speechDone) [...soundChecks, ...speechChecks, 'cta'].forEach(wait);
  else {
    // 11 and 19. Loudness and dead silence
    if (!s.audio || s.audio.lufs == null) soundChecks.forEach(id => skip(id, 'no sound in this video'));
    else {
      soundChecks.forEach(ok);
      const { lufs, levels, step } = s.audio;
      if (over(Math.abs(lufs - C.loudness.target), C.loudness.tolerance)) add('loud', 0, duration, `The mix is about ${lufs.toFixed(1).replace('-', '\u2212')} LUFS, which is too ${lufs > C.loudness.target ? 'loud' : 'quiet'}.`, { whole: true });
      for (let i = 0; i < levels.length; i++) {
        if (levels[i] >= C.silence.quietBelowDb) continue;
        let j = i;
        while (j < levels.length && levels[j] < C.silence.quietBelowDb) j++;
        if (i > 0 && j < levels.length && (j - i) * step >= C.silence.forSeconds * slack) add('silence', i * step, j * step, `No sound for ${secs((j - i) * step)}.`); // i > 0 and j < the end: only mid-video
        i = j;
      }
    }
    // 12 and 21. Talking too fast, captions out of sync
    const lines = s.transcript.map(l => ({ ...l, words: tokens(l.text) })).filter(l => l.words.length);
    if (!lines.length) speechChecks.forEach(id => skip(id, 'no speech in this video'));
    else {
      ok('fastTalk');
      const quick = [];
      lines.forEach((first, i) => {
        let words = 0;
        for (let j = i; j < lines.length; j++) {
          if (j > i && lines[j].start - lines[j - 1].end > C.fastTalk.pauseSeconds) break; // a pause ends the stretch
          words += lines[j].words.length;
          const span = lines[j].end - first.start;
          if (span < C.fastTalk.forSeconds) continue;
          if (over((words / span) * 60, C.fastTalk.maxWordsPerMinute)) quick.push({ t: first.start, end: lines[j].end, rate: Math.round((words / span) * 60) });
          break;
        }
      });
      for (const x of joined(quick)) add('fastTalk', x.t, x.end, `About ${x.rate} words a minute.`);

      // The transcript's times are rough. The sound itself says when the voice really starts: the first moment
      // in the line that is nearly as loud as the line's loudest moment.
      const voiceStart = l => {
        const a = s.audio;
        if (!a?.levels) return l.start;
        const i0 = Math.max(0, Math.floor(l.start / a.step)), i1 = Math.min(a.levels.length, Math.ceil(l.end / a.step));
        let peak = -100;
        for (let i = i0; i < i1; i++) peak = Math.max(peak, a.levels[i]);
        for (let i = i0; i < i1; i++) if (a.levels[i] > peak - 15) return i * a.step;
        return l.start;
      };
      if (!s.read.ok) (readFailed ? skip : wait)('captions', 'the text on screen could not be read');
      else {
        // First find the on-screen text that repeats what is said. A video only "has captions" when a good share of
        // the spoken lines are shown that way; a title that happens to share words with the voiceover is not a caption.
        const late = [], shown = new Set();
        let captions = 0;
        for (const r of s.textRuns || []) {
          if (r.words.length < C.captions.minWords) continue;
          let best = null;
          for (const l of lines) {
            if (l.end < r.start - 5 || l.start > r.end + 5) continue;
            // How many of the caption's words are said, in the same order.
            let at0 = 0, inOrder = 0;
            for (const w of r.words) { const k = l.words.indexOf(w, at0); if (k >= 0) { inOrder++; at0 = k + 1; } }
            const hit = inOrder / r.words.length;
            if (hit < C.captions.minMatch || (best && hit <= best.hit)) continue;
            const at = l.words.indexOf(r.words.find(w => l.words.includes(w)));
            const from = voiceStart(l);
            best = { hit, line: l, spoken: from + (at / l.words.length) * (l.end - from) }; // about when the caption's first word is said
          }
          if (!best) continue;
          shown.add(best.line); captions++;
          const off = r.start - best.spoken;
          if (over(Math.abs(off), C.captions.maxSecondsOff)) late.push([r, off]);
        }
        if (captions < C.captions.minCaptions || shown.size / lines.length < C.captions.minShareOfSpeech) skip('captions', 'no captions found on screen');
        else {
          ok('captions');
          for (const [r, off] of late) add('captions', r.start, r.end, `${quote([short(r.text)])} shows about ${secs(Math.abs(off))} ${off > 0 ? 'after' : 'before'} it is said.`, { image: r.image, box: around([r.box]) });
        }
      }
    }
    // 10. Call to action: the text on screen and the speech in the last few seconds
    if (!s.read.ok && !readFailed) wait('cta');
    else {
      ok('cta');
      const from = Math.max(0, duration - C.callToAction.lastSeconds);
      const ending = scenes.filter((sc, i) => sceneEnd(i) > from).map(sc => sc.text || '').concat(s.transcript.filter(l => l.end > from).map(l => l.text)).join(' ');
      if (!wordFinder(C.callToAction.words).test(ending) && !WEB_ADDRESS.test(ending)) add('cta', from, duration, '');
    }
  }
  return { flags, status };
}
