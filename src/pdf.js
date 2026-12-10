// The Export PDF button. It shows the whole story: it fills up while the PDF is built, turns green when it is
// saved, then goes back to normal. The rest of the page keeps working the whole time.
import { $, esc, icon } from '../shared.js';
import { exportPdf } from '../export.js';
import { get } from './store.js';
import { toast } from './messages.js';
import { saidAt } from './transcript.js';

const btn = $('#btnPdf'), label = $('#btnPdf span'), fill = $('#btnPdf .pfill');
const FILE_ICON = icon('file');
const CHECK_ICON = `<svg class="ic pcheck" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
let timer = null, pdfUrl = '';

function show(state, text, iconHtml = FILE_ICON) {
  btn.classList.remove('busy', 'done', 'fail');
  if (state) btn.classList.add(state);
  btn.toggleAttribute('aria-busy', state === 'busy');
  $('#btnPdf svg').outerHTML = iconHtml;
  label.textContent = text;
}
function reset() {
  clearTimeout(timer);
  show('', 'Export PDF');
  fill.style.transform = ''; btn.style.width = '';
  $('#pdfDone').hidden = true;
}
async function makePdf() {
  if (btn.classList.contains('busy')) return;
  const s = get();
  const notes = s.notes.filter(n => n.pick).map(n => ({ ...n, say: s.withTranscript ? saidAt(n) : '' }));
  const flags = s.withFlags ? s.flags : [];
  if (!notes.length && !flags.length) return toast('Add at least one note first, then export.', false, true);
  reset();
  const n = notes.length, building = k => (n ? `Building · ${k} of ${n}` : 'Building…');
  show('busy', building(n));
  btn.style.width = btn.offsetWidth + 'px'; // wide enough for the longest label, then it stays put
  label.textContent = building(0);
  try {
    const out = await exportPdf({
      name: s.name, url: s.url, duration: s.duration, notes, flags,
      onProgress: (p, k) => { fill.style.transform = `scaleX(${p})`; label.textContent = building(k); },
    });
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    pdfUrl = out.url;
    show('done', 'PDF saved', CHECK_ICON);
    const done = $('#pdfDone');
    done.innerHTML = `${esc(out.filename)} <a href="${out.url}" target="_blank" rel="noopener">Open</a>`;
    done.title = out.filename; done.hidden = false;
    timer = setTimeout(reset, 4000);
  } catch (e) {
    console.error(e);
    show('fail', "Couldn't build PDF");
    fill.style.transform = '';
    toast('The PDF could not be made. Check your internet connection, then try again.', false, true, { label: 'Retry', fn: makePdf });
    timer = setTimeout(reset, 6000);
  }
}
btn.onclick = makePdf;
