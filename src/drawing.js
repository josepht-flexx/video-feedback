// Shapes on the video: the draw bar (Select, Box, Block, Circle, Arrow, colours, Remove shape) and the layer over
// the video where shapes are drawn, moved and resized. draw-mode.js adds "draw one shape, then back to Select".
import { TYPES, $, $$, shapeSvg } from '../shared.js';
import { get, set, on, noteById, shapesChanged } from './store.js';
import { video, now, togglePlay } from './player.js';
import { addNote, setActive, inWindow } from './notes.js';
import { snap } from './messages.js';

const layer = $('#overlay');

// ======================= THE DRAW BAR =======================
function pickedShape() { const p = get().shape; return p ? noteById(p.noteId)?.shapes[p.index] : null; }
$('#tools').onclick = e => {
  const t = e.target.closest('[data-tool]');
  if (t) { set({ tool: t.dataset.tool }); $$('#tools [data-tool]').forEach(b => b.classList.toggle('on', b === t)); layer.classList.toggle('drawing', get().tool !== 'select'); }
  const c = e.target.closest('[data-color]');
  if (c) {
    set({ color: c.dataset.color }); $$('#colors button').forEach(b => b.classList.toggle('on', b === c));
    const sh = pickedShape(); if (sh) { sh.color = get().color; shapesChanged(noteById(get().shape.noteId)); }
  }
};
$('#snap').onchange = e => { set({ grid: e.target.checked }); renderOverlay(); };
export function removeShape() {
  const p = get().shape;
  if (!p) return;
  snap('Shape removed');
  const note = noteById(p.noteId);
  note?.shapes.splice(p.index, 1);
  set({ shape: null });
  shapesChanged(note);
}
$('#btnDelShape').onclick = removeShape;

// Grid: squares one twentieth of the video's width.
const GX = 0.05, gy = () => (GX * get().vw) / get().vh;
const toGrid = p => (get().grid ? { x: Math.round(p.x / GX) * GX, y: Math.round(p.y / gy()) * gy() } : p);

// ======================= DRAWING THE LAYER =======================
function overlayHtml(t) {
  const s = get(), M = Math.max(s.vw, s.vh);
  let h = '';
  if (s.grid) {
    let d = '';
    for (let x = GX; x < 0.999; x += GX) d += `M${x * s.vw} 0V${s.vh}`;
    for (let y = gy(); y < 0.999; y += gy()) d += `M0 ${y * s.vh}H${s.vw}`;
    h += `<path d="${d}" stroke="rgba(255,255,255,.4)" stroke-width="${M / 900}" pointer-events="none"/>`;
  }
  s.notes.forEach((n, idx) => {
    if (!inWindow(n, t) || !n.shapes.length) return;
    n.shapes.forEach((sh, i) => { h += shapeSvg(sh, s.vw, s.vh, `data-n="${n.id}" data-i="${i}"`, s.shape?.noteId === n.id && s.shape.index === i); });
    // A numbered tag, so it is clear which note the shapes belong to.
    const sh = n.shapes[0], r = M / 60, cx = Math.min(sh.x1, sh.x2) * s.vw, cy = Math.min(sh.y1, sh.y2) * s.vh;
    h += `<g pointer-events="none"><circle cx="${cx}" cy="${cy}" r="${r}" fill="${TYPES[n.type].color}" stroke="#fff" stroke-width="${r / 6}"/><text x="${cx}" y="${cy}" font-size="${r * 1.2}" font-weight="700" font-family="system-ui,sans-serif" fill="#fff" text-anchor="middle" dominant-baseline="central">${idx + 1}</text></g>`;
  });
  const ps = pickedShape(), pn = ps && noteById(s.shape.noteId);
  if (ps && inWindow(pn, t)) { // dots to drag for resizing
    const r = M / 85;
    const spots = ps.kind === 'arrow' ? [['x1', 'y1'], ['x2', 'y2']] : [['x1', 'y1'], ['x2', 'y1'], ['x1', 'y2'], ['x2', 'y2']];
    for (const [kx, ky] of spots) {
      // The arrows on the pointer follow the corner: top-left and bottom-right lean one way, the other two lean the other way.
      const left = ps[kx] <= ps[kx === 'x1' ? 'x2' : 'x1'], top = ps[ky] <= ps[ky === 'y1' ? 'y2' : 'y1'];
      // A see-through ring around each dot makes it easier to grab.
      h += `<circle data-h="${kx}${ky}" cx="${ps[kx] * s.vw}" cy="${ps[ky] * s.vh}" r="${r * 2}" fill="transparent" style="cursor:${left === top ? 'nwse' : 'nesw'}-resize"/><circle pointer-events="none" cx="${ps[kx] * s.vw}" cy="${ps[ky] * s.vh}" r="${r}" fill="#fff" stroke="#1d4ed8" stroke-width="${r / 2.5}"/>`;
    }
  }
  return h;
}
let lastHtml = null;
export function renderOverlay() {
  const t = now(), h = overlayHtml(t);
  if (lastHtml !== h) { layer.innerHTML = h; lastHtml = h; }
  const an = noteById(get().active);
  // The draw bar only shows once a note is selected.
  $('#tools').hidden = !an;
  $('#btnDelShape').setAttribute('aria-disabled', String(!pickedShape())); // greyed out until a shape is picked
  $('#drawInfo').textContent = !an ? '' : inWindow(an, t) ? `Drawing on note #${get().notes.indexOf(an) + 1}` : 'Drawing here starts a new note';
}

// ======================= DRAW, MOVE, RESIZE =======================
function bindOverlay() {
  let drag = null;
  const pt = e => { const r = layer.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
  layer.addEventListener('pointerdown', e => {
    const s = get(), p = pt(e), handle = e.target.closest('[data-h]'), el = e.target.closest('[data-n]');
    if (handle && pickedShape()) { // resize
      video.pause();
      drag = { mode: 'size', shape: pickedShape(), note: noteById(s.shape.noteId), kx: handle.dataset.h.slice(0, 2), ky: handle.dataset.h.slice(2) };
    } else if (el) { // pick and move, whatever tool is on
      video.pause();
      const n = noteById(+el.dataset.n), i = +el.dataset.i;
      if (s.active !== n.id) setActive(n.id, false);
      set({ shape: { noteId: n.id, index: i } });
      drag = { mode: 'move', shape: n.shapes[i], note: n, p0: p, o: { ...n.shapes[i] } };
    } else if (s.tool !== 'select') { // draw a new one
      video.pause();
      let n = noteById(s.active), isNew = false;
      if (!n || !inWindow(n, video.currentTime)) { n = addNote('note', { quiet: true }); isNew = true; }
      const q = toGrid(p);
      const shape = { kind: s.tool, x1: q.x, y1: q.y, x2: q.x, y2: q.y, color: s.color };
      n.shapes.push(shape);
      set({ shape: { noteId: n.id, index: n.shapes.length - 1 } });
      drag = { mode: 'draw', shape, note: n, isNew };
    } else { // empty spot with the Select tool: let go of the shape, or play / pause
      if (s.shape) { set({ shape: null }); renderOverlay(); } else togglePlay();
      return;
    }
    layer.setPointerCapture(e.pointerId);
    renderOverlay();
  });
  layer.addEventListener('pointermove', e => {
    if (!drag) return;
    const p = pt(e), sh = drag.shape;
    if (drag.mode === 'draw') { const q = toGrid(p); sh.x2 = q.x; sh.y2 = q.y; }
    else if (drag.mode === 'size') { const q = toGrid(p); sh[drag.kx] = q.x; sh[drag.ky] = q.y; }
    else {
      const a = toGrid({ x: drag.o.x1 + p.x - drag.p0.x, y: drag.o.y1 + p.y - drag.p0.y });
      const dx = a.x - drag.o.x1, dy = a.y - drag.o.y1;
      sh.x1 = drag.o.x1 + dx; sh.x2 = drag.o.x2 + dx; sh.y1 = drag.o.y1 + dy; sh.y2 = drag.o.y2 + dy;
    }
    shapesChanged(drag.note, true);
  });
  layer.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.mode === 'draw' && Math.abs(d.shape.x2 - d.shape.x1) + Math.abs(d.shape.y2 - d.shape.y1) < 0.015) { d.note.shapes.pop(); set({ shape: null }); }
    shapesChanged(d.note);
    if (d.isNew) setTimeout(() => $(`.ncard[data-id="${d.note.id}"] textarea`)?.focus(), 30); // new note: ready to type
  });
}
bindOverlay();

// ======================= KEEPING IT UP TO DATE =======================
on('videoLoaded', () => { layer.setAttribute('viewBox', `0 0 ${get().vw} ${get().vh}`); renderOverlay(); });
['timeChanged', 'activeChanged', 'noteAdded', 'noteDeleted', 'notesRestored', 'shapeChanged'].forEach(ev => on(ev, renderOverlay));
on('noteChanged', ({ what }) => { if (what === 'time' || what === 'type') renderOverlay(); });
