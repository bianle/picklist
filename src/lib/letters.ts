import { pinyin } from 'pinyin-pro';
import type { Item } from '../schema';

const collator = new Intl.Collator('zh-Hans-CN', {
  numeric: true,
  sensitivity: 'base',
});

export function letterOfName(name: string): string {
  const parts = pinyin(name.trim(), {
    pattern: 'first',
    toneType: 'none',
    type: 'array',
  });
  for (const part of parts) {
    const ch = String(part).trim().toUpperCase();
    if (/^[A-Z]$/.test(ch)) return ch;
    if (/^[0-9]$/.test(ch)) return '#';
  }
  return '#';
}

export function sortItemsByName(items: Item[]): Item[] {
  return [...items].sort((a, b) => {
    const la = letterOfName(a.name);
    const lb = letterOfName(b.name);
    if (la !== lb) {
      if (la === '#') return 1;
      if (lb === '#') return -1;
      return la.localeCompare(lb);
    }
    return collator.compare(a.name, b.name) || a.id.localeCompare(b.id);
  });
}

export function indexLetters(items: Item[]): string[] {
  const letters: string[] = [];
  for (const item of sortItemsByName(items)) {
    const letter = letterOfName(item.name);
    if (!letters.includes(letter)) letters.push(letter);
  }
  return letters;
}
