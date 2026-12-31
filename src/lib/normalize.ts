import { pinyin } from 'pinyin-pro';

/** 统一标签写法：去掉前导 #、压缩空白、英文转小写。 */
export function normalizeTag(tag: string): string {
  return tag
    .trim()
    .replace(/^#+/, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = normalizeTag(String(raw ?? ''));
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
  }
  return out;
}

/** 标签在 URL 中使用的片段：保留中文/字母/数字，其余转成 - */
export function tagSlug(tag: string): string {
  return (
    normalizeTag(tag)
      .replace(/[\\/]+/g, '-')
      .replace(/[^\p{L}\p{N}_-]+/gu, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '') || 'tag'
  );
}

/** 统一分类写法：去掉首尾空格、压缩空白（保留原有大小写）。 */
export function normalizeCategory(category: string): string {
  return category.trim().replace(/\s+/g, ' ');
}

/** 分类在 URL 中使用的片段：规则与标签一致 */
export function categorySlug(category: string): string {
  const slug = normalizeTag(category)
    .replace(/[\\/]+/g, '-')
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'category';
}

/** 从名称生成纯 ASCII 的 ID 片段，中文等非 ASCII 字符会被去掉。 */
export function slugifyAscii(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** 为新建条目生成唯一 ID；纯中文名称会转成拼音 slug，无法生成时回退到 item-xxxx。 */
export function generateItemId(name: string, existingIds: Iterable<string>): string {
  const existing = new Set(existingIds);
  let pinyinSlug = '';
  try {
    pinyinSlug = slugifyAscii(
      pinyin(name, { toneType: 'none', type: 'array' }).join(''),
    );
  } catch {
    pinyinSlug = '';
  }
  const base = slugifyAscii(name) || pinyinSlug || `item-${Date.now().toString(36)}`;
  if (!existing.has(base)) return base;
  for (let i = 2; i < 1000; i++) {
    const candidate = `${base}-${i}`;
    if (!existing.has(candidate)) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}
