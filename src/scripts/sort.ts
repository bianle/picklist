type SortMode = 'default' | 'name-asc' | 'name-desc';

const STORAGE_KEY = 'picklist:sort';
const VALID_MODES: SortMode[] = ['default', 'name-asc', 'name-desc'];
const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-sort-option]')];
const grid = document.querySelector<HTMLElement>('[data-item-grid]');

const originalOrder = new Map<HTMLElement, number>();
if (grid) {
  [...grid.querySelectorAll<HTMLElement>(':scope > [data-item-card]')].forEach((card, index) => {
    originalOrder.set(card, index);
  });
}

const collator = new Intl.Collator('zh-Hans-CN', {
  numeric: true,
  sensitivity: 'base',
});

function isSortMode(value: string | null): value is SortMode {
  return VALID_MODES.includes(value as SortMode);
}

function applySort(mode: SortMode): void {
  if (!grid) return;
  const cards = [...grid.querySelectorAll<HTMLElement>(':scope > [data-item-card]')];
  cards.sort((a, b) => {
    const aIndex = originalOrder.get(a) ?? 0;
    const bIndex = originalOrder.get(b) ?? 0;
    if (mode === 'default') return aIndex - bIndex;
    const aName = a.dataset.name ?? '';
    const bName = b.dataset.name ?? '';
    const result = collator.compare(aName, bName);
    if (result !== 0) return mode === 'name-asc' ? result : -result;
    return aIndex - bIndex;
  });
  const fragment = document.createDocumentFragment();
  for (const card of cards) fragment.appendChild(card);
  grid.appendChild(fragment);
}

function syncButtons(mode: SortMode): void {
  for (const btn of buttons) {
    const active = btn.dataset.sortOption === mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
}

function setMode(mode: SortMode, persist: boolean): void {
  syncButtons(mode);
  applySort(mode);
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      /* 隐私模式等情况下忽略 */
    }
  }
}

let initial: SortMode = 'default';
try {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (isSortMode(saved)) initial = saved;
} catch {
  /* ignore */
}

for (const btn of buttons) {
  btn.addEventListener('click', () => {
    const mode = btn.dataset.sortOption ?? null;
    if (isSortMode(mode)) setMode(mode, true);
  });
}

setMode(initial, false);
