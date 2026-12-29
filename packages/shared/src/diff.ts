// Word differences between two printings of the same verse, for comparing Bibles side by side.
// Words are matched ignoring case and punctuation, so "Son," and "Son:" match, while "Son" and
// "Sonne" do not: a spelling change is a real difference between printings and is shown.

export interface DiffPart { text: string; changed?: boolean }

const key = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Splits text into words, each keeping the spaces after it, so joining the parts gives the text back. */
function words(text: string): string[] {
  return text.match(/\S+\s*/g) ?? [];
}

/** Marks the words of each text that the other does not have, by a longest common subsequence of words. */
export function diffWords(a: string, b: string, exact = false): { a: DiffPart[]; b: DiffPart[]; same: boolean } {
  // Proofreading also needs to show changes in case, punctuation and spacing.
  const wa = exact ? a.match(/\S+\s*|\s+/g) ?? [] : words(a);
  const wb = exact ? b.match(/\S+\s*|\s+/g) ?? [] : words(b);
  const ka = exact ? wa : wa.map(key);
  const kb = exact ? wb : wb.map(key);
  const n = wa.length;
  const m = wb.length;
  // lcs[i][j]: length of the longest common run of wa[i..] and wb[j..].
  const lcs: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) lcs[i][j] = ka[i] === kb[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
  }
  const outA: DiffPart[] = [];
  const outB: DiffPart[] = [];
  const push = (out: DiffPart[], text: string, changed: boolean) => {
    const last = out[out.length - 1];
    if (last && !!last.changed === changed) last.text += text;
    else out.push(changed ? { text, changed } : { text });
  };
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && ka[i] === kb[j]) {
      push(outA, wa[i++], false);
      push(outB, wb[j++], false);
    } else if (j < m && (i >= n || lcs[i][j + 1] >= lcs[i + 1][j])) push(outB, wb[j++], true);
    else push(outA, wa[i++], true);
  }
  return { a: outA, b: outB, same: !outA.some((p) => p.changed) && !outB.some((p) => p.changed) };
}
