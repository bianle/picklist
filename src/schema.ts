import { z } from 'zod';

export const OS_VALUES = ['windows', 'linux', 'macos', 'other'] as const;

export const osSchema = z.enum(OS_VALUES);

export const commandSchema = z.object({
  os: osSchema.default('other'),
  run: z.string().trim().min(1, '命令不能为空'),
  pm: z.string().trim().optional(),
});

export const linkSchema = z.object({
  label: z.string().trim().default(''),
  url: z.string().trim().pipe(z.url({ error: '链接格式不正确' })),
});

export const fieldValueSchema = z.union([z.string(), z.number(), z.boolean()]);

export const itemSchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9][a-z0-9_-]*$/, 'ID 只能包含小写字母、数字、- 和 _'),
  name: z.string().trim().min(1, '名称不能为空'),
  desc: z.string().trim().default(''),
  icon: z.string().trim().optional(),
  category: z.string().trim().default(''),
  tags: z.array(z.string().trim().min(1)).default([]),
  commands: z.array(commandSchema).default([]),
  links: z.array(linkSchema).default([]),
  fields: z.record(z.string(), fieldValueSchema).default({}),
});

export const dataSchema = z.object({
  version: z.literal(1),
  items: z.array(itemSchema),
});

export const categorySchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9][a-z0-9_-]*$/, '分类 slug 只能包含小写字母、数字、- 和 _'),
  name: z.string().trim().min(1, '分类名称不能为空'),
  desc: z.string().trim().default(''),
  order: z.number().int().default(0),
});

export const categoriesDataSchema = z.object({
  version: z.literal(1),
  categories: z.array(categorySchema),
});

export type Item = z.infer<typeof itemSchema>;
export type Command = z.infer<typeof commandSchema>;
export type LinkItem = z.infer<typeof linkSchema>;
export type PicklistData = z.infer<typeof dataSchema>;
export type Category = z.infer<typeof categorySchema>;
export type CategoriesData = z.infer<typeof categoriesDataSchema>;

export const topicSchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9][a-z0-9_-]*$/, '专题 ID 只能包含小写字母、数字、- 和 _'),
  name: z.string().trim().min(1, '专题名称不能为空'),
  desc: z.string().trim().default(''),
  items: z.array(z.string().trim().min(1)).default([]),
});

export const topicsDataSchema = z.object({
  version: z.literal(1),
  topics: z.array(topicSchema),
});

export type Topic = z.infer<typeof topicSchema>;
export type TopicsData = z.infer<typeof topicsDataSchema>;
