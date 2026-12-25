interface ClientCommand {
  os: string;
  run: string;
}

interface ClientItem {
  id: string;
  name: string;
  commands: ClientCommand[];
}

const STORAGE_KEY = 'picklist:selected:v1';

function readClientData(): ClientItem[] {
  const el = document.getElementById('picklist-data');
  if (!el?.textContent) return [];
  try {
    const parsed = JSON.parse(el.textContent) as { items?: ClientItem[] };
    return Array.isArray(parsed.items) ? parsed.items : [];
  } catch {
    return [];
  }
}

const items = readClientData();
const itemMap = new Map(items.map((item) => [item.id, item] as const));
const validIds = new Set(itemMap.keys());

function loadSelected(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const arr: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(arr)) return [];
    const ids = arr.filter((x): x is string => typeof x === 'string' && validIds.has(x));
    return [...new Set(ids)];
  } catch {
    return [];
  }
}

let selected: string[] = loadSelected();

function saveSelected(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(selected));
  } catch {
    /* 隐私模式等情况下忽略 */
  }
}

const bar = document.querySelector<HTMLElement>('[data-pickbar]');
const countEl = document.querySelector<HTMLElement>('[data-pick-count]');
const dialog = document.querySelector<HTMLDialogElement>('[data-pick-dialog]');
const osSelect = document.querySelector<HTMLSelectElement>('[data-script-os]');
const output = document.querySelector<HTMLTextAreaElement>('[data-script-output]');
const emptyHint = document.querySelector<HTMLElement>('[data-script-empty]');
const copyScriptBtn = document.querySelector<HTMLButtonElement>('[data-script-copy]');
const downloadBtn = document.querySelector<HTMLButtonElement>('[data-script-download]');

let currentScript = '';
let currentExt = '.txt';

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* 回退到 execCommand */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    // 模态 <dialog> 打开时，dialog 外的元素处于 inert 状态，必须放进 dialog 内才能复制成功
    const host = document.querySelector('dialog[open]') ?? document.body;
    host.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, ta.value.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function syncUI(): void {
  const selectedSet = new Set(selected);
  document.querySelectorAll<HTMLInputElement>('.item-check').forEach((cb) => {
    const id = cb.dataset.itemId ?? '';
    const on = selectedSet.has(id);
    cb.checked = on;
    cb.closest('.item-card')?.classList.toggle('is-selected', on);
  });
  if (countEl) countEl.textContent = String(selected.length);
  if (bar) bar.hidden = selected.length === 0;
  document.body.classList.toggle('has-pickbar', selected.length > 0);
}

function toggleItem(id: string, checked: boolean): void {
  if (!validIds.has(id)) return;
  if (checked) {
    if (!selected.includes(id)) selected.push(id);
  } else {
    selected = selected.filter((x) => x !== id);
  }
  saveSelected();
  syncUI();
}

document.addEventListener('change', (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.classList.contains('item-check')) {
    toggleItem(target.dataset.itemId ?? '', target.checked);
  }
});

document.addEventListener('click', async (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const btn = target?.closest<HTMLButtonElement>('.copy-btn');
  if (!btn) return;
  const text = btn.dataset.copy ?? '';
  const ok = await copyText(text);
  btn.textContent = ok ? '已复制' : '复制失败';
  btn.classList.toggle('copied', ok);
  window.setTimeout(() => {
    btn.textContent = '复制';
    btn.classList.remove('copied');
  }, 1400);
});

const OS_ORDER = ['windows', 'linux', 'macos', 'other'];

function defaultOs(): string {
  const chosen = items.filter((item) => selected.includes(item.id));
  for (const os of OS_ORDER) {
    if (chosen.some((item) => item.commands.some((cmd) => cmd.os === os))) return os;
  }
  return 'all';
}

function renderScript(): void {
  if (!osSelect || !output || !emptyHint) return;
  const os = osSelect.value;
  const groups: string[] = [];

  for (const item of items) {
    if (!selected.includes(item.id)) continue;
    const cmds = item.commands.filter((cmd) => os === 'all' || cmd.os === os);
    if (cmds.length === 0) continue;
    groups.push([`# ${item.name}`, ...cmds.map((cmd) => cmd.run)].join('\n'));
  }

  currentScript = groups.length > 0 ? `${groups.join('\n\n')}\n` : '';
  currentExt = os === 'windows' ? '.ps1' : os === 'all' || os === 'other' ? '.txt' : '.sh';

  output.value = currentScript;
  output.hidden = groups.length === 0;
  emptyHint.hidden = groups.length > 0;

  if (copyScriptBtn) {
    copyScriptBtn.disabled = !currentScript;
    copyScriptBtn.textContent = '复制脚本';
  }
  if (downloadBtn) downloadBtn.disabled = !currentScript;
}

function openDialog(): void {
  if (!dialog || !osSelect || selected.length === 0) return;
  osSelect.value = defaultOs();
  renderScript();
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

function closeDialog(): void {
  if (!dialog) return;
  if (typeof dialog.close === 'function') dialog.close();
  else dialog.removeAttribute('open');
}

document.querySelector<HTMLButtonElement>('[data-pick-generate]')?.addEventListener('click', openDialog);

document.querySelector<HTMLButtonElement>('[data-pick-clear]')?.addEventListener('click', () => {
  selected = [];
  saveSelected();
  syncUI();
});

osSelect?.addEventListener('change', renderScript);

document.querySelector<HTMLButtonElement>('[data-dialog-close]')?.addEventListener('click', closeDialog);

dialog?.addEventListener('click', (event) => {
  if (event.target === dialog) closeDialog();
});

dialog?.addEventListener('close', () => {
  if (copyScriptBtn) copyScriptBtn.textContent = '复制脚本';
});

copyScriptBtn?.addEventListener('click', async () => {
  if (!currentScript) return;
  const ok = await copyText(currentScript);
  copyScriptBtn.textContent = ok ? '已复制' : '复制失败';
  window.setTimeout(() => {
    copyScriptBtn.textContent = '复制脚本';
  }, 1400);
});

downloadBtn?.addEventListener('click', () => {
  if (!currentScript) return;
  // PowerShell 5.1 需要 BOM 才能正确识别 UTF-8 中文注释
  const content = currentExt === '.ps1' ? `\uFEFF${currentScript}` : currentScript;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `picklist-install${currentExt}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
});

syncUI();
