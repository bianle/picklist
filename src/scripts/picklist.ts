import { copyText } from './clipboard';

document.addEventListener(
  'error',
  (event) => {
    const target = event.target;
    if (target instanceof HTMLImageElement && target.classList.contains('item-logo-img')) {
      const wrap = target.closest<HTMLElement>('.item-logo');
      target.remove();
      wrap?.classList.remove('has-icon');
    }
  },
  true,
);

function activateTab(tab: HTMLButtonElement): void {
  const container = tab.closest('.item-commands');
  if (!container) return;
  const os = tab.dataset.cmdTab ?? '';
  container.querySelectorAll<HTMLButtonElement>('[data-cmd-tab]').forEach((t) => {
    const active = t === tab;
    t.classList.toggle('is-active', active);
    t.setAttribute('aria-selected', String(active));
    t.tabIndex = active ? 0 : -1;
  });
  container.querySelectorAll<HTMLElement>('[data-cmd-panel]').forEach((panel) => {
    panel.hidden = panel.dataset.cmdPanel !== os;
  });
}

document.addEventListener('click', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const tab = target?.closest<HTMLButtonElement>('[data-cmd-tab]');
  if (tab) activateTab(tab);
});

document.addEventListener('keydown', (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const tab = target?.closest<HTMLButtonElement>('[data-cmd-tab]');
  if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const container = tab.closest('.item-commands');
  if (!container) return;
  const tabs = [...container.querySelectorAll<HTMLButtonElement>('[data-cmd-tab]')];
  if (tabs.length === 0) return;
  event.preventDefault();
  const current = tabs.indexOf(tab);
  let next = current;
  if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;
  else if (event.key === 'ArrowLeft') next = (current - 1 + tabs.length) % tabs.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = tabs.length - 1;
  tabs[next]?.focus();
  if (tabs[next]) activateTab(tabs[next]);
});

document.addEventListener('click', async (event) => {
  const target = event.target instanceof Element ? event.target : null;
  const btn = target?.closest<HTMLButtonElement>('.copy-btn');
  if (!btn) return;
  const text = btn.dataset.copy ?? '';
  const label = btn.getAttribute('aria-label') ?? '复制';
  const ok = await copyText(text);
  btn.classList.toggle('copied', ok);
  btn.title = ok ? '已复制' : '复制失败';
  btn.setAttribute('aria-label', ok ? '已复制' : '复制失败');
  window.setTimeout(() => {
    btn.classList.remove('copied');
    btn.title = '复制';
    btn.setAttribute('aria-label', label);
  }, 1400);
});
