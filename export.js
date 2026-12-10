// Builds the PDF that goes to the editor. Three parts: the page layout (page size, heading, quick list),
// one block per note (screenshot beside its text), and the footer (the list of flags at the end).
import { TYPES, fmt, drawShapes, loadScript } from './shared.js';
import { makeVideo, seek } from './analyze.js';

const JSPDF = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js';
const PW = 210, PH = 297, M = 14, CW = PW - M * 2; // A4 in millimetres, margin, width inside the margins
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
// The built-in PDF fonts only know basic Latin letters.
const clean = s => String(s || '').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x09\x0A\x20-\xFF]/g, '');

// ---------- page layout ----------
// A new document. page.y is how far down the page we are; page.room(need) starts a new page when need mm will not fit.
function newPage() {
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
  const page = { doc, y: M, room(need) { if (page.y + need > PH - M) { doc.addPage(); page.y = M; } } };
  return page;
}
// The heading and the quick list of every note.
function pageLayout(page, { name, duration, notes }) {
  const { doc } = page;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(20);
  doc.text('Video feedback', M, page.y + 6); page.y += 12;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(90);
  doc.text(clean(`${name}  ·  ${fmt(duration, false)} long  ·  ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}  ·  ${notes.length} note${notes.length === 1 ? '' : 's'}`), M, page.y); page.y += 8;

  doc.setFontSize(10);
  notes.forEach((n, i) => {
    page.room(6);
    const T = TYPES[n.type];
    doc.setTextColor(...hex(T.color)); doc.setFont('helvetica', 'bold');
    doc.text(`${i + 1}.`, M, page.y);
    doc.text(fmt(n.start, false) + (n.end > n.start ? ' - ' + fmt(n.end, false) : ''), M + 8, page.y);
    doc.text(T.label, M + 36, page.y);
    doc.setTextColor(50); doc.setFont('helvetica', 'normal');
    doc.text(doc.splitTextToSize(clean(n.text) || '-', CW - 64)[0], M + 64, page.y);
    page.y += 5.5;
  });
  page.y += 4; doc.setDrawColor(210); doc.line(M, page.y, PW - M, page.y); page.y += 8;
}

// ---------- note block ----------
// One note: a screenshot of its moment with its shapes on the left; number, range, type, text, link and speech on the right.
async function noteBlock(page, n, i, video, canvas) {
  const { doc } = page, T = TYPES[n.type];
  await seek(video, n.start);
  const s = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.round(video.videoWidth * s); canvas.height = Math.round(video.videoHeight * s);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  drawShapes(ctx, n.shapes, canvas.width, canvas.height);
  const k = Math.min(100 / canvas.width, 90 / canvas.height);
  const iw = canvas.width * k, ih = canvas.height * k;
  const tx = M + iw + 6, tw = CW - iw - 6;

  doc.setFontSize(11);
  const body = doc.splitTextToSize(clean(n.text) || '(no comment)', tw);
  const link = clean(n.link);
  const linkLines = link ? doc.splitTextToSize(link, tw) : [];
  doc.setFontSize(9.5);
  const sayLines = n.say ? doc.splitTextToSize('Said here: "' + clean(n.say) + '"', tw) : [];
  doc.setFontSize(11);
  const textH = 16 + body.length * 5.2 + (linkLines.length ? 3 + linkLines.length * 4.6 : 0) + (sayLines.length ? 4 + sayLines.length * 4.4 : 0);
  page.room(Math.max(ih, textH) + 10);

  doc.addImage(canvas.toDataURL('image/jpeg', 0.82), 'JPEG', M, page.y, iw, ih);
  doc.setDrawColor(200); doc.rect(M, page.y, iw, ih);

  let ty = page.y + 5;
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(20);
  doc.text(`#${i + 1}   ${fmt(n.start)}${n.end > n.start ? '  to  ' + fmt(n.end) : ''}`, tx, ty); ty += 4;
  doc.setFontSize(9.5);
  const bw = doc.getTextWidth(T.label) + 6;
  doc.setFillColor(...hex(T.color)); doc.roundedRect(tx, ty, bw, 6, 1.5, 1.5, 'F');
  doc.setTextColor(255); doc.text(T.label, tx + 3, ty + 4.2); ty += 12;
  doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(30);
  doc.text(body, tx, ty); ty += body.length * 5.2;
  if (linkLines.length) {
    ty += 3; doc.setFontSize(9.5); doc.setTextColor(29, 78, 216);
    linkLines.forEach((ln, j) => doc.textWithLink(ln, tx, ty + j * 4.6, { url: link }));
    ty += linkLines.length * 4.6;
  }
  if (sayLines.length) {
    ty += 4; doc.setFont('helvetica', 'italic'); doc.setFontSize(9.5); doc.setTextColor(90);
    doc.text(sayLines, tx, ty, { lineHeightFactor: 1.25 });
  }
  page.y += Math.max(ih, textH) + 10;
}

// ---------- footer ----------
// The end of the PDF: the flags, as a list of things to double-check.
function footer(page, flags) {
  if (!flags.length) return;
  const { doc } = page;
  page.room(20);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.setTextColor(20);
  doc.text('Things to double-check (automatic)', M, page.y + 4); page.y += 11;
  doc.setFontSize(10);
  for (const f of flags) {
    const lines = doc.splitTextToSize(clean(`${f.label}. ${f.detail || ''}`), CW - 22);
    page.room(lines.length * 4.8 + 2);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(180, 83, 9); doc.text(fmt(f.t, false), M, page.y);
    doc.setFont('helvetica', 'normal'); doc.setTextColor(50); doc.text(lines, M + 22, page.y);
    page.y += lines.length * 4.8 + 2;
  }
}

export async function exportPdf({ name, url, duration, notes, flags, onProgress }) {
  await loadScript(JSPDF);
  const page = newPage();
  pageLayout(page, { name, duration, notes });
  const video = notes.length ? await makeVideo(url) : null;
  const canvas = document.createElement('canvas');
  for (let i = 0; i < notes.length; i++) {
    await noteBlock(page, notes[i], i, video, canvas);
    onProgress((i + 1) / notes.length, i + 1);
  }
  footer(page, flags);

  const filename = name.replace(/\.[^.]+$/, '') + ' - feedback.pdf';
  const link = URL.createObjectURL(page.doc.output('blob')); // lets the page offer an "Open" link
  page.doc.save(filename);
  return { filename, url: link };
}
