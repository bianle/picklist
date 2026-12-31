# Picklist

标签驱动的个人清单站：所有内容都是带标签的条目（软件、命令、书、任意东西），本地表单录入到 `data/items.json`，Astro 生成静态页面。

- **站点**：`/` 展示全部条目，支持命令面板快速搜索；`/tags/[tag]` 为每个标签自动生成的聚合页；`/topics/[id]` 为人工精选的专题页，条目只通过 ID 引用。
- **录入后台**：仅开发环境可用的 `/admin`，表单直接读写 `data/items.json`，构建产物不包含后台和写接口。
- **数据**：一个扁平的 `items` 数组，没有“页面/清单”层级；条目的 `tags` 是唯一的组织维度。

## 快速开始

要求 Node.js >= 22.23.4（Astro 7 的要求）。

```powershell
npm install
npm run dev
```

> 如果 PowerShell 提示无法加载 `npm.ps1`（执行策略限制），把命令换成 `npm.cmd run dev` / `npm.cmd install`。

启动后打开：

- 站点：<http://127.0.0.1:4321/>
- 录入后台：<http://127.0.0.1:4321/admin>

后台保存后，切回站点页面**刷新**即可看到最新数据（开发环境为保证后台表单不被热更新冲掉，关闭了 `data/` 目录的文件监听）。

其他命令：

```powershell
npm run check     # Astro + TypeScript 类型检查
npm run build     # 生成纯静态站点到 dist/
npm run preview   # 本地预览构建产物
npm run import    # 重新执行一次性导入脚本（会覆盖 data/items.json）
```

## 录入后台

`/admin` 只在 `astro dev` 时由 `astro.config.mjs` 注入，`astro build` 不会产出它，也不存在线上写接口；开发服务器只监听 `127.0.0.1`。

- 左侧列表可筛选，点击条目编辑；“+ 新建”创建条目。
- 表单字段：名称（必填）、ID（留空自动生成，创建后不可修改）、描述、Logo（可选）、分类（可选，下拉选择 `data/categories.json` 中的分类）、标签、命令（平台 + 包管理器（可选）+ 命令，可多条）、链接（名称 + URL）、自定义字段（键值对）。
- 标签输入：回车或逗号确认；下方“已有标签”可点击添加；也支持不按回车直接保存时自动收进。
- 标签管理（左下角折叠面板）：可对标签重命名（批量更新所有条目）或删除（只移除标签，不删条目）。
- 保存：写入 `data/items.json`，先写临时文件再 rename，避免写坏文件；保存前由 Zod 校验。
- 快捷键 `Ctrl+S` 保存；有未保存修改时切换条目或关闭页面会提示。
- 条目 ID 规则：小写字母、数字、`-`、`_`。纯中文名称会自动转成拼音 slug（如 `微信开发者工具` → `weixinkaifazhegongju`），仍无法生成时回退 `item-xxxx`，也可以新建时手动填写有意义的 ID。
- 标签统一规范化：去首尾空格、去掉前导 `#`、压缩空白、英文转小写。

## 数据格式

`data/items.json`：

```json
{
  "version": 1,
  "items": [
    {
      "id": "git",
      "name": "Git",
      "desc": "版本控制",
      "icon": "/icons/git.svg",
      "category": "dev",
      "tags": ["软件", "windows", "开发工具"],
      "commands": [
        { "os": "windows", "run": "winget install -e --id Git.Git", "pm": "winget" },
        { "os": "linux", "run": "sudo apt install git" }
      ],
      "links": [{ "label": "官网", "url": "https://git-scm.com" }],
      "fields": { "作者": "Lin" }
    }
  ]
}
```

- `version`：固定为 `1`。
- `os` 取值：`windows` / `linux` / `macos` / `other`。
- `commands[].pm`：可选，包管理器（如 `winget`、`scoop`、`apt`）；留空时由 `src/lib/commands.ts` 按命令前缀自动识别，详情页据此显示包管理器标签。
- `icon`：可选，图片 URL 或本地路径（如 `/icons/git.svg`）；留空时按名称生成暖色系字母 Logo，加载失败也会自动回退。
- `desc`：支持简单 Markdown 链接 `[文字](https://...)`，会渲染为描述内的行内链接。
- `category`：可选，分类的 `slug`（字符串，留空表示未分类）；一个条目只属于一个分类，必须是在 `data/categories.json` 中声明过的 slug，对应分类页为 `/categories/[slug]/`。
- `tags`、`commands`、`links`、`fields` 都可以为空；非软件条目用 `fields` 扩展任意键值即可。
- 构建时 `src/lib/data.ts` 读取并用 Zod 校验；JSON 不合法会直接让构建失败并给出字段路径。

`data/categories.json`：

```json
{
  "version": 1,
  "categories": [
    { "slug": "dev", "name": "开发工具", "desc": "写代码、版本控制、数据库、容器与 API 调试", "order": 1 },
    { "slug": "editor", "name": "编辑器与 IDE", "desc": "代码编辑器与集成开发环境", "order": 2 }
  ]
}
```

- 分类在这里集中维护：条目的 `category` 存 `slug`，页面展示用 `name`；改名称、描述不影响 URL，也不用批量改条目
- `slug`：小写字母、数字、`-`、`_`，决定 `/categories/[slug]/` 地址，规则与条目 ID 相同
- `order`：分类展示顺序（数字小的在前，相同按文件顺序）；还没有条目的分类也会出现在分类列表页
- `desc`：可选，显示在分类页标题下方，并作为页面 SEO 描述
- `items.json` 中引用了未声明的分类 slug 时，构建/读取会直接报错并列出条目
- 后台的分类下拉框按此文件渲染；新增或改名分类改这个文件后刷新后台即可

`data/topics.json`：

```json
{
  "version": 1,
  "topics": [
    {
      "id": "new-pc-setup",
      "name": "新电脑装机清单",
      "desc": "专题说明",
      "items": ["git", "vs-code", "chrome"]
    }
  ]
}
```

- 专题条目的 `items` 只保存 item 的 `id`，同一个条目可以被多个专题引用
- 构建时按 ID 解析并校验引用，缺少条目或专题 ID 重复会直接让构建失败
- 专题内按 `items` 数组顺序展示，同一专题内重复 ID 会自动去重

## 图标

- 未配置 `icon` 时由 `src/lib/logo.ts` 按名称生成暖色系字母 Logo。
- 真实软件图标主要来自 [Simple Icons](https://simpleicons.org/)，已下载到 `public/icons/`，并在对应条目的 `icon` 字段中引用，例如 `/icons/git.svg`。
- 图标优先使用 SVG；只有官网仅提供位图时才使用 PNG，建议缩放到 64×64 或 128×128 后放入 `public/icons/`。
- 未匹配到图标的条目继续显示字母 Logo；图片加载失败时也会自动回退。

其他可用的图标来源：

- [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons)：自托管应用的 PNG/SVG/WebP 图标
- [selfh.st/icons](https://selfh.st/icons/)：风格统一的开源自托管项目图标
- [Iconify](https://iconify.design/)：聚合多个图标集的通用图标搜索
- [Wikimedia Commons](https://commons.wikimedia.org/)：许多软件的高清 SVG Logo
- [VectorLogoZone](https://www.vectorlogo.zone/)：矢量品牌 Logo 集合
- [SVG Repo](https://www.svgrepo.com/) / [SeekLogo](https://seeklogo.com/)：数量较多，使用时注意来源和授权
- 软件官网的 Press Kit / Brand Assets 页面，以及 Microsoft Store、App Store 图标

## 站点交互

- **首字母索引**：条目固定按名称升序排列，右侧显示 A–Z 字母索引（中文按拼音首字母），点击可跳转到对应分组，移动端变为顶部横向索引。
- **标签跳转**：卡片上的标签可点进对应标签页。
- **平台卡片**：按操作系统分卡片展示安装命令，每条命令前显示包管理器标签（`pm` 字段或按命令前缀自动识别），支持一键复制。
- **命令高亮**：构建时用 Shiki 的 Bash 语法高亮命令，无客户端运行时开销。
- **命令面板**：按 `Ctrl+K`（macOS 为 `⌘K`）或点击顶部“搜索”打开，可快速跳转条目、标签，或复制命令、打开链接；支持方向键选择、`Enter` 执行、`Esc` 关闭。
- **复制**：每条命令可单独复制。

## 从 winget 笔记导入

`scripts/import-winget.mjs` 是一次性迁移脚本，默认读取：

```
D:\bl\notebook\3 开发笔记\windows\windows软件\winget常用软件.md
```

也可以传路径：`node scripts/import-winget.mjs <源文件.md>`。

当前 `data/items.json` 已由该笔记导入 103 个条目（22 个标签）：

- `##` 标题转为标签，`###` 标题转为子标签；每项统一带 `软件`、`windows`。
- 条目内的代码块提取为 `windows` 命令；Markdown 链接从描述中拆到 `links`。
- 文末 7 条零散命令：`bat`、`jq` 与正文重复已跳过，其余 5 条（ripgrep、fd、fzf、zoxide、SumatraPDF）生成带 `待整理` 标签的条目。
- 少量人工修正：`UniGetUI` 拆出名称和描述；`jq` 的 `-id` 笔误改为 `--id`。

导入后以 `data/items.json` 为准，不再和原 Markdown 双向同步。

## 目录结构

```
data/items.json                 所有条目（唯一数据源）
data/categories.json            分类定义（slug / 名称 / 描述 / 排序）
data/topics.json                专题列表（只引用条目 ID）
public/icons/                   本地软件图标（主要来自 Simple Icons）
scripts/import-winget.mjs       一次性导入脚本
src/schema.ts                   Zod schema（表单接口与站点共用）
src/lib/data.ts                 读取 + 校验 items.json / categories.json、生成标签与分类分组
src/lib/topics.ts               读取 + 校验 topics.json、解析专题条目引用
src/lib/normalize.ts            标签规范化、ID 生成、标签 URL slug
src/lib/logo.ts                 字母 Logo 文本与暖色色相生成
src/lib/letters.ts              名称排序与拼音首字母计算
src/lib/code-theme.ts           暖色系 Shiki 命令高亮主题
src/layouts/Base.astro          站点布局
src/components/ItemCard.astro   条目卡片
src/components/CategoryBar.astro 分类切换条（首页 / 分类页共用）
src/components/AlphabetIndex.astro 首字母索引侧边栏
src/components/CommandPalette.astro 命令面板结构
src/pages/index.astro           全部条目
src/pages/tags/[tag].astro      标签聚合页（每个标签一个静态页）
src/pages/categories/index.astro 分类列表页
src/pages/categories/[category].astro 分类聚合页（每个分类一个静态页）
src/pages/topics/index.astro    专题列表页
src/pages/topics/[id].astro     专题详情页（每个专题一个静态页）
src/scripts/clipboard.ts        剪贴板复制工具
src/scripts/command-palette.ts  命令面板搜索与执行逻辑
src/scripts/picklist.ts         卡片命令复制、平台 Tab
src/scripts/alpha-index.ts      首字母索引跳转与滚动高亮
src/admin/admin.astro           录入后台页面（仅 dev 注入）
src/admin/client.ts             后台表单逻辑
src/admin/api/items.ts          GET 读取 / POST 增删改、标签重命名/删除（仅 dev 注入）
src/styles/global.css           全站样式（自动浅色/深色）
```

## 构建与部署

```powershell
npm run build
```

产物在 `dist/`，是纯静态 HTML/CSS/JS，可直接放到 GitHub Pages、Cloudflare Pages、Nginx 等任意静态托管（构建环境需要 Node）。已确认 `dist/` 不包含 `/admin` 和 `/api`。

`data/items.json` 改动后需要重新构建部署；站点没有后端和数据库，也没有线上编辑能力。后续如果想分离“标签的展示名/描述/排序”等元数据，可以再加一个可选的 `data/tags.json`，当前不需要。
