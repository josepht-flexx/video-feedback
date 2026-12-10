// The Scenes tab: one row per scene, with its picture, what is said, the text on screen and its notes.
import { TYPES, $, $$, fmt, esc, icon, emptyBox, collapseThen } from '../shared.js';
import { get, on, noteById, changeNote } from './store.js';
import { video, go } from './player.js';
import { addNote, setActive, removeNote } from './notes.js';

const box = $('#tab-scenes');

// ======================= WHAT A SCENE SHOWS =======================
// What is said during scene i.
export function saidIn(i) {
  const s = get(), a = s.scenes[i].t, b = s.scenes[i + 1]?.t ?? Infinity;
  return s.transcript.filter(l => l.start >= a && l.start < b).map(l => l.text).join(' ');
}
const sceneLength = i => { const s = get(), d = (s.scenes[i + 1]?.t ?? s.duration) - s.scenes[i].t; return d >= 10 ? Math.round(d) + 's' : d.toFixed(1) + 's'; };

// The text read off a scene, tidied for showing: no timecodes or counters ("3.2s", "0:08"), no stray one- or
// two-letter bits, one block per line with the largest text first. The untouched text stays in scene.text.
const SHORT_WORDS = new Set('a i an as at be by do go he if in is it me my no of on or so to up us we'.split(' '));
const letters = w => w.replace(/[^A-Za-z0-9]/g, '');
function screenLines(scene) {
  const blocks = scene.blocks || (scene.text || '').split('\n').map(text => ({ text, size: 0 }));
  const stray = w => letters(w).length <= 2 && !SHORT_WORDS.has(w.toLowerCase()) && !/^\d+$/.test(w);
  const lines = [...blocks].sort((a, b) => Math.round(b.size * 400) - Math.round(a.size * 400)).map(b => {
    const words = b.text.split(/\s+/).filter(w => w && !/^\d+(\.\d+)?s$/i.test(w) && !/^\d+:\d+/.test(w));
    while (words.length && stray(words[0])) words.shift();
    while (words.length && stray(words[words.length - 1])) words.pop();
    return words.some(w => letters(w).length > 2) ? words.join(' ') : '';
  });
  return [...new Set(lines.filter(Boolean))];
}
function screenTextHtml(scene) {
  const lines = screenLines(scene), SHOW = 6;
  if (!lines.length) return '';
  return `<div class="scene-text" title="Text on screen: ${esc(lines.join(' · '))}"><small>On screen</small>${lines.slice(0, SHOW).map(l => `<span>${esc(l)}</span>`).join('')}${lines.length > SHOW ? `<span class="more">+ ${lines.length - SHOW} more</span>` : ''}</div>`;
}

// ======================= DRAWING THE LIST =======================
let nowIndex = -1; // the scene the video is in right now

function sceneHtml(scene, i) {
  const s = get(), said = saidIn(i), end = s.scenes[i + 1]?.t ?? Infinity;
  const notes = s.notes.map((n, k) => [n, k]).filter(([n]) => n.start >= scene.t - 0.01 && n.start < end - 0.01);
  return `<div class="scene${i === nowIndex ? ' now' : ''}" data-i="${i}">
      <div class="scene-img"><img loading="lazy" src="${scene.image}" draggable="false"><span>${fmt(scene.t, false)} · ${sceneLength(i)}</span>${scene.flags?.length ? `<em>${icon('flag', 16)}</em>` : ''}</div>
      ${said ? `<p class="scene-say" title="What is said: ${esc(said)}">${icon('talk', 15)} ${esc(said)}</p>` : s.speechBusy ? `<p class="scene-say wait">${icon('talk', 15)} Transcript loading…</p>` : ''}
      ${screenTextHtml(scene)}
      ${notes.map(([n, k]) => `<div class="scene-note" data-id="${n.id}" style="--c:${TYPES[n.type].color}"><b><i>${k + 1}</i> ${esc(TYPES[n.type].label)} · ${fmt(n.start, false)}<button data-act="delnote" title="Delete this note">${icon('x', 14)}</button></b><textarea rows="2" placeholder="What should the editor do here?">${esc(n.text)}</textarea></div>`).join('')}
      <button data-act="note">${icon('plus', 16)} Note here</button>
    </div>`;
}
function scenesHtml() {
  const s = get();
  if (!s.scenes.length) return emptyBox('image', s.opts.scenes ? 'Finding scenes…' : 'Scenes are switched off', `<p>A screenshot shows up here every time the picture changes, with what is said, the text on screen and your notes.</p>`);
  return `<div class="scene-list">` + s.scenes.map(sceneHtml).join('') + `</div>`;
}
export function renderScenes() {
  $('#cScenes').textContent = get().scenes.length;
  if (!get().scenes.length) { box.innerHTML = scenesHtml(); return; }
  // Keep the typing cursor and the scroll position when the list is redrawn.
  const a = document.activeElement, typing = a?.closest?.('#tab-scenes .scene-note');
  const keep = typing ? { id: typing.dataset.id, s: a.selectionStart, e: a.selectionEnd } : null;
  const top = box.scrollTop;
  box.innerHTML = scenesHtml();
  box.scrollTop = top;
  if (keep) { const ta = $(`#tab-scenes .scene-note[data-id="${keep.id}"] textarea`); if (ta) { ta.focus(); ta.setSelectionRange(keep.s, keep.e); } }
}

// ======================= CLICKS AND TYPING =======================
function bindScenes() {
  box.addEventListener('input', e => {
    const row = e.target.closest('.scene-note'); if (!row) return;
    changeNote(noteById(+row.dataset.id), { text: e.target.value }, 'text');
  });
  box.addEventListener('click', e => {
    const card = e.target.closest('.scene'); if (!card) return;
    const s = get(), scene = s.scenes[+card.dataset.i], row = e.target.closest('.scene-note');
    if (row) {
      const n = noteById(+row.dataset.id);
      if (e.target.closest('[data-act=delnote]')) collapseThen(row, () => removeNote(n));
      else if (s.active !== n.id) setActive(n.id, false);
      return;
    }
    if (e.target.closest('[data-act=note]')) {
      // Use the exact spot the video is on if it is inside this scene, otherwise the start of the scene.
      const end = s.scenes[+card.dataset.i + 1]?.t ?? Infinity, t = video.currentTime;
      const at = t >= scene.t && t < end ? t : scene.t;
      addNote('note', { start: at, end: at, stay: true });
    } else { video.pause(); go(scene.t); }
  });
}
bindScenes();

// ======================= KEEPING IT UP TO DATE =======================
on('videoLoaded', () => { nowIndex = -1; renderScenes(); });
['scenesChanged', 'transcriptChanged', 'noteAdded', 'noteDeleted', 'notesRestored'].forEach(ev => on(ev, renderScenes));
on('noteChanged', ({ what }) => { if (what === 'time') renderScenes(); });
on('tabChanged', tab => { if (tab === 'scenes') renderScenes(); });
// A red outline on the scene the video is in.
on('timeChanged', t => {
  const scenes = get().scenes;
  let idx = -1;
  for (let i = 0; i < scenes.length && scenes[i].t <= t + 0.01; i++) idx = i;
  if (idx === nowIndex) return;
  nowIndex = idx;
  $$('.scene.now').forEach(e => e.classList.remove('now'));
  $(`.scene[data-i="${idx}"]`)?.classList.add('now');
});
