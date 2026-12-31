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
