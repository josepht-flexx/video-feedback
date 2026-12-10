// The start screen: dropping in a video, the list of videos with saved notes, and opening a video.
import { $, esc, icon, fmt, plural } from '../shared.js';
import { get, set, openVideo, showVideo, stopWork, saveIfWaiting, savedSessions, removeSaved, putBackSaved } from './store.js';
import { video, refresh } from './player.js';
import { toast } from './messages.js';
import { startSteps, runAnalysis } from './checklist.js';

const drop = $('#drop');
const isVideo = f => (f.type || '').startsWith('video/') || /\.(mp4|mov|m4v|webm|mkv|avi)$/i.test(f.name || '');
['dragenter', 'dragover'].forEach(e => document.addEventListener(e, ev => { ev.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(e => document.addEventListener(e, ev => { ev.preventDefault(); drop.classList.remove('over'); }));
document.addEventListener('drop', ev => {
  const f = ev.dataTransfer?.files?.[0];
  if (!f) return; // something from the page itself was dragged, not a file
  if (!isVideo(f)) return toast('That is not a video file, so nothing changed.', false, true);
  loadFile(f);
});
$('#file').addEventListener('change', e => loadFile(e.target.files[0]));
$('#btnNew').onclick = () => {
  video.pause(); stopWork();
  saveIfWaiting(); // so the video just left shows up in the list
  $('#editor').hidden = true; $('#start').hidden = false; $('#file').value = '';
  renderRecent();
};

function startError(msg) {
  $('#editor').hidden = true; $('#start').hidden = false;
  const el = $('#startErr'); el.textContent = msg; el.hidden = false;
  renderRecent();
}

// ======================= VIDEOS WITH SAVED NOTES (kept in this browser), newest first =======================
function ago(t) {
  if (!t) return 'saved earlier'; // saved before edit times were kept
  const m = Math.floor((Date.now() - t) / 60000);
  return 'edited ' + (m < 1 ? 'just now' : (m < 60 ? plural(m, 'minute') : m < 1440 ? plural(Math.floor(m / 60), 'hour') : plural(Math.floor(m / 1440), 'day')) + ' ago');
}
let recent = [], wanted = null; // wanted = the saved video the person said they want to reopen
function renderRecent() {
  recent = savedSessions();
  const w = recent.find(x => x.key === wanted);
  if (!w) wanted = null;
  $('#recent').hidden = !recent.length;
  $('#recentList').innerHTML = recent.map((x, i) => `<li>
    <button class="rrow${x === w ? ' on' : ''}" data-i="${i}" title="Show how to reopen these notes"><b>${esc(x.name)}</b><small>${plural(x.count, 'note')} · ${ago(x.at)}</small></button>
    <button class="rx" data-del="${i}" title="Remove these saved notes" aria-label="Remove the saved notes for ${esc(x.name)}">${icon('x', 16)}</button></li>`).join('');
  drop.classList.toggle('want', !!w);
  $('#drop b').textContent = w ? `Drop ${w.name} again to reopen its ${plural(w.count, 'note')}.` : 'Drop your video here';
}
$('#recentList').onclick = e => {
  const del = e.target.closest('[data-del]'), row = e.target.closest('.rrow');
  if (del) {
    const x = recent[+del.dataset.del], kept = removeSaved(x.key);
    renderRecent();
    toast(`Saved notes for ${x.name} removed.`, false, false, { label: 'Undo', fn: () => { putBackSaved(x.key, kept); renderRecent(); } });
  } else if (row) {
    const x = recent[+row.dataset.i];
    wanted = wanted === x.key ? null : x.key;
    renderRecent();
  }
};
renderRecent();

// ======================= OPENING A VIDEO =======================
async function loadFile(file) {
  if (!file) return;
  $('#startErr').hidden = true;
  wanted = null;
  startSteps([]);
  // These settings are no longer shown on the start screen; every video uses what they are set to in the page.
  openVideo(file, {
    scenes: $('#oScenes').checked, ocr: $('#oOcr').checked, flags: $('#oFlags').checked, speech: $('#oSpeech').checked,
    sens: +$('#oSens').value, orient: $('input[name=orient]:checked').value,
  });
  video.src = get().url;
  const ok = await new Promise(res => { video.onloadedmetadata = () => res(true); video.onerror = () => res(false); });
  if (!ok || !video.videoWidth) return startError('This video could not be opened. Try saving it as an MP4 (H.264) and drop it in again.');
  const orient = get().opts.orient, vw = video.videoWidth, vh = video.videoHeight;
  const vertical = orient === 'v' || (orient === 'auto' && vh > vw);
  $('#main').classList.toggle('vert', vertical);
  $('#vName').textContent = file.name;
  $('#vMeta').textContent = `${fmt(video.duration, false)} · ${vertical ? 'Vertical' : 'Horizontal'}`;
  $('#start').hidden = true; $('#editor').hidden = false;
  showVideo({ duration: video.duration, vw, vh, vertical }); // brings back saved notes; every part of the page redraws
  refresh();
  set({ tab: get().notes.length ? 'notes' : 'scenes' });
  runAnalysis();
}
