const nav = document.querySelector<HTMLElement>('[data-alpha-index]');

if (nav) {
  const buttons = [...nav.querySelectorAll<HTMLButtonElement>('[data-alpha-letter]')];
  let activeLetter = '';

  function setActive(letter: string): void {
    if (letter === activeLetter) return;
    activeLetter = letter;
    for (const btn of buttons) {
      const on = btn.dataset.alphaLetter === letter;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  function cardsInOrder(): HTMLElement[] {
    return [...document.querySelectorAll<HTMLElement>('[data-item-card][data-letter]')];
  }

  function cardFor(letter: string): HTMLElement | null {
    return cardsInOrder().find((card) => card.dataset.letter === letter) ?? null;
  }

  for (const btn of buttons) {
    btn.addEventListener('click', () => {
      const letter = btn.dataset.alphaLetter ?? '';
      const target = cardFor(letter);
      if (!target) return;
      setActive(letter);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  let ticking = false;
  function updateOnScroll(): void {
    ticking = false;
    const cards = cardsInOrder();
    if (cards.length === 0) return;
    const offset = 110;
    let current = cards[0]?.dataset.letter ?? '';
    for (const card of cards) {
      if (card.getBoundingClientRect().top <= offset) {
        current = card.dataset.letter ?? current;
      } else {
        break;
      }
    }
    setActive(current);
  }

  window.addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(updateOnScroll);
    },
    { passive: true },
  );

  updateOnScroll();
}
