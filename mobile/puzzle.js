(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const board = $("puzzle");
  const gallery = $("gallery");
  const names = ["Лисёнок", "Рыжий кот", "Маяк", "Космос", "Зимний поезд",
    "Черепаха", "Солнечная улица", "Попугай", "Сакура", "Воздушные шары"];
  let n = RZ.Store.get("puzzle_size", 3);
  let index = 0;
  let state;
  let selected = -1;
  let drag = null;
  const key = () => "picture_puzzle_" + index + "_" + n;
  const sizes = Array.from(document.querySelectorAll("[data-size]"));

  function paint(el, picture, part = 0, side = 1) {
    const sheet = picture === 0 ? 1 : 3;
    const col = picture ? (picture - 1) % 3 : 0;
    const row = picture ? Math.floor((picture - 1) / 3) : 0;
    const scale = sheet * side;
    el.style.backgroundImage = picture ? "url(/mobile/gallery.jpg)" : "url(/mobile/fox.jpg)";
    el.style.backgroundSize = scale * 100 + "%";
    const offset = value => (scale > 1 ? value * 100 / (scale - 1) : 0) + "%";
    el.style.backgroundPosition = offset(col * side + part % side) + " " +
      offset(row * side + Math.floor(part / side));
  }

  function showCollection() {
    $("collection").hidden = false;
    $("session").hidden = true;
    drag = null;
    sizes.forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.size === n)));
    gallery.replaceChildren(...names.map((name, i) => {
      const button = document.createElement("button");
      const tile = document.createElement("span");
      tile.className = "gallery-picture";
      paint(tile, i);
      const saved = RZ.Store.get("picture_puzzle_" + i + "_" + n, null);
      const label = document.createElement("strong");
      label.textContent = name;
      button.append(tile, label);
      if (saved) {
        const count = saved.pieces.filter((v, j) => v === j).length;
        const badge = document.createElement("small");
        badge.textContent = count === n * n ? "✓ Готово" : count + " / " + n * n;
        tile.append(badge);
      }
      button.onclick = () => open(i);
      return button;
    }));
  }

  function open(i) {
    if (!history.state?.puzzle) history.pushState({puzzle: true, index: i}, "", "#puzzle");
    else history.replaceState({puzzle: true, index: i}, "", "#puzzle");
    index = i;
    selected = -1;
    state = RZ.Store.get(key(), null);
    if (!state && i === 0) {
      const old = RZ.Store.get("picture_puzzle", null);
      if (old && old.n === n) state = old;
    }
    $("collection").hidden = true;
    $("session").hidden = false;
    $("pictureTitle").textContent = names[i];
    if (!state || state.pieces.length !== n * n) restart();
    else render();
    window.scrollTo(0, 0);
  }

  function restart() {
    const pieces = Array.from({length: n * n}, (_, i) => i);
    do RZ.shuffle(pieces); while (pieces.every((v, i) => i === v));
    state = {pieces, moves: 0};
    selected = -1;
    render();
  }

  function swap(i, j) {
    if (i !== j) {
      [state.pieces[i], state.pieces[j]] = [state.pieces[j], state.pieces[i]];
      state.moves++;
    }
    selected = -1;
    render();
  }

  function render() {
    const correct = state.pieces.filter((v, i) => v === i).length;
    const done = correct === n * n;
    RZ.Store.set(key(), state);
    $("status").textContent = done ? "Собрано! Ходов: " + state.moves :
      "На месте " + correct + " из " + n * n + " · Ходов " + state.moves;
    board.style.gridTemplateColumns = "repeat(" + n + ",1fr)";
    board.classList.toggle("preview", done);
    $("preview").hidden = !done;
    $("instruction").hidden = done;
    if (hint) hint.hidden = done;
    if (done) paint(board, index);
    else board.style.backgroundImage = "";
    board.replaceChildren(...state.pieces.map((piece, i) => {
      const tile = document.createElement("button");
      tile.dataset.part = i;
      tile.setAttribute("aria-label", "Деталь " + (i + 1));
      tile.classList.toggle("selected", i === selected);
      tile.classList.toggle("locked", i === piece);
      paint(tile, index, piece, n);
      tile.onclick = () => {
        if (selected >= 0 && selected !== i) return swap(selected, i);
        selected = selected === i ? -1 : i;
        render();
      };
      return tile;
    }));
  }

  board.addEventListener("pointerdown", event => {
    const tile = event.target.closest("[data-part]");
    if (!tile || drag) return;
    drag = {tile, x: event.clientX, y: event.clientY};
    tile.setPointerCapture(event.pointerId);
  });
  board.addEventListener("pointermove", event => {
    if (!drag) return;
    const x = event.clientX - drag.x, y = event.clientY - drag.y;
    if (Math.hypot(x, y) < 8 && !drag.moved) return;
    drag.moved = true;
    drag.tile.classList.add("dragging");
    drag.tile.style.transform = "translate(" + x + "px," + y + "px)";
  });
  board.addEventListener("pointerup", event => {
    if (!drag) return;
    const {tile, moved} = drag;
    drag = null;
    if (!moved) return;
    tile.style.transform = "";
    tile.classList.remove("dragging");
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-part]");
    swap(+tile.dataset.part, target ? +target.dataset.part : +tile.dataset.part);
  });
  board.addEventListener("pointercancel", () => { drag = null; render(); });

  const hint = RZ.reward(board, "Поставить деталь на место", () => {
    const i = state.pieces.findIndex((v, j) => v !== j);
    if (i >= 0) swap(i, state.pieces.indexOf(i));
  });
  sizes.forEach(b => b.onclick = () => {
    n = +b.dataset.size;
    RZ.Store.set("puzzle_size", n);
    showCollection();
  });
  $("collectionBtn").onclick = () => history.back();
  $("restart").onclick = restart;
  $("preview").onclick = () => open((index + 1) % names.length);
  window.addEventListener("popstate", event => {
    if (event.state?.puzzle) open(event.state.index);
    else showCollection();
  });
  if (history.state?.puzzle) open(history.state.index);
  else showCollection();
})();
