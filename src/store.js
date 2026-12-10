// Everything the app remembers lives here: the open video, its scenes, flags and transcript, the notes, the range
// picked on the timeline, the playback speed and the view. Other files read it with get(), change it with set()
// or one of the note actions below, and hear about changes with on().
// Saving in this browser (localStorage) happens only in this file.
import { TYPES } from '../shared.js';

const state = {
  // the open video
  file: null, url: '', name: '', duration: 0, vw: 16, vh: 9, vertical: false, opts: {}, run: 0,
  // what was found in it
  scenes: [], scan: null, scanDone: false, transcript: [], speechBusy: false,
  flags: [], flagsDone: false, read: { done: 0, ok: false, faces: false }, dismissed: new Set(),
  // what the person has made
  notes: [], nextId: 1, active: null, range: null, withFlags: true, withTranscript: true,
  // drawing on the video
  tool: 'select', color: '#e5484d', shape: null, grid: false,
  // playback and view
  time: 0, speed: 1, layout: 'even', tab: 'notes',
};
window.__S = state; // handy for debugging

// ======================= get, set, on =======================
// Events:
//   noteAdded (note) · noteChanged ({ note, what }) · noteDeleted (note) · shapeChanged ({ note, live })
//   rangeChanged (range) · timeChanged (seconds)
//   and for the rest of the page: videoLoaded · notesRestored (after Undo) · activeChanged · tabChanged · layoutChanged ·
//   scenesChanged · flagsChanged · transcriptChanged
const listeners = {};
export const get = () => state;
export function on(event, fn) { (listeners[event] ||= []).push(fn); }
export function emit(event, detail) { for (const fn of listeners[event] || []) fn(detail); }

// Setting one of these keys tells everyone who is listening.
const EVENT_FOR = {
  range: 'rangeChanged', time: 'timeChanged', active: 'activeChanged', tab: 'tabChanged', layout: 'layoutChanged',
  scenes: 'scenesChanged', flags: 'flagsChanged', transcript: 'transcriptChanged',
};
export function set(patch) {
  Object.assign(state, patch);
  for (const k in patch) if (EVENT_FOR[k]) emit(EVENT_FOR[k], patch[k]);
}

// ======================= OPENING A VIDEO =======================
// Clears out the last video and remembers the new file. Nobody is told yet: the page is not ready to show it.
export function openVideo(file, opts) {
  state.run++; // anything still working on the last video sees this and stops
  if (state.url) URL.revokeObjectURL(state.url);
  Object.assign(state, {
    file, url: URL.createObjectURL(file), name: file.name, opts,
    scenes: [], scan: null, scanDone: false, transcript: [], speechBusy: false,
    flags: [], flagsDone: false, read: { done: 0, ok: false, faces: false }, dismissed: new Set(),
    notes: [], nextId: 1, active: null, range: null, shape: null,
  });
  undoStack.length = 0;
}
// Once the video's size and length are known: bring back its saved notes and tell everyone.
export function showVideo(info) {
  Object.assign(state, info);
  restore();
  emit('videoLoaded');
}
export const stopWork = () => { state.run++; };

// ======================= NOTES =======================
export const noteById = id => state.notes.find(n => n.id === id);
const sortNotes = () => state.notes.sort((a, b) => a.start - b.start);

export function addNote(note) {
  note.id = state.nextId++;
  state.notes.push(note);
  sortNotes();
  state.active = note.id;
  markFresh([note.id]);
  emit('noteAdded', note);
  save();
  return note;
}
// what: 'text', 'link', 'type', 'pick', 'time', 'image', or 'drag' (an end is being dragged on the timeline; not saved yet).
export function changeNote(note, patch, what) {
  Object.assign(note, patch);
  if (what === 'time') sortNotes();
  emit('noteChanged', { note, what });
  if (what !== 'drag') save();
}
export function changeAllNotes(patch, what) {
  state.notes.forEach(n => Object.assign(n, patch));
  emit('noteChanged', { note: null, what });
  save();
}
export function deleteNote(note) {
  state.notes = state.notes.filter(n => n !== note);
  if (state.active === note.id) state.active = null;
  if (state.shape?.noteId === note.id) state.shape = null;
  emit('noteDeleted', note);
  save();
}
// A shape on a note was drawn, moved, resized, recoloured or removed. live = still being dragged, so not saved yet.
export function shapesChanged(note, live = false) {
  emit('shapeChanged', { note, live });
  if (!live) save();
}

// Notes that have just appeared (added, or brought back by Undo). Their card and timeline bar animate in once,
// even if the lists are redrawn while the animation is still running.
let fresh = { ids: new Set(), at: 0 };
const markFresh = ids => { fresh = { ids: new Set(ids), at: performance.now() }; };
export const age = id => (fresh.ids.has(id) ? performance.now() - fresh.at : Infinity);

// ======================= UNDO =======================
const undoStack = [];
// Call just before changing something the person might want back.
export function snapshot() {
  undoStack.push(JSON.stringify({ notes: state.notes, dismissed: [...state.dismissed], active: state.active }));
  if (undoStack.length > 30) undoStack.shift();
}
export function undo() {
  const s = undoStack.pop();
  if (!s) return false;
  const d = JSON.parse(s), had = new Set(state.notes.map(n => n.id));
  markFresh(d.notes.filter(n => !had.has(n.id)).map(n => n.id)); // notes that come back animate in again
  Object.assign(state, { notes: d.notes, dismissed: new Set(d.dismissed), active: d.active, shape: null });
  emit('notesRestored');
  save();
  return true;
}

// ======================= SAVING (in this browser) =======================
const PREFIX = 'vfb:', VERSION = 2;
const key = () => `${PREFIX}${state.name}:${state.file?.size}`;
let saveTimer = null;
function saveNow() {
  clearTimeout(saveTimer); saveTimer = null;
  const pack = notes => JSON.stringify({ v: VERSION, notes, nextId: state.nextId, lastEdited: Date.now() });
  try { localStorage.setItem(key(), pack(state.notes)); } catch {
    // The browser has run out of room, nearly always because of the pictures. Keep the notes themselves;
    // the pictures are taken again when the video is next opened.
    try { localStorage.setItem(key(), pack(state.notes.map(n => ({ ...n, image: '', iw: 0 })))); } catch (e) { console.warn('Could not save notes', e); }
  }
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 300);
}
// Writes any change that is still waiting, right now (used when leaving a video).
export const saveIfWaiting = () => { if (saveTimer) saveNow(); };
function restore() {
  try {
    const d = JSON.parse(localStorage.getItem(key()) || 'null');
    if (d?.notes) { state.notes = d.notes.filter(n => TYPES[n.type]); state.nextId = d.nextId || d.notes.length + 1; }
  } catch { /* nothing saved */ }
}

// One-time tidy-up of notes saved by older versions: four note types got ids that match their labels,
// and a note's picture is now called its image.
const OLD_TYPES = { text: 'fixText', center: 'centerText', artifact: 'removeArtifact', transition: 'fixTransition' };
function migrateSaved() {
  try {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i).startsWith(PREFIX)) keys.push(localStorage.key(i));
    for (const k of keys) {
      try {
        const d = JSON.parse(localStorage.getItem(k));
        if (!d?.notes || d.v >= VERSION) continue;
        for (const n of d.notes) {
          n.type = OLD_TYPES[n.type] || n.type;
          if ('thumb' in n) { n.image = n.thumb; delete n.thumb; }
        }
        d.v = VERSION;
        localStorage.setItem(k, JSON.stringify(d));
      } catch { /* not one of ours */ }
    }
  } catch { /* storage is switched off */ }
}
migrateSaved();

// Videos with saved notes, newest first (for the start screen).
export function savedSessions() {
  const out = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k.startsWith(PREFIX)) continue;
      try {
        const d = JSON.parse(localStorage.getItem(k)), count = d?.notes?.length || 0;
        if (count) out.push({ key: k, name: k.slice(PREFIX.length).replace(/:[^:]*$/, ''), count, at: +d.lastEdited || 0 });
      } catch { /* not one of ours */ }
    }
  } catch { /* storage is switched off */ }
  return out.sort((a, b) => b.at - a.at).slice(0, 5);
}
// Removes one video's saved notes and hands them back, so Undo can put them back.
export function removeSaved(k) { const kept = localStorage.getItem(k); localStorage.removeItem(k); return kept; }
export function putBackSaved(k, kept) { try { localStorage.setItem(k, kept); } catch { /* storage is full or off */ } }

// The "drag to pick a range" hint shows until the person has done it once.
const HINT_KEY = 'vf-hint-range';
export function hintSeen() { try { return !!localStorage.getItem(HINT_KEY); } catch { return false; } }
export function markHintSeen() { try { localStorage.setItem(HINT_KEY, '1'); } catch { /* storage is off */ } }
