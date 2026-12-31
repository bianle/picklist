import fs from 'node:fs';
import path from 'node:path';
import { dataSchema, type Item } from '../schema';
import { categorySlug, tagSlug } from './normalize';

/**
 * 每次调用都从磁盘读取 data/items.json，而不是静态 import JSON。
 * 这样开发环境下后台写入数据后，站点页面刷新即可看到最新内容，
 * 同时不会触发 Vite 的整页热更新把后台表单冲掉。
 */
export function getDataFile(): string {
  return process.env.PICKLIST_DATA
    ? path.resolve(process.env.PICKLIST_DATA)
    : path.resolve(process.cwd(), 'data', 'items.json');
}

export function getItems(): Item[] {
  let raw: string;
  try {
    raw = fs.readFileSync(getDataFile(), 'utf8');
  } catch (err) {
    throw new Error(
      `读取 data/items.json 失败：${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `data/items.json 不是合法 JSON：${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const parsed = dataSchema.safeParse(json);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`data/items.json 校验失败：\n${detail}`);
  }
  return parsed.data.items;
}

/**
 * 仅用于描述「这是什么条目」的元标签：几乎每个条目都带。
 * 对应的标签页与首页内容重复，不进入 sitemap、不收录、也不出现在命令面板的标签建议里。
 */
export const META_TAGS = new Set(['软件', 'windows']);

export interface TagGroup {
  tag: string;
  slug: string;
  items: Item[];
}

export function buildTagGroups(list: Item[]): TagGroup[] {
  const map = new Map<string, Item[]>();
  for (const item of list) {
    for (const tag of item.tags) {
      const bucket = map.get(tag);
      if (bucket) bucket.push(item);
      else map.set(tag, [item]);
    }
  }

  const usedSlugs = new Set<string>();
  return [...map.entries()]
    .map(([tag, tagItems]) => {
      let slug = tagSlug(tag);
      if (usedSlugs.has(slug)) {
        let i = 2;
        while (usedSlugs.has(`${slug}-${i}`)) i++;
        slug = `${slug}-${i}`;
      }
      usedSlugs.add(slug);
      return { tag, slug, items: tagItems };
    })
    .sort((a, b) => b.items.length - a.items.length || a.tag.localeCompare(b.tag, 'zh'));
}

export interface CategoryGroup {
  category: string;
  slug: string;
  items: Item[];
}

/**
 * 按条目的 category 字段分组。category 为空的条目（未分类）不进入任何分组。
 * 分组顺序：条目多的在前，同数量按名称排序。
 */
export function buildCategoryGroups(list: Item[]): CategoryGroup[] {
  const map = new Map<string, Item[]>();
  for (const item of list) {
    const category = item.category.trim();
    if (!category) continue;
    const bucket = map.get(category);
    if (bucket) bucket.push(item);
    else map.set(category, [item]);
  }

  const usedSlugs = new Set<string>();
  return [...map.entries()]
    .map(([category, categoryItems]) => {
      let slug = categorySlug(category);
      if (usedSlugs.has(slug)) {
        let i = 2;
        while (usedSlugs.has(`${slug}-${i}`)) i++;
        slug = `${slug}-${i}`;
      }
      usedSlugs.add(slug);
      return { category, slug, items: categoryItems };
    })
    .sort((a, b) => b.items.length - a.items.length || a.category.localeCompare(b.category, 'zh'));
}
