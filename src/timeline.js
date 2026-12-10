// The timeline under the video: time ticks, scene ticks, note bars, flag dots, the red playhead and zoom.
// Dragging across it picks a range (a start and an end).
import { TYPES, $, $$, fmt, esc } from '../shared.js';
import { get, set, on, noteById, changeNote, snapshot, age, hintSeen, markHintSeen } from './store.js';
import { video, go } from './player.js';
import { setActive, imageAfterSeek } from './notes.js';

const tl = $('#timeline');

// ======================= RANGE =======================
export function setRange(a, b) {
  set({ range: a == null ? null : { start: Math.min(a, b), end: Math.max(a, b) } });
}
$('#tlHint').hidden = hintSeen(); // shown until the person has picked a range once
on('rangeChanged', range => {
  $('#rangeText').textContent = range ? `Range: ${fmt(range.start)} to ${fmt(range.end)}. Now add a note, or press Esc to clear.` : '';
  if (range && !$('#tlHint').hidden) { $('#tlHint').hidden = true; markHintSeen(); } // the hint has done its job
  renderTimeline();
});
// Not shown on the page: the I and O keys press these.
$('#btnRangeStart').onclick = () => { const r = get().range, t = video.currentTime; setRange(t, r ? Math.max(r.end, t) : Math.min(get().duration, t + 2)); };
$('#btnRangeEnd').onclick = () => { const r = get().range, t = video.currentTime; setRange(r ? Math.min(r.start, t) : Math.max(0, t - 2), t); };
$('#btnClearRange').onclick = () => setRange(null);

// ======================= ZOOM =======================
$('#zoom').oninput = e => { tl.style.width = e.target.value * 100 + '%'; renderTimeline(); };
// Ctrl (or Cmd) + scroll on the timeline zooms it, keeping the spot under the mouse in place.
$('#tlScroll').addEventListener('wheel', e => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  const sc = $('#tlScroll'), z = $('#zoom'), x = e.clientX - sc.getBoundingClientRect().left, f = (sc.scrollLeft + x) / tl.offsetWidth;
  const step = Math.max(1, Math.round(z.value * 0.25));
  z.value = Math.min(40, Math.max(1, +z.value + (e.deltaY < 0 ? step : -step)));
  z.oninput({ target: z });
  sc.scrollLeft = f * tl.offsetWidth - x;
}, { passive: false });

// ======================= DRAWING THE TIMELINE =======================
function timelineHtml() {
  const s = get(), d = s.duration || 1, pct = t => (t / d) * 100;
  const zoom = +$('#zoom').value;
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
  const step = steps.find(x => d / x <= 9 * zoom) || 600;
  let h = '';
  for (let t = 0; t < d; t += step) h += `<span class="tick" style="left:${pct(t)}%">${fmt(t, step < 1)}</span>`;
  for (const sc of s.scenes) h += `<i class="scene-tick" style="left:${pct(sc.t)}%"></i>`;
  if (s.range) h += `<div class="range" style="left:${pct(s.range.start)}%;width:${pct(s.range.end - s.range.start)}%"></div>`;
  s.notes.forEach((n, i) => {
    const T = TYPES[n.type], a = age(n.id), born = a < 280;
    h += `<div class="nblock${n.id === s.active ? ' on' : ''}${born ? ' new' : ''}${n.id === held ? ' held' : ''}" data-note="${n.id}" title="${esc(T.label)}: ${esc(n.text)} (drag the middle to move it, drag either end to make it longer or shorter)" style="left:${pct(n.start)}%;width:max(36px,${pct(n.end - n.start)}%);background:${T.color}${born ? `;animation-delay:-${Math.round(a)}ms` : ''}">${i + 1}</div>`;
  });
  for (const f of s.flags) h += `<i class="flagDot" data-t="${f.t}" title="Flag: ${esc(f.label)}. Click to see it" style="left:${pct(f.t)}%"></i>`;
  h += `<div id="playhead" style="left:${pct(video.currentTime)}%"></div>`;
  return h;
}
let held = null; // the note whose bar is being dragged right now (it is drawn lifted)
export function renderTimeline() { tl.innerHTML = timelineHtml(); }

// ======================= CLICKS AND DRAGS =======================
function timeAt(e) {
  const r = tl.getBoundingClientRect();
  return Math.min(get().duration, Math.max(0, ((e.clientX - r.left) / r.width) * get().duration));
}
function bindTimeline() {
  let drag = null;
  tl.addEventListener('pointerdown', e => {
    const bar = e.target.closest('.nblock');
    if (bar) {
      const r = bar.getBoundingClientRect(), n = noteById(+bar.dataset.note);
      // The ends of a bar make it longer or shorter; the middle moves the whole bar. A short bar keeps a middle.
      const grip = Math.min(12, r.width * 0.3);
      const edge = e.clientX > r.right - grip ? 'end' : e.clientX < r.left + grip ? 'start' : 'move';
      video.pause(); held = n.id; set({ active: n.id });
      drag = { note: n, edge, x: e.clientX, t0: timeAt(e), start: n.start, end: n.end, moved: false };
      tl.classList.add(edge === 'move' ? 'moving' : 'sizing');
      tl.setPointerCapture(e.pointerId);
      renderTimeline();
      return;
    }
    const dot = e.target.closest('.flagDot');
    if (dot) { go(+dot.dataset.t); return set({ tab: 'flags' }); }
    // Empty timeline: a click jumps there, a drag picks a range. Dragging the red line itself scrubs.
    const t = timeAt(e), onHead = Math.abs(e.clientX - $('#playhead').getBoundingClientRect().left) <= 8;
    drag = e.shiftKey ? { range: t } : onHead ? { scrub: true } : { press: t, x: e.clientX };
    tl.setPointerCapture(e.pointerId);
    if (!e.shiftKey) go(t);
  });
  tl.addEventListener('pointermove', e => {
    if (!drag) return;
    const t = timeAt(e);
    if (drag.note) {
      const n = drag.note;
      if (!drag.moved) { // a small wobble while clicking is not a drag
        if (Math.abs(e.clientX - drag.x) <= 3) return;
        drag.moved = true; snapshot(); // so Ctrl+Z puts the bar back
      }
      if (drag.edge === 'move') {
        const by = Math.min(get().duration - drag.end, Math.max(-drag.start, t - drag.t0));
        changeNote(n, { start: drag.start + by, end: drag.end + by }, 'drag');
        go(n.start);
      } else {
        changeNote(n, drag.edge === 'end' ? { end: Math.max(n.start, t) } : { start: Math.min(n.end, t) }, 'drag');
        go(t);
      }
    } else if (drag.scrub) go(t);
    else {
      if (drag.press != null) { // a press turns into a range once the mouse has really moved
        if (Math.abs(e.clientX - drag.x) <= 4) return;
        drag = { range: drag.press, follow: true };
      }
      setRange(drag.range, t);
      if (drag.follow) go(t); // show the frame where the range will end
    }
  });
  const drop = () => {
    const d = drag; drag = null;
    if (!d?.note) return;
    held = null; tl.classList.remove('moving', 'sizing');
    if (!d.moved) { renderTimeline(); return setActive(d.note.id, true); } // a plain click: jump to the note
    if (d.edge !== 'end') { go(d.note.start); imageAfterSeek(d.note); } // new start, so a new image
    changeNote(d.note, {}, 'time');
  };
  tl.addEventListener('pointerup', drop);
  tl.addEventListener('pointercancel', drop);
}
bindTimeline();

// ======================= KEEPING IT UP TO DATE =======================
['noteAdded', 'noteDeleted', 'notesRestored', 'scenesChanged', 'flagsChanged'].forEach(ev => on(ev, renderTimeline));
on('noteChanged', ({ what }) => { if (['type', 'pick', 'time', 'drag'].includes(what)) renderTimeline(); });
on('videoLoaded', () => setRange(null));
on('activeChanged', id => $$('.nblock').forEach(c => c.classList.toggle('on', +c.dataset.note === id)));
on('timeChanged', t => {
  const head = $('#playhead'), s = get();
  if (!head) return;
  head.style.left = (t / s.duration) * 100 + '%';
  const sc = $('#tlScroll'), x = (t / s.duration) * tl.offsetWidth;
  if (!video.paused && (x < sc.scrollLeft || x > sc.scrollLeft + sc.clientWidth - 20)) sc.scrollLeft = x - 40;
});
