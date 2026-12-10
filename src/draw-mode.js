// Draw tools: draw one shape, then go back to Select so the next click does not start another shape.
// Double-click a tool, or hold Shift while drawing, to keep it on for several shapes.
// Loaded after drawing.js, so its handlers run after the shape has been drawn.
import { get } from './store.js';

const tools = document.getElementById('tools');
const selectBtn = tools.querySelector('[data-tool=select]');
let locked = false, before = null;

const count = () => get().notes.reduce((n, x) => n + x.shapes.length, 0);
const mark = () => tools.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('locked', locked && b !== selectBtn && b.classList.contains('on')));
const toSelect = () => selectBtn.click();

tools.querySelectorAll('[data-tool]').forEach(b => { if (b !== selectBtn) b.title += '. Double-click to keep it on for several shapes'; });
tools.addEventListener('click', e => { if (e.target.closest('[data-tool]')) { locked = false; mark(); } });
tools.addEventListener('dblclick', e => {
  const b = e.target.closest('[data-tool]');
  if (b && b !== selectBtn) { locked = true; mark(); }
});

// Runs before the shape is started, so we know how many shapes there were.
document.addEventListener('pointerdown', e => {
  before = e.target.closest('#overlay') && get().tool !== 'select' ? count() : null;
}, true);
// Runs after the shape has been finished.
document.getElementById('overlay').addEventListener('pointerup', e => {
  const drew = before !== null && count() > before;
  before = null;
  if (drew && !locked && !e.shiftKey) toSelect();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && get().tool !== 'select') toSelect();
});
