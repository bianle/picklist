import type { APIRoute } from 'astro';
import { buildCategoryGroups, buildTagGroups, getItems, META_TAGS } from '../lib/data';
import { getResolvedTopics } from '../lib/topics';

/** 构建时生成 /sitemap.xml：首页、分类页、专题页与所有常规标签页（元标签页除外）。 */
export const GET: APIRoute = ({ site }) => {
  const base = site ?? new URL('https://list.bianle.me');
  const items = getItems();
  const topics = getResolvedTopics(items);
  const tagGroups = buildTagGroups(items).filter(({ tag }) => !META_TAGS.has(tag));
  const categoryGroups = buildCategoryGroups(items);

  const paths = [
    '/',
    '/packs/',
    ...(categoryGroups.length > 0 ? ['/categories/'] : []),
    ...categoryGroups.map(({ slug }) => `/categories/${slug}/`),
    ...topics.map((topic) => `/topics/${topic.id}/`),
    ...items.map((item) => `/items/${item.id}/`),
    ...tagGroups.map(({ slug }) => `/tags/${slug}/`),
  ];

  const urls = paths
    .map((path) => `<url><loc>${new URL(path, base).href}</loc></url>`)
    .join('\n    ');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    ${urls}
</urlset>
`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
