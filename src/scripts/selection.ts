import { copyText } from './clipboard';
import { packageManagerLabel, resolvePackageManager } from '../lib/commands';
import { osLabels } from '../lib/labels';

interface RawCommand {
  os: string;
  run: string;
  pm?: string;
}

interface RawItem {
  id: string;
  name: string;
  commands?: RawCommand[];
}

interface SelectionItem {
  id: string;
  name: string;
  commands: RawCommand[];
}

interface Row {
  run: string;
  pm: string;
  pmLabel: string;
}

interface PmGroup {
  pm: string;
  label: string;
  rows: Row[];
}

interface OsGroup {
  os: string;
  label: string;
  pmGroups: PmGroup[];
}

const STORAGE_KEY = 'picklist:selection';
/** 固定平台分组顺序；「其他」只有在有条目时才出现 */
const OS_ORDER = ['windows', 'linux', 'macos', 'other'];

const bar = document.querySelector<HTMLElement>('[data-selection-bar]');
const countEl = document.querySelector<HTMLElement>('[data-selection-count]');
const clearBtn = document.querySelector<HTMLButtonElement>('[data-selection-clear]');
const openBtn = document.querySelector<HTMLButtonElement>('[data-selection-open]');
const dialog = document.querySelector<HTMLDialogElement>('[data-selection-dialog]');
const closeBtn = document.querySelector<HTMLButtonElement>('[data-summary-close]');
const subEl = document.querySelector<HTMLElement>('[data-summary-sub]');
const chipsEl = document.querySelector<HTMLElement>('[data-summary-items]');
const groupsEl = document.querySelector<HTMLElement>('[data-summary-groups]');

// ---------- 条目数据（复用 Base 注入的 palette-data） ----------

const items = new Map<string, SelectionItem>();
{
  const dataEl = document.getElementById('palette-data');
  if (dataEl?.textContent) {
    try {
      const parsed = JSON.parse(dataEl.textContent) as { items?: RawItem[] };
      for (const raw of parsed.items ?? []) {
        if (typeof raw?.id !== 'string' || typeof raw?.name !== 'string') continue;
        items.set(raw.id, {
          id: raw.id,
          name: raw.name,
          commands: Array.isArray(raw.commands) ? raw.commands : [],
        });
      }
    } catch {
      /* 数据解析失败时选择功能静默降级 */
    }
  }
}

// ---------- 选择状态 ----------

function loadSelection(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const ids = parsed.filter((x): x is string => typeof x === 'string' && items.has(x));
    return [...new Set(ids)];
  } catch {
    return [];
  }
}

function saveSelection(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(selected));
  } catch {
    /* 隐私模式等场景下忽略持久化失败 */
  }
}

let selected: string[] = loadSelection();

function addSelection(id: string): void {
  if (!items.has(id) || selected.includes(id)) return;
  selected = [...selected, id];
  saveSelection();
  afterChange();
}

function removeSelection(id: string): void {
  if (!selected.includes(id)) return;
  selected = selected.filter((x) => x !== id);
  saveSelection();
  afterChange();
}

function clearSelection(): void {
  if (selected.length === 0) return;
  selected = [];
  saveSelection();
  afterChange();
}

function afterChange(): void {
  syncCheckboxes();
  updateBar();
  if (dialog?.open) renderDialog();
}

// ---------- 卡片勾选框 ----------

function syncCheckboxes(): void {
  document.querySelectorAll<HTMLInputElement>('[data-item-select]').forEach((input) => {
    const checked = selected.includes(input.value);
    input.checked = checked;
    input.closest('.item-card')?.classList.toggle('is-selected', checked);
  });
}

function updateBar(): void {
  const hidden = selected.length === 0;
  if (bar) bar.hidden = hidden;
  document.body.classList.toggle('has-selection', !hidden);
  if (countEl) countEl.textContent = `已选 ${selected.length} 项`;
  if (hidden && dialog?.open) dialog.close();
}

// ---------- 并集：按 os → pm 分组 ----------

function buildGroups(): OsGroup[] {
  const seen = new Set<string>();
  const byOs = new Map<string, Map<string, Row[]>>();

  for (const id of selected) {
    const item = items.get(id);
    if (!item) continue;
    for (const cmd of item.commands) {
      const run = cmd.run.trim();
      if (!run) continue;
      const os = cmd.os || 'other';
      const pm = resolvePackageManager(cmd);
      const key = `${os}\u0000${pm}\u0000${run.replace(/\s+/g, ' ')}`;
      if (seen.has(key)) continue;
      seen.add(key);

      let pmMap = byOs.get(os);
      if (!pmMap) {
        pmMap = new Map();
        byOs.set(os, pmMap);
      }
      let rows = pmMap.get(pm);
      if (!rows) {
        rows = [];
        pmMap.set(pm, rows);
      }
      rows.push({ run, pm, pmLabel: packageManagerLabel(pm) });
    }
  }

  const order = [...OS_ORDER, ...byOs.keys()].filter((os, i, arr) => arr.indexOf(os) === i);
  const groups: OsGroup[] = [];
  for (const os of order) {
    if (os === 'other' && !byOs.has('other')) continue;
    const pmMap = byOs.get(os);
    const pmGroups: PmGroup[] = [];
    if (pmMap) {
      for (const [pm, rows] of pmMap) {
        pmGroups.push({ pm, label: packageManagerLabel(pm) || '未识别', rows });
      }
    }
    groups.push({ os, label: osLabels[os] ?? os, pmGroups });
  }
  return groups;
}

// ---------- 汇总弹层渲染 ----------

const COPY_ICON = `
  <svg class="copy-btn-icon copy-icon-copy" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="9" y="9" width="11" height="11" rx="2"></rect>
    <path d="M5 15V5a2 2 0 0 1 2-2h10"></path>
  </svg>
  <svg class="copy-btn-icon copy-icon-done" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="m5 12 4 4 10-10"></path>
  </svg>`;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function buildChip(id: string): HTMLElement {
  const name = items.get(id)?.name ?? id;
  const chip = el('span', 'summary-chip');
  chip.append(el('span', 'summary-chip-name', name));
  const remove = el('button', 'summary-chip-remove');
  remove.type = 'button';
  remove.dataset.summaryRemove = id;
  remove.setAttribute('aria-label', `移除 ${name}`);
  remove.textContent = '×';
  chip.append(remove);
  return chip;
}

function buildCard(group: OsGroup): HTMLElement {
  const card = el('section', 'cmd-card summary-card');
  card.setAttribute('aria-label', `${group.label} 命令`);

  const total = group.pmGroups.reduce((sum, pm) => sum + pm.rows.length, 0);
  const head = el('div', 'summary-card-head');
  const title = el('h3', 'cmd-card-title', group.label);
  if (total > 0) title.append(el('span', 'summary-card-count', ` · ${total} 条`));
  head.append(title);
  card.append(head);

  if (total === 0) {
    card.append(el('p', 'summary-empty', '暂无命令'));
    return card;
  }

  for (const pmGroup of group.pmGroups) {
    const section = el('div', 'pm-group');
    section.dataset.pmGroup = pmGroup.pm;

    const pmHead = el('div', 'pm-group-head');
    pmHead.append(el('span', 'pm-group-name', pmGroup.label));
    pmHead.append(el('span', 'pm-group-count', `${pmGroup.rows.length} 条`));

    const copyAll = el('button', 'summary-copy-all', `复制全部（${pmGroup.rows.length}）`);
    copyAll.type = 'button';
    copyAll.dataset.summaryCopyAll = pmGroup.rows.map((row) => row.run).join('\n');
    copyAll.setAttribute('aria-label', `复制全部 ${pmGroup.label} 命令`);
    pmHead.append(copyAll);
    section.append(pmHead);

    const body = el('div', 'cmd-card-body');
    for (const row of pmGroup.rows) {
      const rowEl = el('div', 'command-row');
      rowEl.append(el('code', 'command-text', row.run));

      const copy = el('button', 'copy-btn');
      copy.type = 'button';
      copy.dataset.copy = row.run;
      copy.title = '复制';
      copy.setAttribute('aria-label', `复制命令 ${row.run}`);
      copy.innerHTML = COPY_ICON;
      rowEl.append(copy);

      body.append(rowEl);
    }
    section.append(body);
    card.append(section);
  }

  return card;
}

function renderDialog(): void {
  const groups = buildGroups();
  const total = groups.reduce(
    (sum, group) => sum + group.pmGroups.reduce((n, pm) => n + pm.rows.length, 0),
    0,
  );
  if (subEl) subEl.textContent = `已选 ${selected.length} 项 · 共 ${total} 条命令`;
  chipsEl?.replaceChildren(...selected.map(buildChip));
  groupsEl?.replaceChildren(...groups.map(buildCard));
}

// ---------- 事件 ----------

document.addEventListener('change', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || !target.matches('[data-item-select]')) return;
  if (target.checked) addSelection(target.value);
  else removeSelection(target.value);
});

clearBtn?.addEventListener('click', clearSelection);

openBtn?.addEventListener('click', () => {
  if (selected.length === 0 || !dialog) return;
  renderDialog();
  if (!dialog.open) dialog.showModal();
});

closeBtn?.addEventListener('click', () => dialog?.close());

dialog?.addEventListener('click', (event) => {
  if (event.target === dialog) dialog.close();
});

dialog?.addEventListener('click', async (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const remove = target?.closest<HTMLButtonElement>('[data-summary-remove]');
  if (remove) {
    removeSelection(remove.dataset.summaryRemove ?? '');
    return;
  }
  const copyAll = target?.closest<HTMLButtonElement>('[data-summary-copy-all]');
  if (copyAll) {
    const ok = await copyText(copyAll.dataset.summaryCopyAll ?? '');
    const label = copyAll.textContent ?? '';
    copyAll.classList.toggle('copied', ok);
    copyAll.textContent = ok ? '已复制' : '复制失败';
    window.setTimeout(() => {
      copyAll.classList.remove('copied');
      copyAll.textContent = label;
    }, 1400);
  }
});

// 跨页/多标签页同步
window.addEventListener('storage', (event) => {
  if (event.key !== STORAGE_KEY) return;
  selected = loadSelection();
  afterChange();
});

syncCheckboxes();
updateBar();
