import { copyText } from './clipboard';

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
