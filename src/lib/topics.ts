import fs from 'node:fs';
import path from 'node:path';
import { topicsDataSchema, type Item, type Topic } from '../schema';

export function getTopicsFile(): string {
  return path.resolve(process.cwd(), 'data', 'topics.json');
}

export function getTopics(): Topic[] {
  let raw: string;
  try {
    raw = fs.readFileSync(getTopicsFile(), 'utf8');
  } catch (err) {
    throw new Error(
      `读取 data/topics.json 失败：${err instanceof Error ? err.message : String(err)}`,
    );
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `data/topics.json 不是合法 JSON：${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const parsed = topicsDataSchema.safeParse(json);
  if (!parsed.success) {
    const detail = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`data/topics.json 校验失败：\n${detail}`);
  }

  const seen = new Set<string>();
  for (const topic of parsed.data.topics) {
    if (seen.has(topic.id)) {
      throw new Error(`data/topics.json 存在重复的专题 ID：${topic.id}`);
    }
    seen.add(topic.id);
  }

  return parsed.data.topics;
}

export interface ResolvedTopic extends Omit<Topic, 'items'> {
  items: Item[];
}

export function getResolvedTopics(items: Item[]): ResolvedTopic[] {
  const itemMap = new Map(items.map((item) => [item.id, item] as const));
  return getTopics().map((topic) => {
    const resolved: Item[] = [];
    const seen = new Set<string>();
    const missing: string[] = [];
    for (const id of topic.items) {
      if (seen.has(id)) continue;
      seen.add(id);
      const item = itemMap.get(id);
      if (!item) missing.push(id);
      else resolved.push(item);
    }
    if (missing.length > 0) {
      throw new Error(`专题「${topic.name}」引用了不存在的条目：${missing.join(', ')}`);
    }
    return {
      id: topic.id,
      name: topic.name,
      desc: topic.desc,
      items: resolved,
    };
  });
}
