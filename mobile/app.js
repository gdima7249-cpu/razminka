(() => {
  "use strict";
  const games = [
    ["Блоки", "/mobile/blocks.html"],
    ["5 букв", "/5-bukv/"],
    ["Угадай город", "/gorod/"],
    ["Судоку", "/sudoku/"],
    ["Сапёр", "/saper/"],
    ["Собери слово", "/slovo/"],
    ["Филворд", "/filvord/"],
    ["Слова из слова", "/slova-iz-slova/"],
    ["Города России", "/viktorina-goroda-rossii/"]
  ];
  const catalog = document.getElementById("catalog");
  const header = document.querySelector(".site-header .wrap");
  const current = games.find(game => game[1] === location.pathname);
  if (catalog) {
    document.body.classList.add("app-home");
    games.forEach(([name, href], i) => {
      const card = document.createElement("a");
      card.className = "app-game";
      card.href = href;
      const icon = document.createElement("span");
      icon.className = "app-icon";
      icon.style.backgroundPosition = (i % 3) * 50 + "% " + Math.floor(i / 3) * 50 + "%";
      const label = document.createElement("strong");
      label.textContent = name;
      card.append(icon, label);
      catalog.append(card);
    });
  } else if (header) {
    if (current || location.pathname === "/mobile/puzzle.html" || location.pathname === "/mobile/falling.html") {
      document.body.classList.add("app-playing");
    }
    const back = document.createElement("a");
    back.className = "app-back";
    back.href = "/";
    back.textContent = "← Игры";
    header.prepend(back);
    const title = document.createElement("strong");
    title.textContent = current ? current[0] : document.title;
    title.className = "app-title";
    header.insertBefore(title, header.querySelector(".theme-btn"));
    if (current) document.querySelector(".game-head")?.classList.add("app-heading");
    if (!current && !document.querySelector(".app-screen")) title.textContent = "Разминка ума";
  }

  const balance = () => Math.max(0, Math.floor(Number(RZ.Store.get("hint_balance", 0)) || 0));
  const balanceLabel = document.getElementById("hintBalance");
  if (balanceLabel) balanceLabel.textContent = "Подсказки · " + balance();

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
      const caption = document.createElement("strong");
      caption.textContent = pending ? "Загрузка…" : count ? "Подсказка · " + count : "▶ 3 подсказки за рекламу";
      const detail = document.createElement("span");
      detail.textContent = button.dataset.label;
      button.replaceChildren(caption, detail);
    };
    button.refreshHint();
    anchor.insertAdjacentElement("afterend", button);
    button.onclick = () => {
      if (pending || button.hidden || button.disabled || !eligible()) return;
      const count = balance();
      if (count > 0) {
        RZ.Store.set("hint_balance", count - 1);
        button.refreshHint();
        award();
        return;
      }
      pending = { id: ++sequence, button };
      button.refreshHint();
      try { RZAndroid.showHintAd(pending.id); }
      catch { window.rzHintResult(pending.id, "unavailable"); }
    };
    return button;
  };
  window.addEventListener("pageshow", event => {
    if (!event.persisted) return;
    pending = null;
    if (balanceLabel) balanceLabel.textContent = "Подсказки · " + balance();
    document.querySelectorAll(".app-reward").forEach(button => {
      if (!button.disabled || button.textContent.startsWith("Загрузка")) button.refreshHint();
    });
  });
})();
