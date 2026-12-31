import { copyText } from './clipboard';

interface PaletteCommand {
  os: string;
  run: string;
}

interface PaletteLink {
  label: string;
  url: string;
}

interface PaletteItem {
  id: string;
  name: string;
  desc: string;
  category?: string;
  tags: string[];
  commands: PaletteCommand[];
  links: PaletteLink[];
}

interface PaletteTag {
  tag: string;
  slug: string;
  count: number;
}

interface PaletteData {
  items: PaletteItem[];
  tags: PaletteTag[];
  categories: PaletteTag[];
}

type EntryKind = 'action' | 'tag' | 'item' | 'command' | 'link';

interface Entry {
  kind: EntryKind;
  group: string;
  kindLabel: string;
  title: string;
  subtitle: string;
  search: string;
  titleLower: string;
  run: () => void | Promise<void>;
}

const OS_LABELS: Record<string, string> = {
  windows: 'Windows',
  linux: 'Linux',
  macos: 'macOS',
  other: '其他',
};

const GROUP_ORDER = ['导航', '标签', '条目', '命令', '链接'];
const MAX_RESULTS = 60;

const dialog = document.querySelector<HTMLDialogElement>('[data-cmdk]');
const input = document.querySelector<HTMLInputElement>('[data-cmdk-input]');
const listEl = document.querySelector<HTMLElement>('[data-cmdk-list]');

function readPaletteData(): PaletteData {
  const el = document.getElementById('palette-data');
  if (!el?.textContent) return { items: [], tags: [], categories: [] };
  try {
    const parsed = JSON.parse(el.textContent) as Partial<PaletteData>;
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      categories: Array.isArray(parsed.categories) ? parsed.categories : [],
    };
  } catch {
    return { items: [], tags: [], categories: [] };
  }
}

function showToast(message: string): void {
  const toast = document.createElement('div');
  toast.className = 'cmdk-toast';
  toast.setAttribute('role', 'status');
  toast.textContent = message;
  document.body.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  window.setTimeout(() => {
    toast.classList.remove('is-visible');
    window.setTimeout(() => toast.remove(), 220);
  }, 1600);
}

function flashCard(card: HTMLElement): void {
  card.classList.remove('is-flash');
  void card.offsetWidth;
  card.classList.add('is-flash');
  window.setTimeout(() => card.classList.remove('is-flash'), 1600);
}

function revealItem(id: string): void {
  const card = document.querySelector<HTMLElement>(
    `[data-item-id="${id.replace(/["\\]/g, '\\$&')}"]`,
  );
  if (!card) {
    window.location.href = `/#item-${encodeURIComponent(id)}`;
    return;
  }
  card.scrollIntoView({ behavior: 'smooth', block: 'center' });
  flashCard(card);
}

function buildEntries(): Entry[] {
  const data = readPaletteData();
  const entries: Entry[] = [];

  entries.push({
    kind: 'action',
    group: '导航',
    kindLabel: '导航',
    title: '回到全部条目',
    subtitle: '打开首页',
    search: '首页 全部条目 home',
    titleLower: '回到全部条目',
    run: () => {
      window.location.href = '/';
    },
  });

  entries.push({
    kind: 'action',
    group: '导航',
    kindLabel: '导航',
    title: '浏览分类',
    subtitle: '打开分类页',
    search: '分类 categories category',
    titleLower: '浏览分类',
    run: () => {
      window.location.href = '/categories/';
    },
  });

  for (const category of data.categories) {
    entries.push({
      kind: 'tag',
      group: '分类',
      kindLabel: '分类',
      title: category.tag,
      subtitle: `${category.count} 个条目`,
      search: `${category.tag} 分类 category`,
      titleLower: category.tag.toLowerCase(),
      run: () => {
        window.location.href = `/categories/${category.slug}/`;
      },
    });
  }

  for (const tag of data.tags) {
    entries.push({
      kind: 'tag',
      group: '标签',
      kindLabel: '标签',
      title: `#${tag.tag}`,
      subtitle: `${tag.count} 个条目`,
      search: `${tag.tag} 标签 tag`,
      titleLower: `#${tag.tag}`.toLowerCase(),
      run: () => {
        window.location.href = `/tags/${tag.slug}/`;
      },
    });
  }

  for (const item of data.items) {
    const itemTags = item.tags.join(' ');
    const itemCategory = item.category ?? '';
    const commandTexts = item.commands.map((cmd) => cmd.run).join(' ');
    const linkTexts = item.links.flatMap((link) => [link.label, link.url]).join(' ');
    const subtitle =
      item.desc || item.commands[0]?.run || (item.tags.length > 0 ? item.tags.join(' · ') : '');

    entries.push({
      kind: 'item',
      group: '条目',
      kindLabel: '条目',
      title: item.name,
      subtitle,
      search: `${item.id} ${item.name} ${item.desc} ${itemCategory} ${itemTags} ${commandTexts} ${linkTexts}`.toLowerCase(),
      titleLower: item.name.toLowerCase(),
      run: () => revealItem(item.id),
    });

    for (const cmd of item.commands) {
      const osLabel = OS_LABELS[cmd.os] ?? cmd.os;
      entries.push({
        kind: 'command',
        group: '命令',
        kindLabel: '复制',
        title: cmd.run,
        subtitle: `${item.name} · ${osLabel}`,
        search: `${cmd.run} ${item.name} ${itemTags} ${osLabel}`.toLowerCase(),
        titleLower: cmd.run.toLowerCase(),
        run: async () => {
          const ok = await copyText(cmd.run);
          showToast(ok ? '已复制命令' : '复制失败');
        },
      });
    }

    for (const link of item.links) {
      const label = link.label || link.url;
      entries.push({
        kind: 'link',
        group: '链接',
        kindLabel: '打开',
        title: label,
        subtitle: `${item.name} · ${link.url}`,
        search: `${label} ${link.url} ${item.name} ${itemTags}`.toLowerCase(),
        titleLower: label.toLowerCase(),
        run: () => {
          window.open(link.url, '_blank', 'noopener,noreferrer');
        },
      });
    }
  }

  return entries;
}

const entries = buildEntries();
const entriesBySearch = entries.map((entry) => entry.search);

let visibleEntries: Entry[] = [];
let activeIndex = 0;

function scoreEntry(entry: Entry, tokens: string[]): number {
  let score = 0;
  for (const token of tokens) {
    if (entry.titleLower.startsWith(token)) score += 30;
    else if (entry.titleLower.includes(token)) score += 15;
    else score += 1;
  }
  return score;
}

function filterEntries(query: string): Entry[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return entries.slice(0, MAX_RESULTS);
  }

  const matched: { entry: Entry; score: number; index: number }[] = [];
  entries.forEach((entry, index) => {
    const haystack = entriesBySearch[index] ?? entry.search;
    if (tokens.every((token) => haystack.includes(token))) {
      matched.push({ entry, score: scoreEntry(entry, tokens), index });
    }
  });

  matched.sort((a, b) => b.score - a.score || a.index - b.index);
  return matched.slice(0, MAX_RESULTS).map((m) => m.entry);
}

function render(query: string): void {
  if (!listEl || !input) return;
  visibleEntries = filterEntries(query);
  activeIndex = 0;
  listEl.innerHTML = '';

  if (visibleEntries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'cmdk-empty';
    empty.textContent = '没有匹配的命令或条目';
    listEl.appendChild(empty);
    input.removeAttribute('aria-activedescendant');
    return;
  }

  const groups = new Map<string, Entry[]>();
  for (const entry of visibleEntries) {
    const bucket = groups.get(entry.group);
    if (bucket) bucket.push(entry);
    else groups.set(entry.group, [entry]);
  }

  const queryTokens = query.trim();
  const groupNames = [...groups.keys()].sort((a, b) => {
    if (!queryTokens) return GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b);
    const aBest = groups.get(a)?.[0];
    const bBest = groups.get(b)?.[0];
    const aScore = aBest ? scoreEntry(aBest, queryTokens.toLowerCase().split(/\s+/)) : 0;
    const bScore = bBest ? scoreEntry(bBest, queryTokens.toLowerCase().split(/\s+/)) : 0;
    return bScore - aScore || GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b);
  });

  let globalIndex = 0;
  for (const groupName of groupNames) {
    const groupEl = document.createElement('div');
    groupEl.className = 'cmdk-group';
    groupEl.setAttribute('role', 'group');
    groupEl.setAttribute('aria-label', groupName);

    const titleEl = document.createElement('div');
    titleEl.className = 'cmdk-group-title';
    titleEl.textContent = groupName;
    groupEl.appendChild(titleEl);

    for (const entry of groups.get(groupName) ?? []) {
      const index = globalIndex++;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cmdk-item';
      btn.id = `cmdk-opt-${index}`;
      btn.dataset.cmdkIndex = String(index);
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', 'false');

      const main = document.createElement('span');
      main.className = 'cmdk-item-main';
      const title = document.createElement('span');
      title.className = 'cmdk-item-title';
      title.textContent = entry.title;
      main.appendChild(title);
      if (entry.subtitle) {
        const subtitle = document.createElement('span');
        subtitle.className = 'cmdk-item-sub';
        subtitle.textContent = entry.subtitle;
        main.appendChild(subtitle);
      }

      const kind = document.createElement('span');
      kind.className = `cmdk-item-kind cmdk-kind-${entry.kind}`;
      kind.textContent = entry.kindLabel;

      btn.append(main, kind);
      groupEl.appendChild(btn);
    }

    listEl.appendChild(groupEl);
  }

  updateActive();
}

function updateActive(): void {
  if (!listEl || !input) return;
  const items = listEl.querySelectorAll<HTMLButtonElement>('.cmdk-item');
  items.forEach((itemEl) => {
    const index = Number(itemEl.dataset.cmdkIndex ?? '-1');
    const active = index === activeIndex;
    itemEl.classList.toggle('is-active', active);
    itemEl.setAttribute('aria-selected', String(active));
    if (active) itemEl.scrollIntoView({ block: 'nearest' });
  });
  if (items.length > 0) {
    input.setAttribute('aria-activedescendant', `cmdk-opt-${activeIndex}`);
  } else {
    input.removeAttribute('aria-activedescendant');
  }
}

function moveActive(delta: number): void {
  if (visibleEntries.length === 0) return;
  activeIndex = (activeIndex + delta + visibleEntries.length) % visibleEntries.length;
  updateActive();
}

async function runActive(): Promise<void> {
  const entry = visibleEntries[activeIndex];
  if (!entry) return;
  closePalette();
  await entry.run();
}

function openPalette(): void {
  if (!dialog || !input) return;
  if (typeof dialog.showModal === 'function') {
    if (!dialog.open) dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }
  input.value = '';
  render('');
  input.focus();
}

function closePalette(): void {
  if (!dialog) return;
  if (typeof dialog.close === 'function' && dialog.open) dialog.close();
  else dialog.removeAttribute('open');
}

function isMac(): boolean {
  return /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
}

document.querySelectorAll<HTMLElement>('[data-cmdk-key]').forEach((el) => {
  el.textContent = isMac() ? '⌘ K' : 'Ctrl K';
});

document.querySelectorAll<HTMLButtonElement>('[data-cmdk-open]').forEach((btn) => {
  btn.addEventListener('click', openPalette);
});

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    if (dialog?.open) closePalette();
    else openPalette();
  }
});

input?.addEventListener('input', () => {
  render(input.value);
});

input?.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    moveActive(1);
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    moveActive(-1);
  } else if (event.key === 'Enter') {
    event.preventDefault();
    void runActive();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    closePalette();
  }
});

listEl?.addEventListener('pointermove', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const itemEl = target?.closest<HTMLButtonElement>('.cmdk-item');
  if (!itemEl) return;
  const index = Number(itemEl.dataset.cmdkIndex ?? '-1');
  if (index >= 0 && index !== activeIndex) {
    activeIndex = index;
    updateActive();
  }
});

listEl?.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const itemEl = target?.closest<HTMLButtonElement>('.cmdk-item');
  if (!itemEl) return;
  const index = Number(itemEl.dataset.cmdkIndex ?? '-1');
  if (index >= 0 && index < visibleEntries.length) {
    activeIndex = index;
    void runActive();
  }
});

dialog?.addEventListener('click', (event) => {
  if (event.target === dialog) closePalette();
});

dialog?.addEventListener('cancel', (event) => {
  event.preventDefault();
  closePalette();
});
