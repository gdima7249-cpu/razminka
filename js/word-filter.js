(() => {
  const russianLetter = /[а-яё]/u;
  const normalize = value => value.toLowerCase().replaceAll('ё', 'е');

  function matchesWord(word, positions, requiredLetters) {
    if (positions.some((letter, index) => letter && word[index] !== letter)) {
      return false;
    }
    let remaining = word;
    for (const letter of requiredLetters) {
      const index = remaining.indexOf(letter);
      if (index === -1) return false;
      remaining = remaining.slice(0, index) + remaining.slice(index + 1);
    }
    return true;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { matchesWord, normalize };
  }
  if (typeof document === 'undefined') return;

  const filter = document.querySelector('[data-word-filter]');
  const list = document.querySelector('main ul.wl');
  if (!filter || !list) return;

  const form = filter.querySelector('form');
  const cells = [...form.querySelectorAll('[data-letter]')];
  const required = form.querySelector('[data-required]');
  const status = filter.querySelector('[data-status]');
  const results = filter.querySelector('[data-results]');
  const showAll = filter.querySelector('[data-show-all]');
  const words = [...list.children].flatMap(item => {
    const label = item.textContent.trim();
    const normalized = normalize(label);
    return normalized.length === cells.length && /^[а-я]+$/u.test(normalized)
      ? [{ label, normalized }]
      : [];
  });
  if (!words.length) return;

  const counterId = Number(window.SITE_CONFIG?.metrikaId);
  let matching = [];
  let sentFirstFilter = false;
  let analyticsTimer;
  const pageSize = 36;

  function sendGoal(goal) {
    if (counterId && typeof window.ym === 'function') {
      try {
        window.ym(counterId, 'reachGoal', goal);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  function renderWords(limit) {
    const items = matching.slice(0, limit).map(({ label }) => {
      const item = document.createElement('li');
      item.textContent = label;
      return item;
    });
    results.replaceChildren(...items);
    showAll.hidden = matching.length <= limit;
  }

  function update() {
    const positions = cells.map(cell => normalize(cell.value));
    const requiredLetters = normalize(required.value).match(/[а-я]/gu) || [];
    const hasCriteria = cells.some(cell => !cell.readOnly && cell.value) ||
      requiredLetters.length > 0;

    clearTimeout(analyticsTimer);
    if (!hasCriteria) {
      status.textContent = 'Полный список слов находится ниже на странице.';
      results.replaceChildren();
      showAll.hidden = true;
      return;
    }

    matching = words.filter(({ normalized }) =>
      matchesWord(normalized, positions, requiredLetters)
    );
    status.textContent = matching.length
      ? `Найдено: ${matching.length}`
      : 'Совпадений нет. Попробуйте убрать одну из букв.';
    renderWords(pageSize);
    if (!sentFirstFilter) {
      analyticsTimer = setTimeout(() => {
        sentFirstFilter = sendGoal('word_filter_used');
      }, 600);
    }
  }

  cells.forEach((cell, index) => {
    if (cell.readOnly) return;
    cell.addEventListener('input', event => {
      if (event.isComposing) return;
      cell.value = [...normalize(cell.value)].filter(letter => russianLetter.test(letter)).at(-1) || '';
      update();
      if (cell.value) cells.slice(index + 1).find(next => !next.readOnly)?.focus();
    });
    cell.addEventListener('compositionend', () => {
      cell.dispatchEvent(new Event('input'));
    });
    cell.addEventListener('keydown', event => {
      if (event.key !== 'Backspace' || cell.value) return;
      const previous = cells.slice(0, index).findLast(candidate => !candidate.readOnly);
      if (!previous) return;
      event.preventDefault();
      previous.value = '';
      previous.focus();
      update();
    });
    cell.addEventListener('paste', event => {
      const mask = normalize(event.clipboardData.getData('text')).match(/[а-я*?_.]/gu) || [];
      if (mask.length < 2) return;
      event.preventDefault();
      const start = mask.length === cells.length ? 0 : index;
      mask.slice(0, cells.length - start).forEach((letter, offset) => {
        const target = cells[start + offset];
        if (!target.readOnly) target.value = russianLetter.test(letter) ? letter : '';
      });
      update();
    });
  });

  required.addEventListener('input', update);
  form.addEventListener('submit', event => {
    event.preventDefault();
    update();
  });
  form.addEventListener('reset', () => requestAnimationFrame(() => {
    update();
    cells.find(cell => !cell.readOnly)?.focus();
  }));
  showAll.addEventListener('click', () => {
    renderWords(matching.length);
    results.focus();
  });
  filter.querySelector('[data-play]').addEventListener('click', () => sendGoal('word_filter_play'));
  update();
  filter.hidden = false;
})();
