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
    const host = document.body;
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
