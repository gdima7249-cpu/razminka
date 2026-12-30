/* Судоку: генератор с единственным решением, ежедневная задача, заметки, подсказки */
(function () {
  "use strict";
  var RZ = window.RZ;
  var LEVELS = {
    easy: { name: "Лёгкий", clues: 40 },
    medium: { name: "Средний", clues: 32 },
    hard: { name: "Сложный", clues: 26 },
    daily: { name: "Задача дня", clues: 30 }
  };
  var ROW = [], COL = [], BOX = [], PEERS = [];
  for (var i = 0; i < 81; i++) {
    ROW[i] = Math.floor(i / 9); COL[i] = i % 9;
    BOX[i] = Math.floor(ROW[i] / 3) * 3 + Math.floor(COL[i] / 3);
  }
  for (i = 0; i < 81; i++) {
    PEERS[i] = [];
    for (var j = 0; j < 81; j++) if (j !== i && (ROW[i] === ROW[j] || COL[i] === COL[j] || BOX[i] === BOX[j])) PEERS[i].push(j);
  }
  function bitCount(x) { var c = 0; while (x) { x &= x - 1; c++; } return c; }

  /* ---------- Решатель: считает решения (до limit) ---------- */
  function countSolutions(grid, limit) {
    var g = grid.slice(), r = [0,0,0,0,0,0,0,0,0], c = r.slice(), b = r.slice(), count = 0;
    for (var i = 0; i < 81; i++) if (g[i]) { var m = 1 << g[i]; r[ROW[i]] |= m; c[COL[i]] |= m; b[BOX[i]] |= m; }
    function go() {
      var best = -1, bestMask = 0, bestN = 10;
      for (var i = 0; i < 81; i++) {
        if (g[i]) continue;
        var mask = ~(r[ROW[i]] | c[COL[i]] | b[BOX[i]]) & 0x3FE, n = bitCount(mask);
        if (n < bestN) { best = i; bestN = n; bestMask = mask; if (n <= 1) break; }
      }
      if (best < 0) { count++; return count >= limit; }
      if (bestN === 0) return false;
      for (var d = 1; d <= 9; d++) {
        if (!(bestMask & (1 << d))) continue;
        var bit = 1 << d;
        g[best] = d; r[ROW[best]] |= bit; c[COL[best]] |= bit; b[BOX[best]] |= bit;
        if (go()) return true;
        g[best] = 0; r[ROW[best]] &= ~bit; c[COL[best]] &= ~bit; b[BOX[best]] &= ~bit;
      }
      return false;
    }
    go();
    return count;
  }

  /* ---------- Генерация полной сетки ---------- */
  function fullGrid(rand) {
    var g = new Array(81).fill(0);
    function ok(i, d) { for (var k = 0; k < PEERS[i].length; k++) if (g[PEERS[i][k]] === d) return false; return true; }
    function fill(i) {
      if (i === 81) return true;
      var ds = RZ.shuffle([1,2,3,4,5,6,7,8,9], rand);
      for (var k = 0; k < 9; k++) if (ok(i, ds[k])) { g[i] = ds[k]; if (fill(i + 1)) return true; }
      g[i] = 0; return false;
    }
    fill(0);
    return g;
  }

  function generate(clues, rand) {
    var sol = fullGrid(rand), puz = sol.slice(), filled = 81;
    var order = RZ.shuffle(Array.from({ length: 81 }, function (_, i) { return i; }), rand);
    for (var k = 0; k < 81 && filled > clues; k++) {
      var i = order[k], keep = puz[i];
      puz[i] = 0;
      if (countSolutions(puz, 2) !== 1) puz[i] = keep; else filled--;
    }
    return { puzzle: puz, solution: sol };
  }

  /* ---------- Состояние ---------- */
  var S = null, mode = "daily", selected = -1, notesMode = false, timerId = null;
  var board = document.getElementById("board");
  var numpad = document.getElementById("numpad");
  var cells = [];

  function saveKey() { return "sudoku_" + mode; }
  function newGame(m, force) {
    mode = m;
    if (m !== "daily") RZ.Store.set("sudoku_level", m);
    var saved = RZ.Store.get(saveKey(), null);
    var today = RZ.moscowKey();
    if (!force && saved && (m !== "daily" || saved.date === today)) {
      S = saved;
    } else {
      var rand = m === "daily" ? RZ.rng("sudoku-" + today) : Math.random;
      var g = generate(LEVELS[m].clues, rand);
      S = {
        mode: m, date: today, puzzle: g.puzzle, solution: g.solution, values: g.puzzle.slice(),
        notes: new Array(81).fill(0), mistakes: 0, hints: 0, time: 0, done: false, history: []
      };
      if (m === "daily") {
        var ds = RZ.dailyState("sudoku");
        if (ds.doneToday && ds.today) { S.values = S.solution.slice(); S.done = true; S.time = ds.today.time || 0; S.mistakes = ds.today.mistakes || 0; }
      }
      save();
    }
    selected = -1;
    document.querySelectorAll(".tabs button").forEach(function (b) { b.classList.toggle("active", b.dataset.mode === m); });
    try { history.replaceState(null, "", "#" + m); } catch (e) {}
    render();
    startTimer();
    updateInfo();
  }
  function save() { RZ.Store.set(saveKey(), S); }

  /* ---------- Отрисовка ---------- */
  function build() {
    board.innerHTML = "";
    for (var i = 0; i < 81; i++) {
      var d = document.createElement("div");
      d.className = "c" + (COL[i] === 2 || COL[i] === 5 ? " br" : "") + (ROW[i] === 2 || ROW[i] === 5 ? " bb" : "");
      d.dataset.i = i;
      d.setAttribute("role", "gridcell");
      board.appendChild(d);
      cells.push(d);
    }
    board.addEventListener("click", function (e) {
      var c = e.target.closest(".c"); if (!c) return;
      select(+c.dataset.i);
    });
    numpad.innerHTML = "";
    for (var n = 1; n <= 9; n++) {
      var b = document.createElement("button");
      b.type = "button"; b.dataset.n = n; b.innerHTML = n + "<small></small>";
      b.setAttribute("aria-label", "Цифра " + n);
      numpad.appendChild(b);
    }
    numpad.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (b) input(+b.dataset.n);
    });
  }
  var bonus = RZ.reward?.(document.getElementById("board"), "Заполнить 3 клетки", function () {
    for (var i = 0; i < 3 && !S.done; i++) hint();
  });
  function render() {
    if (bonus) bonus.hidden = S.done || S.values.filter(function (v, i) { return v !== S.solution[i]; }).length < 3;
    var sv = selected >= 0 ? S.values[selected] : 0;
    for (var i = 0; i < 81; i++) {
      var c = cells[i], v = S.values[i], given = S.puzzle[i] !== 0;
      var cls = "c" + (COL[i] === 2 || COL[i] === 5 ? " br" : "") + (ROW[i] === 2 || ROW[i] === 5 ? " bb" : "");
      if (given) cls += " given";
      if (selected >= 0) {
        if (i === selected) cls += " sel";
        else if (sv && v === sv) cls += " same";
        else if (ROW[i] === ROW[selected] || COL[i] === COL[selected] || BOX[i] === BOX[selected]) cls += " hl";
      }
      if (v && !given && v !== S.solution[i]) cls += " err";
      c.className = cls;
      if (v) c.textContent = v;
      else if (S.notes[i]) {
        var h = '<div class="notes">';
        for (var n = 1; n <= 9; n++) h += "<span>" + (S.notes[i] & (1 << n) ? n : "") + "</span>";
        c.innerHTML = h + "</div>";
      } else c.textContent = "";
    }
    // сколько каждой цифры осталось
    var cnt = new Array(10).fill(0);
    for (i = 0; i < 81; i++) if (S.values[i] && S.values[i] === S.solution[i]) cnt[S.values[i]]++;
    numpad.querySelectorAll("button").forEach(function (b) {
      var n = +b.dataset.n, left = 9 - cnt[n];
      b.classList.toggle("full", left === 0);
      b.querySelector("small").textContent = left > 0 ? left : "";
    });
    board.classList.toggle("won", !!S.done);
    document.getElementById("undoBtn").disabled = !S.history.length || S.done;
  }
  function updateInfo() {
    document.getElementById("mistakes").textContent = "Ошибки: " + S.mistakes;
    document.getElementById("timer").textContent = "⏱ " + RZ.fmtTime(S.time);
    var lbl = document.getElementById("levelLabel");
    lbl.textContent = mode === "daily" ? "№" + RZ.issueNumber(S.date) + " · " + RZ.humanDate(S.date) : LEVELS[mode].name;
    document.getElementById("newBtn").style.display = mode === "daily" ? "none" : "";
  }

  /* ---------- Таймер ---------- */
  function startTimer() {
    clearInterval(timerId);
    timerId = setInterval(function () {
      if (S.done || document.hidden) return;
      S.time++;
      document.getElementById("timer").textContent = "⏱ " + RZ.fmtTime(S.time);
      if (S.time % 5 === 0) save();
    }, 1000);
  }

  /* ---------- Действия ---------- */
  function select(i) { selected = i; render(); }
  function pushHistory() {
    S.history.push({ v: S.values.slice(), n: S.notes.slice() });
    if (S.history.length > 200) S.history.shift();
  }
  function input(n) {
    if (S.done || selected < 0 || S.puzzle[selected]) return;
    var i = selected;
    pushHistory();
    if (notesMode) {
      if (S.values[i]) return;
      S.notes[i] ^= (1 << n);
    } else {
      if (S.values[i] === n) { S.values[i] = 0; }
      else {
        S.values[i] = n; S.notes[i] = 0;
        if (n !== S.solution[i]) { S.mistakes++; }
        else PEERS[i].forEach(function (p) { S.notes[p] &= ~(1 << n); });
      }
    }
    save(); render(); updateInfo(); checkWin();
  }
  function erase() {
    if (S.done || selected < 0 || S.puzzle[selected]) return;
    pushHistory();
    S.values[selected] = 0; S.notes[selected] = 0;
    save(); render();
  }
  function undo() {
    if (!S.history.length || S.done) return;
    var h = S.history.pop(); S.values = h.v; S.notes = h.n;
    save(); render();
  }
  function hint() {
    if (S.done) return;
    var i = selected;
    if (i < 0 || S.values[i] === S.solution[i]) {
      // берём клетку с наименьшим числом кандидатов
      var empt = [];
      for (var k = 0; k < 81; k++) if (S.values[k] !== S.solution[k]) empt.push(k);
      if (!empt.length) return;
      i = empt[Math.floor(Math.random() * empt.length)];
    }
    pushHistory();
    S.values[i] = S.solution[i]; S.notes[i] = 0; S.hints++;
    PEERS[i].forEach(function (p) { S.notes[p] &= ~(1 << S.values[i]); });
    selected = i;
    save(); render(); checkWin();
  }
  function toggleNotes() {
    notesMode = !notesMode;
    document.getElementById("notesBtn").classList.toggle("on", notesMode);
    document.getElementById("notesState").textContent = notesMode ? "Вкл" : "Выкл";
  }

  function checkWin() {
    for (var i = 0; i < 81; i++) if (S.values[i] !== S.solution[i]) return;
    S.done = true; S.history = [];
    save(); render();
    var title = "Судоку решено!", extra = "";
    if (mode === "daily") {
      var st = RZ.markDaily("sudoku", { time: S.time, mistakes: S.mistakes });
      extra = "<p>Серия: <b>" + st.streak + " " + RZ.plural(st.streak, "день", "дня", "дней") + "</b> подряд (рекорд: " + st.best + ")</p>" +
        "<p>Новая задача дня появится завтра в 00:00 по Москве.</p>";
      RZ.goal("sudoku_daily_win");
    } else {
      var pts = Math.max(1, ({ easy: 3, medium: 5, hard: 8 })[mode] - S.hints);
      var best = RZ.Store.get("sudoku_best", {}), wins = RZ.Store.get("sudoku_wins", {});
      wins[mode] = (wins[mode] || 0) + 1;
      var rec = S.hints === 0 && (!best[mode] || S.time < best[mode]);
      if (rec) best[mode] = S.time;
      RZ.Store.set("sudoku_best", best); RZ.Store.set("sudoku_wins", wins);
      extra = (rec ? "<p>🏆 <b>Новый рекорд!</b></p>" : (best[mode] ? "<p>Лучшее время: " + RZ.fmtTime(best[mode]) + "</p>" : "")) +
        "<p>Решено на уровне «" + LEVELS[mode].name + "»: " + wins[mode] + "</p>" +
        "<p>+" + pts + " " + RZ.plural(pts, "очко", "очка", "очков") + "</p>" + window.RZTop.report("sudoku", pts);
      window.RZTop.local("sudoku", pts);
      RZ.goal("sudoku_win");
    }
    document.getElementById("winTitle").textContent = title;
    document.getElementById("winText").innerHTML =
      "<p>Время: <b>" + RZ.fmtTime(S.time) + "</b> · Ошибки: <b>" + S.mistakes + "</b> · Подсказки: <b>" + S.hints + "</b></p>" + extra;
    setTimeout(function () { RZ.openModal("winModal"); }, 600);
  }
  function shareText() {
    var head = mode === "daily" ? "Судоку дня №" + RZ.issueNumber(S.date) : "Судоку, уровень «" + LEVELS[mode].name + "»";
    return head + " — решил за " + RZ.fmtTime(S.time) + ", ошибок: " + S.mistakes + ". Попробуй быстрее: " + location.origin + "/sudoku/";
  }

  /* ---------- События ---------- */
  build();
  document.querySelectorAll(".tabs button").forEach(function (b) {
    b.addEventListener("click", function () { newGame(b.dataset.mode); });
  });
  document.getElementById("eraseBtn").onclick = erase;
  document.getElementById("undoBtn").onclick = undo;
  document.getElementById("hintBtn").onclick = hint;
  document.getElementById("notesBtn").onclick = toggleNotes;
  document.getElementById("newBtn").onclick = function () {
    if (S.done || confirmNew()) newGame(mode, true);
  };
  function confirmNew() {
    // без системного confirm(): второе нажатие в течение 3 секунд подтверждает
    var b = document.getElementById("newBtn");
    if (b.dataset.armed) { delete b.dataset.armed; b.textContent = "Новая игра"; return true; }
    b.dataset.armed = "1"; b.textContent = "Точно? Нажмите ещё раз";
    setTimeout(function () { delete b.dataset.armed; b.textContent = "Новая игра"; }, 3000);
    return false;
  }
  document.getElementById("shareBtn").onclick = function () { RZ.copyText(shareText()); };
  document.getElementById("againBtn").onclick = function () {
    RZ.closeModal("winModal");
    newGame(mode, true);
  };
  document.addEventListener("keydown", function (e) {
    if (e.target.closest("input, textarea")) return;
    var k = e.key;
    if (k >= "1" && k <= "9") { input(+k); e.preventDefault(); }
    else if (k === "Backspace" || k === "Delete" || k === "0") { erase(); e.preventDefault(); }
    else if ((k === "z" || k === "я") && (e.ctrlKey || e.metaKey)) { undo(); e.preventDefault(); }
    else if (k === "n" || k === "N" || k === "т" || k === "Т") toggleNotes();
    else if (k.indexOf("Arrow") === 0) {
      if (selected < 0) selected = 40;
      var r = ROW[selected], c = COL[selected];
      if (k === "ArrowUp") r = (r + 8) % 9; if (k === "ArrowDown") r = (r + 1) % 9;
      if (k === "ArrowLeft") c = (c + 8) % 9; if (k === "ArrowRight") c = (c + 1) % 9;
      select(r * 9 + c); e.preventDefault();
    }
  });

  var start = (location.hash || "").slice(1);
  newGame(LEVELS[start] && start !== "daily" ? start : RZ.Store.get("sudoku_level", "medium"));

  // для автотестов
  window.__sudoku = { generate: generate, countSolutions: countSolutions, state: function () { return S; } };
})();
