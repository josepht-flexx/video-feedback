// The Transcript tab, and working out what is being said at a note (for the PDF).
import { $, fmt, esc, icon, emptyBox } from '../shared.js';
import { parseSubs } from '../analyze.js';
import { get, set, on } from './store.js';
import { go } from './player.js';
import { startSteps, setStep, finishSteps, runSpeech } from './checklist.js';

const box = $('#tab-transcript');

function transcriptHtml() {
  const s = get();
  const head = `<div class="bar2">
      <button id="btnSpeech" ${s.speechBusy ? 'disabled' : ''}>${icon('talk', 16)} ${s.speechBusy ? 'Transcribing…' : s.transcript.length ? 'Transcribe again' : 'Transcribe now (free)'}</button>
      <label class="btn">${icon('file', 16)} Load subtitle file<input type="file" id="subFile" accept=".srt,.vtt,.txt" hidden></label>
    </div>`;
  if (!s.transcript.length) return head + emptyBox('talk', s.speechBusy ? 'Transcript is loading…' : 'No transcript yet', `<p>${s.speechBusy ? 'It runs after the scenes are found and fills in here, under the video and on each scene.' : 'Transcribing is free and runs on your computer. If you already have a subtitle file (.srt or .vtt) you can load that instead.'}</p>`);
  return head + s.transcript.map(l => `<p class="line" data-t="${l.start}"><b>${fmt(l.start, false)}</b> ${esc(l.text)}</p>`).join('');
}
export function renderTranscript() { box.innerHTML = transcriptHtml(); }

function bindTranscript() {
  box.addEventListener('click', e => {
    if (e.target.closest('#btnSpeech')) {
      const run = get().run;
      startSteps(['speech']);
      return runSpeech().then(() => setStep('speech', 'done'), err => { console.error(err); setStep('speech', 'fail', err.message); }).then(() => { if (run === get().run) finishSteps(); });
    }
    const l = e.target.closest('.line'); if (l) go(+l.dataset.t);
  });
  box.addEventListener('change', async e => {
    if (e.target.id !== 'subFile' || !e.target.files[0]) return;
    set({ transcript: parseSubs(await e.target.files[0].text()) });
  });
}
bindTranscript();
on('transcriptChanged', renderTranscript);
on('videoLoaded', renderTranscript);

// What is being said at a note. A range gets everything said inside it. A single moment gets the sentence
// being said there: from that line on until a sentence ends, or about 10 seconds, whichever comes first.
export function saidAt(n) {
  const L = get().transcript;
  if (!L.length) return '';
  if (n.end > n.start + 0.5) return L.filter(l => l.end > n.start && l.start < n.end).map(l => l.text).join(' ');
  let i = L.findIndex(l => l.end > n.start);
  if (i < 0 || L[i].start > n.start + 10) return '';
  const out = [], from = L[i].start;
  for (; i < L.length && L[i].start < Math.max(n.start, from) + 10; i++) { out.push(L[i].text); if (/[.!?]["')]?$/.test(L[i].text.trim())) break; }
  return out.join(' ');
}
