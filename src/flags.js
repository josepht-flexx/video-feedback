// The Flags tab: lists what the automatic checks found. The checks themselves, and every limit they use, are in checks.js.
import { $, fmt, esc, icon, plural, emptyBox } from '../shared.js';
import { get, set, on } from './store.js';
import { video, go } from './player.js';
import { addNote } from './notes.js';
import { snap } from './messages.js';
import { CHECKS, runChecks } from './checks.js';

const box = $('#tab-flags');
const FLAG_ICON = {
  face: 'face', contrast: 'contrast', small: 'type', edge: 'grid', overlap: 'layers', static: 'clock', black: 'block', glitch: 'zap', soft: 'search', res: 'search', repeat: 'copy',
  placeholder: 'type', watermark: 'copy', readTime: 'clock', phone: 'grid', busy: 'contrast', longLines: 'type', flash: 'zap', fastCuts: 'zap', sizes: 'type', captions: 'clock', fastTalk: 'clock',
};
// The kind of note a flag turns into. Anything not listed becomes a "Fix text" note.
const NOTE_TYPE = {
  static: 'note', black: 'note', glitch: 'fixTransition', soft: 'replace', res: 'replace', repeat: 'replace', watermark: 'replace',
  cta: 'note', loud: 'note', fastTalk: 'note', silence: 'note', fastCuts: 'note', captions: 'note', sizes: 'note',
};

// ======================= WORKING OUT THE FLAGS =======================
let status = {}; // for each check: did it run, is it still waiting, or was it skipped (and why)
export function rebuildFlags() {
  const s = get();
  let flags = [];
  status = {};
  if (s.opts.flags) ({ flags, status } = runChecks(s));
  flags = flags.filter(f => !s.dismissed.has(f.key)).sort((a, b) => a.t - b.t);
  // Each scene remembers the flags that start in it (the Scenes tab shows a small flag on those).
  for (const sc of s.scenes) sc.flags = [];
  for (const f of flags) {
    if (f.whole) continue;
    let home = null;
    for (const sc of s.scenes) if (sc.t <= f.t + 0.01) home = sc;
    home?.flags.push(f);
  }
  set({ flags });
}

// ======================= THE FLAGS TAB =======================
const allDone = () => get().flagsDone && get().speechDone;
// The "what we check" list: every check by name, and whether it ran on this video.
function checkListHtml() {
  return `<ul class="checks">${CHECKS.map(c => {
    const st = status[c.id] || { state: 'wait' };
    if (st.state === 'ok') return `<li>${icon('check', 16)}<span>${esc(c.name)}</span></li>`;
    if (st.state === 'wait' && !allDone()) return `<li class="no"><span>${esc(c.name)} (still checking)</span></li>`;
    return `<li class="no"><span>${esc(c.name)} (skipped${st.why ? ': ' + esc(st.why) : ''})</span></li>`;
  }).join('')}</ul>`;
}
const whenLabel = f => (f.whole ? 'Whole video' : fmt(f.t, false) + (f.end - f.t >= 0.5 ? ' to ' + fmt(f.end, false) : ''));

function flagsHtml() {
  const s = get(), n = s.scenes.length;
  const checking = s.flagsDone ? 'Checking the sound and speech…' : `Checking… ${s.read.done} of ${n} scenes`, checked = `Checked ${plural(n, 'scene')}`;
  const head = allDone() ? checked : checking;
  if (!s.opts.flags) return emptyBox('flag', 'Flags are switched off', '<p>Automatic checks for things worth a second look.</p>');
  if (!s.flags.length) return emptyBox('flag', allDone() ? `${checked} · nothing flagged` : checking, checkListHtml());
  return `<div class="bar2"><p class="hint">${head}. These are automatic and can be wrong, so look before you add them.</p><span class="grow"></span><button data-act="all">${icon('plus', 16)} Add all as notes</button></div>` + s.flags.map((f, i) =>
    `<div class="flag" data-i="${i}">
      <img src="${f.image}" data-act="go" draggable="false">
      <div><b>${icon(FLAG_ICON[f.kind] || 'flag', 18)} ${esc(f.label)}</b><button class="ft" data-act="go" title="Jump to this spot">${whenLabel(f)}</button>
        ${f.found ? `<p class="found">${esc(f.found)}</p>` : ''}
        <p>${esc(f.tip)}</p>
        <div class="nrow small"><button data-act="note" class="primary">${icon('plus', 16)} Make it a note</button><button data-act="go">${icon('play', 14)} Show me</button><button data-act="x">${icon('x', 16)} Ignore</button></div>
      </div></div>`).join('') +
    `<details class="whatWeCheck"><summary>What we check</summary>${checkListHtml()}</details>`;
}
export function renderFlags() {
  $('#cFlags').textContent = get().flags.length;
  const open = box.querySelector('.whatWeCheck')?.open;
  box.innerHTML = flagsHtml();
  if (open) box.querySelector('.whatWeCheck')?.setAttribute('open', '');
}

function flagToNote(f, quiet) {
  const n = addNote(NOTE_TYPE[f.kind] || 'fixText', { start: f.t, end: f.end ?? f.t, text: `${f.label}. ${f.detail || ''}`, image: f.image, shapes: f.box ? [{ kind: 'box', color: '#facc15', ...f.box }] : [], stay: quiet, quiet });
  get().dismissed.add(f.key);
  return n;
}
function bindFlags() {
  box.addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return;
    const flags = get().flags;
    if (act === 'all') {
      snap(`${flags.length} flags added as notes`);
      [...flags].forEach(f => flagToNote(f, true));
      rebuildFlags(); set({ tab: 'notes' });
      return;
    }
    const el = e.target.closest('.flag'); if (!el) return;
    const f = flags[+el.dataset.i];
    if (act === 'go') { video.pause(); go(f.t); }
    if (act === 'x') { snap('Flag ignored'); get().dismissed.add(f.key); rebuildFlags(); }
    if (act === 'note') { snap('Flag added as a note. It will be in the PDF.'); flagToNote(f, false); rebuildFlags(); }
  });
}
bindFlags();

// ======================= KEEPING IT UP TO DATE =======================
on('flagsChanged', renderFlags);
on('videoLoaded', renderFlags);
on('scenesChanged', rebuildFlags);  // more is known about the scenes, so work the flags out again
on('transcriptChanged', () => { if (get().speechDone) rebuildFlags(); }); // the sound and speech checks can answer now
on('notesRestored', rebuildFlags);  // Undo may bring back a flag that was ignored or turned into a note
