(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const width = 10, height = 20;
  const canvas = $("blocks");
  const ctx = canvas.getContext("2d");
  const nextCtx = $("next").getContext("2d");
  const controls = $("controls");
  const shapes = [
    [[0,0],[1,0],[2,0],[3,0]], [[0,0],[1,0],[0,1],[1,1]],
    [[0,0],[1,0],[2,0],[1,1]], [[0,0],[0,1],[1,1],[2,1]],
    [[2,0],[0,1],[1,1],[2,1]], [[1,0],[2,0],[0,1],[1,1]],
    [[0,0],[1,0],[1,1],[2,1]]
  ];
  const colors = ["#3cd7ee","#ffcd4b","#ac78ff","#5085ff","#ff943b","#66dc7b","#ff5875"];
  const blank = () => Array(width).fill(null);
  const saveKey = "falling_session";
  let bag = [], grid, piece, type, next, x, y, timer, running, ended, lines, points, ghost;
  let first = true;
  let best = RZ.Store.get("blocks_points", 0);

  function pick() {
    if (!bag.length) bag = RZ.shuffle([0,1,2,3,4,5,6]);
    return bag.pop();
  }
  function fits(shape, left, top) {
    return shape.every(([dx, dy]) => {
      const col = left + dx, row = top + dy;
      return col >= 0 && col < width && row >= 0 && row < height && !grid[row][col];
    });
  }
  function landing() {
    let row = y;
    while (fits(piece, x, row + 1)) row++;
    return row;
  }
  function block(context, left, top, side, color) {
    context.fillStyle = color;
    context.fillRect(left + 1, top + 1, side - 2, side - 2);
    context.fillStyle = "#ffffff55";
    context.fillRect(left + 3, top + 3, side - 6, 3);
    context.fillStyle = "#00183838";
    context.fillRect(left + 3, top + side - 5, side - 6, 3);
  }
  function drawNext() {
    nextCtx.clearRect(0, 0, 100, 88);
    const shape = shapes[next];
    const w = Math.max(...shape.map(p => p[0])) + 1;
    const h = Math.max(...shape.map(p => p[1])) + 1;
    shape.forEach(([dx,dy]) => block(nextCtx, 50 - w * 10 + dx * 20, 44 - h * 10 + dy * 20, 20, colors[next]));
  }
  function draw() {
    if (ended) RZ.Store.del(saveKey);
    else if (!first) RZ.Store.set(saveKey, {grid, bag, type, next, piece, x, y, lines, points, ghost});
    ctx.fillStyle = "#10182b";
    ctx.fillRect(0, 0, 300, 600);
    grid.forEach((row, j) => row.forEach((color, i) => {
      if (color) block(ctx, i * 30, j * 30, 30, color);
      else {
        ctx.fillStyle = "#1b2740";
        ctx.fillRect(i * 30 + 1, j * 30 + 1, 28, 28);
      }
    }));
    if (!ended) {
      if (ghost) {
        const row = landing();
        ctx.strokeStyle = colors[type];
        ctx.lineWidth = 3;
        piece.forEach(([dx,dy]) => ctx.strokeRect((x + dx) * 30 + 4, (row + dy) * 30 + 4, 22, 22));
      }
      piece.forEach(([dx,dy]) => block(ctx, (x + dx) * 30, (y + dy) * 30, 30, colors[type]));
    }
    $("score").textContent = points;
    $("lines").textContent = lines;
    $("best").textContent = best;
    $("pause").disabled = !running;
    $("overlay").hidden = running;
    $("status").textContent = ended ? "Игра окончена" : first ? "Собирайте ряды" : "Пауза";
    $("start").textContent = ended ? "Заново" : first ? "Играть" : "Продолжить";
    controls.querySelectorAll("button").forEach(b => b.disabled = !running);
    if (hint) hint.hidden = ended || ghost || first;
  }
  function pause() {
    clearInterval(timer);
    running = false;
    draw();
  }
  function resume() {
    clearInterval(timer);
    running = true;
    first = false;
    timer = setInterval(() => move("down"), Math.max(140, 850 - Math.floor(lines / 5) * 70));
    draw();
  }
  function spawn() {
    type = next;
    next = pick();
    piece = shapes[type];
    x = type === 1 ? 4 : 3;
    y = 0;
    ghost = false;
    ended = !fits(piece, x, y);
    drawNext();
    if (ended) pause();
  }
  function reset() {
    grid = Array.from({length: height}, blank);
    lines = points = 0;
    bag = [];
    next = pick();
    spawn();
  }
  function lock() {
    piece.forEach(([dx,dy]) => grid[y + dy][x + dx] = colors[type]);
    grid = grid.filter(row => row.includes(null));
    const cleared = height - grid.length;
    points += [0,100,300,500,800][cleared] * (1 + Math.floor(lines / 5));
    lines += cleared;
    while (grid.length < height) grid.unshift(blank());
    if (points > best) {
      best = points;
      RZ.Store.set("blocks_points", best);
    }
    spawn();
    if (!ended) resume();
  }
  function move(action) {
    if (!running) return;
    if (action === "drop") {
      const bottom = landing();
      points += (bottom - y) * 2;
      y = bottom;
      lock();
    } else if (action === "down") {
      if (fits(piece, x, y + 1)) y++;
      else lock();
    } else if (action === "rotate") {
      const edge = Math.max(...piece.map(p => p[1]));
      const rotated = piece.map(([dx,dy]) => [edge - dy, dx]);
      const offset = [0,-1,1,-2,2].find(d => fits(rotated, x + d, y));
      if (offset !== undefined) {
        x += offset;
        piece = rotated;
      }
    } else {
      const col = x + (action === "left" ? -1 : 1);
      if (fits(piece, col, y)) x = col;
    }
    draw();
  }

  const hint = RZ.reward(controls, "Показать место падения", () => {
    ghost = true;
    draw();
  });
  if (hint) hint.addEventListener("click", () => {
    if (hint.disabled && running) pause();
  });
  $("pause").onclick = pause;
  $("start").onclick = () => {
    if (hint?.disabled) return;
    if (ended) reset();
    resume();
  };
  controls.onclick = event => {
    const action = event.target.dataset.move;
    if (action) move(action);
  };
  let start;
  canvas.addEventListener("pointerdown", e => {
    if (!running) return;
    start = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointerup", e => {
    if (!start) return;
    const dx = e.clientX - start[0], dy = e.clientY - start[1];
    start = null;
    if (Math.abs(dx) < 14 && Math.abs(dy) < 14) move("rotate");
    else if (dy > Math.abs(dx)) move("drop");
    else if (Math.abs(dx) > Math.abs(dy)) {
      const steps = Math.round(Math.abs(dx) * width / canvas.clientWidth);
      for (let i = 0; i < steps; i++) move(dx < 0 ? "left" : "right");
    }
  });
  canvas.addEventListener("pointercancel", () => { start = null; });
  document.addEventListener("keydown", e => {
    const action = {ArrowLeft:"left",ArrowRight:"right",ArrowUp:"rotate",ArrowDown:"down"," ":"drop"}[e.key];
    if (action && running) { e.preventDefault(); move(action); }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && running) pause(); });
  window.addEventListener("pagehide", () => { if (running) pause(); });
  const saved = RZ.Store.get(saveKey, null);
  if (saved && saved.grid?.length === height && saved.grid.every(row => row.length === width) &&
      saved.piece?.length === 4 && shapes[saved.type] && shapes[saved.next] && Array.isArray(saved.bag)) {
    ({grid, bag, type, next, piece, x, y, lines, points, ghost} = saved);
    ended = false;
    first = false;
    drawNext();
  } else reset();
  pause();
})();
