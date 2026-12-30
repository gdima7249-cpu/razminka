(() => {
  "use strict";
  const games = [
    ["Пазлы", "/mobile/puzzle.html", "🧩", "Соберите картинку", "g-orange"],
    ["Падающие фигуры", "/mobile/blocks.html", "▦", "Заполняйте ряды", "g-violet"],
    ["5 букв", "/5-bukv/", "🟩", "Угадайте слово", "g-teal"],
    ["Угадай город", "/gorod/", "📍", "По карте и подсказкам", "g-blue"],
    ["Судоку", "/sudoku/", "🔢", "Заполните клетки", "g-yellow"],
    ["Сапёр", "/saper/", "💣", "Найдите все мины", "g-violet"],
    ["Собери слово", "/slovo/", "🔤", "Расставьте буквы", "g-red"],
    ["Филворд", "/filvord/", "🔎", "Найдите слова", "g-pink"],
    ["Слова из слова", "/slova-iz-slova/", "✏️", "Составьте новые слова", "g-orange"],
    ["Города России", "/viktorina-goroda-rossii/", "🗺️", "Угадайте округ", "g-green"]
  ];
  const catalog = document.getElementById("catalog");
  for (const [title, href, icon, desc, color] of games) {
    if (!RZ.games.some(game => game.href === href)) RZ.games.push({title, href, icon, desc, color});
  }
  if (games.some(game => game[1] === location.pathname)) document.body.classList.add("app-playing");
  if (catalog) {
    document.body.classList.add("app-home");
    for (const [name, href, icon, description, color] of games) {
      const card = document.createElement("a");
      card.className = "app-game";
      card.href = href;
      card.innerHTML = '<span class="app-icon ' + color + '" aria-hidden="true">' + icon +
        '</span><strong>' + name + '</strong><span>' + description + '</span><b>Играть →</b>';
      if (name === "Пазлы") card.firstChild.classList.add("picture");
      catalog.append(card);
    }
  }
  const header = document.querySelector(".site-header .wrap");
  if (header && !catalog) {
    const back = document.createElement("a");
    back.className = "btn primary app-back";
    back.href = "/";
    back.textContent = "← Все игры";
    header.prepend(back);
  }

  const balance = () => RZ.Store.get("hint_balance", 0);
  const balanceLabel = document.getElementById("hintBalance");
  if (balanceLabel) balanceLabel.textContent = "Подсказки: " + balance();

  let pending = null;
  let sequence = 0;
  window.rzHintResult = (id, result) => {
    if (!pending || pending.id !== id) return;
    const { button } = pending;
    pending = null;
    if (result === "rewarded") {
      RZ.Store.set("hint_balance", balance() + 3);
      RZ.toast("Получено 3 подсказки. Используйте их в любой игре");
    } else {
      RZ.toast(result === "closed" ? "Досмотрите рекламу, чтобы получить подсказки" :
        "Реклама недоступна. Можно играть дальше");
    }
    button.refreshHint();
    button.dispatchEvent(new Event("hintfinished"));
  };

  RZ.reward = (anchor, label, award, eligible = () => true) => {
    if (!window.RZAndroid || !RZAndroid.showHintAd) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn app-reward";
    button.dataset.label = label;
    button.refreshHint = () => {
      button.disabled = !!pending;
      const count = balance();
      button.textContent = pending ? "Загружаем рекламу…" : count > 0
        ? "Подсказка · " + count + " — " + button.dataset.label
        : "▶ Получить 3 подсказки за рекламу";
    };
    button.refreshHint();
    anchor.insertAdjacentElement("afterend", button);
    button.onclick = () => {
      if (pending || button.disabled || !eligible()) return;
      const count = balance();
      if (count > 0) {
        RZ.Store.set("hint_balance", count - 1);
        button.refreshHint();
        award();
        return;
      }
      pending = { id: ++sequence, button };
      button.refreshHint();
      RZAndroid.showHintAd(pending.id);
    };
    return button;
  };
})();
