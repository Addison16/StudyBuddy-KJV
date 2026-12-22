import { formatPassage, type StudyExcerpt } from '@sb/shared';
import { parseCommentary } from './parseCommentary';

export const bookAccept = '.jsonl,.txt,.md,.csv,.tsv,.json,.docx,.epub,.pdf';
const maxBytes = 16 * 1024 * 1024;
const tooLarge = 'Split this book into smaller files (16 MB per file, 20,000 excerpts).';

export function workshopRows(raw: string): StudyExcerpt[] {
  return raw.split(/\r?\n/).filter(s => s.trim()).map((line, i) => {
    const item = JSON.parse(line);
    const user = item.messages?.find((m: {role: string}) => m.role === 'user')?.content;
    const answer = item.messages?.find((m: {role: string}) => m.role === 'assistant')?.content;
    if (typeof user !== 'string' || typeof answer !== 'string' || !answer.trim())
      throw new Error(`Missing question or answer in Workshop row ${i + 1}.`);
    // No system instructions or identifiers from the export enter the chat.
    return {
      title: [item.source?.author, item.source?.title || 'KJV Workshop'].filter(Boolean).join(' · ').slice(0, 150),
      location: String(item.source?.loc || 'Example ' + (i + 1)).slice(0, 120),
      text: user + '\n' + answer,
    };
  });
}

export function chunks(rows: StudyExcerpt[]) {
  const out: StudyExcerpt[] = [];
  let size = 0;
  for (const row of rows) {
    const text = row.text.trim();
    size += text.length;
    if (size > maxBytes) throw new Error(tooLarge);
    for (let pos = 0, n = 1; pos < text.length; n++) {
      let end = Math.min(pos + 1350, text.length);
      if (end < text.length) {
        const space = text.lastIndexOf(' ', end);
        if (space > pos + 600) end = space;
      }
      if (out.length >= 20000) throw new Error(tooLarge);
      out.push({
        title: row.title.slice(0, 150), location: row.location.slice(0, 104) + (text.length > 1350 ? ' · part ' + n : ''),
        text: text.slice(pos, end).trim(),
      });
      pos = end;
    }
  }
  if (!out.length) throw new Error('No readable text. Scans need OCR first.');
  return out;
}

export async function readBook(file: File) {
  if (file.size > maxBytes) throw new Error(tooLarge);
  const ext = file.name.toLowerCase().split('.').pop();
  const title = file.name.slice(0, 150);
  const data = new Uint8Array(await file.arrayBuffer());
  const rows: StudyExcerpt[] = [];
  if (ext === 'pdf') {
    const pdf = await import('pdfjs-dist');
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    const task = pdf.getDocument({ data, useSystemFonts: false, disableFontFace: true });
    try {
      const book = await task.promise;
      if (book.numPages > 1800) throw new Error(tooLarge);
      for (let i = 1; i <= book.numPages; i++) {
        const page = await book.getPage(i);
        const content = await page.getTextContent();
        const text = content.items.map(item => 'str' in item ? item.str : '').join(' ');
        rows.push({ title, location: 'PDF page ' + i, text });
        page.cleanup();
      }
    } finally { await task.destroy(); }
  } else if (ext === 'docx' || ext === 'epub') {
    const { unzipSync, strFromU8 } = await import('fflate');
    let bytes = 0, count = 0;
    const files = unzipSync(data, { filter: entry => {
      if (ext === 'docx' ? entry.name !== 'word/document.xml' : !/\.x?html?$/i.test(entry.name)) return false;
      bytes += entry.originalSize;
      if (bytes > 2 * maxBytes || ++count > 2000) throw new Error(tooLarge);
      return true;
    } });
    for (const [path, buffer] of Object.entries(files)) {
      // Parse as inert XML. Never insert book markup into a live page.
      const xml = strFromU8(buffer);
      if (/<!ENTITY/i.test(xml)) throw new Error('Unsupported XML entity declaration.');
      const doc = new DOMParser().parseFromString(xml, 'application/xml');
      if (doc.querySelector('parsererror')) throw new Error('Cannot read this book. Try exporting it as text.');
      doc.querySelectorAll('script, style, head').forEach(e => e.remove());
      const paragraphs = [...doc.getElementsByTagNameNS('*', 'p')];
      const text = paragraphs.length ? paragraphs.map(p => p.textContent).join('\n') : doc.documentElement.textContent || '';
      rows.push({ title, location: path.slice(-100), text });
    }
  } else {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(data);
    if (ext === 'jsonl') return chunks(workshopRows(text));
    if (['csv','tsv','json'].includes(ext ?? '')) {
      const parsed = parseCommentary(text, file.name);
      if (parsed.skipped) throw new Error(`${parsed.skipped} unmatched rows. Check your references before importing.`);
      return chunks(parsed.notes.map(n => ({ title, location: formatPassage(n), text: n.text })));
    }
    if (ext !== 'txt' && ext !== 'md') throw new Error('Choose a supported file.');
    rows.push({ title, location: 'Text', text });
  }
  return chunks(rows);
}

export function matches(rows: StudyExcerpt[], query: string) {
  const keys = [...new Set(query.toLowerCase().match(/[a-z]{3,}|\d+:\d+/g))].slice(0, 16);
  if (!keys.length) return rows.slice(0, 4);
  return rows.map(row => {
    const text = (row.location + ' ' + row.text).toLowerCase();
    const score = keys.reduce((n, word) => n + (text.includes(word) ? (word.includes(':') ? 5 : 1) : 0), 0);
    return { row, score };
  }).filter(r => r.score > 0).sort((a, b) => b.score - a.score).slice(0, 6).map(r => r.row);
}
