// The Storyboard view: every scene as a picture, in order, with what is said under it. Faint arrows show the flow,
// small tags show which scenes have notes, and the pictures can be made bigger or smaller.
import { TYPES, $, $$, fmt, esc, emptyBox } from '../shared.js';
import { get, on } from './store.js';
import { video, go } from './player.js';
import { setActive } from './notes.js';
import { saidIn } from './scenes.js';

const box = $('#story');
const MIN = 140, MAX = 640, STEP = 40;
let width = 260; // how wide each picture is, in pixels

const showing = () => get().layout === 'story';
const leave = () => $('#layoutSeg [data-layout=even]').click(); // back to the video, in the half and half view

function cardHtml(scene, i) {
  const s = get(), end = s.scenes[i + 1]?.t ?? Infinity, said = saidIn(i);
  const notes = s.notes.filter(n => n.start >= scene.t - 0.01 && n.start < end - 0.01);
  return `<li class="story-card" data-i="${i}">
      <div class="story-pic" title="Go to this scene"><img loading="lazy" src="${scene.image}" draggable="false"><b>${i + 1}</b><span>${fmt(scene.t, false)}</span></div>
      ${notes.length ? `<div class="story-notes">${notes.map(n => `<button data-id="${n.id}" style="--c:${TYPES[n.type].color}" title="Open this note${n.text ? ': ' + esc(n.text) : ''}">${esc(TYPES[n.type].label)}</button>`).join('')}</div>` : ''}
      ${said ? `<p>${esc(said)}</p>` : s.speechBusy ? `<p class="wait">Transcript loading…</p>` : ''}
    </li>`;
}
function storyHtml() {
  const s = get();
  if (!s.scenes.length) return emptyBox('image', s.opts.scenes ? 'Finding scenes…' : 'Scenes are switched off', '<p>The storyboard shows every scene in order, with what is said under it.</p>');
  return `<div class="story-bar"><p class="hint">Every scene in order, with what is said. Click a scene to go to it.</p><span class="grow"></span>
      <button data-zoom="-1" title="Smaller pictures" aria-label="Smaller pictures">−</button>
      <input type="range" id="storyZoom" min="${MIN}" max="${MAX}" step="20" value="${width}" title="Picture size" aria-label="Picture size">
      <button data-zoom="1" title="Bigger pictures" aria-label="Bigger pictures">+</button></div>
    <ol class="story-grid" style="--w:${width}px;--ar:${s.vw} / ${s.vh}">${s.scenes.map(cardHtml).join('')}</ol>`;
}
export function renderStory() {
  box.hidden = !showing();
  if (!showing()) return;
  const top = box.scrollTop;
  box.innerHTML = storyHtml();
  box.scrollTop = top;
  markNow();
}
// An outline on the scene the video is in.
function markNow() {
  const scenes = get().scenes, t = video.currentTime;
  let idx = -1;
  for (let i = 0; i < scenes.length && scenes[i].t <= t + 0.01; i++) idx = i;
  $$('.story-card.now').forEach(e => e.classList.remove('now'));
  $(`.story-card[data-i="${idx}"]`)?.classList.add('now');
}
function setWidth(w) {
  width = Math.min(MAX, Math.max(MIN, w));
  $('.story-grid')?.style.setProperty('--w', width + 'px');
  const slider = $('#storyZoom'); if (slider) slider.value = width;
}

box.addEventListener('click', e => {
  const zoom = e.target.closest('[data-zoom]');
  if (zoom) return setWidth(width + STEP * +zoom.dataset.zoom);
  const note = e.target.closest('.story-notes button');
  if (note) { leave(); return setActive(+note.dataset.id, true); }
  const card = e.target.closest('.story-card');
  if (card && e.target.closest('.story-pic')) { video.pause(); go(get().scenes[+card.dataset.i].t); leave(); }
});
box.addEventListener('input', e => { if (e.target.id === 'storyZoom') setWidth(+e.target.value); });
// Ctrl (or Cmd) + scroll makes the pictures bigger or smaller.
box.addEventListener('wheel', e => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  setWidth(width + (e.deltaY < 0 ? STEP : -STEP));
}, { passive: false });

['layoutChanged', 'videoLoaded', 'scenesChanged', 'transcriptChanged', 'noteAdded', 'noteDeleted', 'notesRestored'].forEach(ev => on(ev, renderStory));
on('noteChanged', ({ what }) => { if (what === 'type' || what === 'time') renderStory(); });
on('timeChanged', () => { if (showing()) markNow(); });
