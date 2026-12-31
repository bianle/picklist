import { normalizeTags } from '../lib/normalize';

interface Command {
  os: string;
  run: string;
  pm?: string;
}

interface LinkItem {
  label: string;
  url: string;
}

type FieldValue = string | number | boolean;

interface Item {
  id: string;
  name: string;
  desc: string;
  icon?: string;
  category?: string;
  tags: string[];
  commands: Command[];
  links: LinkItem[];
  fields: Record<string, FieldValue>;
}

interface RawItem {
  id: string;
  name: string;
  desc: string;
  icon: string;
  category: string;
  tags: string[];
  commands: Command[];
  links: LinkItem[];
  fields: Record<string, string>;
}

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`找不到页面元素 #${id}`);
  return el as T;
}

function esc(value: unknown): string {
  return String(value).replace(
    /[&<>"']/g,
    (ch) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] ?? ch,
  );
}

let items: Item[] = [];

const form = $<HTMLFormElement>('item-form');
const fName = $<HTMLInputElement>('f-name');
const fId = $<HTMLInputElement>('f-id');
const fDesc = $<HTMLTextAreaElement>('f-desc');
const fIcon = $<HTMLInputElement>('f-icon');
const fCategory = $<HTMLSelectElement>('f-category');

interface CategoryInfo {
  slug: string;
  name: string;
  desc?: string;
}

const categories: CategoryInfo[] = (() => {
  try {
    const el = document.getElementById('categories-data');
    return el?.textContent ? (JSON.parse(el.textContent) as CategoryInfo[]) : [];
  } catch {
    return [];
  }
})();

const categoryNames = new Map(categories.map((category) => [category.slug, category.name]));

function categoryNameOf(slug: string): string {
  return categoryNames.get(slug) ?? slug;
}
const formTitle = $<HTMLElement>('form-title');
const saveStatus = $<HTMLElement>('save-status');
const saveBtn = $<HTMLButtonElement>('save-btn');
const deleteBtn = $<HTMLButtonElement>('delete-btn');
const resetBtn = $<HTMLButtonElement>('reset-btn');
const newBtn = $<HTMLButtonElement>('new-item-btn');
const tagEditor = $<HTMLDivElement>('tag-editor');
const tagSuggest = $<HTMLDivElement>('tag-suggest');
const commandRows = $<HTMLDivElement>('command-rows');
const linkRows = $<HTMLDivElement>('link-rows');
const fieldRows = $<HTMLDivElement>('field-rows');
const itemList = $<HTMLDivElement>('admin-item-list');
const itemSearch = $<HTMLInputElement>('admin-search');
const tagListEl = $<HTMLDivElement>('admin-tag-list');

const OS_OPTIONS: Array<[string, string]> = [
  ['windows', 'Windows'],
  ['linux', 'Linux'],
  ['macos', 'macOS'],
  ['other', '其他'],
];

let editingId: string | null = null;
let draftTags: string[] = [];
let dirtySnapshot = '';
let listQuery = '';
let busy = false;

function isDirty(): boolean {
  return JSON.stringify(collectRaw()) !== dirtySnapshot;
}

function confirmDiscard(): boolean {
  if (!isDirty()) return true;
  return window.confirm('当前条目有未保存的修改，确定放弃吗？');
}

function setStatus(text: string, kind: '' | 'ok' | 'error' = ''): void {
  saveStatus.textContent = text;
  saveStatus.className = `save-status${kind ? ` ${kind}` : ''}`;
}

function setBusy(value: boolean): void {
  busy = value;
  saveBtn.disabled = value;
  saveBtn.textContent = value ? '保存中…' : '保存';
}

function allTags(): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const item of items) {
    for (const tag of item.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()].sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh'),
  );
}

/* ---------- 标签编辑 ---------- */

function renderTags(focus = false): void {
  const chips = draftTags
    .map(
      (tag) =>
        `<span class="draft-tag">${esc(tag)}<button type="button" data-remove-tag="${esc(tag)}" aria-label="移除标签 ${esc(tag)}">×</button></span>`,
    )
    .join('');
  tagEditor.innerHTML = `${chips}<input id="tag-input" class="tag-input" placeholder="${
    draftTags.length ? '继续添加…' : '输入标签后回车'
  }" autocomplete="off" aria-label="添加标签" />`;
  const input = tagEditor.querySelector<HTMLInputElement>('#tag-input');
  input?.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
      event.preventDefault();
      const value = input.value;
      input.value = '';
      addTag(value);
    } else if (event.key === 'Backspace' && input.value === '' && draftTags.length > 0) {
      draftTags.pop();
      renderTags(true);
    }
  });
  renderTagSuggest();
  if (focus) tagEditor.querySelector<HTMLInputElement>('#tag-input')?.focus();
}

function addTag(raw: string): void {
  const parts = normalizeTags(raw.split(/[,，]/));
  if (parts.length === 0) return;
  let changed = false;
  for (const tag of parts) {
    if (!draftTags.includes(tag)) {
      draftTags.push(tag);
      changed = true;
    }
  }
  if (changed) renderTags(true);
}

function renderTagSuggest(): void {
  const candidates = allTags()
    .map(([tag]) => tag)
    .filter((tag) => !draftTags.includes(tag));
  tagSuggest.innerHTML = candidates.length
    ? `<span class="tag-suggest-label">已有标签：</span>${candidates
        .map(
          (tag) =>
            `<button type="button" class="suggest-chip" data-add-tag="${esc(tag)}">${esc(tag)}</button>`,
        )
        .join('')}`
    : '';
}

tagEditor.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const btn = target?.closest<HTMLButtonElement>('[data-remove-tag]');
  if (!btn) return;
  const tag = btn.dataset.removeTag ?? '';
  draftTags = draftTags.filter((t) => t !== tag);
  renderTags(true);
});

tagSuggest.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const btn = target?.closest<HTMLButtonElement>('[data-add-tag]');
  if (!btn) return;
  addTag(btn.dataset.addTag ?? '');
});

function collectTags(): string[] {
  const pending = tagEditor.querySelector<HTMLInputElement>('#tag-input')?.value ?? '';
  return normalizeTags([...draftTags, ...pending.split(/[,，]/)]);
}

/* ---------- 命令 / 链接 / 字段行 ---------- */

function osSelectHtml(selected: string): string {
  return `<select class="input os-select" data-cmd-os aria-label="平台">${OS_OPTIONS.map(
    ([value, label]) =>
      `<option value="${value}"${value === selected ? ' selected' : ''}>${label}</option>`,
  ).join('')}</select>`;
}

function commandRowHtml(cmd: Command): string {
  return `<div class="repeat-row">${osSelectHtml(cmd.os)}<input class="input pm-input" data-cmd-pm value="${esc(
    cmd.pm ?? '',
  )}" placeholder="包管理器" aria-label="包管理器" autocomplete="off" list="pm-options" /><input class="input grow" data-cmd-run value="${esc(
    cmd.run,
  )}" placeholder="winget install -e --id ..." aria-label="命令" autocomplete="off" /><button type="button" class="icon-btn" data-remove-row aria-label="删除命令">×</button></div>`;
}

function linkRowHtml(link: LinkItem): string {
  return `<div class="repeat-row"><input class="input grow" data-link-label value="${esc(
    link.label,
  )}" placeholder="名称（可选）" aria-label="链接名称" autocomplete="off" /><input class="input grow" data-link-url value="${esc(
    link.url,
  )}" placeholder="https://..." aria-label="链接地址" autocomplete="off" /><button type="button" class="icon-btn" data-remove-row aria-label="删除链接">×</button></div>`;
}

function fieldRowHtml(key: string, value: string): string {
  return `<div class="repeat-row"><input class="input grow" data-field-key value="${esc(
    key,
  )}" placeholder="字段名" aria-label="字段名" autocomplete="off" /><input class="input grow" data-field-value value="${esc(
    value,
  )}" placeholder="字段值" aria-label="字段值" autocomplete="off" /><button type="button" class="icon-btn" data-remove-row aria-label="删除字段">×</button></div>`;
}

function renderCommands(list: Command[]): void {
  commandRows.innerHTML = list.map(commandRowHtml).join('');
}

function renderLinks(list: LinkItem[]): void {
  linkRows.innerHTML = list.map(linkRowHtml).join('');
}

function renderFields(fields: Record<string, FieldValue>): void {
  fieldRows.innerHTML = Object.entries(fields)
    .map(([key, value]) => fieldRowHtml(key, String(value)))
    .join('');
}

$('add-command').addEventListener('click', () => {
  commandRows.insertAdjacentHTML('beforeend', commandRowHtml({ os: 'windows', run: '' }));
  commandRows.lastElementChild?.querySelector<HTMLInputElement>('[data-cmd-run]')?.focus();
});

$('add-link').addEventListener('click', () => {
  linkRows.insertAdjacentHTML('beforeend', linkRowHtml({ label: '', url: '' }));
  linkRows.lastElementChild?.querySelector<HTMLInputElement>('[data-link-url]')?.focus();
});

$('add-field').addEventListener('click', () => {
  fieldRows.insertAdjacentHTML('beforeend', fieldRowHtml('', ''));
  fieldRows.lastElementChild?.querySelector<HTMLInputElement>('[data-field-key]')?.focus();
});

for (const container of [commandRows, linkRows, fieldRows]) {
  container.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const btn = target?.closest<HTMLButtonElement>('[data-remove-row]');
    if (!btn) return;
    btn.closest('.repeat-row')?.remove();
  });
}

function collectCommands(): Command[] {
  return [...commandRows.querySelectorAll<HTMLElement>('.repeat-row')]
    .map((row) => {
      const cmd: Command = {
        os: row.querySelector<HTMLSelectElement>('[data-cmd-os]')?.value ?? 'other',
        run: row.querySelector<HTMLInputElement>('[data-cmd-run]')?.value.trim() ?? '',
      };
      const pm = row.querySelector<HTMLInputElement>('[data-cmd-pm]')?.value.trim().toLowerCase() ?? '';
      if (pm) cmd.pm = pm;
      return cmd;
    })
    .filter((cmd) => cmd.run !== '');
}

function collectLinks(): LinkItem[] {
  return [...linkRows.querySelectorAll<HTMLElement>('.repeat-row')]
    .map((row) => ({
      label: row.querySelector<HTMLInputElement>('[data-link-label]')?.value.trim() ?? '',
      url: row.querySelector<HTMLInputElement>('[data-link-url]')?.value.trim() ?? '',
    }))
    .filter((link) => link.url !== '');
}

function collectFields(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of fieldRows.querySelectorAll<HTMLElement>('.repeat-row')) {
    const key = row.querySelector<HTMLInputElement>('[data-field-key]')?.value.trim() ?? '';
    const value = row.querySelector<HTMLInputElement>('[data-field-value]')?.value.trim() ?? '';
    if (key) out[key] = value;
  }
  return out;
}

function collectRaw(): RawItem {
  return {
    id: fId.value.trim().toLowerCase(),
    name: fName.value.trim(),
    desc: fDesc.value.trim(),
    icon: fIcon.value.trim(),
    category: fCategory.value,
    tags: collectTags(),
    commands: collectCommands(),
    links: collectLinks(),
    fields: collectFields(),
  };
}

/* ---------- 条目列表 ---------- */

function renderList(): void {
  const q = listQuery.trim().toLowerCase();
  const filtered = items.filter(
    (item) =>
      !q ||
      [item.id, item.name, item.desc, categoryNameOf(item.category ?? ''), ...item.tags]
        .join(' ')
        .toLowerCase()
        .includes(q),
  );

  if (filtered.length === 0) {
    itemList.innerHTML = `<div class="admin-list-empty">${
      items.length === 0 ? '还没有条目，点击“新建”开始' : '没有匹配的条目'
    }</div>`;
    return;
  }

  itemList.innerHTML = filtered
    .map((item) => {
      const meta = [
        item.id,
        categoryNameOf((item.category ?? '').trim()),
        ...item.tags.slice(0, 3),
        item.commands.length > 0 ? `${item.commands.length} 条命令` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      return `<button type="button" class="admin-item-btn${
        item.id === editingId ? ' is-active' : ''
      }" data-edit-id="${esc(item.id)}"><span class="admin-item-btn-name">${esc(
        item.name,
      )}</span><span class="admin-item-btn-meta">${esc(meta)}</span></button>`;
    })
    .join('');
}

/* ---------- 打开 / 保存 / 删除 ---------- */

function openItem(item: Item | null): void {
  editingId = item ? item.id : null;
  fName.value = item?.name ?? '';
  fId.value = item?.id ?? '';
  fId.disabled = Boolean(item);
  fDesc.value = item?.desc ?? '';
  fIcon.value = item?.icon ?? '';
  fCategory.value = item?.category ?? '';
  draftTags = item ? [...item.tags] : [];
  renderTags();
  renderCommands(item?.commands ?? []);
  renderLinks(item?.links ?? []);
  renderFields(item?.fields ?? {});
  formTitle.textContent = item ? '编辑条目' : '新建条目';
  deleteBtn.hidden = !item;
  setStatus('');
  renderList();
  dirtySnapshot = JSON.stringify(collectRaw());
}

function currentItem(): Item | undefined {
  return items.find((item) => item.id === editingId);
}

interface ApiResult {
  ok?: boolean;
  error?: string;
  item?: Item;
  items?: Item[];
  [key: string]: unknown;
}

async function postAction(payload: unknown): Promise<ApiResult> {
  const res = await fetch('/api/items', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as ApiResult;
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `请求失败（${res.status}）`);
  }
  return data;
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;

  const raw = collectRaw();
  if (!raw.name) {
    setStatus('名称不能为空', 'error');
    fName.focus();
    return;
  }
  if (!editingId && raw.id && !/^[a-z0-9][a-z0-9_-]*$/.test(raw.id)) {
    setStatus('ID 只能包含小写字母、数字、- 和 _', 'error');
    fId.focus();
    return;
  }

  setBusy(true);
  setStatus('保存中…');
  try {
    const data = await postAction({
      action: 'upsert',
      item: raw,
      create: editingId === null,
    });
    if (Array.isArray(data.items)) items = data.items;
    renderList();
    renderTagPanel();
    if (data.item) openItem(data.item);
    setStatus('已保存', 'ok');
  } catch (err) {
    setStatus(err instanceof Error ? err.message : '保存失败', 'error');
  } finally {
    setBusy(false);
  }
});

deleteBtn.addEventListener('click', async () => {
  if (busy || !editingId) return;
  const item = currentItem();
  if (!item) return;
  if (!window.confirm(`确定删除「${item.name}」？此操作会直接改写 data/items.json。`)) return;

  setBusy(true);
  try {
    const data = await postAction({ action: 'delete', id: item.id });
    if (Array.isArray(data.items)) items = data.items;
    renderList();
    renderTagPanel();
    openItem(null);
    setStatus('已删除', 'ok');
  } catch (err) {
    setStatus(err instanceof Error ? err.message : '删除失败', 'error');
  } finally {
    setBusy(false);
  }
});

resetBtn.addEventListener('click', () => {
  if (!confirmDiscard()) return;
  const id = editingId;
  openItem(id ? items.find((item) => item.id === id) ?? null : null);
});

newBtn.addEventListener('click', () => {
  if (!confirmDiscard()) return;
  openItem(null);
  fName.focus();
});

itemList.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const btn = target?.closest<HTMLButtonElement>('[data-edit-id]');
  if (!btn) return;
  const id = btn.dataset.editId ?? '';
  if (id === editingId) return;
  if (!confirmDiscard()) return;
  const item = items.find((i) => i.id === id);
  if (item) openItem(item);
});

itemSearch.addEventListener('input', () => {
  listQuery = itemSearch.value;
  renderList();
});

/* ---------- 标签管理 ---------- */

function renderTagPanel(): void {
  const tags = allTags();
  tagListEl.innerHTML = tags.length
    ? tags
        .map(
          ([tag, count]) =>
            `<div class="admin-tag-row"><span class="tag" title="${esc(tag)}">${esc(
              tag,
            )}</span><span class="admin-tag-count">${count}</span><button type="button" class="mini-btn" data-rename-tag="${esc(
              tag,
            )}">重命名</button><button type="button" class="mini-btn danger" data-delete-tag="${esc(
              tag,
            )}">删除</button></div>`,
        )
        .join('')
    : '<div class="admin-list-empty">暂无标签</div>';
}

async function runTagAction(
  payload: Record<string, unknown>,
  from: string,
  to: string | null,
): Promise<void> {
  if (busy) return;
  setBusy(true);
  try {
    const data = await postAction(payload);
    if (Array.isArray(data.items)) items = data.items;
    renderList();
    renderTagPanel();
    if (to === null) {
      draftTags = draftTags.filter((tag) => tag !== from);
    } else if (draftTags.includes(from)) {
      draftTags = normalizeTags(draftTags.map((tag) => (tag === from ? to : tag)));
    }
    renderTags();
    setStatus(to === null ? `已删除标签「${from}」` : `标签已重命名为「${to}」`, 'ok');
  } catch (err) {
    setStatus(err instanceof Error ? err.message : '标签操作失败', 'error');
  } finally {
    setBusy(false);
  }
}

tagListEl.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;

  const renameBtn = target?.closest<HTMLButtonElement>('[data-rename-tag]');
  if (renameBtn) {
    const from = renameBtn.dataset.renameTag ?? '';
    const answer = window.prompt(`将标签「${from}」重命名为：`, from);
    if (answer === null) return;
    const to = normalizeTags([answer])[0];
    if (!to || to === from) return;
    void runTagAction({ action: 'renameTag', from, to }, from, to);
    return;
  }

  const deleteTagBtn = target?.closest<HTMLButtonElement>('[data-delete-tag]');
  if (deleteTagBtn) {
    const tag = deleteTagBtn.dataset.deleteTag ?? '';
    if (!window.confirm(`从所有条目中移除标签「${tag}」？条目本身不会被删除。`)) return;
    void runTagAction({ action: 'deleteTag', tag }, tag, null);
  }
});

/* ---------- 快捷键与离开提醒 ---------- */

document.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
    event.preventDefault();
    form.requestSubmit();
  }
});

window.addEventListener('beforeunload', (event) => {
  if (isDirty()) {
    event.preventDefault();
    event.returnValue = '';
  }
});

/* ---------- 初始化 ---------- */

async function loadItems(): Promise<void> {
  try {
    const res = await fetch('/api/items', { headers: { accept: 'application/json' } });
    const data = (await res.json().catch(() => ({}))) as ApiResult;
    if (!res.ok || !data.ok) throw new Error(data.error || `加载失败（${res.status}）`);
    items = Array.isArray(data.items) ? data.items : [];
  } catch (err) {
    setStatus(`加载条目失败：${err instanceof Error ? err.message : '未知错误'}`, 'error');
  }
}

renderTagPanel();
openItem(null);
itemList.innerHTML = '<div class="admin-list-empty">加载中…</div>';
void loadItems().then(() => {
  renderList();
  renderTagPanel();
});
