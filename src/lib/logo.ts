const WARM_HUES = [14, 26, 38, 48, 62, 82, 338, 356];

export function logoHue(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return WARM_HUES[hash % WARM_HUES.length] ?? 24;
}

export function logoText(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';

  const latinPrefix = trimmed.match(/^[A-Za-z0-9]+/)?.[0] ?? '';
  if (latinPrefix.length >= 2) {
    const camelParts = latinPrefix.match(/[A-Z]+(?=[A-Z][a-z]|$)|[A-Z]?[a-z]+|[0-9]+/g) ?? [];
    if (camelParts.length >= 2) {
      return camelParts
        .slice(0, 2)
        .map((part) => part[0])
        .join('')
        .toUpperCase();
    }
    if (latinPrefix === latinPrefix.toUpperCase()) return latinPrefix.slice(0, 2).toUpperCase();
    return latinPrefix[0]?.toUpperCase() ?? '';
  }

  const words = trimmed.split(/[\s\-_./]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]?.[0] ?? ''}${words[1]?.[0] ?? ''}`.toUpperCase();
  }

  if (latinPrefix) return latinPrefix.slice(0, 2).toUpperCase();

  const chars = [...trimmed];
  if (/[\u3400-\u9fff]/.test(trimmed)) return chars.slice(0, 2).join('');
  return chars.slice(0, 1).join('').toUpperCase();
}
