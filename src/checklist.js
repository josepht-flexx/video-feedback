// The checklist at the top of the right panel, and the background work it reports on:
// splitting the video into scenes, reading on-screen text, checking for flags and transcribing speech.
import { $, icon, plural } from '../shared.js';
import { scanScenes, readScenes, prepareReaders, transcribe } from '../analyze.js';
import { get, set } from './store.js';
import { measureAudio } from './audio.js';

// ======================= THE CHECKLIST =======================
const STEP_LABEL = { scenes: 'Split into scenes', text: 'Read on-screen text', flags: 'Check for flags', speech: 'Transcribe speech' };
let steps = {}, stepsTimer = null;
// One row per step that is switched on.
export function startSteps(ids) {
  clearTimeout(stepsTimer);
  steps = Object.fromEntries(ids.map(id => [id, 'wait']));
  const box = $('#steps');
  box.classList.remove('closing'); box.style.height = '';
  box.hidden = !ids.length;
  box.innerHTML = ids.map(id => `<div class="step wait" data-step="${id}"><svg class="ring" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M6 10.4l2.7 2.7L14 7.6"/></svg><span>${STEP_LABEL[id]}</span><small></small></div>`).join('') + `<p class="stdone" hidden></p>`;
}
// state: wait, run, done or fail. note: "42%", "scene 3 of 12", or a short reason when it failed.
export function setStep(id, state, note = '') {
  const row = $(`#steps [data-step="${id}"]`);
  if (!row) return;
  if (steps[id] !== state) { steps[id] = state; row.className = 'step ' + state; }
  const small = row.lastElementChild;
  if (small.textContent !== note) small.textContent = note;
}
export function finishSteps() {
  const s = get();
  for (const id in steps) if (steps[id] === 'wait' || steps[id] === 'run') setStep(id, 'fail', 'Did not run');
  const failed = Object.values(steps).includes('fail');
  const counts = [s.opts.scenes && plural(s.scenes.length, 'scene'), s.opts.flags && plural(s.flags.length, 'flag')].filter(Boolean).join(', ');
  const box = $('#steps'), line = $('#steps .stdone');
  line.textContent = (failed ? 'Finished, but not everything worked' : 'Ready') + (counts ? ' · ' + counts : '');
  line.hidden = false;
  if (failed) { // stays until closed, so the reason can be read
    line.insertAdjacentHTML('beforeend', ` <button title="Close" aria-label="Close">${icon('x', 14)}</button>`);
    line.lastElementChild.onclick = () => (box.hidden = true);
    return;
  }
  clearTimeout(stepsTimer);
  stepsTimer = setTimeout(() => { // fold the checklist away
    box.style.height = box.offsetHeight + 'px';
    box.offsetHeight; // lets the browser see the starting height
    box.classList.add('closing');
    stepsTimer = setTimeout(() => { box.hidden = true; box.classList.remove('closing'); box.style.height = ''; }, 350);
  }, 2000);
}

// ======================= THE BACKGROUND WORK =======================
// Scenes arrive in bursts, so the page is told at most every 0.4 seconds.
let scenesTimer = null;
function scenesSoon() {
  if (scenesTimer) return;
  scenesTimer = setTimeout(() => { scenesTimer = null; set({ scenes: get().scenes }); }, 400);
}

export async function runAnalysis() {
  const s = get(), run = s.run, alive = () => run === s.run, o = s.opts;
  const pct = p => Math.round(p * 100) + '%';
  const step = (...a) => { if (alive()) setStep(...a); };
  const reading = [o.ocr && 'text', o.flags && 'flags'].filter(x => x && o.scenes);
  startSteps([o.scenes && 'scenes', ...reading, o.speech && 'speech'].filter(Boolean));
  Object.assign(s, { audio: o.speech ? undefined : null, speechDone: !o.speech });
  try {
    // Warm up the text readers while the scenes are being found.
    const prep = o.scenes && (o.ocr || o.flags) ? prepareReaders(o.flags) : null;
    prep?.catch(() => {});
    if (o.speech) set({ speechBusy: true, transcript: s.transcript }); // the transcript runs last, so say it is on its way
    if (o.scenes) {
      step('scenes', 'run');
      const result = await scanScenes({
        file: s.file, url: s.url, vw: s.vw, vh: s.vh, duration: s.duration, sensitivity: o.sens, alive,
        onProgress: p => step('scenes', 'run', `${pct(p)} · ${s.scenes.length} found`),
        onScene: scene => { s.scenes.push(scene); scenesSoon(); },
        onRestart: () => { s.scenes.length = 0; scenesSoon(); },
      });
      if (!alive()) return;
      if (!result) throw new Error('The scene scan gave nothing back');
      s.scan = result; s.scanDone = true; scenesSoon();
      step('scenes', 'done', `${s.scenes.length} found`);
    }
    // Reading the text and checking for flags happen in one pass over the scenes.
    if (reading.length && !s.scenes.length) reading.forEach(id => step(id, 'fail', 'No scenes to look at'));
    else if (reading.length) {
      const all = (state, note) => reading.forEach(id => step(id, state, note));
      all('run', 'Getting ready…');
      try {
        const info = await readScenes({
          url: s.url, scenes: s.scenes, wantFlags: o.flags, prep, alive,
          onProgress: p => {
            if (!alive()) return;
            s.read.done = Math.round(p * s.scenes.length); scenesSoon(); // the Flags tab shows "Checking… k of n"
            all('run', `scene ${Math.max(1, s.read.done)} of ${s.scenes.length}`);
          },
          onUpdate: scenesSoon,
        });
        if (alive()) { s.read.ok = true; s.read.faces = info.faces; }
        all('done');
      } catch (e) { console.error(e); all('fail', 'Could not read the scenes'); }
    }
    if (!alive()) return;
    set({ flagsDone: true, scenes: s.scenes }); // the checks are over; only the transcript may still be running
    if (o.speech) await runSpeech(alive).then(() => step('speech', 'done'), e => { console.error(e); step('speech', 'fail', e.message); });
    if (!alive()) return;
  } catch (e) {
    console.error(e);
    if (!alive()) return;
    for (const id in steps) if (steps[id] === 'run') setStep(id, 'fail', 'Something went wrong. You can still add notes');
  }
  set({ flagsDone: true, scenes: s.scenes }); // so the count in the summary is right
  finishSteps();
}

export async function runSpeech(alive = (r => () => r === get().run)(get().run)) {
  const s = get();
  // audio: undefined = not measured yet, null = the video has no sound that could be read.
  Object.assign(s, { audio: undefined, speechDone: false });
  set({ speechBusy: true, transcript: [] });
  try {
    await transcribe({
      file: s.file, alive,
      onAudio: sound => { if (alive()) s.audio = measureAudio(sound); },
      onProgress: (p, text) => { if (alive()) setStep('speech', 'run', p ? Math.round(p * 100) + '%' : text); },
      onLines: lines => { s.transcript.push(...lines); set({ transcript: s.transcript }); },
    });
  } finally {
    if (alive()) { s.audio ??= null; s.speechDone = true; } // the sound and speech checks can give their answer now
    set({ speechBusy: false, transcript: s.transcript });
  }
}
