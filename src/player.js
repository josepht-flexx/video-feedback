// The video player: play and pause, jumping around, speed, the time read-out and the line of speech under the video.
import { $, $$, fmt, icon } from '../shared.js';
import { get, set, on } from './store.js';

export const video = $('#v');
const FRAME = 1 / 30;

// ======================= TIME =======================
// Jumping around: only one jump is sent to the video at a time. While it is busy, the newest spot waits its turn,
// so dragging along the timeline stays quick instead of queueing up dozens of jumps.
let want = null;
export const now = () => want ?? video.currentTime;
// Tells every part of the page what time the video is at (they listen for timeChanged).
export const refresh = () => set({ time: now() });
export function go(t) {
  want = Math.min(Math.max(0, t), get().duration);
  if (!video.seeking) video.currentTime = want;
  refresh();
}
video.addEventListener('seeked', () => {
  if (want != null && Math.abs(video.currentTime - want) > 0.02) video.currentTime = want; else want = null;
});
export const togglePlay = () => (video.paused ? video.play() : video.pause());
export const stepFrame = d => { video.pause(); go(now() + d * FRAME); };
$('#btnPlay').innerHTML = icon('play', 26);
$('#btnPlay').onclick = togglePlay;
$('#btnBack5').onclick = () => go(now() - 5);
$('#btnFwd5').onclick = () => go(now() + 5);
$('#btnPrevF').onclick = () => stepFrame(-1);
$('#btnNextF').onclick = () => stepFrame(1);
video.addEventListener('play', () => { want = null; $('#btnPlay').innerHTML = icon('pause', 26); tick(); });
video.addEventListener('pause', () => { $('#btnPlay').innerHTML = icon('play', 26); });
video.addEventListener('seeked', refresh);
video.addEventListener('timeupdate', refresh);
function tick() { refresh(); if (!video.paused) requestAnimationFrame(tick); }

// The time read-out, and what is being said right now under the video.
on('timeChanged', t => {
  const s = get();
  $('#time').textContent = `${fmt(t)} / ${fmt(s.duration)}`;
  let line = null;
  for (const l of s.transcript) { if (l.start <= t + 0.05) line = l; else break; }
  if (line && t > Math.max(line.end, line.start + 1) + 0.5) line = null;
  $('#caption').hidden = !s.transcript.length && !s.speechBusy;
  $('#capText').textContent = line ? line.text : s.speechBusy && !s.transcript.some(l => l.start > t) ? 'Transcript is still loading…' : '';
});
on('transcriptChanged', refresh);

// A picture of what the video shows right now (used as a note's image). Kept big, and never bigger than the video
// itself, so small text on screen stays readable. from = the video to take it from.
export const IMAGE_SIZE = 1600; // longest side, in pixels
export function grabImage(from = video) {
  const s = get(), k = Math.min(1, IMAGE_SIZE / Math.max(s.vw, s.vh));
  const c = document.createElement('canvas'); c.width = Math.round(s.vw * k); c.height = Math.round(s.vh * k);
  try { c.getContext('2d').drawImage(from, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.85); } catch { return ''; }
}

// ======================= SPEED =======================
// A click on the speed button lists every speed. Shift+click steps through the common ones. Right-click or a long
// press also opens the list. The < and > keys go one speed slower or faster.
const COMMON_SPEEDS = [1, 1.5, 2, 0.5];
const btnSpeed = $('#btnSpeed'), speedMenu = $('#speedMenu');
const ALL_SPEEDS = $$('#speedMenu button').map(b => +b.dataset.speed); // slowest first
let speedHold = null, speedHeld = false;
// Closes a small pop-up panel (the speed list, settings).
export const closePop = p => { p.hidden = true; p.previousElementSibling.setAttribute('aria-expanded', 'false'); };
function openSpeeds() {
  speedMenu.hidden = false; btnSpeed.setAttribute('aria-expanded', 'true');
  ($('#speedMenu .on') || speedMenu.firstElementChild).focus();
}
function closeSpeeds() {
  const inside = speedMenu.contains(document.activeElement);
  closePop(speedMenu);
  if (inside) btnSpeed.focus();
}
const setSpeed = r => { video.playbackRate = r; closeSpeeds(); };
export function stepSpeed(d) {
  const i = ALL_SPEEDS.indexOf(video.playbackRate), at = i < 0 ? ALL_SPEEDS.indexOf(1) : i;
  video.playbackRate = ALL_SPEEDS[Math.min(ALL_SPEEDS.length - 1, Math.max(0, at + d))];
}
video.addEventListener('ratechange', () => {
  set({ speed: video.playbackRate });
  const item = $(`#speedMenu [data-speed="${video.playbackRate}"]`);
  if (item) btnSpeed.textContent = item.textContent + ' ▾';
  $$('#speedMenu button').forEach(x => { x.classList.toggle('on', x === item); x.setAttribute('aria-checked', String(x === item)); });
});
btnSpeed.onclick = e => {
  if (speedHeld) { speedHeld = false; return; } // the long press already opened the list
  if (e.shiftKey) return setSpeed(COMMON_SPEEDS[(COMMON_SPEEDS.indexOf(video.playbackRate) + 1) % COMMON_SPEEDS.length]);
  if (speedMenu.hidden) openSpeeds(); else closeSpeeds();
};
btnSpeed.oncontextmenu = e => { e.preventDefault(); openSpeeds(); };
btnSpeed.onpointerdown = () => { speedHeld = false; speedHold = setTimeout(() => { speedHeld = true; openSpeeds(); }, 500); };
btnSpeed.onpointerup = btnSpeed.onpointerleave = () => clearTimeout(speedHold);
speedMenu.onclick = e => { const b = e.target.closest('button'); if (b) setSpeed(+b.dataset.speed); };
// In the list: arrow keys move, Enter or Space picks, Esc closes.
speedMenu.onkeydown = e => {
  const items = $$('#speedMenu button'), i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length].focus();
  else if (e.key === 'Escape') closeSpeeds();
  else if (e.key === ' ') document.activeElement.click();
  else return;
  e.preventDefault(); e.stopPropagation();
};
