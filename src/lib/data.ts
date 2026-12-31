import fs from 'node:fs';
import path from 'node:path';
import {
  categoriesDataSchema,
  dataSchema,
  type Category,
  type Item,
} from '../schema';
import { tagSlug } from './normalize';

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

/** 分类定义与条目数据放在同一目录下，可用 PICKLIST_CATEGORIES 单独覆盖 */
export function getCategoriesFile(): string {
  return process.env.PICKLIST_CATEGORIES
    ? path.resolve(process.env.PICKLIST_CATEGORIES)
    : path.join(path.dirname(getDataFile()), 'categories.json');
}

function formatZodIssues(issues: { path: PropertyKey[]; message: string }[]): string {
  return issues
    .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
    .join('\n');
}

let categoriesCache: { file: string; mtimeMs: number; categories: Category[] } | null = null;

/**
 * 读取 data/categories.json，按 (order, 文件顺序) 排序。
 * 按文件 mtime 缓存：静态构建时 100+ 张卡片各查一次也不会反复读盘，dev 下改完文件立即生效。
 */
export function getCategories(): Category[] {
  const file = getCategoriesFile();
  let raw: string;
  let mtimeMs: number;
  try {
    mtimeMs = fs.statSync(file).mtimeMs;
    if (categoriesCache && categoriesCache.file === file && categoriesCache.mtimeMs === mtimeMs) {
      return categoriesCache.categories;
    }
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    throw new Error(
      `读取 data/categories.json 失败：${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `data/categories.json 不是合法 JSON：${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const parsed = categoriesDataSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error(`data/categories.json 校验失败：\n${formatZodIssues(parsed.error.issues)}`);
  }

  const seen = new Set<string>();
  for (const category of parsed.data.categories) {
    if (seen.has(category.slug)) {
      throw new Error(`data/categories.json 中分类 slug「${category.slug}」重复`);
    }
    seen.add(category.slug);
  }

  const categories = parsed.data.categories
    .map((category, index) => ({ category, index }))
    .sort((a, b) => a.category.order - b.category.order || a.index - b.index)
    .map(({ category }) => category);

  categoriesCache = { file, mtimeMs, categories };
  return categories;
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
    throw new Error(`data/items.json 校验失败：\n${formatZodIssues(parsed.error.issues)}`);
  }

  // 条目的 category 必须是 categories.json 里声明过的 slug（或留空表示未分类）
  const known = new Set(getCategories().map((category) => category.slug));
  const unknown = parsed.data.items
    .filter((item) => item.category && !known.has(item.category))
    .map((item) => `  - ${item.id}: ${item.category}`);
  if (unknown.length > 0) {
    throw new Error(
      `data/items.json 中存在未在 data/categories.json 声明的分类：\n${unknown.join('\n')}`,
    );
  }
  return parsed.data.items;
}

/** 分类 slug → 显示名称；找不到时原样返回 */
export function getCategoryName(slug: string, categories: Category[] = getCategories()): string {
  if (!slug) return '';
  return categories.find((category) => category.slug === slug)?.name ?? slug;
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

export interface CategoryGroup extends Category {
  items: Item[];
}

/**
 * 按 categories.json 的定义把条目分组，顺序与分类定义一致（包括暂时没有条目的分类）。
 * category 为空的条目（未分类）不进入任何分组。
 */
export function buildCategoryGroups(
  list: Item[],
  categories: Category[] = getCategories(),
): CategoryGroup[] {
  const buckets = new Map<string, Item[]>(categories.map((category) => [category.slug, []]));
  for (const item of list) {
    buckets.get(item.category)?.push(item);
  }
  return categories.map((category) => ({
    ...category,
    items: buckets.get(category.slug) ?? [],
  }));
}
