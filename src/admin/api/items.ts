import type { APIRoute } from 'astro';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { ZodError } from 'zod';
import { dataSchema, itemSchema, type Item, type PicklistData } from '../../schema';
import { generateItemId, normalizeTag, normalizeTags } from '../../lib/normalize';
import { getCategories } from '../../lib/data';

// 仅开发环境注入的路由；显式声明为按需渲染，dev server 才允许 POST
export const prerender = false;

const DATA_FILE = path.resolve(process.cwd(), 'data', 'items.json');

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  });
}

function errorMessage(err: unknown): string {
  if (err instanceof ZodError) {
    return err.issues
      .map((issue) => `${issue.path.join('.') || '条目'}: ${issue.message}`)
      .join('；');
  }
  return err instanceof Error ? err.message : String(err);
}

async function readData(): Promise<PicklistData> {
  const raw = await fs.readFile(DATA_FILE, 'utf8');
  return dataSchema.parse(JSON.parse(raw));
}

/** 校验后原子写入：先写临时文件再 rename，避免写一半损坏数据 */
async function writeData(data: PicklistData): Promise<PicklistData> {
  const validated = dataSchema.parse(data);
  const content = `${JSON.stringify(validated, null, 2)}\n`;
  const tmp = `${DATA_FILE}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, content, 'utf8');
  try {
    await fs.rename(tmp, DATA_FILE);
  } catch {
    // Windows 上目标文件偶尔被占用时退回直接写入
    await fs.writeFile(DATA_FILE, content, 'utf8');
    await fs.rm(tmp, { force: true });
  }
  return validated;
}

function cleanFields(input: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (input && typeof input === 'object' && !Array.isArray(input)) {
    for (const [rawKey, rawValue] of Object.entries(input as Record<string, unknown>)) {
      const key = rawKey.trim();
      if (!key) continue;
      out[key] = typeof rawValue === 'string' ? rawValue.trim() : String(rawValue ?? '');
    }
  }
  return out;
}

export const GET: APIRoute = async () => {
  try {
    const data = await readData();
    return jsonResponse({ ok: true, items: data.items });
  } catch (err) {
    return jsonResponse({ ok: false, error: errorMessage(err) }, 500);
  }
};

export const POST: APIRoute = async ({ request }) => {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, error: '请求体不是合法 JSON' }, 400);
  }

  const action = body?.action;

  try {
    const data = await readData();

    if (action === 'upsert') {
      const raw = (body.item ?? {}) as Record<string, unknown>;
      const isNew = Boolean(body.create);

      if (typeof raw.name !== 'string' || raw.name.trim() === '') {
        throw new Error('名称不能为空');
      }

      let id = typeof raw.id === 'string' ? raw.id.trim().toLowerCase() : '';
      if (!id) {
        if (!isNew) throw new Error('缺少条目 ID');
        id = generateItemId(raw.name, data.items.map((i) => i.id));
      }
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(id)) {
        throw new Error('ID 只能包含小写字母、数字、- 和 _');
      }

      const idx = data.items.findIndex((item) => item.id === id);
      if (isNew && idx !== -1) throw new Error(`ID「${id}」已存在，请换一个`);
      if (!isNew && idx === -1) throw new Error(`找不到条目「${id}」`);

      const category = typeof raw.category === 'string' ? raw.category.trim() : '';
      if (category && !getCategories().some((entry) => entry.slug === category)) {
        throw new Error(`分类「${category}」未在 data/categories.json 中定义`);
      }

      const item: Item = itemSchema.parse({
        id,
        name: raw.name,
        desc: raw.desc ?? '',
        icon: typeof raw.icon === 'string' ? raw.icon.trim() : '',
        category,
        tags: normalizeTags(Array.isArray(raw.tags) ? raw.tags.map(String) : []),
        commands: Array.isArray(raw.commands) ? raw.commands : [],
        links: Array.isArray(raw.links) ? raw.links : [],
        fields: cleanFields(raw.fields),
      });

      const items = isNew
        ? [...data.items, item]
        : data.items.map((existing, i) => (i === idx ? item : existing));

      const saved = await writeData({ ...data, items });
      return jsonResponse({ ok: true, item, items: saved.items });
    }

    if (action === 'delete') {
      const id = typeof body.id === 'string' ? body.id : '';
      if (!data.items.some((item) => item.id === id)) throw new Error('条目不存在');
      const saved = await writeData({
        ...data,
        items: data.items.filter((item) => item.id !== id),
      });
      return jsonResponse({ ok: true, items: saved.items });
    }

    if (action === 'renameTag') {
      const from = normalizeTag(typeof body.from === 'string' ? body.from : '');
      const to = normalizeTag(typeof body.to === 'string' ? body.to : '');
      if (!from || !to) throw new Error('标签名不能为空');
      if (from === to) return jsonResponse({ ok: true, items: data.items, changed: 0 });

      let changed = 0;
      const items = data.items.map((item) => {
        if (!item.tags.includes(from)) return item;
        changed++;
        return {
          ...item,
          tags: normalizeTags(item.tags.map((t) => (t === from ? to : t))),
        };
      });
      if (changed === 0) throw new Error(`标签「${from}」不存在`);

      const saved = await writeData({ ...data, items });
      return jsonResponse({ ok: true, items: saved.items, changed });
    }

    if (action === 'deleteTag') {
      const tag = normalizeTag(typeof body.tag === 'string' ? body.tag : '');
      if (!tag) throw new Error('标签名不能为空');
      const saved = await writeData({
        ...data,
        items: data.items.map((item) =>
          item.tags.includes(tag)
            ? { ...item, tags: item.tags.filter((t) => t !== tag) }
            : item,
        ),
      });
      return jsonResponse({ ok: true, items: saved.items });
    }

    return jsonResponse({ ok: false, error: '未知操作' }, 400);
  } catch (err) {
    return jsonResponse({ ok: false, error: errorMessage(err) }, 400);
  }
};
