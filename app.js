// Video Feedback. This file only joins the parts together. Each part is named after the thing people use:
//   src/store.js      everything the app remembers, and saving it in the browser
//   src/tabs.js       the Notes / Scenes / Flags / Transcript tabs
//   src/player.js     play, pause, jump, speed, the time read-out
//   src/messages.js   the pop-up message and Undo
//   src/notes.js      adding notes and the list of note cards
//   src/timeline.js   the timeline and picking a range
//   src/drawing.js    shapes on the video (src/draw-mode.js: one shape, then back to Select)
//   src/scenes.js     the Scenes tab
//   src/storyboard.js the Storyboard view
//   src/flags.js      the Flags tab (src/checks.js: the automatic checks and their limits; src/audio.js: loudness)
//   src/transcript.js the Transcript tab
//   src/checklist.js  the progress checklist and the background work behind it
//   src/start.js      the start screen and opening a video
//   src/pdf.js        the Export PDF button
import { $, $$, icon } from './shared.js';
import './src/tabs.js';
import { get, set } from './src/store.js';
import { go, now, togglePlay, stepFrame, stepSpeed, closePop } from './src/player.js';
import { undoLast } from './src/messages.js';
import { addNote } from './src/notes.js';
import { setRange } from './src/timeline.js';
import { removeShape } from './src/drawing.js';
import './src/draw-mode.js';
import './src/scenes.js';
import './src/storyboard.js';
import './src/flags.js';
import './src/transcript.js';
import './src/start.js';
import './src/pdf.js';

// Put the icons into the page.
$$('[data-ic]').forEach(e => e.insertAdjacentHTML('afterbegin', icon(e.dataset.ic, +e.dataset.size || 20)));

// ======================= VIEWS: big video, half and half, big scenes, storyboard =======================
$('#layoutSeg').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  $$('#layoutSeg button').forEach(x => x.classList.toggle('on', x === b));
  const m = $('#main');
  m.classList.remove('layout-side', 'layout-even', 'layout-board', 'layout-story');
  m.classList.add('layout-' + b.dataset.layout);
  set({ layout: b.dataset.layout });
  if (b.dataset.layout === 'board') set({ tab: 'scenes' });
};

// ======================= SMALL POP-UP PANELS AND HELP =======================
// The speed list and settings: a click anywhere else or Esc closes them.
$('#btnSettings').onclick = e => { const p = $('#settingsPop'); p.hidden = !p.hidden; e.currentTarget.setAttribute('aria-expanded', String(!p.hidden)); };
document.addEventListener('click', e => $$('.pop').forEach(p => { if (!p.parentElement.contains(e.target)) closePop(p); }));
document.addEventListener('keydown', e => { if (e.key === 'Escape') $$('.pop').forEach(closePop); });
$('#btnHelp').onclick = () => $('#help').showModal();

// ======================= KEYBOARD =======================
document.addEventListener('keydown', e => {
  if ($('#editor').hidden || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  const k = e.key;
  if (k === ' ') { e.preventDefault(); togglePlay(); }
  else if (k === 'ArrowLeft') go(now() - (e.shiftKey ? 5 : 1));
  else if (k === 'ArrowRight') go(now() + (e.shiftKey ? 5 : 1));
  else if (k === ',') stepFrame(-1);
  else if (k === '.') stepFrame(1);
  else if (k === '<') stepSpeed(-1);
  else if (k === '>') stepSpeed(1);
  else if (k === 'i' || k === 'I') $('#btnRangeStart').click();
  else if (k === 'o' || k === 'O') $('#btnRangeEnd').click();
  else if (k === 'Escape' && get().range) setRange(null);
  else if (k === 'n' || k === 'N') { e.preventDefault(); addNote('note'); }
  else if (k === 'Delete' || k === 'Backspace') removeShape();
  else if (k === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undoLast(); }
});
