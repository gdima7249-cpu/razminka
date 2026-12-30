(() => {
  const board = document.getElementById("puzzle");
  const status = document.getElementById("status");
  const preview = document.getElementById("preview");
  const size = document.getElementById("size");
  const picture = "url(/mobile/fox.jpg)";
  let state = RZ.Store.get("picture_puzzle", null);
  let selected = -1;
  let showing = false;

  function start(n) {
    const pieces = Array.from({length: n * n}, (_, i) => i);
    do RZ.shuffle(pieces); while (pieces.every((v, i) => i === v));
    state = { n, pieces, moves: 0 };
    selected = -1;
    showing = false;
    render();
  }

  function swap(i, j) {
    const pieces = state.pieces;
    [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    state.moves++;
    selected = -1;
    render();
  }

  function render() {
    const { n, pieces, moves } = state;
    const correct = pieces.filter((v, i) => v === i).length;
    const done = correct === pieces.length;
    RZ.Store.set("picture_puzzle", state);
    size.textContent = pieces.length + " " + RZ.plural(pieces.length, "деталь", "детали", "деталей");
    status.textContent = done ? "Готово! Ходов: " + moves :
      "Нажмите на две детали, чтобы поменять их местами. Собрано " + correct + " из " + pieces.length;
    board.style.gridTemplateColumns = "repeat(" + n + ",1fr)";
    board.style.backgroundImage = picture;
    board.classList.toggle("preview", showing || done);
    preview.hidden = done;
    preview.textContent = showing ? "Вернуться к пазлу" : "Показать картинку";
    if (hint) hint.hidden = done || showing;
    board.replaceChildren(...pieces.map((piece, i) => {
      const tile = document.createElement("button");
      tile.setAttribute("aria-label", "Деталь " + (i + 1));
      tile.style.backgroundImage = picture;
      tile.style.backgroundSize = n * 100 + "%";
      tile.style.backgroundPosition = (piece % n) * 100 / (n - 1) + "% " +
        Math.floor(piece / n) * 100 / (n - 1) + "%";
      tile.classList.toggle("selected", i === selected);
      tile.classList.toggle("locked", i === piece);
      tile.onclick = () => {
        if (selected >= 0 && selected !== i) return swap(selected, i);
        selected = selected === i ? -1 : i;
        render();
      };
      return tile;
    }));
  }

  const hint = RZ.reward(board, "Поставить деталь на место", () => {
    const i = state.pieces.findIndex((v, j) => v !== j);
    if (i >= 0) swap(i, state.pieces.indexOf(i));
  });
  size.onclick = () => start(state.n === 5 ? 3 : state.n + 1);
  document.getElementById("restart").onclick = () => start(state.n);
  preview.onclick = () => { showing = !showing; render(); };
  if (state) render();
  else start(3);
})();
