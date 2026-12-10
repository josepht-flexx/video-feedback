// The short message that pops up after an action ("Note deleted · Undo"), and Undo itself.
import { $ } from '../shared.js';
import { snapshot, undo } from './store.js';

const TOAST_MS = 6000; // the bar along the bottom of the message (styles.css) shrinks over the same time
let toastTimer = null, toastAct = null, toastLeft = 0, toastSince = 0;

function startTimer() {
  const el = $('#toast');
  toastSince = performance.now();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { // slide back out, then really hide
    el.classList.add('out');
    toastTimer = setTimeout(() => { el.hidden = true; el.classList.remove('out'); }, 200);
  }, toastLeft);
}
// The clock stops while the pointer is on the message, so there is time to reach Undo.
function hold() {
  const el = $('#toast');
  if (el.hidden || el.classList.contains('out') || el.classList.contains('hold')) return;
  clearTimeout(toastTimer);
  toastLeft = Math.max(0, toastLeft - (performance.now() - toastSince));
  el.classList.add('hold');
}
function letGo() {
  const el = $('#toast');
  if (!el.classList.contains('hold')) return;
  el.classList.remove('hold');
  startTimer();
}
$('#toast').addEventListener('pointerenter', hold);
$('#toast').addEventListener('pointerleave', letGo);

// action = { label, fn }: a button of its own (Retry, or an Undo that is not about notes).
export function toast(msg, canUndo = false, isError = false, action = null) {
  const el = $('#toast'), btn = $('#toastUndo'), bar = $('#toastBar');
  // With a video open the message sits at the top of the list on the right, where the note was.
  // On the start screen there is no list, so it floats at the bottom.
  const inPanel = !$('#editor').hidden;
  if (inPanel) $('#tabs').after(el); else document.body.append(el);
  el.classList.toggle('inpanel', inPanel);
  $('#toastText').textContent = msg;
  toastAct = action?.fn || null;
  btn.textContent = action?.label || 'Undo';
  btn.hidden = !canUndo && !action;
  el.classList.toggle('err', isError);
  el.classList.remove('out', 'hold');
  el.hidden = false;
  bar.style.animation = 'none'; bar.offsetWidth; bar.style.animation = ''; // the bar starts full again
  toastLeft = TOAST_MS;
  startTimer();
  if (el.matches(':hover')) hold();
}

// Call just before changing something the person might want back: remembers how things are and offers Undo.
export function snap(msg) {
  snapshot();
  toast(msg, true);
}
export function undoLast() {
  if (undo()) toast('Undone');
}
$('#toastUndo').onclick = () => {
  if (!toastAct) return undoLast();
  const fn = toastAct;
  clearTimeout(toastTimer); $('#toast').hidden = true;
  fn();
};
