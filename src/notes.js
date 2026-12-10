// Notes: adding one, the list of note cards on the right, and editing a note's range (its start and end).
import { TYPES, $, $$, fmt, esc, icon, shapeSvg, emptyBox, calm, collapseThen } from '../shared.js';
import * as store from './store.js';
import { get, set, on, noteById, changeNote, changeAllNotes, age } from './store.js';
import { makeVideo, seek } from '../analyze.js';
import { video, go, grabImage, IMAGE_SIZE } from './player.js';
import { snap } from './messages.js';

const box = $('#tab-notes');

// A note's shapes stay on screen for its whole range, or for a few seconds if it marks a single moment.
const HOLD = 3;
export const inWindow = (n, t) => t >= n.start - 0.15 && t <= Math.max(n.end, n.start + HOLD);
export const timeLabel = n => fmt(n.start) + (n.end > n.start ? ' to ' + fmt(n.end) : '');

// ======================= ADD, PICK, DELETE =======================
// Takes the note's image once the video has arrived at the note's start.
export function imageAfterSeek(note) {
  const take = () => {
    if (Math.abs(video.currentTime - note.start) > 0.05) return; // still on its way there
    video.removeEventListener('seeked', take);
    if (noteById(note.id)) changeNote(noteById(note.id), { image: grabImage(), iw: IMAGE_SIZE }, 'image');
  };
  video.addEventListener('seeked', take);
}

// Notes saved earlier have small pictures (or none, if the browser ran out of room to keep them). When their video
// is opened again, each one gets a fresh full-size picture, taken quietly in the background.
async function refreshImages() {
  const run = get().run, old = get().notes.filter(n => n.iw !== IMAGE_SIZE).map(n => n.id);
  if (!old.length) return;
  try {
    const v = await makeVideo(get().url);
    for (const id of old) {
      const n = noteById(id);
      if (run !== get().run) break;
      if (!n) continue;
      await seek(v, n.start);
      const image = grabImage(v);
      if (run === get().run && noteById(id) && image) changeNote(noteById(id), { image, iw: IMAGE_SIZE }, 'image');
    }
    v.removeAttribute('src'); v.load();
  } catch (e) { console.warn('Could not refresh the note pictures', e); }
}
on('videoLoaded', refreshImages);

// extra.stay = keep the person on the Scenes tab; extra.quiet = do not move the typing cursor.
export function addNote(type = 'note', extra = {}) {
  const s = get();
  video.pause();
  const start = extra.start ?? (s.range ? s.range.start : video.currentTime);
  const end = extra.end ?? (s.range ? s.range.end : start);
  const here = Math.abs(video.currentTime - start) < 0.05;
  const n = { type, start, end, text: extra.text || '', link: '', shapes: extra.shapes || [], image: extra.image || (here ? grabImage() : ''), iw: extra.image ? 0 : IMAGE_SIZE, pick: true };
  if (!n.image && !here) imageAfterSeek(n);
  if (!here) go(start);
  if (s.range) set({ range: null });
  if (!extra.stay) set({ tab: 'notes' });
  store.addNote(n);
  if (!extra.stay) $(`.ncard[data-id="${n.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
  if (!extra.quiet) setTimeout(() => $(extra.stay ? `#tab-scenes .scene-note[data-id="${n.id}"] textarea` : `.ncard[data-id="${n.id}"] textarea`)?.focus({ preventScroll: !extra.stay }), 30);
  return n;
}

// The row of buttons under the video: one per kind of note.
$('#quickBtns').innerHTML = Object.entries(TYPES).filter(([, T]) => !T.hidden).map(([k, T]) =>
  `<button data-type="${k}" style="--c:${T.color}" title="${esc(T.hint)}">${icon(T.ic, 18)}<b>${T.btn || T.label}</b></button>`).join('');
$('#quickBtns').onclick = e => { const b = e.target.closest('button'); if (b) addNote(b.dataset.type); };

export function setActive(id, jump) {
  const n = noteById(id);
  set({ active: id, shape: null });
  if (n && jump) { video.pause(); go(n.start); }
  if (jump) { set({ tab: 'notes' }); $(`.ncard[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
}

export function removeNote(n) {
  snap('Note deleted');
  store.deleteNote(n);
}

// ======================= THE LIST OF NOTE CARDS =======================
const shapesSvg = n => n.shapes.length ? `<svg viewBox="0 0 ${get().vw} ${get().vh}" preserveAspectRatio="none">${n.shapes.map(sh => shapeSvg(sh, get().vw, get().vh)).join('')}</svg>` : '';

function noteCardHtml(n, i) {
  const T = TYPES[n.type], a = age(n.id), born = a < 220;
  return `<div class="ncard${n.id === get().active ? ' on' : ''}${born ? ' new' : ''}" data-id="${n.id}" style="--c:${T.color}${born ? `;animation-delay:-${Math.round(a)}ms` : ''}">
      <div class="note-img" data-act="go" title="Jump to this note"><div class="note-pic">${n.image ? `<img src="${n.image}" draggable="false">` : ''}${shapesSvg(n)}</div><span>${i + 1}</span></div>
      <div class="nbody">
        <div class="nrow">
          <span class="ntw"><button class="ntime" data-act="edit" title="Click to type this note's range (its start and end)">${timeLabel(n)}</button><button class="ntmenu" data-act="menu" title="Set the start or end of the range to where the video is now" aria-label="Set the start or end of the range to where the video is now" aria-haspopup="menu"><i class="caret"></i></button></span>
          <select data-f="type">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}" ${k === n.type ? 'selected' : ''}>${t.label}</option>`).join('')}</select>
          <span class="grow"></span>
          <label class="chk" title="Include in the PDF"><input type="checkbox" data-f="pick" ${n.pick ? 'checked' : ''}> PDF</label>
        </div>
        <textarea data-f="text" rows="2" placeholder="What should the editor do here?">${esc(n.text)}</textarea>
        <input type="url" data-f="link" placeholder="Paste a link (new clip, example, file)…" value="${esc(n.link)}">
        <div class="nrow small">
          <span class="grow"></span>
          <button data-act="del" class="danger" title="Delete this note. You can undo it">${icon('trash', 16)} Delete note</button>
        </div>
      </div></div>`;
}

function notesHtml() {
  const s = get();
  if (!s.notes.length) {
    return emptyBox('note', 'No notes yet', `<ol>
      <li>Pause where something needs to change.</li>
      <li>Press <b>Add note</b> (<kbd>N</kbd>) and type what you want.</li>
      <li>Draw a box or arrow to point at the exact spot.</li></ol>`);
  }
  const picked = s.notes.filter(n => n.pick).length;
  return `<div class="bar2">
      <label class="chk"><input type="checkbox" id="pickAll" ${picked === s.notes.length ? 'checked' : ''}> Select all</label>
      <label class="chk"><input type="checkbox" id="withFlags" ${s.withFlags ? 'checked' : ''}> Add flags to PDF</label>
      <label class="chk" title="Puts what is being said at each note into the PDF"><input type="checkbox" id="withTranscript" ${s.withTranscript ? 'checked' : ''}> Add transcript to PDF</label>
      <span class="grow"></span><span class="lbl">${picked} of ${s.notes.length} going in the PDF</span>
    </div>` + s.notes.map(noteCardHtml).join('');
}

export function renderNotes() {
  $('#cNotes').textContent = get().notes.length;
  box.innerHTML = notesHtml();
}

// The handlers are attached once, to the list itself, so redrawing the cards never loses them.
function bindNotes() {
  box.addEventListener('input', e => {
    if (['pickAll', 'withFlags', 'withTranscript'].includes(e.target.id)) return;
    const card = e.target.closest('.ncard'), f = e.target.dataset.f; if (!card || !f) return;
    changeNote(noteById(+card.dataset.id), { [f]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }, f);
  });
  box.addEventListener('change', e => {
    if (e.target.id === 'pickAll') changeAllNotes({ pick: e.target.checked }, 'pick');
    if (e.target.id === 'withFlags') set({ withFlags: e.target.checked });
    if (e.target.id === 'withTranscript') set({ withTranscript: e.target.checked });
  });
  box.addEventListener('focusin', e => { const c = e.target.closest('.ncard'); if (c && +c.dataset.id !== get().active) setActive(+c.dataset.id, false); });
  box.addEventListener('click', e => {
    const card = e.target.closest('.ncard'), act = e.target.closest('[data-act]')?.dataset.act; if (!card || !act) return;
    const n = noteById(+card.dataset.id), t = video.currentTime;
    if (act === 'go') return setActive(n.id, true);
    if (act === 'edit') return editTime(card, n);
    if (act === 'menu') return toggleTimeMenu(card);
    if (act === 'start') return setNoteTimes(n, t, Math.max(n.end, t));
    if (act === 'end') return setNoteTimes(n, n.start, Math.max(n.start, t));
    if (act === 'del') collapseThen(card, () => removeNote(n));
  });
  document.addEventListener('click', e => { if (!e.target.closest('.ntw')) closeTimeMenus(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTimeMenus(); });
}
bindNotes();

// Redraw the cards when something they show has changed. Typing in a note does not redraw, so the cursor stays put.
['noteAdded', 'noteDeleted', 'notesRestored', 'videoLoaded'].forEach(ev => on(ev, renderNotes));
on('noteChanged', ({ note, what }) => {
  if (['type', 'pick', 'time'].includes(what)) renderNotes();
  if (what === 'image') { // swap the picture in place, so typing in a note is never interrupted
    const img = $(`.ncard[data-id="${note.id}"] .note-pic img`);
    if (img) img.src = note.image; else renderNotes();
  }
  if (what === 'drag') { const chip = $(`.ncard[data-id="${note.id}"] .ntime`); if (chip) chip.textContent = timeLabel(note); } // the card's time follows the drag
});
on('shapeChanged', ({ live }) => { if (!live) renderNotes(); });
on('tabChanged', tab => { if (tab === 'notes') renderNotes(); }); // text may have been typed on the Scenes tab
on('activeChanged', id => $$('.ncard').forEach(c => c.classList.toggle('on', +c.dataset.id === id)));
on('timeChanged', t => $$('.nowT').forEach(e => (e.textContent = fmt(t))));

// ======================= A NOTE'S RANGE (when it starts and ends) =======================
const closeTimeMenus = () => $$('.ntpop').forEach(p => p.remove());

// "1:05.5", "65.5" or "1:02:03" in seconds; null if it is not a time.
function parseTime(str) {
  const parts = str.trim().split(':');
  if (parts.length > 3 || !parts.every((p, i) => (i === parts.length - 1 ? /^\d+(\.\d+)?$/ : /^\d+$/).test(p))) return null;
  return parts.reduce((t, p) => t * 60 + +p, 0);
}

function setNoteTimes(n, start, end) {
  const patch = { start, end: Math.max(start, end) };
  if (Math.abs(start - n.start) > 0.001) { // the start moved: new image for the note
    video.pause();
    if (Math.abs(video.currentTime - start) < 0.05) { patch.image = grabImage(); patch.iw = IMAGE_SIZE; }
    else { go(start); imageAfterSeek(n); }
  }
  changeNote(n, patch, 'time');
}

// The little menu on the time chip. The times in it follow the video (class nowT).
function toggleTimeMenu(card) {
  const wasOpen = card.querySelector('.ntpop');
  closeTimeMenus();
  if (wasOpen) return;
  const t = fmt(video.currentTime);
  card.querySelector('.ntw').insertAdjacentHTML('beforeend', `<div class="ntpop" role="menu">
    <button role="menuitem" data-act="start"><span>Set range start to playhead (<span class="nowT">${t}</span>)</span></button>
    <button role="menuitem" data-act="end"><span>Set range end to playhead (<span class="nowT">${t}</span>)</span></button></div>`);
}

// Turns the time chip into two boxes to type in. Enter or clicking away saves, Esc cancels.
function editTime(card, n) {
  const chip = card.querySelector('.ntime');
  if (!chip || chip.hidden) return;
  closeTimeMenus();
  const duration = get().duration;
  const a0 = fmt(n.start), b0 = n.end > n.start ? fmt(n.end) : '';
  const edit = document.createElement('span');
  edit.className = 'ntedit';
  edit.innerHTML = `<input data-t="start" value="${a0}" aria-label="Starts at" title="Start, like 0:08.0"> to <input data-t="end" value="${b0}" placeholder="same" aria-label="Ends at" title="End, like 0:11.0. Leave empty for a single moment"><small class="nterr" hidden></small>`;
  chip.hidden = true; chip.after(edit);
  const [ia, ib] = edit.querySelectorAll('input'), err = edit.querySelector('.nterr');
  let done = false;
  const close = () => { done = true; edit.remove(); chip.hidden = false; };
  const check = t => (t == null ? 'Type a time like 0:08.0' : t > duration ? `The video is only ${fmt(duration)} long` : '');
  const commit = refocus => {
    if (done) return;
    ia.removeAttribute('aria-invalid'); ib.removeAttribute('aria-invalid');
    // A box left as it was keeps the note's exact time (the chip only shows tenths).
    const a = ia.value.trim() === a0 ? n.start : parseTime(ia.value);
    let bad = ia, msg = check(a), b = a;
    if (!msg) {
      const bs = ib.value.trim();
      b = bs === b0 ? (b0 ? n.end : a) : bs === '' ? a : parseTime(bs);
      bad = ib; msg = check(b) || (b < a ? 'The end must come after the start' : '');
    }
    if (msg) {
      err.textContent = msg; err.hidden = false; bad.setAttribute('aria-invalid', 'true');
      if (refocus) { bad.focus(); bad.select(); }
      return;
    }
    if (a === n.start && b === n.end) return close();
    done = true;
    setNoteTimes(n, a, b);
  };
  edit.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); commit(true); }
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
  });
  edit.addEventListener('focusout', e => { if (!edit.contains(e.relatedTarget)) commit(false); });
  ia.focus(); ia.select();
}
