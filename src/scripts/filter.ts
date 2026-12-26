const root = document.querySelector<HTMLElement>('[data-filter-root]');

if (root) {
  const searchInput = root.querySelector<HTMLInputElement>('[data-search-input]');
  const resultEl = root.querySelector<HTMLElement>('[data-result-count]');
  const chipEls = [...root.querySelectorAll<HTMLButtonElement>('[data-tag-filter]')];
  const cards = [...document.querySelectorAll<HTMLElement>('[data-item-card]')];
  const emptyEl = document.querySelector<HTMLElement>('[data-empty-state]');
  const clearBtn = document.querySelector<HTMLButtonElement>('[data-clear-filters]');
  const activeTags = new Set<string>();
  let timer: number | undefined;

  function apply(): void {
    const tokens = (searchInput?.value ?? '')
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    let visible = 0;

    for (const card of cards) {
      let tags: string[] = [];
      try {
        tags = JSON.parse(card.dataset.tags ?? '[]') as string[];
      } catch {
        tags = [];
      }
      const haystack = card.dataset.search ?? '';
      const matchesTags = [...activeTags].every((tag) => tags.includes(tag));
      const matchesQuery = tokens.every((token) => haystack.includes(token));
      const show = matchesTags && matchesQuery;
      card.hidden = !show;
      if (show) visible++;
    }

    if (resultEl) resultEl.textContent = `显示 ${visible} / ${cards.length}`;
    if (emptyEl) emptyEl.hidden = visible > 0;
    for (const chip of chipEls) {
      const on = activeTags.has(chip.dataset.tagFilter ?? '');
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', String(on));
    }
  }

  searchInput?.addEventListener('input', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(apply, 80);
  });

  for (const chip of chipEls) {
    chip.addEventListener('click', () => {
      const tag = chip.dataset.tagFilter ?? '';
      if (activeTags.has(tag)) activeTags.delete(tag);
      else activeTags.add(tag);
      apply();
    });
  }

  clearBtn?.addEventListener('click', () => {
    activeTags.clear();
    if (searchInput) searchInput.value = '';
    apply();
    searchInput?.focus();
  });

  document.addEventListener('picklist:clear-filters', () => {
    activeTags.clear();
    if (searchInput) searchInput.value = '';
    apply();
  });

  apply();
}
