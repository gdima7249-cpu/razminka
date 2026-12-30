(() => {
  const width = 10, height = 17;
  const canvas = document.getElementById("blocks");
  const ctx = canvas.getContext("2d");
  const pause = document.getElementById("pause");
  const score = document.getElementById("score");
  const status = document.getElementById("status");
  const controls = document.getElementById("controls");
  const shapes = [
    [[0,0],[1,0],[0,1]], [[0,0],[1,0],[2,0]],
    [[0,0],[1,0],[0,1],[1,1]], [[0,0],[1,0],[2,0],[1,1]],
    [[0,0],[0,1],[0,2],[1,2]], [[0,0],[1,0],[1,1],[2,1]],
    [[0,0],[1,0],[2,0],[0,1],[2,1]]
  ];
  const colors = ["#ffb957","#27d0cd","#ee7b9b","#9a84ff","#73cf6d","#5b9dfc","#ff8263"];
  const blank = () => Array(width).fill(null);
  let grid, piece, x, y, color, timer, running, ended, lines, ghost;

  function fits(shape, left, top) {
    return shape.every(([dx,dy]) => {
      const col = left + dx, row = top + dy;
      return col >= 0 && col < width && row >= 0 && row < height && !grid[row][col];
    });
  }
  function landing() {
    let row = y;
    while (fits(piece, x, row + 1)) row++;
    return row;
  }
  function cell(col, row, fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(col * 30 + 1, row * 30 + 1, 28, 28);
  }
  function draw() {
    ctx.fillStyle = "#18233d";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    grid.forEach((row, j) => row.forEach((fill, i) => cell(i, j, fill || "#243451")));
    if (!ended) {
      if (ghost) {
        const row = landing();
        piece.forEach(([dx,dy]) => cell(x + dx, row + dy, "#879bb9"));
      }
      piece.forEach(([dx,dy]) => cell(x + dx, y + dy, color));
    }
    score.textContent = "Ряды " + lines + " · Рекорд " + RZ.Store.get("blocks_best", 0);
    pause.textContent = ended ? "Заново" : running ? "Пауза" : "Продолжить";
    controls.querySelectorAll("button").forEach(b => b.disabled = !running);
    if (hint) hint.hidden = ended || ghost;
  }
  function spawn() {
    const type = Math.floor(Math.random() * shapes.length);
    piece = shapes[type];
    color = colors[type];
    x = 4;
    y = 0;
    ghost = false;
    ended = !fits(piece, x, y);
    if (ended) {
      stop();
      status.textContent = "Игра окончена. Собрано рядов: " + lines;
    }
  }
  function stop() {
    clearInterval(timer);
    running = false;
  }
  function resume() {
    stop();
    running = true;
    status.textContent = "Заполняйте ряды без пробелов. ↻ поворачивает фигуру.";
    timer = setInterval(() => move("down"), Math.max(180, 850 - lines * 25));
    draw();
  }
  function start() {
    grid = Array.from({length: height}, blank);
    lines = 0;
    spawn();
    resume();
  }
  function lock() {
    piece.forEach(([dx,dy]) => grid[y + dy][x + dx] = color);
    grid = grid.filter(row => row.includes(null));
    lines += height - grid.length;
    while (grid.length < height) grid.unshift(blank());
    if (lines > RZ.Store.get("blocks_best", 0)) RZ.Store.set("blocks_best", lines);
    spawn();
    if (!ended) resume();
  }
  function move(action) {
    if (!running) return;
    if (action === "drop") {
      y = landing();
      lock();
    } else if (action === "down") {
      if (fits(piece, x, y + 1)) y++;
      else lock();
    } else if (action === "rotate") {
      const edge = Math.max(...piece.map(p => p[1]));
      const rotated = piece.map(([dx,dy]) => [edge - dy, dx]);
      const offset = [0, -1, 1, -2, 2].find(d => fits(rotated, x + d, y));
      if (offset !== undefined) {
        x += offset;
        piece = rotated;
      }
    } else {
      const next = x + (action === "left" ? -1 : 1);
      if (fits(piece, next, y)) x = next;
    }
    draw();
  }
  const hint = RZ.reward(controls, "Показать место падения", () => {
    ghost = true;
    resume();
  });
  if (hint) hint.addEventListener("hintfinished", draw);
  if (hint) hint.addEventListener("click", () => {
    if (!hint.disabled) return;
    stop();
    draw();
    status.textContent = "Пауза";
  });
  pause.onclick = () => {
    if (hint && hint.disabled) return;
    if (ended) start();
    else if (running) {
      stop();
      status.textContent = "Пауза";
      draw();
    } else resume();
  };
  controls.onclick = e => {
    const action = e.target.dataset.move;
    if (action) move(action);
  };
  document.addEventListener("keydown", e => {
    const action = {ArrowLeft:"left",ArrowRight:"right",ArrowUp:"rotate",ArrowDown:"down"," ":"drop"}[e.key];
    if (action && running) { e.preventDefault(); move(action); }
  });
  function suspend() {
    if (running) { stop(); draw(); status.textContent = "Пауза"; }
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) suspend(); });
  window.addEventListener("pagehide", suspend);
  start();
  stop();
  draw();
  pause.textContent = "Начать";
})();
