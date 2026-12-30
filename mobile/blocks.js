(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const side = 8;
  const matrix = $("matrix");
  const tray = $("tray");
  const shapes = [
    ["1"], ["11"], ["1","1"], ["111"], ["1","1","1"], ["11","11"],
    ["11","10"], ["11","01"], ["10","11"], ["01","11"],
    ["111","010"], ["010","111"], ["110","011"], ["011","110"],
    ["111","100"], ["111","001"], ["100","111"], ["001","111"],
    ["11","10","10"], ["11","01","01"], ["10","10","11"], ["01","01","11"],
    ["1111"], ["1","1","1","1"], ["111","111"], ["11","11","11"],
    ["111","111","111"], ["11111"], ["1","1","1","1","1"]
  ].map(rows => ({
    w: rows[0].length, h: rows.length,
    cells: rows.flatMap((row, y) => Array.from(row, (v, x) => v === "1" ? [x,y] : null).filter(Boolean))
  }));
  const colors = ["#45c9e5","#fdba47","#9665f3","#f26582","#58ce84","#5582fa","#f18446"];
  const rows = Array.from({length:side}, (_, y) => Array.from({length:side}, (_, x) => y * side + x));
  const columns = rows.map((_, x) => rows.map(row => row[x]));
  const lines = rows.concat(columns);
  const tiles = rows.flat().map(index => {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.setAttribute("aria-label", "Ряд " + (Math.floor(index / side) + 1) + ", клетка " + (index % side + 1));
    cell.dataset.cell = index;
    matrix.append(cell);
    return cell;
  });
  let state, selected = -1, dragging = null, suggested = null;
  const storageKey = "blocks_grid_v1";
  const instruction = "Перетащите фигуру или выберите её и нажмите на клетку.";
  let best = RZ.Store.get("blocks_grid_best", 0);

  function placement(piece, x, y) {
    if (!piece) return null;
    const shape = shapes[piece.shape];
    if (x < 0 || y < 0 || x + shape.w > side || y + shape.h > side) return null;
    const cells = shape.cells.map(([dx,dy]) => (y + dy) * side + x + dx);
    if (cells.some(i => state.grid[i] !== null)) return null;
    const filled = lines.filter(line => line.every(i => state.grid[i] !== null || cells.includes(i)));
    return {cells, filled};
  }

  function options(slot) {
    const piece = state.pieces[slot];
    const legal = [];
    if (!piece) return legal;
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const move = placement(piece, x, y);
        if (move) legal.push({...move, slot, x, y});
      }
    }
    return legal;
  }

  function drawPieces() {
    const pool = shapes.map((_, shape) => ({shape, color: Math.floor(Math.random() * colors.length)}));
    const available = pool.filter(piece => {
      for (let i = 0; i < 64; i++) {
        if (placement(piece, i % side, Math.floor(i / side))) return true;
      }
      return false;
    });
    if (!available.length) return [null, null, null];
    const choices = RZ.shuffle(available).slice(0, 3);
    while (choices.length < 3) choices.push(available[0]);
    return choices;
  }

  function paint(preview) {
    const chosen = state.pieces[selected];
    const clearing = new Set(preview?.filled.flat() || []);
    tiles.forEach((cell, i) => {
      const filled = state.grid[i];
      const target = preview?.cells.includes(i);
      cell.className = filled !== null ? "filled" : "";
      if (target) cell.classList.add("target");
      if (clearing.has(i)) cell.classList.add("clearing");
      cell.style.setProperty("--piece", target ? colors[chosen.color] : colors[filled] || "");
    });
    Array.from(tray.children).forEach((button, i) => button.setAttribute("aria-pressed", String(i === selected)));
  }

  function render() {
    const ended = !state.pieces.some((_, slot) => options(slot).length);
    $("result").hidden = !ended;
    $("finalScore").textContent = "Очки: " + state.score;
    $("score").textContent = state.score;
    $("best").textContent = best;
    $("status").textContent = state.combo > 1 ? "Серия ×" + state.combo + " · " + instruction : instruction;
    if (hint) hint.hidden = ended || !!suggested;
    tray.replaceChildren(...state.pieces.map((piece, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.slot = i;
      button.setAttribute("aria-label", "Фигура " + (i + 1));
      button.disabled = !piece || ended;
      if (!piece) return button;
      const shape = shapes[piece.shape];
      const graphic = document.createElement("span");
      graphic.className = "shape";
      graphic.style.gridTemplateColumns = "repeat(" + shape.w + ",var(--unit))";
      graphic.style.setProperty("--piece", colors[piece.color]);
      shape.cells.forEach(([x,y]) => {
        const cell = document.createElement("i");
        cell.style.gridArea = (y + 1) + " / " + (x + 1);
        graphic.append(cell);
      });
      button.append(graphic);
      return button;
    }));
    paint(suggested);
    if (ended) RZ.Store.del(storageKey);
    else RZ.Store.set(storageKey, state);
  }

  function reset() {
    state = {grid: Array(64).fill(null), score: 0, combo: 0};
    state.pieces = drawPieces();
    selected = -1;
    suggested = null;
    render();
  }

  function place(move) {
    if (!move) {
      $("status").textContent = "Фигура не помещается. Попробуйте другое место.";
      paint(suggested);
      return;
    }
    const piece = state.pieces[selected];
    move.cells.forEach(i => state.grid[i] = piece.color);
    move.filled.flat().forEach(i => state.grid[i] = null);
    state.combo = move.filled.length ? state.combo + 1 : 0;
    state.score += move.cells.length + 10 * move.filled.length * state.combo;
    if (state.score > best) {
      best = state.score;
      RZ.Store.set("blocks_grid_best", best);
    }
    state.pieces[selected] = null;
    if (state.pieces.every(p => p === null)) state.pieces = drawPieces();
    selected = -1;
    suggested = null;
    render();
    const removed = new Set(move.filled.flat());
    if (removed.size) {
      $("status").textContent = "Линий собрано: " + move.filled.length + " · Серия ×" + state.combo;
    }
    for (const i of new Set([...move.cells, ...removed])) {
      tiles[i].classList.add(removed.has(i) ? "cleared" : "placed");
    }
  }

  function select(slot) {
    if (!state.pieces[slot]) return;
    selected = slot;
    if (suggested?.slot !== slot) suggested = null;
    if (hint) hint.hidden = !!suggested;
    paint(suggested);
    $("status").textContent = suggested ? "Нажмите на подсвеченную область, чтобы поставить фигуру." :
      "Нажмите на клетку для верхнего левого угла фигуры.";
  }

  const hint = RZ.reward($("status"), "Показать подходящий ход", () => {
    const moves = state.pieces.flatMap((_, slot) => options(slot));
    moves.sort((a,b) => b.filled.length - a.filled.length || b.cells.length - a.cells.length);
    suggested = moves[0];
    select(suggested.slot);
    hint.hidden = true;
  }, () => !suggested && state.pieces.some((_, slot) => options(slot).length));

  matrix.onclick = event => {
    const tile = event.target.closest("[data-cell]");
    if (!tile) return;
    if (selected < 0) return RZ.toast("Сначала выберите фигуру");
    const index = +tile.dataset.cell;
    if (suggested?.cells.includes(index)) return place(suggested);
    place(placement(state.pieces[selected], index % side, Math.floor(index / side)));
  };

  function position(event) {
    const first = tiles[0].getBoundingClientRect();
    const step = tiles[1].getBoundingClientRect().left - first.left;
    const shape = shapes[state.pieces[selected].shape];
    const x = Math.round((event.clientX - first.left) / step - shape.w / 2);
    const y = Math.round((event.clientY - first.top - dragging.lift) / step - shape.h / 2);
    return placement(state.pieces[selected], x, y);
  }
  tray.addEventListener("pointerdown", event => {
    const button = event.target.closest("[data-slot]");
    if (!button || button.disabled || dragging) return;
    select(+button.dataset.slot);
    dragging = {id:event.pointerId, x:event.clientX, y:event.clientY, button,
      lift: event.pointerType === "touch" ? 58 : 0};
    button.setPointerCapture(event.pointerId);
  });
  tray.addEventListener("pointermove", event => {
    if (!dragging || dragging.id !== event.pointerId) return;
    const dx = event.clientX - dragging.x, dy = event.clientY - dragging.y;
    if (!dragging.moved && Math.hypot(dx,dy) < 7) return;
    dragging.moved = true;
    const shape = dragging.button.firstChild;
    shape.style.transform = "translate(" + dx + "px," + (dy - dragging.lift) + "px)";
    shape.classList.add("dragging");
    paint(position(event));
  });
  function release(event) {
    if (!dragging || dragging.id !== event.pointerId) return;
    const move = event.type === "pointerup" && dragging.moved ? position(event) : null;
    dragging.button.firstChild.style.transform = "";
    dragging.button.firstChild.classList.remove("dragging");
    dragging = null;
    if (move) place(move);
    else paint(suggested);
  }
  tray.addEventListener("pointerup", release);
  tray.addEventListener("pointercancel", release);
  tray.onclick = event => {
    const button = event.target.closest("[data-slot]");
    if (button && event.detail === 0) select(+button.dataset.slot);
  };
  $("again").onclick = reset;
  $("restart").onclick = () => {
    if (!state.score || confirm("Начать заново? Текущая партия будет сброшена.")) reset();
  };
  const saved = RZ.Store.get(storageKey, null);
  if (saved && saved.grid?.length === 64 && saved.pieces?.length === 3 &&
      saved.pieces.every(p => !p || shapes[p.shape] && colors[p.color])) {
    state = saved;
    render();
  } else reset();
})();
