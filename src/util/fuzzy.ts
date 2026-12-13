/**
 * Fast case-insensitive subsequence fuzzy scorer (favors word boundaries, prefix matches, and contiguous runs).
 */
export function fuzzyScore(query: string, text: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const t = text.toLowerCase();

  const exactIdx = t.indexOf(q);
  if (exactIdx !== -1) {
    // Boost exact substring matches, especially at start or after path separator
    const boundary = exactIdx === 0 || t[exactIdx - 1] === '/' || t[exactIdx - 1] === '.' || t[exactIdx - 1] === '_';
    return 1000 + (boundary ? 200 : 0) - exactIdx * 0.5 - t.length * 0.05;
  }

  let qi = 0;
  let score = 0;
  let streak = 0;
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      streak++;
      score += 10 + streak * 5;
      if (ti === 0 || t[ti - 1] === '/' || t[ti - 1] === '.' || t[ti - 1] === '_' || t[ti - 1] === '-') {
        score += 18;
      } else if (text[ti] >= 'A' && text[ti] <= 'Z') {
        score += 14; // camelCase boundary
      }
      qi++;
    } else {
      streak = 0;
    }
  }
  if (qi < q.length) return -1;
  return score - t.length * 0.1;
}

export function fuzzyFilter<T>(query: string, items: readonly T[], toText: (item: T) => string, limit = 80): T[] {
  const q = query.trim();
  if (!q) return items.slice(0, limit);
  const scored: { item: T; score: number }[] = [];
  for (const item of items) {
    const s = fuzzyScore(q, toText(item));
    if (s > 0) scored.push({ item, score: s });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.item);
}
