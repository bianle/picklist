/**
 * 把 winget 常用软件 Markdown 笔记一次性导入为 data/items.json。
 *
 * 用法：
 *   node scripts/import-winget.mjs [源 Markdown 路径]
 * 不传路径时默认读取：
 *   D:\bl\notebook\3 开发笔记\windows\windows软件\winget常用软件.md
 *
 * 说明：这是一次性迁移脚本。之后以 data/items.json 为准，不再和 Markdown 双向同步。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const defaultSrc = 'D:\\bl\\notebook\\3 开发笔记\\windows\\windows软件\\winget常用软件.md';
const src = path.resolve(process.argv[2] ?? defaultSrc);
const outFile = path.join(root, 'data', 'items.json');

if (!fs.existsSync(src)) {
  console.error(`找不到源文件：${src}`);
  process.exit(1);
}

const md = fs
  .readFileSync(src, 'utf8')
  .replace(/^\uFEFF/, '')
  .replace(/\r\n?/g, '\n');
const lines = md.split('\n');

/** 纯中文名称的固定 ID，避免生成 item-001 这类无语义 ID */
const ID_OVERRIDES = {
  迅雷: 'xunlei',
  百度网盘: 'baidu-netdisk',
  阿里云盘: 'aliyun-drive',
  微信: 'wechat',
  微信开发者工具: 'weixin-devtools',
  '小狼毫 (Weasel)': 'weasel',
};

/** 原笔记里纯文本条目没区分名称和说明，这里做几处人工修正 */
const NAME_DESC_OVERRIDES = {
  'UniGetUI winget等的UI界面': { name: 'UniGetUI', desc: 'winget 等的 UI 界面' },
};

/** 文末散落命令的显示名 */
const LOOSE_NAMES = {
  'BurntSushi.ripgrep.MSVC': 'ripgrep',
  'sharkdp.fd': 'fd',
  'sharkdp.bat': 'bat',
  'jqlang.jq': 'jq',
  'junegunn.fzf': 'fzf',
  'ajeetdsouza.zoxide': 'zoxide',
  'SumatraPDF.SumatraPDF': 'SumatraPDF',
};

function normalizeTag(tag) {
  return String(tag).trim().replace(/^#+/, '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function uniqueStrings(list) {
  return [...new Set(list)];
}

function asciiSlug(input) {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function stripHeadingNumber(text) {
  return text.trim().replace(/^\d+\s+/, '').trim();
}

/** 解析 `- **名称** 描述 [链接](url)` 或 `- 纯文本名称` */
function parseBullet(content) {
  const override = NAME_DESC_OVERRIDES[content.trim()];
  if (override) return { ...override, links: [] };

  const bold = content.match(/^\*\*(.+?)\*\*\s*(.*)$/);
  const name = bold ? bold[1].trim() : content.trim();
  const rest = bold ? bold[2].trim() : '';
  const links = [];
  const desc = rest
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label, url) => {
      links.push({ label: label.trim(), url });
      return label;
    })
    .replace(/\s+/g, ' ')
    .trim();
  return { name, desc, links };
}

/** 从 winget 命令中提取包 ID（用于去重） */
function packageIdOf(run) {
  const m = run.match(/--?id\s+(\S+)/);
  if (m) return m[1].toLowerCase();
  const tokens = run.trim().split(/\s+/);
  return (tokens[tokens.length - 1] ?? '').toLowerCase();
}

const items = [];
const usedIds = new Set();
const looseSeen = new Set();
let seq = 0;

function makeId(name) {
  let base = ID_OVERRIDES[name] ?? asciiSlug(name);
  if (!base) base = `item-${String(seq).padStart(3, '0')}`;
  let id = base;
  let n = 2;
  while (usedIds.has(id)) id = `${base}-${n++}`;
  usedIds.add(id);
  return id;
}

function pushEntry({ name, desc, tags, commands, links }) {
  seq++;
  items.push({
    id: makeId(name),
    name,
    desc: desc ?? '',
    tags: uniqueStrings(tags.map(normalizeTag).filter(Boolean)),
    commands,
    links,
    fields: {},
  });
}

let category = '';
let subcategory = '';
/** @type {null | { name: string, desc: string, links: any[], notes: string[], commands: any[], fenceCount: number }} */
let current = null;
let inFence = false;
let fenceLines = [];
let fenceTarget = null; // { attach: boolean }

function currentTags() {
  return ['软件', 'windows', category, subcategory].filter(Boolean);
}

function finalizeCurrent() {
  if (!current) return;
  const desc = [current.desc, ...current.notes].filter(Boolean).join('；');
  pushEntry({
    name: current.name,
    desc,
    tags: currentTags(),
    commands: current.commands,
    links: current.links,
  });
  current = null;
}

function addLooseCommand(run) {
  const idMatch = run.match(/--?id\s+(\S+)/);
  const pkgOriginal = idMatch ? idMatch[1] : run.trim().split(/\s+/).pop();
  const pkg = (pkgOriginal ?? '').toLowerCase();
  if (!pkg) return;
  const existsInItems = items.some((item) =>
    item.commands.some((cmd) => packageIdOf(cmd.run) === pkg),
  );
  if (existsInItems || looseSeen.has(pkg)) return;
  looseSeen.add(pkg);
  const name =
    LOOSE_NAMES[pkgOriginal] ?? pkgOriginal.split('.').filter(Boolean).pop() ?? pkg;
  pushEntry({
    name,
    desc: '从文末散落命令导入，待整理',
    tags: ['软件', 'windows', '待整理'],
    commands: [{ os: 'windows', run }],
    links: [],
  });
}

for (const line of lines) {
  if (inFence) {
    if (/^\s*```/.test(line)) {
      inFence = false;
      const code = fenceLines.map((l) => l.trim()).filter(Boolean);
      if (fenceTarget?.attach && current) {
        current.fenceCount++;
        for (const ln of code) {
          if (/^winget\s+/i.test(ln)) {
            // 原文 jq 的 `-id` 是笔误，统一成 `--id`
            const run = ln.replace(/^winget install -e -id\s+/, 'winget install -e --id ');
            current.commands.push({ os: 'windows', run });
          } else {
            current.notes.push(ln);
          }
        }
      } else {
        for (const ln of code) {
          if (/^winget\s+/i.test(ln)) addLooseCommand(ln);
        }
      }
      fenceLines = [];
      fenceTarget = null;
    } else {
      fenceLines.push(line);
    }
    continue;
  }

  const h2 = line.match(/^##\s+(.+)/);
  if (h2) {
    finalizeCurrent();
    category = stripHeadingNumber(h2[1]);
    subcategory = '';
    continue;
  }

  const h3 = line.match(/^###\s+(.+)/);
  if (h3) {
    finalizeCurrent();
    subcategory = stripHeadingNumber(h3[1]);
    continue;
  }

  const bullet = line.match(/^-\s+(.+)/);
  if (bullet) {
    finalizeCurrent();
    const { name, desc, links } = parseBullet(bullet[1]);
    current = { name, desc, links, notes: [], commands: [], fenceCount: 0 };
    continue;
  }

  const fence = line.match(/^(\s*)```/);
  if (fence) {
    inFence = true;
    fenceLines = [];
    const indent = fence[1].length;
    // 条目下第一段代码块（无论是否缩进）都归属该条目；
    // 已有代码块后再次出现无缩进代码块，视为文末散落命令。
    const attach = Boolean(current) && (current.fenceCount === 0 || indent > 0);
    fenceTarget = { attach };
  }
}
finalizeCurrent();

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify({ version: 1, items }, null, 2)}\n`, 'utf8');

const withCommands = items.filter((i) => i.commands.length > 0).length;
const loose = items.filter((i) => i.tags.includes('待整理')).map((i) => i.name);
const tags = [...new Set(items.flatMap((i) => i.tags))];
console.log(`已导入 ${items.length} 个条目（${withCommands} 个带命令，${items.length - withCommands} 个无命令）`);
console.log(`标签 ${tags.length} 个：${tags.join('、')}`);
if (loose.length) console.log(`文末散落命令新增条目：${loose.join('、')}`);
console.log(`输出：${outFile}`);
