# Picklist

标签驱动的个人清单站：所有内容都是带标签的条目（软件、命令、书、任意东西），本地表单录入到 `data/items.json`，Astro 生成静态页面。

- **站点**：`/` 展示全部条目，支持搜索、多标签 AND 筛选、勾选条目并合并生成安装脚本；`/tags/[tag]` 为每个标签自动生成的聚合页。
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
- 表单字段：名称（必填）、ID（留空自动生成，创建后不可修改）、描述、标签、命令（平台 + 命令，可多条）、链接（名称 + URL）、自定义字段（键值对）。
- 标签输入：回车或逗号确认；下方“已有标签”可点击添加；也支持不按回车直接保存时自动收进。
- 标签管理（左下角折叠面板）：可对标签重命名（批量更新所有条目）或删除（只移除标签，不删条目）。
- 保存：写入 `data/items.json`，先写临时文件再 rename，避免写坏文件；保存前由 Zod 校验。
- 快捷键 `Ctrl+S` 保存；有未保存修改时切换条目或关闭页面会提示。
- 条目 ID 规则：小写字母、数字、`-`、`_`。名称是纯中文时自动生成 `item-xxxx`，可以在新建时手动填写有意义的 ID。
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
      "tags": ["软件", "windows", "开发工具"],
      "commands": [
        { "os": "windows", "run": "winget install -e --id Git.Git" },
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
- `tags`、`commands`、`links`、`fields` 都可以为空；非软件条目用 `fields` 扩展任意键值即可。
- 非软件条目的“勾选”含义由使用者自己决定（比如已读/待办），勾选状态只保存在浏览器 `localStorage`（key：`picklist:selected:v1`），不写回 JSON。
- 构建时 `src/lib/data.ts` 读取并用 Zod 校验；JSON 不合法会直接让构建失败并给出字段路径。

## 站点交互

- **筛选**：搜索框匹配名称、描述、标签、命令、链接、自定义字段；顶部标签为多选 AND 筛选；卡片上的标签可点进对应标签页。
- **勾选**：卡片复选框，刷新后保留；底部栏显示已选数量。
- **复制**：每条命令可单独复制；“生成安装脚本”按所选条目 + 平台生成带 `# 名称` 注释的脚本，每条命令之间空一行，可复制或下载（Windows 为 `.ps1` 并带 UTF-8 BOM，Linux/macOS 为 `.sh`，全部平台为 `.txt`）。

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
scripts/import-winget.mjs       一次性导入脚本
src/schema.ts                   Zod schema（表单接口与站点共用）
src/lib/data.ts                 读取 + 校验 items.json、生成标签分组
src/lib/normalize.ts            标签规范化、ID 生成、标签 URL slug
src/layouts/Base.astro          站点布局（嵌入前端生成脚本所需的轻量数据）
src/components/ItemCard.astro   条目卡片
src/components/PickBar.astro    底部选择栏 + 脚本弹窗
src/pages/index.astro           全部条目 + 搜索/标签筛选
src/pages/tags/[tag].astro      标签聚合页（每个标签一个静态页）
src/scripts/picklist.ts         勾选、本地存储、复制、脚本生成/下载
src/scripts/filter.ts           首页搜索与标签筛选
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
