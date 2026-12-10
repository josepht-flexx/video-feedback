// Things used by more than one file.

// Note types. Each id matches its label. The ones marked hidden have no button, but stay in the drop-down on each note.
export const TYPES = {
  note:       { ic: 'note',     label: 'Note',            btn: 'Add note', hint: 'Anything you want changed',     color: '#1d4ed8' },
  cut:        { ic: 'cut',      label: 'Cut this',        hint: 'Remove this part',                  color: '#e5484d' },
  replace:    { ic: 'replace',  label: 'Replace clip',    hint: 'Use a different clip',              color: '#8b5cf6' },
  fixText:    { ic: 'type',     label: 'Fix text',        hint: 'Wording, size or spelling',         color: '#ec4899' },
  centerText: { ic: 'center',   label: 'Center text',     hint: 'Text is off-center',                color: '#0891b2' },
  removeArtifact: { ic: 'artifact', label: 'Remove artifact', hint: 'A stray box, line or leftover bit', color: '#d97706' },
  fixTransition: { ic: 'transition', label: 'Fix transition', hint: 'The change between clips looks wrong', color: '#059669' },
  slow:       { ic: 'clock',    label: 'Too slow',        hint: 'Speed up or tighten',               color: '#f59e0b', hidden: true },
  longer:     { ic: 'clock',    label: 'Make longer',     hint: 'Hold this for longer',              color: '#3b82f6', hidden: true },
  insert:     { ic: 'plus',     label: 'Insert clip',     hint: 'Add a clip here',                   color: '#10b981', hidden: true },
  audio:      { ic: 'audio',    label: 'Audio',           hint: 'Music, volume, voice',              color: '#06b6d4', hidden: true },
};

// ---------- icons (simple line icons, one look everywhere) ----------
const p = (...d) => d.map(x => `<path d="${x}"/>`).join('');
const c = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
const solid = d => `<path d="${d}" fill="currentColor"/>`;
const ICONS = {
  note: p('M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'),
  cut: c(6, 6, 3) + c(6, 18, 3) + p('M20 4 8.1 15.9', 'M14.5 14.5 20 20', 'M8.1 8.1 12 12'),
  replace: p('M3 12a9 9 0 0 1 15-6.7L21 8', 'M21 3v5h-5', 'M21 12a9 9 0 0 1-15 6.7L3 16', 'M3 21v-5h5'),
  type: p('M4 7V4h16v3', 'M9 20h6', 'M12 4v16'),
  center: p('M3 6h18', 'M7 12h10', 'M5 18h14'),
  artifact: p('M4 4h16v16H4z', 'M9 9l6 6', 'M15 9l-6 6'),
  transition: p('M3 6h7v12H3z', 'M14 6h7v12h-7z', 'M10 12h4'),
  clock: c(12, 12, 9) + p('M12 7v5l3 2'),
  plus: p('M12 5v14', 'M5 12h14'),
  audio: p('M11 5 6 9H2v6h4l5 4z', 'M15.5 8.5a5 5 0 0 1 0 7'),
  play: solid('M7 4l13 8-13 8z'),
  pause: solid('M7 4h3.5v16H7z') + solid('M13.5 4H17v16h-3.5z'),
  rewind: solid('M11 19 2 12l9-7z') + solid('M21 19l-9-7 9-7z'),
  forward: solid('M13 19l9-7-9-7z') + solid('M3 19l9-7-9-7z'),
  stepBack: solid('M19 19 9 12l10-7z') + p('M5 5v14'),
  stepFwd: solid('M5 5l10 7-10 7z') + p('M19 5v14'),
  cursor: p('M5 4l6 16 2.5-6.5L20 11z'),
  box: p('M4 5h16v14H4z'),
  block: solid('M4 5h16v14H4z'),
  circle: c(12, 12, 8.5),
  arrow: p('M5 19 19 5', 'M9 5h10v10'),
  trash: p('M3 6h18', 'M8 6V4h8v2', 'M19 6l-1 14H6L5 6', 'M10 11v6', 'M14 11v6'),
  file: p('M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z', 'M14 3v6h6'),
  help: c(12, 12, 9) + p('M9.2 9a3 3 0 0 1 5.7 1c0 2-2.9 2.6-2.9 4', 'M12 17.5h.01'),
  image: p('M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M21 15l-5-5L5 21') + c(8.5, 8.5, 1.5),
  flag: p('M5 22V4', 'M5 4h13l-2.5 4L18 12H5'),
  captions: p('M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M7 14h4', 'M14 14h3', 'M7 10h2', 'M12 10h5'),
  search: c(11, 11, 7) + p('M21 21l-4.3-4.3'),
  x: p('M18 6 6 18', 'M6 6l12 12'),
  markIn: p('M8 4H5v16h3', 'M10 12h10', 'M16 8l4 4-4 4'),
  markOut: p('M16 4h3v16h-3', 'M4 12h10', 'M10 8l4 4-4 4'),
  undo: p('M3 7v6h6', 'M3.5 13A9 9 0 1 0 6 6.3L3 9'),
  grid: p('M3 3h18v18H3z', 'M3 9h18', 'M3 15h18', 'M9 3v18', 'M15 3v18'),
  upload: p('M12 16V4', 'M7 9l5-5 5 5', 'M4 20h16'),
  film: p('M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M7 3v18', 'M17 3v18', 'M3 8h4', 'M3 16h4', 'M17 8h4', 'M17 16h4', 'M7 12h10'),
  lock: p('M6 11h12v9H6z', 'M8 11V8a4 4 0 0 1 8 0v3'),
  face: c(12, 12, 9) + p('M8.5 14.5s1.3 1.5 3.5 1.5 3.5-1.5 3.5-1.5', 'M9 9.5h.01', 'M15 9.5h.01'),
  contrast: c(12, 12, 9) + solid('M12 3a9 9 0 0 0 0 18z'),
  layers: p('M12 3l9 5-9 5-9-5z', 'M3 13l9 5 9-5'),
  zap: p('M13 2 4 14h7l-1 8 9-12h-7z'),
  copy: p('M9 9h11v11H9z', 'M5 15H4V4h11v1'),
  check: p('M5 12l5 5 9-10'),
  viewVideo: p('M3 5h18v14H3z', 'M15 5v14'),
  viewEven: p('M3 5h18v14H3z', 'M12 5v14'),
  viewBoard: p('M3 5h18v14H3z', 'M9 5v14'),
};
export function icon(name, size = 20) {
  if (name === 'talk') return `<span class="ic emo" style="font-size:${Math.round(size * 0.9)}px" aria-hidden="true">\u{1F5E3}️</span>`; // the one picture people asked to keep as it was
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

export function fmt(t, tenths = true) {
  t = Math.max(0, t || 0);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.floor(t % 60);
  const base = (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(s).padStart(2, '0');
  return tenths ? base + '.' + Math.floor((t % 1) * 10) : base;
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function arrowHead(x1, y1, x2, y2, size) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  return [
    [x2, y2],
    [x2 - size * Math.cos(a - 0.45), y2 - size * Math.sin(a - 0.45)],
    [x2 - size * Math.cos(a + 0.45), y2 - size * Math.sin(a + 0.45)],
  ];
}

// One shape as SVG markup. Shape coordinates are 0..1 of the video frame.
export function shapeSvg(s, w, h, attrs = '', picked = false) {
  const lw = Math.max(w, h) / 160;
  const x1 = s.x1 * w, y1 = s.y1 * h, x2 = s.x2 * w, y2 = s.y2 * h;
  const x = Math.min(x1, x2), y = Math.min(y1, y2), bw = Math.abs(x2 - x1), bh = Math.abs(y2 - y1);
  const glow = picked ? ` style="filter:drop-shadow(0 0 ${lw * 2}px #38bdf8)"` : '';
  const st = `stroke="${s.color}" stroke-width="${lw}"`;
  if (s.kind === 'box') return `<rect ${attrs}${glow} x="${x}" y="${y}" width="${bw}" height="${bh}" fill="transparent" ${st}/>`;
  if (s.kind === 'block') return `<rect ${attrs}${glow} x="${x}" y="${y}" width="${bw}" height="${bh}" fill="${s.color}"/>`;
  if (s.kind === 'circle') return `<ellipse ${attrs}${glow} cx="${x + bw / 2}" cy="${y + bh / 2}" rx="${bw / 2}" ry="${bh / 2}" fill="transparent" ${st}/>`;
  const pts = arrowHead(x1, y1, x2, y2, lw * 6).map(p => p.join(',')).join(' ');
  return `<g ${attrs}${glow}><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="transparent" stroke-width="${lw * 5}"/><line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${st} stroke-linecap="round"/><polygon points="${pts}" fill="${s.color}"/></g>`;
}

// Same shapes, drawn onto a canvas (used for the PDF).
export function drawShapes(ctx, shapes, w, h) {
  const lw = Math.max(w, h) / 160;
  for (const s of shapes || []) {
    const x1 = s.x1 * w, y1 = s.y1 * h, x2 = s.x2 * w, y2 = s.y2 * h;
    const x = Math.min(x1, x2), y = Math.min(y1, y2), bw = Math.abs(x2 - x1), bh = Math.abs(y2 - y1);
    ctx.lineWidth = lw; ctx.strokeStyle = s.color; ctx.fillStyle = s.color; ctx.lineCap = 'round';
    if (s.kind === 'box') ctx.strokeRect(x, y, bw, bh);
    else if (s.kind === 'block') ctx.fillRect(x, y, bw, bh);
    else if (s.kind === 'circle') { ctx.beginPath(); ctx.ellipse(x + bw / 2, y + bh / 2, bw / 2, bh / 2, 0, 0, Math.PI * 2); ctx.stroke(); }
    else {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      const p = arrowHead(x1, y1, x2, y2, lw * 6);
      ctx.beginPath(); ctx.moveTo(...p[0]); ctx.lineTo(...p[1]); ctx.lineTo(...p[2]); ctx.closePath(); ctx.fill();
    }
  }
}

export function loadScript(src) {
  return new Promise((res, rej) => {
    if (document.querySelector(`script[src="${src}"]`)) return res();
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src));
    document.head.appendChild(s);
  });
}

// ---------- small helpers for the page ----------
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

// What an empty list shows: icon, heading, then a few lines (a list or a paragraph). The same on every tab.
export const emptyBox = (ic, title, body) => `<div class="empty">${icon(ic, 44)}<b>${title}</b>${body}</div>`;

// People who ask their computer for less motion get none.
export const calm = matchMedia('(prefers-reduced-motion: reduce)');
// Fades an element out and folds it shut, then runs fn (which removes it for real).
export function collapseThen(el, fn) {
  if (!el || calm.matches) return fn();
  el.style.height = el.offsetHeight + 'px';
  el.offsetHeight; // lets the browser see the starting height
  el.classList.add('leaving');
  setTimeout(fn, 180);
}
