import { findRefs, formatVerse, parseRefList, type Passage } from '@sb/shared';

// Never include the question, selected verses, user ID or tokens in an outbound URL.
export const chatApps = [
  { id: 'chatgpt', label: 'ChatGPT', url: 'https://chatgpt.com/' },
  { id: 'claude', label: 'Claude', url: 'https://claude.ai/new' },
  { id: 'grok', label: 'Grok', url: 'https://grok.com/' },
] as const;
export type ChatApp = typeof chatApps[number];

export function studyPrompt(
  question: string,
  ref?: string,
  verses?: (range: Passage, max: number) => { id: number; text: string }[],
) {
  if (!question.trim()) return '';
  const parts = [
    'Help me study the King James Bible. Use the KJV for Scripture quotations. Give book, chapter and verse so I can check them. Distinguish the text from interpretation and say when you are unsure.',
  ];
  if (ref) {
    parts.push(`Passage: ${ref} (KJV)`);
    if (verses) {
      const lines: string[] = [];
      for (const range of parseRefList(ref)) {
        for (const v of verses(range, 21 - lines.length)) lines.push(`${formatVerse(v.id)}  ${v.text}`);
        if (lines.length > 20) break;
      }
      if (lines.length > 20) parts.push('Selected text exceeds 20 verses. Use the reference above.');
      else if (lines.length) parts.push(lines.join('\n'));
    }
  }
  parts.push(question.trim());
  return parts.join('\n\n');
}

export function replyRefs(text: string) {
  const seen = new Set<string>();
  return findRefs(text).filter(({ text }) => {
    if (seen.has(text)) return false;
    seen.add(text);
    return true;
  }).slice(0, 40);
}
