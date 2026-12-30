import { defineConfig } from 'astro/config';

/**
 * 仅开发环境注入录入后台和保存接口。
 * `astro build` 时 command 为 'build'，后台页面和写接口不会进入产物。
 */
function devAdmin() {
  return {
    name: 'picklist-dev-admin',
    hooks: {
      'astro:config:setup': ({ command, injectRoute }) => {
        if (command !== 'dev') return;
        injectRoute({ pattern: '/admin', entrypoint: './src/admin/admin.astro' });
        injectRoute({ pattern: '/api/items', entrypoint: './src/admin/api/items.ts' });
      },
    },
  };
}

export default defineConfig({
  // 站点正式地址：用于 canonical、OG 和 sitemap 的绝对链接
  site: 'https://list.bianle.me',
  server: { host: '127.0.0.1', port: 4321 },
  // 关闭开发工具条，避免遮挡页面底部的选择栏
  devToolbar: { enabled: false },
  vite: {
    server: {
      watch: {
        // 后台保存 data/items.json 时不要触发 Vite 整页热更新，否则会冲掉未保存的后台表单；
        // 站点页面每次请求都会重新读文件，刷新即可看到最新数据。
        ignored: ['**/data/**'],
      },
    },
  },
  integrations: [devAdmin()],
});
