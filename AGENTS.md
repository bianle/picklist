# AGENTS.md

给在本仓库里工作的编码助手看的约定。项目背景与完整功能说明见 `README.md`，这里只写容易踩坑或看不出规律的地方。

## 项目一句话

标签驱动的个人清单站（Astro 纯静态），数据在 `data/*.json`，构建产物在 `dist/`，线上域名为 `https://list.bianle.me`。

## 数据是唯一事实来源

- 条目只改 `data/items.json`，专题改 `data/topics.json`，分类改 `data/categories.json`；**不要手改 `dist/`、`.astro/`、`node_modules/`**。
- 字段合法性以 `src/schema.ts` 的 Zod 校验为准；JSON 不合法会让构建直接失败。
- `topics.json` 的 `items` 只存条目 `id`，不能引用不存在的 id。

## 新增/修改条目的惯例

- 新条目追加到 `items` 数组末尾；`id` 用小写字母、数字、`-`、`_`（中文名在后台保存时会转拼音 slug，手写时优先沿用已有 id 的命名习惯）。
- `category` 只能用 `data/categories.json` 里的 `slug`（如 `cli`、`system`、`dev`、`network`）。
- 常用标签：`软件`、`windows` / `linux`、`终端`、`工具箱`、`开发工具` 等；标签会被规范化（去首尾空格、去前导 `#`、英文字母小写）。
- `icon` 是可选的，没有合适图标就省略，站点会自动生成字母 Logo。
- `commands` 每一项是 `{ os, run, pm? }`：
  - `os` 取值 `windows` / `linux` / `macos` / `other`。
  - `run` 是可直接执行的完整命令。
  - `pm`（包管理器）可省略，由 `src/lib/commands.ts` 按命令前缀识别（winget、scoop、apt、brew、npm 等）；只有前缀认不出时才显式填 `pm`。
  - 同一个条目的 Windows 命令通常 winget 在前、scoop 在后，例如：
    `{ "os": "windows", "run": "scoop install <name>" }`
  - Linux 条目惯例给三条：`sudo apt install <pkg>`、`sudo dnf install <pkg>`、`sudo pacman -S <pkg>`。
  - 只有某个平台存在时就不要硬凑其它平台（如 `atd` 只有 linux 命令）。
- 新增命令或条目后，顺手确认包名真实存在（winget / scoop search / apt 源），别凭记忆编。

## 验证

- 没有 `test` 脚本，改完用类型检查 + 构建验证：

```powershell
npm.cmd run check
npm.cmd run build
```

- Windows PowerShell 执行策略可能拦 `npm.ps1`，统一用 `npm.cmd`。
- 站点是纯静态，当前构建约 200 页；只改数据时构建很快。
- 需要看实际效果用 `npm.cmd run preview`（默认 `http://127.0.0.1:4321/`），`/admin` 只在 `astro dev` 下存在。

## 别动的东西

- `wrangler.jsonc`、`public/_redirects` 是部署配置，非相关需求不要改。
- `/admin` 与 `src/admin/api/*` 只在 dev 环境注入，构建产物里本来就没有它们——这是设计，不是 bug，不要"修"成线上可用。
- 命令区的平台卡片/包管理器分组 UI 在 `src/components/ItemCard.astro`、`src/pages/items/[id].astro` 与 `src/scripts/selection.ts`，改样式时保持单条详情页与选中汇总弹层一致。
- 不要引入新的 npm 依赖，除非需求确实需要且先和用户确认。

## Git

- 远端：`github` = `git@github.com:bianle/picklist.git`（`main` 跟踪它）；另有 `origin` = `git@git.ttkaifa.com:bianle/picklist.git`。
- 提交信息用 `feat:` / `fix:` / `data:` / `chore:` 前缀加中文简述（参考 `git log`）。
- 改完先说明改动、等用户说「推送」再 commit + push，不要擅自推送。
