// The tabs on the right: Notes, Scenes, Flags, Transcript. To open one from anywhere: set({ tab: 'notes' }).
// This file is loaded first, so the tab is on screen before its list is redrawn.
import { $, $$ } from '../shared.js';
import { set, on } from './store.js';

// The blue line under the open tab. It slides to the new tab (the CSS does the sliding).
function placeTabLine() {
  const b = $('#tabs button.on'), line = $('#tabLine');
  if (!b || !b.offsetWidth) return;
  line.style.width = b.offsetWidth + 'px';
  line.style.transform = `translate(${b.offsetLeft}px, ${b.offsetTop + b.offsetHeight - 3}px)`;
}
on('tabChanged', name => {
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  $$('.tab').forEach(t => (t.hidden = t.id !== 'tab-' + name));
  placeTabLine();
});
const watch = new ResizeObserver(placeTabLine); // tab widths change with the counts and the window
[$('#tabs'), ...$$('#tabs button')].forEach(el => watch.observe(el));
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) set({ tab: b.dataset.tab }); };
